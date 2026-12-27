import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import {
  createServiceRoleClient,
  extractErrorMessage,
  verifyAdminSession,
} from "@/app/lib/logging/supabase-admin";
import { extractClientIp, labelForPath, toKstDateString } from "@/app/lib/logging/service-logger";
import { archiveExpiredLogs } from "@/app/lib/logging/archive-logs";
import { analyzeVisitorRisk, identifyVisitorSource } from "@/app/lib/logging/visitor-intel";
import { buildAnomalyDiagnosis, lookupIpInfoBatch } from "@/app/lib/logging/ip-intel";

export const runtime = "nodejs";
export const maxDuration = 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

function classifyAiService(periodKey, interpretationType) {
  const pk = String(periodKey || "").trim();
  const type = String(interpretationType || "").trim();
  if (pk.startsWith("wealth")) return "재물운";
  if (pk.startsWith("career")) return "직업운";
  if (pk.startsWith("yearly:tojeong")) return "토정비결";
  if (pk.includes("children")) return "자녀운";
  if (pk.startsWith("today") || pk.startsWith("daily") || type === "daily") return "오늘의 운세";
  if (pk.includes("compat")) return "궁합";
  return "사주총평";
}

function estimateReadingCostKrw(periodKey, modelName) {
  const model = String(modelName || "").toLowerCase();
  if (model.includes("pro")) return 50;
  const pk = String(periodKey || "").toLowerCase();
  if (pk.includes("summary")) return 8;
  if (pk.startsWith("today") || pk.startsWith("daily")) return 7;
  if (pk.startsWith("wealth") || pk.startsWith("yearly:tojeong") || pk.includes("children")) return 19;
  return 15;
}

async function safeQuery(fn, fallback = []) {
  try {
    const res = await fn();
    if (res?.error) return fallback;
    return res?.data ?? fallback;
  } catch {
    return fallback;
  }
}

function resolveDateRange(searchParams) {
  const todayKst = toKstDateString(new Date());
  const rawStart = (searchParams.get("startDate") || "").trim();
  const rawEnd = (searchParams.get("endDate") || "").trim();

  if (DATE_RE.test(rawStart) && DATE_RE.test(rawEnd)) {
    const start = rawStart <= rawEnd ? rawStart : rawEnd;
    const end = rawStart <= rawEnd ? rawEnd : rawStart;
    return {
      startDate: start,
      endDate: end,
      sinceIso: new Date(`${start}T00:00:00+09:00`).toISOString(),
      untilIso: new Date(`${end}T23:59:59.999+09:00`).toISOString(),
      days: Math.max(
        1,
        Math.round(
          (new Date(`${end}T00:00:00+09:00`).getTime() -
            new Date(`${start}T00:00:00+09:00`).getTime()) /
            (24 * 60 * 60 * 1000),
        ) + 1,
      ),
      rangeLabel: start === end ? start : `${start} ~ ${end}`,
    };
  }

  const daysParam = (searchParams.get("days") || "today").trim();
  if (daysParam === "today" || daysParam === "1") {
    return {
      startDate: todayKst,
      endDate: todayKst,
      sinceIso: new Date(`${todayKst}T00:00:00+09:00`).toISOString(),
      untilIso: new Date(`${todayKst}T23:59:59.999+09:00`).toISOString(),
      days: 1,
      rangeLabel: `오늘 (${todayKst})`,
    };
  }

  const numDays = Math.max(1, Math.min(90, Number(daysParam) || 7));
  const startDate = toKstDateString(new Date(Date.now() - (numDays - 1) * 24 * 60 * 60 * 1000));
  return {
    startDate,
    endDate: todayKst,
    sinceIso: new Date(`${startDate}T00:00:00+09:00`).toISOString(),
    untilIso: new Date(`${todayKst}T23:59:59.999+09:00`).toISOString(),
    days: numDays,
    rangeLabel: `최근 ${numDays}일 (${startDate} ~ ${todayKst})`,
  };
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
    const range = resolveDateRange(searchParams);
    const category = (searchParams.get("category") || "all").trim();
    const severity = (searchParams.get("severity") || "all").trim();
    const queryText = (searchParams.get("q") || "").trim();

    const fetchLogs = (client) =>
      client
        .from("service_logs")
        .select(
          "id, created_at, category, severity, event, session_id, user_id, user_name, user_email, ip_address, device_type, path, prev_path, dwell_ms, user_agent, meta",
        )
        .gte("created_at", range.sinceIso)
        .lte("created_at", range.untilIso)
        .order("created_at", { ascending: false })
        .limit(8000);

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

    // 전체 DB 로그 수 + 아카이브 목록 + 선택 기간 내 회원별 AI 생성(API 원가 계산용) 병렬 조회
    const fetchAccessBlocks = async () => {
      try {
        const res = await db
          .from("service_access_blocks")
          .select("id, created_at, updated_at, target_type, target_value, display_label, reason, active")
          .order("updated_at", { ascending: false })
          .limit(500);
        if (res?.error) return { ready: false, rows: [] };
        return { ready: true, rows: Array.isArray(res?.data) ? res.data : [] };
      } catch {
        return { ready: false, rows: [] };
      }
    };

    const [
      { count: totalDbRows },
      { data: archives },
      aiReadingsRows,
      compatReadingsRows,
      blocksResult,
    ] = await Promise.all([
      db.from("service_logs").select("id", { count: "exact", head: true }),
      db
        .from("service_log_archives")
        .select("id, log_date, storage_path, row_count, raw_bytes, gzip_bytes, archived_by, archived_at")
        .order("log_date", { ascending: false })
        .order("archived_at", { ascending: false })
        .limit(120),
      safeQuery(
        () =>
          db
            .from("saju_interpretations")
            .select("user_id, interpretation_type, period_key, model_name, created_at")
            .eq("generation_status", "completed")
            .gte("created_at", range.sinceIso)
            .lte("created_at", range.untilIso)
            .limit(5000),
        [],
      ),
      safeQuery(
        () =>
          db
            .from("fortune_compatibility_readings")
            .select("user_id, created_at")
            .gte("created_at", range.sinceIso)
            .lte("created_at", range.untilIso)
            .limit(2000),
        [],
      ),
      fetchAccessBlocks(),
    ]);

    const allRuleRows = blocksResult.rows;
    const blocksTableReady = blocksResult.ready;
    const activeBlocks = allRuleRows.filter((r) => r.active === true);
    const accessAllows = allRuleRows
      .filter((r) => r.active === false && String(r.reason || "").startsWith("[정상허용]"))
      .map((r) => ({
        ...r,
        reason: String(r.reason || "").replace(/^\[정상허용\]\s*/u, "").trim() || "관리자 이상감지 해제",
      }));

    const blockedIpSet = new Set();
    const blockedEmailSet = new Set();
    const blockedUserIdSet = new Set();
    const blockedNameSet = new Set();
    for (const b of activeBlocks) {
      const val = String(b.target_value || "").trim().toLowerCase();
      if (!val) continue;
      if (b.target_type === "ip") blockedIpSet.add(val);
      else if (b.target_type === "email") blockedEmailSet.add(val);
      else if (b.target_type === "user_id") blockedUserIdSet.add(val);
      else if (b.target_type === "name") blockedNameSet.add(val);
    }

    const allowedIpSet = new Set();
    const allowedEmailSet = new Set();
    const allowedUserIdSet = new Set();
    const allowedNameSet = new Set();
    for (const a of accessAllows) {
      const val = String(a.target_value || "").trim().toLowerCase();
      if (!val) continue;
      if (a.target_type === "ip") allowedIpSet.add(val);
      else if (a.target_type === "email") allowedEmailSet.add(val);
      else if (a.target_type === "user_id") allowedUserIdSet.add(val);
      else if (a.target_type === "name") allowedNameSet.add(val);
    }

    // 회원(user_id)별 기간 내 추정 AI API 비용 집계
    const apiCostByUserId = new Map();
    const addApiCost = (uid, serviceLabel, costKrw) => {
      if (!uid) return;
      if (!apiCostByUserId.has(uid)) {
        apiCostByUserId.set(uid, {
          generationCount: 0,
          estimatedCostKrw: 0,
          byService: new Map(),
        });
      }
      const stat = apiCostByUserId.get(uid);
      stat.generationCount += 1;
      stat.estimatedCostKrw += costKrw;
      const curSvc = stat.byService.get(serviceLabel) || { service: serviceLabel, count: 0, costKrw: 0 };
      curSvc.count += 1;
      curSvc.costKrw += costKrw;
      stat.byService.set(serviceLabel, curSvc);
    };

    let periodTotalApiCostKrw = 0;
    let periodTotalApiGenerations = 0;
    let todayTotalApiCostKrw = 0;
    let todayTotalApiGenerations = 0;
    const todayKstNow = toKstDateString(new Date());

    for (const r of Array.isArray(aiReadingsRows) ? aiReadingsRows : []) {
      const svc = classifyAiService(r.period_key, r.interpretation_type);
      const cost = estimateReadingCostKrw(r.period_key, r.model_name);
      periodTotalApiCostKrw += cost;
      periodTotalApiGenerations += 1;
      if (toKstDateString(r.created_at) === todayKstNow) {
        todayTotalApiCostKrw += cost;
        todayTotalApiGenerations += 1;
      }
      addApiCost(r.user_id, svc, cost);
    }
    for (const c of Array.isArray(compatReadingsRows) ? compatReadingsRows : []) {
      periodTotalApiCostKrw += 13;
      periodTotalApiGenerations += 1;
      if (toKstDateString(c.created_at) === todayKstNow) {
        todayTotalApiCostKrw += 13;
        todayTotalApiGenerations += 1;
      }
      addApiCost(c.user_id, "궁합", 13);
    }

    // 선택한 기간에 오늘이 포함되지 않은 경우에도 오늘 총 API 비용을 별도로 집계
    if (range.startDate > todayKstNow || range.endDate < todayKstNow) {
      const todaySinceIso = new Date(`${todayKstNow}T00:00:00+09:00`).toISOString();
      const [todayAiRows, todayCompatRows] = await Promise.all([
        safeQuery(
          () =>
            db
              .from("saju_interpretations")
              .select("period_key, model_name")
              .eq("generation_status", "completed")
              .gte("created_at", todaySinceIso)
              .limit(3000),
          [],
        ),
        safeQuery(
          () =>
            db
              .from("fortune_compatibility_readings")
              .select("id")
              .gte("created_at", todaySinceIso)
              .limit(1000),
          [],
        ),
      ]);
      for (const r of Array.isArray(todayAiRows) ? todayAiRows : []) {
        todayTotalApiCostKrw += estimateReadingCostKrw(r.period_key, r.model_name);
        todayTotalApiGenerations += 1;
      }
      for (const _c of Array.isArray(todayCompatRows) ? todayCompatRows : []) {
        todayTotalApiCostKrw += 13;
        todayTotalApiGenerations += 1;
      }
    }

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
    const loggedInVisitorSet = new Set();
    const guestVisitorSet = new Set();

    for (const row of allRows) {
      const ip = row.ip_address || "unknown";
      if (!ipMap.has(ip)) {
        ipMap.set(ip, {
          ip,
          count: 0,
          nonAdminCount: 0,
          pageViews: 0,
          totalDwellMs: 0,
          shortHitCount: 0,
          warnCount: 0,
          criticalCount: 0,
          attackProbeCount: 0,
          loginFailCount: 0,
          unauthorizedCount: 0,
          guestAdminHitCount: 0,
          guestAdminPaths: new Set(),
          emptyUaCount: 0,
          distinctPages: new Set(),
          users: new Set(),
          emails: new Set(),
          accountIds: new Set(),
          userAgents: new Set(),
          paths: new Set(),
          services: new Map(),
          minuteBuckets: new Map(),
          deviceType: row.device_type || "unknown",
          firstSeen: row.created_at,
          lastSeen: row.created_at,
        });
      }
      const ipStat = ipMap.get(ip);
      ipStat.count += 1;
      if (row.severity === "critical") ipStat.criticalCount += 1;
      if (row.severity !== "info") ipStat.warnCount += 1;
      if (row.event === "security.attack_probe") ipStat.attackProbeCount += 1;
      if (row.event === "auth.login_fail") ipStat.loginFailCount += 1;
      if (row.event === "auth.unauthorized") ipStat.unauthorizedCount += 1;
      if (row.user_name && row.user_name !== "비회원") ipStat.users.add(row.user_name);
      if (row.user_email) ipStat.emails.add(row.user_email);
      if (row.user_id) ipStat.accountIds.add(row.user_id);
      if (row.user_agent && String(row.user_agent).trim()) {
        ipStat.userAgents.add(String(row.user_agent).slice(0, 220));
      } else {
        ipStat.emptyUaCount += 1;
      }
      if (row.path) {
        const cleanRowPath = String(row.path);
        ipStat.paths.add(cleanRowPath);
        if (row.event === "page_enter") ipStat.distinctPages.add(cleanRowPath.split("?")[0]);
        if (!row.user_id && cleanRowPath.startsWith("/admin")) {
          ipStat.guestAdminHitCount += 1;
          ipStat.guestAdminPaths.add(cleanRowPath.split("?")[0]);
        }
      }
      if (row.created_at && row.created_at < ipStat.firstSeen) ipStat.firstSeen = row.created_at;
      if (row.created_at && row.created_at > ipStat.lastSeen) ipStat.lastSeen = row.created_at;
      // 로그인된 관리자의 정상 관리자 화면 조작은 폭주(DDoS)·과다요청 집계에서 제외
      const isAuthedAdminWork = row.category === "admin" && Boolean(row.user_id);
      if (!isAuthedAdminWork) {
        ipStat.nonAdminCount += 1;
        if (row.created_at) {
          const minKey = String(row.created_at).slice(0, 16);
          ipStat.minuteBuckets.set(minKey, (ipStat.minuteBuckets.get(minKey) || 0) + 1);
        }
      }
      if (row.category !== "admin") {
        const ipSvcName = labelForPath(row.path);
        if (row.event === "page_enter") {
          ipStat.pageViews += 1;
          ipStat.services.set(ipSvcName, (ipStat.services.get(ipSvcName) || 0) + 1);
        }
        if (row.event === "page_leave" && Number.isFinite(Number(row.dwell_ms))) {
          const msVal = Number(row.dwell_ms);
          if (msVal > 500) ipStat.totalDwellMs += msVal;
          if (msVal > 0 && msVal < 1500) ipStat.shortHitCount += 1;
        }
      }

      if (row.category === "security" || row.category === "error" || row.severity !== "info") {
        if (securityAlerts.length < 100) {
          securityAlerts.push(row);
        }
      }

      if (row.category === "admin") continue;

      if (row.session_id) uniqueSessions.add(row.session_id);
      const userKey = row.user_id || `guest:${row.ip_address || row.session_id || "unknown"}`;
      uniqueUsers.add(userKey);
      if (row.user_id) loggedInVisitorSet.add(row.user_id);
      else guestVisitorSet.add(userKey);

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

      if (!userMap.has(userKey)) {
        userMap.set(userKey, {
          userKey,
          userId: row.user_id || null,
          userName: row.user_name || "비회원",
          userEmail: row.user_email || "",
          lastIp: ip,
          ipSet: new Set([ip]),
          userAgents: new Set(),
          paths: new Set(),
          rawEventCount: 0,
          warnCount: 0,
          criticalCount: 0,
          attackProbeCount: 0,
          loginFailCount: 0,
          unauthorizedCount: 0,
          emptyUaCount: 0,
          distinctPages: new Set(),
          shortHitCount: 0,
          minuteBuckets: new Map(),
          deviceType: row.device_type || "unknown",
          pageViews: 0,
          totalDwellMs: 0,
          serviceCounts: new Map(),
          serviceBreakdown: new Map(),
          firstSeen: row.created_at,
          lastSeen: row.created_at,
          lastEvent: row.event || "",
          lastEventMeta: row.meta || {},
          lastLeaveAt: row.event === "page_leave" ? row.created_at : null,
          lastLeaveReason: row.event === "page_leave" ? String(row.meta?.reason || "") : "",
        });
      }
      const u = userMap.get(userKey);
      u.rawEventCount += 1;
      if (row.created_at) {
        const uMinKey = String(row.created_at).slice(0, 16);
        u.minuteBuckets.set(uMinKey, (u.minuteBuckets.get(uMinKey) || 0) + 1);
      }
      if (row.event === "page_leave" && Number.isFinite(Number(row.dwell_ms)) && Number(row.dwell_ms) > 0 && Number(row.dwell_ms) < 1500) {
        u.shortHitCount += 1;
      }
      if (row.severity === "critical") u.criticalCount += 1;
      else if (row.severity === "warn") u.warnCount += 1;
      if (row.event === "security.attack_probe") u.attackProbeCount += 1;
      if (row.event === "auth.login_fail") u.loginFailCount += 1;
      if (row.event === "auth.unauthorized") u.unauthorizedCount += 1;
      if (row.user_agent && String(row.user_agent).trim()) {
        u.userAgents.add(String(row.user_agent).slice(0, 220));
      } else {
        u.emptyUaCount += 1;
      }
      if (row.path) {
        u.paths.add(String(row.path));
        if (row.event === "page_enter") u.distinctPages.add(String(row.path).split("?")[0]);
      }
      if (ip && ip !== "unknown") u.ipSet.add(ip);
      if (row.user_name && row.user_name !== "비회원" && u.userName === "비회원") {
        u.userName = row.user_name;
      }
      if (row.user_email && !u.userEmail) u.userEmail = row.user_email;
      if (row.created_at && row.created_at < u.firstSeen) u.firstSeen = row.created_at;
      if (row.created_at && row.created_at > u.lastSeen) {
        u.lastSeen = row.created_at;
        u.lastEvent = row.event || "";
        u.lastEventMeta = row.meta || {};
      }
      if (row.event === "page_leave" && row.created_at && (!u.lastLeaveAt || row.created_at > u.lastLeaveAt)) {
        u.lastLeaveAt = row.created_at;
        u.lastLeaveReason = String(row.meta?.reason || "");
      }

      if (!u.serviceBreakdown.has(svcName)) {
        u.serviceBreakdown.set(svcName, { service: svcName, views: 0, dwellMs: 0 });
      }
      const sb = u.serviceBreakdown.get(svcName);
      if (row.event === "page_enter") {
        u.pageViews += 1;
        u.serviceCounts.set(svcName, (u.serviceCounts.get(svcName) || 0) + 1);
        sb.views += 1;
      }
      if (row.event === "page_leave" && Number.isFinite(Number(row.dwell_ms)) && row.dwell_ms > 500) {
        const ms = Number(row.dwell_ms);
        u.totalDwellMs += ms;
        sb.dwellMs += ms;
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
      .sort((a, b) => b.uniqueVisitors - a.uniqueVisitors || b.views - a.views)
      .slice(0, 15);

    const transitions = Array.from(transitionMap.entries())
      .map(([routeFlow, count]) => ({ routeFlow, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    let totalVisitorApiCostKrw = 0;
    let totalVisitorApiGenerations = 0;

    const visitorDetails = Array.from(userMap.values())
      .map((u) => {
        let topService = "-";
        let topCount = 0;
        for (const [svc, cnt] of u.serviceCounts.entries()) {
          if (cnt > topCount) {
            topCount = cnt;
            topService = svc;
          }
        }
        const services = Array.from(u.serviceBreakdown.values())
          .map((item) => ({
            service: item.service,
            views: item.views,
            dwellSec: Math.round(item.dwellMs / 1000),
          }))
          .sort((a, b) => b.dwellSec - a.dwellSec || b.views - a.views);

        const apiStat = u.userId ? apiCostByUserId.get(u.userId) : null;
        const estimatedApiCostKrw = apiStat ? apiStat.estimatedCostKrw : 0;
        const apiGenerationCount = apiStat ? apiStat.generationCount : 0;
        const apiBreakdown = apiStat
          ? Array.from(apiStat.byService.values()).sort((a, b) => b.costKrw - a.costKrw)
          : [];

        totalVisitorApiCostKrw += estimatedApiCostKrw;
        totalVisitorApiGenerations += apiGenerationCount;

        const idleCutoffMs = 10 * 60 * 1000;
        const lastSeenMs = new Date(u.lastSeen).getTime();
        const isIdleExpired = Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs >= idleCutoffMs;
        let sessionStatus = "active";
        let leftAt = null;
        let leaveReason = "현재 접속 중";

        if (u.lastEvent === "page_leave" || u.lastEvent === "auth.session_timeout") {
          sessionStatus = "ended";
          leftAt = u.lastSeen;
          leaveReason =
            u.lastEvent === "auth.session_timeout"
              ? "관리자 30분 미활동 로그아웃"
              : u.lastLeaveReason === "idle_timeout"
                ? "10분 미활동 세션 종료"
                : "이탈 종료";
        } else if (isIdleExpired) {
          sessionStatus = "ended";
          leftAt = u.lastLeaveAt || u.lastSeen;
          leaveReason = "10분 미활동 세션 종료";
        }

        const ipAddresses = Array.from(u.ipSet);
        const userAgents = Array.from(u.userAgents);
        const paths = Array.from(u.paths);
        const totalDwellSec = Math.round(u.totalDwellMs / 1000);
        const isMember = Boolean(u.userId);
        const maxIpAccounts = ipAddresses.reduce(
          (maxAcc, addr) => Math.max(maxAcc, ipMap.get(addr)?.accountIds?.size || 0),
          0,
        );

        const identity = identifyVisitorSource({
          isMember,
          ipAddresses,
          userAgents,
          services,
          totalDwellSec,
          pageViews: u.pageViews,
        });

        let maxBurstPerMin = 0;
        for (const cnt of u.minuteBuckets.values()) {
          if (cnt > maxBurstPerMin) maxBurstPerMin = cnt;
        }

        const hasMemberEmail = Boolean(u.userEmail && String(u.userEmail).includes("@"));
        const isVisitorAllowlisted =
          ipAddresses.some((addr) => allowedIpSet.has(String(addr).toLowerCase())) ||
          Boolean(u.userEmail && allowedEmailSet.has(u.userEmail.toLowerCase())) ||
          Boolean(u.userId && allowedUserIdSet.has(String(u.userId).toLowerCase())) ||
          Boolean(u.userName && u.userName !== "비회원" && allowedNameSet.has(u.userName.toLowerCase()));

        const risk = analyzeVisitorRisk({
          identity,
          isMember,
          hasMemberEmail,
          isAllowlisted: isVisitorAllowlisted,
          pageViews: u.pageViews,
          totalDwellSec,
          rawEventCount: u.rawEventCount,
          warnCount: u.warnCount,
          criticalCount: u.criticalCount,
          attackProbeCount: u.attackProbeCount,
          loginFailCount: u.loginFailCount,
          unauthorizedCount: u.unauthorizedCount,
          guestAdminHitCount: 0,
          guestAdminUniquePaths: 0,
          paths,
          userAgents,
          emptyUaCount: u.emptyUaCount,
          distinctPageCount: u.distinctPages.size,
          ipAccountCount: maxIpAccounts,
          apiGenerationCount,
          maxBurstPerMin,
          shortHitCount: u.shortHitCount,
        });

        const lowerIpSet = new Set(ipAddresses.map((addr) => String(addr).toLowerCase()));
        const lowerEmail = String(u.userEmail || "").toLowerCase();
        const lowerUid = String(u.userId || "").toLowerCase();
        const lowerName = u.userName && u.userName !== "비회원" ? String(u.userName).toLowerCase() : "";

        const matchedBlockIds = activeBlocks
          .filter((b) => {
            const val = String(b.target_value || "").trim().toLowerCase();
            if (!val) return false;
            if (b.target_type === "ip" && lowerIpSet.has(val)) return true;
            if (b.target_type === "email" && lowerEmail && val === lowerEmail) return true;
            if (b.target_type === "user_id" && lowerUid && val === lowerUid) return true;
            if (b.target_type === "name" && lowerName && val === lowerName) return true;
            return false;
          })
          .map((b) => b.id);

        const ipBlocked = ipAddresses.some((addr) => blockedIpSet.has(String(addr).toLowerCase()));
        const emailBlocked = Boolean(lowerEmail && blockedEmailSet.has(lowerEmail));
        const userIdBlocked = Boolean(lowerUid && blockedUserIdSet.has(lowerUid));
        const nameBlocked = Boolean(lowerName && blockedNameSet.has(lowerName));

        return {
          userKey: u.userKey,
          userId: u.userId,
          isMember,
          userName: u.userName,
          userEmail: u.userEmail,
          lastIp: u.lastIp,
          ipAddresses,
          userAgents: userAgents.slice(0, 2),
          deviceType: u.deviceType,
          pageViews: u.pageViews,
          totalDwellSec,
          topService,
          services,
          apiGenerationCount,
          estimatedApiCostKrw,
          apiBreakdown,
          firstSeen: u.firstSeen,
          lastSeen: u.lastSeen,
          enteredAt: u.firstSeen,
          leftAt,
          sessionStatus,
          leaveReason,
          identity,
          risk,
          blockStatus: {
            isBlocked: matchedBlockIds.length > 0,
            matchedBlockIds,
            ipBlocked,
            emailBlocked,
            userIdBlocked,
            nameBlocked,
          },
        };
      })
      .sort((a, b) => (a.lastSeen < b.lastSeen ? 1 : a.lastSeen > b.lastSeen ? -1 : 0))
      .slice(0, 200);

    const userJourneySummary = [...visitorDetails]
      .sort((a, b) => b.totalDwellSec - a.totalDwellSec || b.pageViews - a.pageViews)
      .slice(0, 40);

    const evaluatedIps = Array.from(ipMap.values()).map((item) => {
      const ipStr = item.ip;
      const isMemberIp = item.accountIds.size > 0;
      const totalDwellSec = Math.round(item.totalDwellMs / 1000);
      const servicesArr = Array.from(item.services.entries()).map(([service, views]) => ({
        service,
        views,
      }));
      let maxBurstPerMin = 0;
      for (const cnt of item.minuteBuckets.values()) {
        if (cnt > maxBurstPerMin) maxBurstPerMin = cnt;
      }

      let apiGenForIp = 0;
      for (const uid of item.accountIds) {
        apiGenForIp += apiCostByUserId.get(uid)?.generationCount || 0;
      }

      const identity = identifyVisitorSource({
        isMember: isMemberIp,
        ipAddresses: [ipStr],
        userAgents: Array.from(item.userAgents),
        services: servicesArr,
        totalDwellSec,
        pageViews: item.pageViews,
      });

      const userNames = Array.from(item.users).slice(0, 5);
      const userEmails = Array.from(item.emails).slice(0, 5);
      const hasMemberEmail = userEmails.some((e) => String(e || "").includes("@"));
      const isAllowlisted =
        allowedIpSet.has(String(ipStr || "").toLowerCase()) ||
        userEmails.some((e) => allowedEmailSet.has(String(e || "").toLowerCase())) ||
        userNames.some((n) => allowedNameSet.has(String(n || "").toLowerCase())) ||
        Array.from(item.accountIds).some((uid) => allowedUserIdSet.has(String(uid || "").toLowerCase()));

      const risk = analyzeVisitorRisk({
        identity,
        isMember: isMemberIp,
        hasMemberEmail,
        isAllowlisted,
        pageViews: item.pageViews,
        totalDwellSec,
        rawEventCount: item.nonAdminCount,
        warnCount: item.warnCount,
        criticalCount: item.criticalCount,
        attackProbeCount: item.attackProbeCount,
        loginFailCount: item.loginFailCount,
        unauthorizedCount: item.unauthorizedCount,
        guestAdminHitCount: item.guestAdminHitCount,
        guestAdminUniquePaths: item.guestAdminPaths.size,
        paths: Array.from(item.paths),
        userAgents: Array.from(item.userAgents),
        emptyUaCount: item.emptyUaCount,
        distinctPageCount: item.distinctPages.size,
        ipAccountCount: item.accountIds.size,
        apiGenerationCount: apiGenForIp,
        maxBurstPerMin,
        shortHitCount: item.shortHitCount,
      });

      const isBlocked =
        blockedIpSet.has(String(ipStr || "").toLowerCase()) ||
        userEmails.some((e) => blockedEmailSet.has(String(e || "").toLowerCase()));

      return {
        ip: ipStr,
        count: item.count,
        pageViews: item.pageViews,
        totalDwellSec,
        shortHitCount: item.shortHitCount,
        maxBurstPerMin,
        warnCount: item.warnCount,
        criticalCount: item.criticalCount,
        isMember: isMemberIp,
        userNames,
        userEmails,
        deviceType: item.deviceType,
        samplePaths: Array.from(item.paths).slice(0, 4),
        identity,
        risk,
        isBlocked,
        isAllowlisted,
        firstSeen: item.firstSeen,
        lastSeen: item.lastSeen,
      };
    });

    const topIps = [...evaluatedIps]
      .sort((a, b) => b.risk.score - a.risk.score || b.warnCount - a.warnCount || b.count - a.count)
      .slice(0, 15);

    // 이미 차단 완료되어 차단 리스트로 이동한 IP는 이상감지 목록에서 자동 제외
    const rawSuspiciousIps = evaluatedIps
      .filter((item) => !item.isBlocked && (item.risk.level === "danger" || item.risk.level === "watch"))
      .sort((a, b) => b.risk.score - a.risk.score || b.count - a.count)
      .slice(0, 100);

    // 이상 감지된 IP에 대해서만 국가·도시·통신사/클라우드/VPN 출처 자동 분석 (24시간 캐시, 0건이면 외부 호출 0회)
    const suspiciousIpInfoMap = await lookupIpInfoBatch(
      rawSuspiciousIps.map((item) => item.ip),
      15,
    );

    const suspiciousIps = rawSuspiciousIps.map((item) => {
      const ipInfo = suspiciousIpInfoMap.get(item.ip) || null;
      const diagnosis = buildAnomalyDiagnosis({ item, ipInfo });
      return {
        ...item,
        ipInfo,
        diagnosis,
      };
    });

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
      .slice(0, 300)
      .map((row) => ({
        ...row,
        serviceName: labelForPath(row.path),
        prevServiceName: row.prev_path ? labelForPath(row.prev_path) : "",
      }));

    const uniqueVisitorCount = uniqueUsers.size;

    const currentAdminIp = extractClientIp(request);

    return NextResponse.json({
      success: true,
      currentAdminIp,
      usedServiceRole,
      serviceRoleWarning,
      cronConfigured: Boolean(process.env.CRON_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY),
      summary: {
        days: range.days,
        startDate: range.startDate,
        endDate: range.endDate,
        rangeLabel: range.rangeLabel,
        totalDbRows: totalDbRows ?? allRows.length,
        estimatedDbMb: Number((((totalDbRows ?? allRows.length) * 1.0) / 1024).toFixed(2)),
        periodLogs: allRows.length,
        totalPageViews,
        uniqueVisitors: uniqueVisitorCount,
        loggedInVisitors: loggedInVisitorSet.size,
        guestVisitors: guestVisitorSet.size,
        uniqueSessions: uniqueSessions.size,
        avgPagesPerVisitor:
          uniqueVisitorCount > 0 ? Number((totalPageViews / uniqueVisitorCount).toFixed(1)) : 0,
        avgDwellSec: totalDwellCount > 0 ? Math.round(totalDwellSum / totalDwellCount / 1000) : 0,
        securityAlertCount: securityAlerts.length,
        totalVisitorApiCostKrw,
        totalVisitorApiGenerations,
        periodTotalApiCostKrw: Math.max(periodTotalApiCostKrw, totalVisitorApiCostKrw),
        periodTotalApiGenerations: Math.max(periodTotalApiGenerations, totalVisitorApiGenerations),
        todayTotalApiCostKrw,
        todayTotalApiGenerations,
        suspiciousCount: visitorDetails.filter((v) => v.risk?.level === "danger" || v.risk?.level === "watch").length,
        suspiciousIpCount: suspiciousIps.length,
        dangerIpCount: suspiciousIps.filter((i) => i.risk.level === "danger").length,
        watchIpCount: suspiciousIps.filter((i) => i.risk.level === "watch").length,
        dangerCount: visitorDetails.filter((v) => v.risk?.level === "danger").length,
        botCount: visitorDetails.filter((v) => v.identity?.isBot).length,
        blockedCount: activeBlocks.length,
        allowedCount: accessAllows.length,
      },
      blocksTableReady,
      accessBlocks: activeBlocks,
      accessAllows,
      suspiciousIps,
      visitorDetails,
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
