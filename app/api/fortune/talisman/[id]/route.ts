import { createClient } from "@/app/lib/supabase/server";
import { getTodayKstString } from "@/app/lib/talisman/generate-prescriptions";

export const dynamic = "force-dynamic";

function daysBetween(startDate: string, currentDate: string): number {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [cy, cm, cd] = currentDate.split("-").map(Number);
  const startUtc = Date.UTC(sy, (sm || 1) - 1, sd || 1);
  const currUtc = Date.UTC(cy, (cm || 1) - 1, cd || 1);
  return Math.floor((currUtc - startUtc) / 86_400_000);
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    const { data: talisman, error } = await supabase
      .from("living_talismans")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error || !talisman) {
      return Response.json({ success: false, error: "해당 부적을 찾을 수 없습니다." }, { status: 404 });
    }

    if (talisman.status === "refunded") {
      return Response.json(
        { success: false, error: "환불 또는 취소 처리된 부적입니다." },
        { status: 403 },
      );
    }

    const todayKst = getTodayKstString();
    const elapsed = daysBetween(talisman.start_date, todayKst);
    const currentDayNumber = Math.max(1, Math.min(30, elapsed + 1));
    const isExpired = elapsed >= 30 || talisman.status === "expired";

    // 오늘 날짜까지 열린 1일차 ~ currentDayNumber 처방만 고객에게 전달 (미래 날짜 비공개)
    const { data: prescriptions, error: presError } = await supabase
      .from("living_talisman_prescriptions")
      .select("id, day_number, target_date, iljin, quote, action_tip")
      .eq("talisman_id", talisman.id)
      .lte("day_number", currentDayNumber)
      .order("day_number", { ascending: true });

    if (presError) {
      throw new Error(presError.message);
    }

    return Response.json(
      {
        success: true,
        todayKst,
        currentDayNumber,
        isExpired,
        talisman: {
          id: talisman.id,
          recipientName: talisman.recipient_name,
          monthId: talisman.month_id,
          hanja: talisman.hanja,
          theme: talisman.theme,
          cautionTitle: talisman.caution_title,
          startDate: talisman.start_date,
          endDate: talisman.end_date,
          alarmTime: talisman.alarm_time,
          alarmEnabled: talisman.alarm_enabled,
          status: talisman.status,
        },
        prescriptions: prescriptions || [],
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("GET /api/talisman/[id] 오류:", error);
    return Response.json(
      { success: false, error: "부적 정보를 불러오지 못했습니다." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (typeof body?.alarmTime === "string" && /^\d{2}:\d{2}$/.test(body.alarmTime)) {
      updates.alarm_time = body.alarmTime;
    }
    if (typeof body?.alarmEnabled === "boolean") {
      updates.alarm_enabled = body.alarmEnabled;
    }

    const { error } = await supabase
      .from("living_talismans")
      .update(updates)
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      throw new Error(error.message);
    }

    return Response.json({ success: true });
  } catch (error) {
    console.error("PATCH /api/talisman/[id] 오류:", error);
    return Response.json(
      { success: false, error: "알림 설정을 저장하지 못했습니다." },
      { status: 500 },
    );
  }
}