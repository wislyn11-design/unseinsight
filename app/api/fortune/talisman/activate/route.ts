import { createClient } from "@/app/lib/supabase/server";
import {
  addDaysToDateString,
  generate30DayTalismanPrescriptions,
  getTodayKstString,
} from "@/app/lib/talisman/generate-prescriptions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : null;
    const sajuChartId = typeof body?.sajuChartId === "string" ? body.sajuChartId.trim() : null;
    const recipientName = String(body?.recipientName || "회원").trim().slice(0, 20) || "회원";
    const monthId = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(body?.monthId || ""))
      ? String(body.monthId)
      : getTodayKstString().slice(0, 7);
    const hanja = /^\p{Script=Han}$/u.test(String(body?.hanja || "").trim())
      ? String(body.hanja).trim()
      : "榮";
    const theme = /^bg-talisman[1-5]$/.test(String(body?.theme || ""))
      ? String(body.theme)
      : "bg-talisman1";
    const cautionTitle = String(body?.cautionTitle || "이달의 액운 방어 및 마음 수호").trim().slice(0, 80);
    const cautionDetail = String(body?.cautionDetail || "").trim().slice(0, 400);
    const sajuSummary = String(body?.sajuSummary || "").trim().slice(0, 400);

    // 0. AI 생성 비용 낭비 및 결제 우회 차단: 관리자 또는 결제 완료(paid) 주문인지 사전 검증
    const { data: adminRow } = await supabase
      .from("consult_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    const isAdmin = Boolean(adminRow);

    if (!isAdmin) {
      if (!orderId) {
        return Response.json(
          { success: false, error: "결제 완료된 주문 번호가 필요합니다." },
          { status: 400 },
        );
      }

      const { data: paidOrder } = await supabase
        .from("talisman_orders")
        .select("id, status")
        .eq("id", orderId)
        .eq("user_id", user.id)
        .eq("status", "paid")
        .maybeSingle();

      if (!paidOrder) {
        return Response.json(
          { success: false, error: "결제가 완료되지 않았거나 유효하지 않은 주문입니다." },
          { status: 403 },
        );
      }
    }

    // 동일 orderId로 이미 발급된 부적이 있으면 중복 발급 방지 후 기존 부적 반환
    if (orderId) {
      const { data: existing } = await supabase
        .from("living_talismans")
        .select("id")
        .eq("user_id", user.id)
        .eq("order_id", orderId)
        .maybeSingle();

      if (existing?.id) {
        return Response.json({
          success: true,
          talismanId: existing.id,
          url: `/fortune/talisman/${existing.id}`,
          reused: true,
        });
      }
    }

    // 최근 12개월간 이 고객이 받았던 기존 부적 글귀·비유 조회 (1년 중복 방지)
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const { data: pastRows } = await supabase
      .from("living_talisman_prescriptions")
      .select("quote, metaphor_tag")
      .eq("user_id", user.id)
      .gte("created_at", oneYearAgo.toISOString())
      .order("created_at", { ascending: false })
      .limit(365);

    const previousQuotes = (pastRows || []).map((r) => String(r.quote || "")).filter(Boolean);
    const previousMetaphors = (pastRows || [])
      .map((r) => String(r.metaphor_tag || ""))
      .filter(Boolean);

    const startDate = getTodayKstString();
    const endDate = addDaysToDateString(startDate, 29);

    // 제미나이 AI로 30일 절충형 맞춤 처방 생성
    const generated = await generate30DayTalismanPrescriptions({
      recipientName,
      monthId,
      hanja,
      cautionTitle,
      cautionDetail,
      sajuSummary,
      startDate,
      previousQuotes,
      previousMetaphors,
    });

    // 결제 검증 + 마스터·30일 처방 일괄 저장 (SECURITY DEFINER RPC)
    const prescriptionRows = generated.items.map((item) => ({
      day_number: item.dayNumber,
      target_date: item.targetDate,
      iljin: item.iljin,
      quote: item.quote,
      action_tip: item.actionTip,
      metaphor_tag: item.metaphorTag,
    }));

    const { data: talismanId, error: rpcError } = await supabase.rpc("activate_living_talisman", {
      p_order_id: orderId,
      p_saju_chart_id: sajuChartId,
      p_recipient_name: recipientName,
      p_month_id: monthId,
      p_hanja: hanja,
      p_theme: theme,
      p_caution_title: cautionTitle,
      p_caution_detail: cautionDetail,
      p_saju_summary: sajuSummary,
      p_start_date: startDate,
      p_end_date: endDate,
      p_ai_status: generated.aiStatus,
      p_ai_model: generated.aiModel || null,
      p_ai_error: generated.aiError || null,
      p_prescriptions: prescriptionRows,
    });

    if (rpcError || !talismanId) {
      throw new Error(rpcError?.message || "살아있는 부적 생성에 실패했습니다.");
    }

    return Response.json({
      success: true,
      talismanId,
      url: `/fortune/talisman/${talismanId}`,
      aiStatus: generated.aiStatus,
    });
  } catch (error) {
    console.error("POST /api/talisman/activate 오류:", error);
    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "살아있는 부적 발급에 실패했습니다.",
      },
      { status: 500 },
    );
  }
}
