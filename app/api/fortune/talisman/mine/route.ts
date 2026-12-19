import { createClient } from "@/app/lib/supabase/server";
import { getTodayKstString } from "@/app/lib/talisman/generate-prescriptions";

export const dynamic = "force-dynamic";

function daysBetween(startDate: string, currentDate: string): number {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [cy, cm, cd] = currentDate.split("-").map(Number);
  return Math.floor(
    (Date.UTC(cy, (cm || 1) - 1, cd || 1) - Date.UTC(sy, (sm || 1) - 1, sd || 1)) /
      86_400_000,
  );
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    const { data: talismans, error } = await supabase
      .from("living_talismans")
      .select(
        "id, recipient_name, month_id, hanja, theme, caution_title, start_date, end_date, alarm_time, alarm_enabled, status, created_at",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      // 테이블 생성 전이라도 마이페이지 전체가 멈추지 않도록 빈 목록 반환
      return Response.json({ success: true, items: [] });
    }

    const list = talismans || [];
    if (list.length === 0) {
      return Response.json({ success: true, items: [] });
    }

    const todayKst = getTodayKstString();
    const ids = list.map((t) => t.id);

    const { data: presRows } = await supabase
      .from("living_talisman_prescriptions")
      .select("talisman_id, day_number, target_date, iljin, quote, action_tip")
      .in("talisman_id", ids);

    const byTalisman = new Map<string, any[]>();
    for (const row of presRows || []) {
      const arr = byTalisman.get(row.talisman_id) || [];
      arr.push(row);
      byTalisman.set(row.talisman_id, arr);
    }

    const items = list.map((t) => {
      const elapsed = daysBetween(t.start_date, todayKst);
      const currentDayNumber = Math.max(1, Math.min(30, elapsed + 1));
      const isExpired = elapsed >= 30 || t.status === "expired" || t.status === "refunded";
      const rows = byTalisman.get(t.id) || [];
      const todayPrescription =
        rows.find((r) => r.day_number === currentDayNumber) ||
        rows[rows.length - 1] ||
        null;

      return {
        id: t.id,
        recipientName: t.recipient_name,
        monthId: t.month_id,
        hanja: t.hanja,
        theme: t.theme,
        cautionTitle: t.caution_title,
        startDate: t.start_date,
        endDate: t.end_date,
        alarmTime: t.alarm_time,
        alarmEnabled: t.alarm_enabled,
        status: t.status,
        currentDayNumber,
        isExpired,
        todayPrescription,
      };
    });

    return Response.json(
      { success: true, todayKst, items },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("GET /api/fortune/talisman/mine 오류:", err);
    return Response.json({ success: true, items: [] });
  }
}