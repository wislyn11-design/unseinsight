import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });
    }

    const email = (user.email || "").trim().toLowerCase();
    let query = supabase
      .from("personal_talisman_offers")
      .select(
        "id, share_code, recipient_name, title, subtitle, dosa_message, price, duration_days, is_living_talisman, status, living_talisman_id, created_at, paid_at",
      )
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(30);

    if (email) {
      query = query.or(`recipient_user_id.eq.${user.id},recipient_email.ilike.${email}`);
    } else {
      query = query.eq("recipient_user_id", user.id);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    return Response.json(
      { success: true, offers: data || [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "맞춤 부적 목록 조회 실패" },
      { status: 500 },
    );
  }
}