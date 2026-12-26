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
    const source = searchParams.get("source") || "live"; // live | archive
    const format = searchParams.get("format") === "jsonl.gz" ? "jsonl.gz" : "csv";

    // A) Storage에 자동 보관된 .jsonl.gz 파일 다운로드 (원본 또는 CSV 엑셀 변환)
    if (source === "archive") {
      const storagePath = (searchParams.get("path") || "").trim();
      if (!storagePath || !/^logs\/\d{4}\/\d{2}\/[0-9_-]+\.jsonl\.gz$/.test(storagePath)) {
        return NextResponse.json(
          { success: false, error: "올바르지 않은 로그 파일 경로입니다." },
          { status: 400 },
        );
      }

      const { data: blob, error } = await db.storage
        .from(SERVICE_LOG_BUCKET)
        .download(storagePath);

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

    // B) 최근 90일 실시간 DB 로그 다운로드 (현재 필터 반영)
    const days = Math.max(1, Math.min(90, Number(searchParams.get("days") || 30)));
    const category = (searchParams.get("category") || "all").trim();
    const severity = (searchParams.get("severity") || "all").trim();
    const queryText = (searchParams.get("q") || "").trim().toLowerCase();
    const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    let dbQuery = db
      .from("service_logs")
      .select(
        "id, created_at, category, severity, event, session_id, user_id, user_name, user_email, ip_address, device_type, path, prev_path, dwell_ms, user_agent, meta",
      )
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false })
      .limit(20000);

    if (category !== "all") dbQuery = dbQuery.eq("category", category);
    if (severity !== "all") dbQuery = dbQuery.eq("severity", severity);

    const { data, error } = await dbQuery;
    if (error) throw error;

    const rows = (data || []).filter((row) => {
      if (!queryText) return true;
      return (
        String(row.user_name || "").toLowerCase().includes(queryText) ||
        String(row.user_email || "").toLowerCase().includes(queryText) ||
        String(row.ip_address || "").toLowerCase().includes(queryText) ||
        String(row.path || "").toLowerCase().includes(queryText) ||
        labelForPath(row.path).toLowerCase().includes(queryText) ||
        String(row.event || "").toLowerCase().includes(queryText)
      );
    });

    const todayKst = toKstDateString(new Date());
    if (format === "jsonl.gz") {
      const gzipBuf = rowsToJsonlGzip(rows);
      return new NextResponse(gzipBuf, {
        status: 200,
        headers: {
          "Content-Type": "application/gzip",
          "Content-Disposition": `attachment; filename="unseinsight-logs-${todayKst}-${days}d.jsonl.gz"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const csvText = rowsToCsv(rows);
    return new NextResponse(csvText, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="unseinsight-logs-${todayKst}-${days}d.csv"`,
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
