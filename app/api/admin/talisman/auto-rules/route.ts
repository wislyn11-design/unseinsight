import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_SERVICES: Record<string, string> = {
  tojeong: "토정비결",
  wealth: "재물운",
  children: "자녀운",
  saju: "사주총평",
  compatibility: "궁합",
  today: "오늘의 나침반",
  face: "관상",
};

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      supabase,
      error: Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 }),
    };
  }

  const { data: adminRow } = await supabase
    .from("consult_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRow) {
    return {
      supabase,
      error: Response.json({ success: false, error: "관리자 권한이 필요합니다." }, { status: 403 }),
    };
  }

  return { supabase, error: null };
}

export async function GET() {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { data, error: dbErr } = await supabase
      .from("talisman_auto_rules")
      .select("*")
      .order("service_key", { ascending: true });

    if (dbErr) throw new Error(dbErr.message);

    return Response.json(
      { success: true, rules: data || [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "자동 부적 규칙 조회 실패" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const service_key = String(body?.service_key || "").trim();
    const service_label = ALLOWED_SERVICES[service_key];

    if (!service_label) {
      return Response.json({ success: false, error: "지원하지 않는 운세 서비스입니다." }, { status: 400 });
    }

    const bg_mode = body?.bg_mode === "fixed" ? "fixed" : "random";
    const bg_asset_ids = Array.isArray(body?.bg_asset_ids)
      ? body.bg_asset_ids.map((id) => String(id).trim()).filter(Boolean)
      : [];
    const use_builtin_bg = Boolean(body?.use_builtin_bg);
    const hanja_mode = body?.hanja_mode === "fixed" ? "fixed" : "saju_auto";
    const fixed_hanja_asset_id = String(body?.fixed_hanja_asset_id || "").trim() || null;

    const seal_enabled = Boolean(body?.seal_enabled);
    const seal_asset_id = String(body?.seal_asset_id || "").trim() || null;
    const seal_x = Math.max(5, Math.min(95, Math.round(Number(body?.seal_x) || 50)));
    const seal_y = Math.max(5, Math.min(95, Math.round(Number(body?.seal_y) || 84)));
    const seal_size = Math.max(50, Math.min(320, Math.round(Number(body?.seal_size) || 110)));

    const regular_price = Math.max(0, Math.round(Number(body?.regular_price) || 0));
    const sale_price = Math.max(0, Math.round(Number(body?.sale_price) || 0));
    const duration_days = Math.max(1, Math.min(3650, Math.round(Number(body?.duration_days) || 30)));
    const modal_headline = String(body?.modal_headline || "").trim().slice(0, 200);
    const subtitle = String(body?.subtitle || "").trim().slice(0, 140);
    const description = String(body?.description || "").trim().slice(0, 1200);
    const ai_theme_prompt = String(body?.ai_theme_prompt || "").trim().slice(0, 500);
    const is_active = body?.is_active !== false;

    const payload = {
      service_key,
      service_label,
      bg_mode,
      bg_asset_ids,
      use_builtin_bg,
      hanja_mode,
      fixed_hanja_asset_id,
      seal_enabled,
      seal_asset_id,
      seal_x,
      seal_y,
      seal_size,
      regular_price,
      sale_price,
      duration_days,
      modal_headline,
      subtitle,
      description,
      ai_theme_prompt,
      is_active,
      updated_at: new Date().toISOString(),
    };

    const { data, error: upsertErr } = await supabase
      .from("talisman_auto_rules")
      .upsert(payload, { onConflict: "service_key" })
      .select("*")
      .single();

    if (upsertErr) throw new Error(upsertErr.message);

    return Response.json({ success: true, rule: data });
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "자동 부적 규칙 저장 실패" },
      { status: 500 },
    );
  }
}