import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/app/lib/logging/supabase-admin";
import { archiveExpiredLogs } from "@/app/lib/logging/archive-logs";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization") || "";

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { success: false, error: "인증되지 않은 Cron 요청입니다." },
      { status: 401 },
    );
  }

  const adminDb = createServiceRoleClient();
  if (!adminDb) {
    return NextResponse.json(
      {
        success: false,
        error: "Vercel 환경변수에 SUPABASE_SERVICE_ROLE_KEY가 설정되어 있지 않습니다.",
      },
      { status: 503 },
    );
  }

  try {
    const url = new URL(request.url);
    const retentionDays = Number(url.searchParams.get("retentionDays") || 90);
    const result = await archiveExpiredLogs(adminDb, {
      retentionDays,
      archivedBy: "cron",
    });

    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        event: "cron.archive_logs.completed",
        ...result,
      }),
    );

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        event: "cron.archive_logs.failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "자동 로그 압축 보관 중 오류가 발생했습니다.",
      },
      { status: 500 },
    );
  }
}
