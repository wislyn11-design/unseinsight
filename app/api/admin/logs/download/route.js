import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import {
  createServiceRoleClient,
  extractErrorMessage,
  verifyAdminSession,
} from "@/app/lib/logging/supabase-admin";
import {
  SERVICE_LOG_BUCKET,
  labelForPath,
  rowsToCsv,
  toKstDateString,
} from "@/app/lib/logging/service-logger";
import { gzipJsonlToCsv, rowsToJsonlGzip } from "@/app/lib/logging/archive-logs";

export const runtime = "nodejs";
export const maxDuration = 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request) {
  try {
    const sessionSupabase = await createClient();
    const auth = await verifyAdminSession(sessionSupabase);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const adminDb = createServiceRoleClient();
    const db = adminDb || sessionSupabase;

    const { searchParams } = new URL(request.url);
    const source = searchParams.get("source") || "live";
    const format = searchParams.get("format") === "jsonl.gz" ? "jsonl.gz" : "csv";

    if (source === "archive") {
      const storagePath = (searchParams.get("path") || "").trim();
      if (!storagePath || !/^logs\/\d{4}\/\d{2}\/[0-9_-]+\.jsonl\.gz$/.test(storagePath)) {
        return NextResponse.json(
          { success: false, error: "올바르지 않은 로그 파일 경로입니다." },
          { status: 400 },
        );
      }

      let { data: blob, error } = await db.storage.from(SERVICE_LOG_BUCKET).download(storagePath);
      if (error && adminDb) {
        const fb = await sessionSupabase.storage.from(SERVICE_LOG_BUCKET).download(storagePath);
        if (!fb.error && fb.data) {
          blob = fb.data;
          error = null;
        }
      }

      if (error || !blob) {
        return NextResponse.json(
          { success: false, error: `보관 파일을 불러오지 못했습니다: ${error?.message || ""}` },
          { status: 404 },
        );
      }

      const gzipBuf = Buffer.from(await blob.arrayBuffer());
      const baseFileName = storagePath.split("/").pop() || "service-logs.jsonl.gz";

      if (format === "jsonl.gz") {
        return new NextResponse(gzipBuf, {
          status: 200,
          headers: {
            "Content-Type": "application/gzip",
            "Content-Disposition": `attachment; filename="${baseFileName}"`,
            "Cache-Control": "private, no-store",
          },
        });
      }

      const csvText = gzipJsonlToCsv(gzipBuf);
      const csvName = baseFileName.replace(/\.jsonl\.gz$/i, ".csv");
      return new NextResponse(csvText, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${csvName}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const todayKst = toKstDateString(new Date());
    const rawStart = (searchParams.get("startDate") || "").trim();
    const rawEnd = (searchParams.get("endDate") || "").trim();
    let startDate = todayKst;
    let endDate = todayKst;
    if (DATE_RE.test(rawStart) && DATE_RE.test(rawEnd)) {
      startDate = rawStart <= rawEnd ? rawStart : rawEnd;
      endDate = rawStart <= rawEnd ? rawEnd : rawStart;
    } else {
      const daysParam = (searchParams.get("days") || "7").trim();
      const numDays = daysParam === "today" ? 1 : Math.max(1, Math.min(90, Number(daysParam) || 7));
      startDate = toKstDateString(new Date(Date.now() - (numDays - 1) * 24 * 60 * 60 * 1000));
    }

    const sinceIso = new Date(`${startDate}T00:00:00+09:00`).toISOString();
    const untilIso = new Date(`${endDate}T23:59:59.999+09:00`).toISOString();
    const category = (searchParams.get("category") || "all").trim();
    const severity = (searchParams.get("severity") || "all").trim();
    const queryText = (searchParams.get("q") || "").trim().toLowerCase();

    const runQuery = (client) => {
      let q = client
        .from("service_logs")
        .select(
          "id, created_at, category, severity, event, session_id, user_id, user_name, user_email, ip_address, device_type, path, prev_path, dwell_ms, user_agent, meta",
        )
        .gte("created_at", sinceIso)
        .lte("created_at", untilIso)
        .order("created_at", { ascending: false })
        .limit(20000);
      if (category !== "all") q = q.eq("category", category);
      if (severity !== "all") q = q.eq("severity", severity);
      return q;
    };

    let { data, error } = await runQuery(db);
    if (error && adminDb) {
      const fb = await runQuery(sessionSupabase);
      if (!fb.error) {
        data = fb.data;
        error = null;
      }
    }
    if (error) throw error;

    const rows = (data || []).filter((row) => {
      if (!queryText) return true;
      return (
        String(row.user_name || "").toLowerCase().includes(queryText) ||
        String(row.user_email || "").toLowerCase().includes(queryText) ||
        String(row.user_id || "").toLowerCase().includes(queryText) ||
        String(row.ip_address || "").toLowerCase().includes(queryText) ||
        String(row.path || "").toLowerCase().includes(queryText) ||
        labelForPath(row.path).toLowerCase().includes(queryText) ||
        String(row.event || "").toLowerCase().includes(queryText)
      );
    });

    const tag = startDate === endDate ? startDate : `${startDate}_to_${endDate}`;
    if (format === "jsonl.gz") {
      const gzipBuf = rowsToJsonlGzip(rows);
      return new NextResponse(gzipBuf, {
        status: 200,
        headers: {
          "Content-Type": "application/gzip",
          "Content-Disposition": `attachment; filename="unseinsight-logs-${tag}.jsonl.gz"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const csvText = rowsToCsv(rows);
    return new NextResponse(csvText, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="unseinsight-logs-${tag}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: extractErrorMessage(error, "로그 파일 다운로드에 실패했습니다."),
      },
      { status: 500 },
    );
  }
}
