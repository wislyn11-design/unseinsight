import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_PAGES = new Set([
  "tojeong", "today", "saju", "wealth", "children", "compatibility", "face", "shop", "mypage",
]);

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { supabase, error: Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 }) };
  }
  const { data: adminRow } = await supabase
    .from("consult_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!adminRow) {
    return { supabase, error: Response.json({ success: false, error: "관리자 권한이 필요합니다." }, { status: 403 }) };
  }
  return { supabase, user, error: null };
}

function sanitizeProductBody(body: Record<string, unknown>) {
  const name = String(body?.name || "").trim();
  const rawCode = String(body?.code || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  const code = rawCode || `talisman_${Date.now()}`;
  const modal_headline = String(body?.modal_headline || "").trim().slice(0, 200);
  const subtitle = String(body?.subtitle || "").trim().slice(0, 140);
  const description = String(body?.description || "").trim().slice(0, 1200);
  const badge_text = String(body?.badge_text || "").trim().slice(0, 24);

  const background_url = String(body?.background_url || body?.image_url || "").trim().slice(0, 1000);
  const hanja_image_url = String(body?.hanja_image_url || "").trim().slice(0, 1000);
  const use_random_bg = Boolean(body?.use_random_bg);

  const seal_enabled = Boolean(body?.seal_enabled);
  const seal_url = String(body?.seal_url || "").trim().slice(0, 1000);
  const seal_x = Math.max(5, Math.min(95, Math.round(Number(body?.seal_x) || 50)));
  const seal_y = Math.max(5, Math.min(95, Math.round(Number(body?.seal_y) || 84)));
  const seal_size = Math.max(50, Math.min(320, Math.round(Number(body?.seal_size) || 110)));

  const image_mode = background_url && !use_random_bg ? "upload" : "template";
  const template_theme = /^bg-talisman[1-5]$/.test(String(body?.template_theme || ""))
    ? String(body.template_theme)
    : "bg-talisman1";
  const rawHanja = String(body?.default_hanja || "").trim();
  const default_hanja = /^\p{Script=Han}$/u.test(rawHanja) ? rawHanja : "榮";
  const auto_hanja = Boolean(body?.auto_hanja);

  const regular_price = Math.max(0, Math.round(Number(body?.regular_price) || 0));
  const sale_price = Math.max(0, Math.round(Number(body?.sale_price) || 0));
  const duration_days = Math.max(1, Math.min(3650, Math.round(Number(body?.duration_days) || 30)));
  const is_living_talisman = Boolean(body?.is_living_talisman);
  const ai_theme_prompt = String(body?.ai_theme_prompt || "").trim().slice(0, 500);

  const display_pages = Array.isArray(body?.display_pages)
    ? Array.from(new Set(body.display_pages.map((p) => String(p).trim()).filter((p) => ALLOWED_PAGES.has(p))))
    : ["shop"];

  const status = ["active", "soldout", "hidden"].includes(String(body?.status))
    ? String(body.status)
    : "active";
  const sort_order = Math.max(0, Math.min(9999, Math.round(Number(body?.sort_order) || 10)));

  return {
    code, name, modal_headline, subtitle, description, badge_text,
    image_mode, template_theme, default_hanja, auto_hanja,
    image_url: background_url, background_url, hanja_image_url, use_random_bg,
    seal_enabled, seal_url, seal_x, seal_y, seal_size,
    regular_price, sale_price, duration_days, is_living_talisman,
    ai_theme_prompt, display_pages, status, sort_order,
  };
}

export async function GET(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;
    const { searchParams } = new URL(request.url);
    const pageFilter = searchParams.get("page");
    let query = supabase
      .from("talisman_products")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    if (pageFilter && ALLOWED_PAGES.has(pageFilter)) {
      query = query.contains("display_pages", [pageFilter]);
    }
    const { data, error: dbErr } = await query;
    if (dbErr) throw new Error(dbErr.message);
    return Response.json({ success: true, products: data || [] }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return Response.json({ success: false, error: err instanceof Error ? err.message : "상품 목록 조회 실패" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ success: false, error: "요청 데이터가 올바르지 않습니다." }, { status: 400 });
    const payload = sanitizeProductBody(body);
    if (!payload.name) return Response.json({ success: false, error: "부적 상품명을 입력해 주세요." }, { status: 400 });
    const { data, error: insErr } = await supabase.from("talisman_products").insert(payload).select("*").single();
    if (insErr) {
      if (insErr.code === "23505") {
        return Response.json({ success: false, error: "이미 사용 중인 상품 코드입니다." }, { status: 409 });
      }
      throw new Error(insErr.message);
    }
    return Response.json({ success: true, product: data });
  } catch (err) {
    return Response.json({ success: false, error: err instanceof Error ? err.message : "등록 실패" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const id = String(body?.id || "").trim();
    if (!id) return Response.json({ success: false, error: "수정할 상품 ID가 필요합니다." }, { status: 400 });

    if (body?.quickStatus && ["active", "soldout", "hidden"].includes(String(body.quickStatus))) {
      const { data, error: upErr } = await supabase
        .from("talisman_products")
        .update({ status: String(body.quickStatus), updated_at: new Date().toISOString() })
        .eq("id", id).select("*").single();
      if (upErr) throw new Error(upErr.message);
      return Response.json({ success: true, product: data });
    }

    const payload = sanitizeProductBody(body || {});
    if (!payload.name) return Response.json({ success: false, error: "부적 상품명을 입력해 주세요." }, { status: 400 });
    const { data, error: upErr } = await supabase
      .from("talisman_products")
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq("id", id).select("*").single();
    if (upErr) throw new Error(upErr.message);
    return Response.json({ success: true, product: data });
  } catch (err) {
    return Response.json({ success: false, error: err instanceof Error ? err.message : "수정 실패" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;
    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) return Response.json({ success: false, error: "삭제할 상품 ID가 필요합니다." }, { status: 400 });
    const { error: delErr } = await supabase.from("talisman_products").delete().eq("id", id);
    if (delErr) throw new Error(delErr.message);
    return Response.json({ success: true });
  } catch (err) {
    return Response.json({ success: false, error: err instanceof Error ? err.message : "삭제 실패" }, { status: 500 });
  }
}