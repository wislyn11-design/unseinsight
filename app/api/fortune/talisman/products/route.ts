import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const page = searchParams.get("page") || "";

    let query = supabase
      .from("talisman_products")
      .select(
        "id, code, name, modal_headline, subtitle, description, badge_text, image_mode, template_theme, default_hanja, auto_hanja, image_url, background_url, hanja_image_url, use_random_bg, seal_enabled, seal_url, seal_x, seal_y, seal_size, regular_price, sale_price, duration_days, is_living_talisman, ai_theme_prompt, display_pages, sort_order",
      )
      .eq("status", "active")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (page) {
      query = query.contains("display_pages", [page]);
    }

    const { data, error } = await query;
    if (error) return Response.json({ success: true, products: [] });
    return Response.json({ success: true, products: data || [] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ success: true, products: [] });
  }
}