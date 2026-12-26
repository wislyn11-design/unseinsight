import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import { extractErrorMessage, verifyAdminSession } from "@/app/lib/logging/supabase-admin";
import { lookupIpInfo } from "@/app/lib/logging/ip-intel";

export const runtime = "nodejs";
export const maxDuration = 15;

export async function GET(request) {
  try {
    const sessionSupabase = await createClient();
    const auth = await verifyAdminSession(sessionSupabase);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const ip = (searchParams.get("ip") || "").trim();
    if (!ip || ip.length > 64) {
      return NextResponse.json(
        { success: false, error: "조회할 IP 주소가 올바르지 않습니다." },
        { status: 400 },
      );
    }

    const info = await lookupIpInfo(ip);
    return NextResponse.json(
      { success: true, info },
      { headers: { "Cache-Control": "private, max-age=300" } },
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: extractErrorMessage(error, "IP 출처 조회에 실패했습니다.") },
      { status: 500 },
    );
  }
}
