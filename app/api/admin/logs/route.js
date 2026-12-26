import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import {
  createServiceRoleClient,
  extractErrorMessage,
  verifyAdminSession,
} from "@/app/lib/logging/supabase-admin";
import { labelForPath } from "@/app/lib/logging/service-logger";
import { archiveExpiredLogs } from "@/app/lib/logging/archive-logs";

export const runtime = "nodejs";
export const maxDuration = 60;

function isMissingTableError(error) {
  const code = String(error?.code || "");
  const msg = String(error?.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    (msg.includes("service_logs") &&
      (msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("not found")))
  );
}

function isPermissionError(error) {
  const code = String(error?.code || "");
  const msg = String(error?.message || "").toLowerCase();
  return code === "42501" || msg.includes("permission denied") || msg.includes("row-level security");
}

export async function GET(request) {
  try {
    const sessionSupabase = await createClient();
    const auth = await verifyAdminSession(sessionSupabase);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const adminDb = createServiceRoleClient();
    let db = adminDb || sessionSupabase;
    let usedServiceRole = Boolean(adminDb);
    let serviceRoleWarning = "";

    const { searchParams } = new URL(request.url);
    const daysParam = searchParams.get("days") || "7";
    const days = Math.max(1, Math.min(90, Number(daysParam) || 7));
    const category = (searchParams.get("category") || "all").trim();
    const severity = (searchParams.get("severity") || "all").trim();
    const queryText = (searchParams.get("q") || "").trim();

    const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const fetchLogs = (client) =>
      client
        .from("service_logs")
        .select(
          "id, created_at, category, severity, event, session_id, user_id, user_name, user_email, ip_address, device_type, path, prev_path, dwell_ms, user_agent, meta",
        )
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(5000);

    // 1) 기간 내 집계용 로그 조회 (Service Role 키 오류 시 관리자 세션으로 자동 폴백)
    let { data: rawRows, error: aggError } = await fetchLogs(db);
    if (aggError && adminDb) {
      const fallbackRes = await fetchLogs(sessionSupabase);
      if (!fallbackRes.error) {
        db = sessionSupabase;
        usedServiceRole = false;
        serviceRoleWarning = `SUPABASE_SERVICE_ROLE_KEY 확인 필요 (${extractErrorMessage(aggError, "키 오류")}) — 현재 관리자 세션으로 정상 조회 중입니다.`;
        rawRows = fallbackRes.data;
        aggError = null;
      }
    }

    if (aggError) {
      if (isMissingTableError(aggError)) {
        return NextResponse.json(
          {
            success: false,
            needsSqlSetup: true,
            error:
              "로그 테이블(service_logs)이 아직 생성되지 않았거나 스키마 캐시가 갱신되지 않았습니다. Supabase SQL Editor에서 SQL을 실행해 주세요.",
          },
          { status: 503 },
        );
      }
      if (isPermissionError(aggError)) {
        return NextResponse.json(
          {
            success: false,
            needsSqlSetup: true,
            error: `DB 테이블 조회 권한이 부족합니다: ${extractErrorMessage(aggError)} — Supabase SQL Editor에서 GRANT 권한 SQL을 실행해 주세요.`,
          },
          { status: 403 },
        );
      }
      return NextResponse.json(
        {
          success: false,
          error: `로그 DB 조회 오류: ${extractErrorMessage(aggError, "로그 현황을 불러오지 못했습니다.")}`,
        },
        { status: 500 },
      );
    }
    const allRows = Array.isArray(rawRows) ? rawRows : [];

    // 2) 전체 DB 누적 로그 건수 및 아카이브 파일 목록 조회
    const [{ count: totalDbRows }, { data: archives }] = await Promise.all([
      db.from("service_logs").select("id", { count: "exact", head: true }),
      db
        .from("service_log_archives")
        .select("id, log_date, storage_path, row_count, raw_bytes, gzip_bytes, archived_by, archived_at")
        .order("log_date", { ascending: false })
        .order("archived_at", { ascending: false })
        .limit(120),
    ]);

    // 3) 마케팅 · 체류시간 · 이동 동선 · 보안 집계
    const serviceMap = new Map();
    const transitionMap = new Map();
    const userMap = new Map();
    const ipMap = new Map();
    const securityAlerts = [];

    let totalPageViews = 0;
    let totalDwellSum = 0;
    let totalDwellCount = 0;
    const uniqueSessions = new Set();
    const uniqueUsers = new Set();

    for (const row of allRows) {
      if (row.session_id) uniqueSessions.add(row.session_id);
      const userKey = row.user_id || `guest:${row.ip_address || row.session_id || "unknown"}`;
      if (row.category !== "admin") uniqueUsers.add(userKey);

      // IP 집중도 (보안/봇 감시)
      const ip = row.ip_address || "unknown";
      if (!ipMap.has(ip)) {
        ipMap.set(ip, {
          ip,
          count: 0,
          warnCount: 0,
          users: new Set(),
          emails: new Set(),
          lastSeen: row.created_at,
        });
      }
      const ipStat = ipMap.get(ip);
      ipStat.count += 1;
      if (row.severity !== "info") ipStat.warnCount += 1;
      if (row.user_name) ipStat.users.add(row.user_name);
      if (row.user_email) ipStat.emails.add(row.user_email);

      if (row.category === "security" || row.category === "error" || row.severity !== "info") {
        if (securityAlerts.length < 100) {
          securityAlerts.push(row);
        }
      }

      // 고객 마케팅 통계는 관리자 페이지 제외
      if (row.category === "admin") continue;

      const svcName = labelForPath(row.path);
      if (row.event === "page_enter") {
        totalPageViews += 1;
        if (!serviceMap.has(svcName)) {
          serviceMap.set(svcName, {
            service: svcName,
            views: 0,
            visitors: new Set(),
            dwellTotalMs: 0,
            dwellSamples: 0,
          });
        }
        const s = serviceMap.get(svcName);
        s.views += 1;
        s.visitors.add(userKey);

        // 서비스 → 서비스 이동 동선 집계
        if (row.prev_path) {
          const fromSvc = labelForPath(row.prev_path);
          if (fromSvc && fromSvc !== svcName && fromSvc !== "관리자") {
            const pairKey = `${fromSvc} → ${svcName}`;
            transitionMap.set(pairKey, (transitionMap.get(pairKey) || 0) + 1);
          }
        }
      }

      if (row.event === "page_leave" && Number.isFinite(Number(row.dwell_ms)) && row.dwell_ms > 500) {
        const ms = Number(row.dwell_ms);
        totalDwellSum += ms;
        totalDwellCount += 1;
        if (!serviceMap.has(svcName)) {
          serviceMap.set(svcName, {
            service: svcName,
            views: 0,
            visitors: new Set(),
            dwellTotalMs: 0,
            dwellSamples: 0,
          });
        }
        const s = serviceMap.get(svcName);
        s.dwellTotalMs += ms;
        s.dwellSamples += 1;
      }

      // 고객별 요약
      if (!userMap.has(userKey)) {
        userMap.set(userKey, {
          userKey,
          userId: row.user_id || null,
          userName: row.user_name || "비회원",
          userEmail: row.user_email || "",
          lastIp: row.ip_address || "unknown",
          deviceType: row.device_type || "unknown",
          pageViews: 0,
          totalDwellMs: 0,
          serviceCounts: new Map(),
          lastSeen: row.created_at,
        });
      }
      const u = userMap.get(userKey);
      if (row.event === "page_enter") {
        u.pageViews += 1;
        u.serviceCounts.set(svcName, (u.serviceCounts.get(svcName) || 0) + 1);
      }
      if (row.event === "page_leave" && Number.isFinite(Number(row.dwell_ms)) && row.dwell_ms > 500) {
        u.totalDwellMs += Number(row.dwell_ms);
      }
    }

    const serviceStats = Array.from(serviceMap.values())
      .map((s) => ({
        service: s.service,
        views: s.views,
        uniqueVisitors: s.visitors.size,
        avgDwellSec: s.dwellSamples > 0 ? Math.round(s.dwellTotalMs / s.dwellSamples / 1000) : 0,
        totalDwellSec: Math.round(s.dwellTotalMs / 1000),
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 15);

    const transitions = Array.from(transitionMap.entries())
      .map(([routeFlow, count]) => ({ routeFlow, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    const userJourneySummary = Array.from(userMap.values())
      .map((u) => {
        let topService = "-";
        let topCount = 0;
        for (const [svc, cnt] of u.serviceCounts.entries()) {
          if (cnt > topCount) {
            topCount = cnt;
            topService = svc;
          }
        }
        return {
          userKey: u.userKey,
          userId: u.userId,
          userName: u.userName,
          userEmail: u.userEmail,
          lastIp: u.lastIp,
          deviceType: u.deviceType,
          pageViews: u.pageViews,
          totalDwellSec: Math.round(u.totalDwellMs / 1000),
          topService,
          lastSeen: u.lastSeen,
        };
      })
      .sort((a, b) => b.totalDwellSec - a.totalDwellSec || b.pageViews - a.pageViews)
      .slice(0, 40);

    const topIps = Array.from(ipMap.values())
      .map((item) => ({
        ip: item.ip,
        count: item.count,
        warnCount: item.warnCount,
        userNames: Array.from(item.users).slice(0, 5),
        userEmails: Array.from(item.emails).slice(0, 5),
        lastSeen: item.lastSeen,
      }))
      .sort((a, b) => b.warnCount - a.warnCount || b.count - a.count)
      .slice(0, 15);

    // 4) 실시간 로그 필터링 (최대 200건 반환)
    const lowerQ = queryText.toLowerCase();
    const filteredLogs = allRows
      .filter((row) => {
        if (category !== "all" && row.category !== category) return false;
        if (severity !== "all" && row.severity !== severity) return false;
        if (!lowerQ) return true;
        return (
          String(row.user_name || "").toLowerCase().includes(lowerQ) ||
          String(row.user_email || "").toLowerCase().includes(lowerQ) ||
          String(row.user_id || "").toLowerCase().includes(lowerQ) ||
          String(row.ip_address || "").toLowerCase().includes(lowerQ) ||
          String(row.path || "").toLowerCase().includes(lowerQ) ||
          labelForPath(row.path).toLowerCase().includes(lowerQ) ||
          String(row.event || "").toLowerCase().includes(lowerQ) ||
          String(row.session_id || "").toLowerCase().includes(lowerQ)
        );
      })
      .slice(0, 200)
      .map((row) => ({
        ...row,
        serviceName: labelForPath(row.path),
        prevServiceName: row.prev_path ? labelForPath(row.prev_path) : "",
      }));

    return NextResponse.json({
      success: true,
      usedServiceRole,
      serviceRoleWarning,
      cronConfigured: Boolean(process.env.CRON_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY),
      summary: {
        days,
        totalDbRows: totalDbRows ?? allRows.length,
        estimatedDbMb: Number((((totalDbRows ?? allRows.length) * 1.0) / 1024).toFixed(2)),
        periodLogs: allRows.length,
        totalPageViews,
        uniqueVisitors: uniqueUsers.size,
        uniqueSessions: uniqueSessions.size,
        avgDwellSec: totalDwellCount > 0 ? Math.round(totalDwellSum / totalDwellCount / 1000) : 0,
        securityAlertCount: securityAlerts.length,
      },
      serviceStats,
      transitions,
      userJourneySummary,
      topIps,
      securityAlerts: securityAlerts.slice(0, 60).map((row) => ({
        ...row,
        serviceName: labelForPath(row.path),
      })),
      recentLogs: filteredLogs,
      archives: archives || [],
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: extractErrorMessage(error, "로그 현황을 불러오지 못했습니다."),
      },
      { status: 500 },
    );
  }
}

// 관리자 수동 압축 보관(아카이브) 실행
export async function POST(request) {
  try {
    const sessionSupabase = await createClient();
    const auth = await verifyAdminSession(sessionSupabase);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const adminDb = createServiceRoleClient();
    const db = adminDb || sessionSupabase;
    const body = await request.json().catch(() => ({}));
    const retentionDays =
      body?.retentionDays !== undefined ? Number(body.retentionDays) : 90;

    const result = await archiveExpiredLogs(db, {
      retentionDays,
      archivedBy: "manual",
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: extractErrorMessage(error, "수동 로그 압축 보관 중 오류가 발생했습니다."),
      },
      { status: 500 },
    );
  }
}
