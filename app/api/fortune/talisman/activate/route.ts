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

    // 1. living_talismans 마스터 저장
    const { data: talisman, error: insertError } = await supabase
      .from("living_talismans")
      .insert({
        user_id: user.id,
        order_id: orderId,
        saju_chart_id: sajuChartId,
        recipient_name: recipientName,
        month_id: monthId,
        hanja,
        theme,
        caution_title: cautionTitle,
        caution_detail: cautionDetail,
        saju_summary: sajuSummary,
        start_date: startDate,
        end_date: endDate,
        status: "active",
        ai_status: generated.aiStatus,
        ai_model: generated.aiModel,
        ai_error: generated.aiError || null,
      })
      .select("id")
      .single();

    if (insertError || !talisman?.id) {
      throw new Error(insertError?.message || "살아있는 부적 생성에 실패했습니다.");
    }

    // 2. 30일 처방 문구 일괄 저장
    const prescriptionRows = generated.items.map((item) => ({
      talisman_id: talisman.id,
      user_id: user.id,
      day_number: item.dayNumber,
      target_date: item.targetDate,
      iljin: item.iljin,
      quote: item.quote,
      action_tip: item.actionTip,
      metaphor_tag: item.metaphorTag,
    }));

    const { error: presError } = await supabase
      .from("living_talisman_prescriptions")
      .insert(prescriptionRows);

    if (presError) {
      throw new Error(presError.message);
    }

    return Response.json({
      success: true,
      talismanId: talisman.id,
      url: `/fortune/talisman/${talisman.id}`,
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