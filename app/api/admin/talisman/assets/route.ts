import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set(["background", "hanja", "seal"]);
const ALLOWED_ELEMENTS = new Set(["목", "화", "토", "금", "수", "공통"]);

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

  return { supabase, user, error: null };
}

export async function GET(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "";

    let query = supabase
      .from("talisman_assets")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (type && ALLOWED_TYPES.has(type)) {
      query = query.eq("asset_type", type);
    }

    const { data, error: dbErr } = await query;
    if (dbErr) throw new Error(dbErr.message);

    return Response.json(
      { success: true, assets: data || [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "소재 목록 조회 실패" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const asset_type = String(body?.asset_type || "").trim();
    const label = String(body?.label || "").trim().slice(0, 80);
    const image_url = String(body?.image_url || "").trim().slice(0, 1000);
    const rawElement = String(body?.element || "공통").trim();
    const element = ALLOWED_ELEMENTS.has(rawElement) ? rawElement : "공통";
    const hanja_char = String(body?.hanja_char || "").trim().slice(0, 4);
    const meaning = String(body?.meaning || "").trim().slice(0, 140);
    const sort_order = Math.max(0, Math.min(9999, Math.round(Number(body?.sort_order) || 10)));

    if (!ALLOWED_TYPES.has(asset_type)) {
      return Response.json({ success: false, error: "소재 구분이 올바르지 않습니다." }, { status: 400 });
    }
    if (!image_url) {
      return Response.json({ success: false, error: "이미지 주소가 필요합니다." }, { status: 400 });
    }

    const { data, error: insErr } = await supabase
      .from("talisman_assets")
      .insert({
        asset_type,
        label: label || (asset_type === "seal" ? "인장" : asset_type === "hanja" ? hanja_char || "한자" : "부적 배경"),
        image_url,
        element,
        hanja_char,
        meaning,
        sort_order,
        is_active: true,
      })
      .select("*")
      .single();

    if (insErr) throw new Error(insErr.message);
    return Response.json({ success: true, asset: data });
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "소재 등록 실패" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return Response.json({ success: false, error: "삭제할 소재 ID가 필요합니다." }, { status: 400 });
    }

    const { error: delErr } = await supabase
      .from("talisman_assets")
      .delete()
      .eq("id", id);

    if (delErr) throw new Error(delErr.message);
    return Response.json({ success: true });
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "소재 삭제 실패" },
      { status: 500 },
    );
  }
}