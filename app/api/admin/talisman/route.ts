import { createClient } from "@/app/lib/supabase/server";
import { generate30DayTalismanPrescriptions } from "@/app/lib/talisman/generate-prescriptions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, error: Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 }) };

  const { data: adminRow } = await supabase
    .from("consult_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRow) {
    return { supabase, error: Response.json({ success: false, error: "관리자 권한이 없습니다." }, { status: 403 }) };
  }
  return { supabase, user, error: null };
}

export async function GET(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const talismanId = searchParams.get("talismanId");

    // 특정 부적의 30일 처방 전체 조회 (검수 모달용)
    if (talismanId) {
      const { data: prescriptions, error: pErr } = await supabase
        .from("living_talisman_prescriptions")
        .select("*")
        .eq("talisman_id", talismanId)
        .order("day_number", { ascending: true });

      if (pErr) throw new Error(pErr.message);
      return Response.json({ success: true, prescriptions: prescriptions || [] });
    }

    // 전체 살아있는 부적 발급 목록 및 KPI 요약
    const { data: talismans, error: listError } = await supabase
      .from("living_talismans")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (listError) throw new Error(listError.message);

    const rows = talismans || [];
    const stats = {
      total: rows.length,
      active: rows.filter((r) => r.status === "active").length,
      aiCompleted: rows.filter((r) => r.ai_status === "completed").length,
      needsRegen: rows.filter((r) => r.ai_status !== "completed").length,
      alarmEnabled: rows.filter((r) => r.status === "active" && r.alarm_enabled).length,
    };

    return Response.json(
      { success: true, stats, talismans: rows },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("GET /api/admin/talisman 오류:", err);
    return Response.json(
      { success: false, error: "부적 관리 데이터를 불러오지 못했습니다." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const body = await request.json().catch(() => null);
    const action = String(body?.action || "");

    // 1. 부적 상태 변경 (active | paused | expired | refunded)
    if (action === "update_status") {
      const talismanId = String(body?.talismanId || "");
      const status = String(body?.status || "");
      if (!talismanId || !["active", "paused", "expired", "refunded"].includes(status)) {
        return Response.json({ success: false, error: "잘못된 상태 요청입니다." }, { status: 400 });
      }
      const { error: upErr } = await supabase
        .from("living_talismans")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", talismanId);

      if (upErr) throw new Error(upErr.message);
      return Response.json({ success: true });
    }

    // 2. 특정 일차 처방 문구·실천 한마디 관리자 직접 수정
    if (action === "update_prescription") {
      const prescriptionId = String(body?.prescriptionId || "");
      const quote = String(body?.quote || "").trim();
      const actionTip = String(body?.actionTip || "").trim();
      if (!prescriptionId || !quote) {
        return Response.json({ success: false, error: "문구를 입력해 주세요." }, { status: 400 });
      }
      const { error: upErr } = await supabase
        .from("living_talisman_prescriptions")
        .update({ quote, action_tip: actionTip })
        .eq("id", prescriptionId);

      if (upErr) throw new Error(upErr.message);
      return Response.json({ success: true });
    }

    // 3. AI 30일 처방 재생성 (장애 복구 또는 문구 쇄신)
    if (action === "regenerate_ai") {
      const talismanId = String(body?.talismanId || "");
      const { data: talisman, error: tErr } = await supabase
        .from("living_talismans")
        .select("*")
        .eq("id", talismanId)
        .single();

      if (tErr || !talisman) {
        return Response.json({ success: false, error: "부적을 찾을 수 없습니다." }, { status: 404 });
      }

      // 다른 부적에서 사용했던 과거 문구 조회 (현재 재생성 대상 부적은 제외)
      const { data: pastRows } = await supabase
        .from("living_talisman_prescriptions")
        .select("quote, metaphor_tag")
        .eq("user_id", talisman.user_id)
        .neq("talisman_id", talisman.id)
        .limit(300);

      const generated = await generate30DayTalismanPrescriptions({
        recipientName: talisman.recipient_name,
        monthId: talisman.month_id,
        hanja: talisman.hanja,
        cautionTitle: talisman.caution_title,
        cautionDetail: talisman.caution_detail,
        sajuSummary: talisman.saju_summary,
        startDate: talisman.start_date,
        previousQuotes: (pastRows || []).map((r) => String(r.quote || "")).filter(Boolean),
        previousMetaphors: (pastRows || []).map((r) => String(r.metaphor_tag || "")).filter(Boolean),
      });

      await supabase
        .from("living_talisman_prescriptions")
        .delete()
        .eq("talisman_id", talisman.id);

      const { error: insErr } = await supabase
        .from("living_talisman_prescriptions")
        .insert(
          generated.items.map((item) => ({
            talisman_id: talisman.id,
            user_id: talisman.user_id,
            day_number: item.dayNumber,
            target_date: item.targetDate,
            iljin: item.iljin,
            quote: item.quote,
            action_tip: item.actionTip,
            metaphor_tag: item.metaphorTag,
          })),
        );

      if (insErr) throw new Error(insErr.message);

      await supabase
        .from("living_talismans")
        .update({
          ai_status: generated.aiStatus,
          ai_model: generated.aiModel,
          ai_error: generated.aiError || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", talisman.id);

      return Response.json({ success: true, aiStatus: generated.aiStatus });
    }

    return Response.json({ success: false, error: "알 수 없는 요청입니다." }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/admin/talisman 오류:", err);
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "처리 중 오류가 발생했습니다." },
      { status: 500 },
    );
  }
}