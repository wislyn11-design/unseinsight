import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const shareCode = String(code || "").trim();
    if (!shareCode) {
      return Response.json({ success: false, error: "부적 코드가 필요합니다." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_personal_offer_by_code", {
      p_code: shareCode,
    });

    if (error) throw new Error(error.message);
    const offer = Array.isArray(data) && data.length > 0 ? data[0] : null;
    if (!offer) {
      return Response.json({ success: false, error: "해당 맞춤 부적을 찾을 수 없습니다." }, { status: 404 });
    }

    return Response.json(
      { success: true, offer },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "부적 조회 실패" },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const shareCode = String(code || "").trim();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const orderId = String(body?.orderId || "").trim() || null;
    const livingTalismanId = String(body?.livingTalismanId || "").trim() || null;

    const { data, error } = await supabase.rpc("complete_personal_offer", {
      p_code: shareCode,
      p_order_id: orderId,
      p_living_talisman_id: livingTalismanId,
    });

    if (error) throw new Error(error.message);

    return Response.json({ success: true, offer: data });
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "부적 수령 완료 처리 실패" },
      { status: 400 },
    );
  }
}