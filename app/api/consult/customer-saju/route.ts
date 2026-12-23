import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const roomId = url.searchParams.get("roomId")?.trim();
    if (!roomId) {
      return NextResponse.json(
        { success: false, error: "roomId가 필요합니다." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "로그인이 필요합니다." },
        { status: 401 },
      );
    }

    const { data, error } = await supabase.rpc("consult_customer_saju", {
      p_room: roomId,
    });

    if (error) {
      const status = error.message?.includes("권한") ? 403 : 400;
      return NextResponse.json(
        { success: false, error: error.message || "만세력을 불러오지 못했습니다." },
        { status },
      );
    }

    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "만세력 조회 중 오류가 발생했습니다.",
      },
      { status: 500 },
    );
  }
}
