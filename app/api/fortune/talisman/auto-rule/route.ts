import { randomInt } from "node:crypto";
import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

const BUILTIN_BGS = ["bg-talisman1", "bg-talisman2", "bg-talisman3", "bg-talisman4", "bg-talisman5"];

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const service = String(searchParams.get("service") || "").trim();
    const element = String(searchParams.get("element") || "").trim();

    if (!service) {
      return Response.json({ success: true, rule: null });
    }

    const { data: rule, error } = await supabase
      .from("talisman_auto_rules")
      .select("*")
      .eq("service_key", service)
      .eq("is_active", true)
      .maybeSingle();

    if (error || !rule) {
      return Response.json({ success: true, rule: null });
    }

    // 연결된 소재 ID들을 한 번에 조회
    const assetIds = Array.from(
      new Set([
        ...(Array.isArray(rule.bg_asset_ids) ? rule.bg_asset_ids : []),
        ...(rule.fixed_hanja_asset_id ? [rule.fixed_hanja_asset_id] : []),
        ...(rule.seal_asset_id ? [rule.seal_asset_id] : []),
      ]),
    );

    const assetMap = new Map<string, { image_url: string; hanja_char: string; element: string }>();
    if (assetIds.length > 0) {
      const { data: assets } = await supabase
        .from("talisman_assets")
        .select("id, image_url, hanja_char, element")
        .in("id", assetIds);
      for (const a of assets || []) {
        assetMap.set(a.id, a);
      }
    }

    // 1. 배경 결정 (고정 또는 선택 풀 + 기본 시안 중 랜덤)
    const customBgUrls = (rule.bg_asset_ids || [])
      .map((id: string) => assetMap.get(id)?.image_url)
      .filter((u: string | undefined): u is string => Boolean(u));

    let chosenBgUrl = "";
    let chosenTemplate = "bg-talisman1";

    if (rule.bg_mode === "fixed") {
      if (customBgUrls.length > 0) {
        chosenBgUrl = customBgUrls[0];
      } else {
        chosenTemplate = "bg-talisman1";
      }
    } else {
      const pool: Array<{ type: "url" | "builtin"; value: string }> = [
        ...customBgUrls.map((value: string) => ({ type: "url" as const, value })),
        ...(rule.use_builtin_bg || customBgUrls.length === 0
          ? BUILTIN_BGS.map((value) => ({ type: "builtin" as const, value }))
          : []),
      ];
      const pick = pool[randomInt(pool.length)];
      if (pick.type === "url") chosenBgUrl = pick.value;
      else chosenTemplate = pick.value;
    }

    // 2. 한자 결정 (고정 한자 이미지 vs 사주 오행 맞춤 보관함 한자)
    let chosenHanjaUrl = "";
    let chosenHanjaChar = "";
    if (rule.hanja_mode === "fixed" && rule.fixed_hanja_asset_id) {
      const fixed = assetMap.get(rule.fixed_hanja_asset_id);
      if (fixed) {
        chosenHanjaUrl = fixed.image_url;
        chosenHanjaChar = fixed.hanja_char || "";
      }
    } else if (rule.hanja_mode === "saju_auto" && element) {
      const { data: elementHanjas } = await supabase
        .from("talisman_assets")
        .select("image_url, hanja_char")
        .eq("asset_type", "hanja")
        .eq("element", element)
        .eq("is_active", true);
      if (elementHanjas && elementHanjas.length > 0) {
        const picked = elementHanjas[randomInt(elementHanjas.length)];
        chosenHanjaUrl = picked.image_url;
        chosenHanjaChar = picked.hanja_char || "";
      }
    }

    // 3. 인장 결정
    const sealAsset = rule.seal_enabled && rule.seal_asset_id ? assetMap.get(rule.seal_asset_id) : null;

    return Response.json(
      {
        success: true,
        rule: {
          service_key: rule.service_key,
          name: `${rule.service_label} 맞춤 살아있는 부적`,
          modal_headline: rule.modal_headline,
          subtitle: rule.subtitle,
          description: rule.description,
          background_url: chosenBgUrl,
          template_theme: chosenTemplate,
          use_random_bg: false,
          auto_hanja: rule.hanja_mode === "saju_auto",
          default_hanja: chosenHanjaChar || "榮",
          hanja_image_url: chosenHanjaUrl,
          seal_enabled: Boolean(rule.seal_enabled && sealAsset?.image_url),
          seal_url: sealAsset?.image_url || "",
          seal_x: rule.seal_x,
          seal_y: rule.seal_y,
          seal_size: rule.seal_size,
          regular_price: rule.regular_price,
          sale_price: rule.sale_price,
          duration_days: rule.duration_days,
          is_living_talisman: true,
          ai_theme_prompt: rule.ai_theme_prompt,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ success: true, rule: null });
  }
}