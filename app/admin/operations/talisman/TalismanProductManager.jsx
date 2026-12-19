"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import styles from "../Operations.module.css";

export const DISPLAY_PAGE_OPTIONS = [
  { key: "shop", label: "개운 부적 쇼핑몰" },
  { key: "tojeong", label: "토정비결" },
  { key: "today", label: "오늘의 나침반" },
  { key: "saju", label: "사주총평" },
  { key: "wealth", label: "재물운" },
  { key: "children", label: "자녀운" },
  { key: "compatibility", label: "궁합" },
  { key: "face", label: "관상" },
  { key: "mypage", label: "마이페이지 추천" },
];

const PAGE_LABEL_MAP = Object.fromEntries(
  DISPLAY_PAGE_OPTIONS.map((p) => [p.key, p.label]),
);

const BUILTIN_BG_PRESETS = [
  ["bg-talisman1", "기본 시안 1"],
  ["bg-talisman2", "기본 시안 2"],
  ["bg-talisman3", "기본 시안 3"],
  ["bg-talisman4", "기본 시안 4"],
  ["bg-talisman5", "기본 시안 5"],
];

const ELEMENT_OPTIONS = ["공통", "목", "화", "토", "금", "수"];

const SEAL_POS_PRESETS = [
  { label: "하단 중앙", x: 50, y: 84 },
  { label: "우측 하단", x: 76, y: 84 },
  { label: "좌측 하단", x: 24, y: 84 },
  { label: "한자 우하단", x: 73, y: 63 },
];

const STATUS_MAP = {
  active: { label: "판매 중", cls: styles.badgeMint },
  soldout: { label: "일시 품절", cls: styles.badgeWarn },
  hidden: { label: "숨김", cls: styles.badgeMuted },
};

const SERVICE_COPY_TEMPLATES = {
  tojeong: {
    headline: "오직 {name}님만을 위해 빚은\n{days}일 살아있는 수호 부적",
    subtitle: "이달의 액운을 비켜가고 매일 아침 나만의 마음 처방이 바뀌는 맞춤 부적",
    description:
      "{name}님의 사주와 {month}월 흐름을 함께 읽어, 지금 가장 비어 있는 {element} 기운을 채우는 {hanja} 한 글자를 오직 당신을 위해 담았습니다. 발급하시면 {days}일간 매일 아침 그날의 일진에 맞춘 한 줄 처방이 부적에 새겨집니다.",
    aiPrompt: "이달의 구설·지출·성급함 액운을 다스리고 하루를 차분하게 여는 절충형 잠언",
  },
  wealth: {
    headline: "오직 {name}님의 재물 그릇을 지키는\n{days}일 재복 수호 부적",
    subtitle: "새어 나가는 지출을 막고 재물 흐름을 단단히 붙잡는 나만의 맞춤 부적",
    description:
      "{name}님의 사주 속 재물 흐름과 약한 기운을 세심하게 살펴, 들어온 복이 머물고 불어나도록 오직 당신을 위해 빚은 맞춤 부적입니다. {days}일간 매일 아침 현명한 재물 판단을 돕는 한 줄 처방이 함께합니다.",
    aiPrompt: "충동 소비와 재물 누수를 막고 단단한 재물 습관을 세우는 깊이 있는 잠언",
  },
  children: {
    headline: "우리 아이의 앞길을 환히 밝히는\n{days}일 학업 · 마음 수호 부적",
    subtitle: "집중력과 마음의 안정을 지켜주는 오직 아이만을 위한 맞춤 부적",
    description:
      "{name}의 타고난 기질과 부족한 오행을 살펴, 흔들림 없이 자기 길을 걸어가도록 응원하는 맞춤 부적입니다. {days}일간 매일 아침 자신감과 차분함을 길러주는 따뜻한 지혜의 한 줄이 새겨집니다.",
    aiPrompt: "아이의 자존감·집중력·정서 안정을 돕는 따뜻하고 이해하기 쉬운 격려 잠언",
  },
  saju: {
    headline: "{name}님의 평생 사주 균형을 맞추는\n오직 당신만의 개운 부적",
    subtitle: "타고난 사주의 빈 기운을 채워 삶의 중심을 잡아주는 나만의 부적",
    description:
      "{name}님의 사주 원국에서 가장 보완이 필요한 기운을 한 글자에 응축해 담았습니다. 한 번 저장하고 잊는 그림이 아니라, {days}일간 매일 아침 내 삶의 방향을 다잡아 주는 살아있는 맞춤 부적입니다.",
    aiPrompt: "타고난 사주의 약한 기운을 보완하고 삶의 중심을 지켜주는 철학적이고 쉬운 잠언",
  },
  compatibility: {
    headline: "두 사람의 인연을 부드럽게 잇는\n{days}일 화합 · 인연 부적",
    subtitle: "오해는 덜고 온기는 깊어지게 돕는 두 사람만의 맞춤 부적",
    description:
      "서로 다른 두 기운이 부딪히지 않고 조화롭게 어우러지도록 빚은 맞춤 부적입니다. {days}일간 매일 아침 관계를 따뜻하게 지키는 대화와 배려의 한 줄 처방이 부적에 새겨집니다.",
    aiPrompt: "관계 속 오해를 줄이고 서로의 온기를 지키는 부드럽고 지혜로운 잠언",
  },
  today: {
    headline: "흔들리는 하루의 중심을 잡아주는\n오직 {name}님만의 매일 나침반 부적",
    subtitle: "매일 바뀌는 일진에 맞춰 하루를 단단히 여는 나만의 수호 부적",
    description:
      "{name}님의 매일 운세 흐름에 맞춰 마음을 다스리고 좋은 기운을 끌어당기는 맞춤 부적입니다. {days}일간 매일 아침 나만을 위한 한 줄 나침반이 스마트폰 부적에 담깁니다.",
    aiPrompt: "매일의 일진 변화에 맞춰 하루의 중심을 잡아주는 맑고 담백한 잠언",
  },
  face: {
    headline: "복이 머무는 밝은 기운을 더하는\n오직 {name}님만의 개운 부적",
    subtitle: "좋은 인연과 귀인을 부르는 밝은 기운을 채우는 나만의 부적",
    description:
      "{name}님이 가진 본래의 좋은 기운을 더욱 또렷하게 밝혀 주는 맞춤 부적입니다. {days}일간 매일 아침 마음의 표정과 기운을 환하게 가꾸는 한 줄 처방이 새겨집니다.",
    aiPrompt: "마음의 여유와 밝은 기운으로 귀인과 좋은 인연을 부르는 따뜻한 잠언",
  },
  shop: {
    headline: "오직 {name}님의 소원을 담아 빚은\n{days}일 살아있는 맞춤 부적",
    subtitle: "내 사주와 소원에 맞춰 매일 새로운 처방 글귀가 바뀌는 디지털 부적",
    description:
      "누구에게나 똑같은 그림이 아니라, 오직 {name}님의 사주와 바람을 담아 완성하는 맞춤 부적입니다. {days}일간 매일 아침 마음을 지키는 한 줄 처방이 부적에 새겨집니다.",
    aiPrompt: "개인의 소원과 마음의 평온을 지키는 깊고 따뜻한 절충형 잠언",
  },
};

function getServiceCopyTemplate(displayPages = []) {
  const priority = ["tojeong", "wealth", "children", "saju", "compatibility", "today", "face", "shop"];
  const matched = priority.find((key) => displayPages.includes(key)) || "shop";
  return SERVICE_COPY_TEMPLATES[matched] || SERVICE_COPY_TEMPLATES.shop;
}

function formatPersonalizedCopy(template, vars) {
  const safeName = vars.name?.trim() || "당신";
  return (template || "")
    .replaceAll("{name}", safeName)
    .replaceAll("{month}", String(vars.month ?? "이달"))
    .replaceAll("{element}", vars.element || "부족한 오행")
    .replaceAll("{hanja}", vars.hanja || "榮(영화 영)")
    .replaceAll("{days}", String(vars.days ?? 30));
}

// 흰 배경이 있는 인장 이미지를 업로드 시 자동으로 투명 PNG로 변환
async function prepareTransparentSealFile(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const { data, width, height } = imageData;

        const corners = [
          0,
          (width - 1) * 4,
          (height - 1) * width * 4,
          ((height - 1) * width + (width - 1)) * 4,
        ];
        if (corners.filter((idx) => data[idx + 3] < 32).length >= 2) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          const diff = maxC - minC;
          if (minC >= 200 && diff <= 32) {
            data[i + 3] = 0;
          } else if (minC >= 165 && diff <= 55) {
            const alphaScale = Math.max(0, Math.min(1, (diff - 22) / 33));
            data[i + 3] = Math.round(data[i + 3] * alphaScale);
          }
        }
        ctx.putImageData(imageData, 0, 0);
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url);
          if (blob) {
            const baseName = file.name.replace(/\.[^.]+$/, "");
            resolve(new File([blob], `${baseName}.png`, { type: "image/png" }));
          } else {
            resolve(file);
          }
        }, "image/png");
      } catch {
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

const won = (v) => `${Number(v || 0).toLocaleString("ko-KR")}원`;

function createEmptyForm(defaultSealUrl = "") {
  const copy = getServiceCopyTemplate(["shop"]);
  return {
    id: "",
    code: "",
    name: "",
    modal_headline: copy.headline,
    subtitle: copy.subtitle,
    description: copy.description,
    badge_text: "",
    background_url: "",
    template_theme: "bg-talisman1",
    use_random_bg: false,
    auto_hanja: false,
    default_hanja: "榮",
    hanja_image_url: "",
    seal_enabled: Boolean(defaultSealUrl),
    seal_url: defaultSealUrl,
    seal_x: 50,
    seal_y: 84,
    seal_size: 110,
    regular_price: 5000,
    sale_price: 2900,
    duration_days: 30,
    is_living_talisman: true,
    ai_theme_prompt: copy.aiPrompt,
    display_pages: ["shop"],
    status: "active",
    sort_order: 10,
  };
}

export default function TalismanProductManager() {
  const bgInputRef = useRef(null);
  const hanjaInputRef = useRef(null);
  const sealInputRef = useRef(null);
  const canvasRef = useRef(null);

  // 상품 목록 & 보관함 소재 목록
  const [products, setProducts] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // 빠른 소재 등록용 이름/오행 입력
  const [newBgLabel, setNewBgLabel] = useState("");
  const [newHanjaLabel, setNewHanjaLabel] = useState("");
  const [newHanjaElement, setNewHanjaElement] = useState("공통");
  const [newSealLabel, setNewSealLabel] = useState("");

  // 편집 폼 상태
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(() => createEmptyForm(""));
  const [draggingSeal, setDraggingSeal] = useState(false);

  // 왼쪽 실시간 부적 캔버스 이미지
  const [liveBaseImg, setLiveBaseImg] = useState("");
  const [liveLoading, setLiveLoading] = useState(false);

  // 실제 고객 결제창 미리보기 팝업
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [modalPreviewImg, setModalPreviewImg] = useState("");
  const [modalPreviewLoading, setModalPreviewLoading] = useState(false);

  const bgAssets = useMemo(() => assets.filter((a) => a.asset_type === "background"), [assets]);
  const hanjaAssets = useMemo(() => assets.filter((a) => a.asset_type === "hanja"), [assets]);
  const sealAssets = useMemo(() => assets.filter((a) => a.asset_type === "seal"), [assets]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/talisman/products", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) {
        throw new Error(data?.error || "부적 상품 목록을 불러오지 못했습니다.");
      }
      setProducts(data.products || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "상품 목록 조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAssets = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/talisman/assets", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success === true) {
        setAssets(data.assets || []);
      }
    } catch {
      // 보관함 로드 실패 시에도 상품 관리 계속 동작
    }
  }, []);

  useEffect(() => {
    void loadProducts();
    void loadAssets();
  }, [loadProducts, loadAssets]);

  // 왼쪽 실시간 편집 부적(배경 + 한자) 합성 로드
  useEffect(() => {
    if (!formOpen) return;
    let cancelled = false;
    let objectUrl = "";

    const loadCanvas = async () => {
      setLiveLoading(true);
      try {
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId: "2027-01",
            hanja: form.default_hanja || "榮",
            allowTextGlyph: true,
            variant: "download",
            ...(form.background_url && !form.use_random_bg
              ? { backgroundUrl: form.background_url, theme: "custom" }
              : { theme: form.template_theme || "bg-talisman1" }),
            ...(!form.auto_hanja && form.hanja_image_url
              ? { hanjaImageUrl: form.hanja_image_url }
              : {}),
          }),
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setLiveBaseImg(objectUrl);
      } catch {
        if (!cancelled) setLiveBaseImg(form.background_url || "");
      } finally {
        if (!cancelled) setLiveLoading(false);
      }
    };

    void loadCanvas();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    formOpen,
    form.background_url,
    form.template_theme,
    form.use_random_bg,
    form.auto_hanja,
    form.default_hanja,
    form.hanja_image_url,
  ]);

  // 실제 고객 결제창 미리보기 팝업용(워터마크 + 인장 포함) 이미지 로드
  useEffect(() => {
    if (!checkoutModalOpen) return;
    let cancelled = false;
    let objectUrl = "";

    const loadFinalPreview = async () => {
      setModalPreviewLoading(true);
      try {
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId: "2027-01",
            hanja: form.default_hanja || "榮",
            allowTextGlyph: true,
            variant: "preview",
            ...(form.background_url && !form.use_random_bg
              ? { backgroundUrl: form.background_url, theme: "custom" }
              : { theme: form.template_theme || "bg-talisman1" }),
            ...(!form.auto_hanja && form.hanja_image_url
              ? { hanjaImageUrl: form.hanja_image_url }
              : {}),
            ...(form.seal_enabled && form.seal_url
              ? {
                  sealUrl: form.seal_url,
                  sealX: form.seal_x,
                  sealY: form.seal_y,
                  sealSize: form.seal_size,
                }
              : {}),
          }),
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setModalPreviewImg(objectUrl);
      } catch {
        if (!cancelled) setModalPreviewImg(liveBaseImg || form.background_url || "");
      } finally {
        if (!cancelled) setModalPreviewLoading(false);
      }
    };

    void loadFinalPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [checkoutModalOpen, form, liveBaseImg]);

  const updateSealPositionFromPointer = (clientX, clientY) => {
    if (!canvasRef.current || !form.seal_enabled || !form.seal_url) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(8, Math.min(92, Math.round(((clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(8, Math.min(92, Math.round(((clientY - rect.top) / rect.height) * 100)));
    setForm((prev) => ({ ...prev, seal_x: x, seal_y: y }));
  };

  const openCreateForm = () => {
    setError("");
    setNotice("");
    const firstSealUrl = sealAssets[0]?.image_url || "";
    setForm(createEmptyForm(firstSealUrl));
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEditForm = (product) => {
    setError("");
    setNotice("");
    const pages = Array.isArray(product.display_pages) ? product.display_pages : ["shop"];
    const fallbackCopy = getServiceCopyTemplate(pages);
    setForm({
      id: product.id,
      code: product.code || "",
      name: product.name || "",
      modal_headline: product.modal_headline || fallbackCopy.headline,
      subtitle: product.subtitle || fallbackCopy.subtitle,
      description: product.description || fallbackCopy.description,
      badge_text: product.badge_text || "",
      background_url: product.background_url || product.image_url || "",
      template_theme: product.template_theme || "bg-talisman1",
      use_random_bg: Boolean(product.use_random_bg),
      auto_hanja: Boolean(product.auto_hanja),
      default_hanja: product.default_hanja || "榮",
      hanja_image_url: product.hanja_image_url || "",
      seal_enabled: Boolean(product.seal_enabled),
      seal_url: product.seal_url || sealAssets[0]?.image_url || "",
      seal_x: Number(product.seal_x ?? 50),
      seal_y: Number(product.seal_y ?? 84),
      seal_size: Number(product.seal_size ?? 110),
      regular_price: Number(product.regular_price ?? 5000),
      sale_price: Number(product.sale_price ?? 2900),
      duration_days: Number(product.duration_days ?? 30),
      is_living_talisman: Boolean(product.is_living_talisman),
      ai_theme_prompt: product.ai_theme_prompt || fallbackCopy.aiPrompt,
      display_pages: pages,
      status: product.status || "active",
      sort_order: Number(product.sort_order ?? 10),
    });
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // 새 배경 / 붓글씨 한자 / 인장을 업로드하고 보관함(talisman_assets)에도 자동 영구 저장
  const handleQuickRegisterAsset = async (event, assetType) => {
    const rawFile = event.target.files?.[0];
    if (!rawFile) return;
    setUploading(assetType);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const fileToUpload = assetType === "seal" ? await prepareTransparentSealFile(rawFile) : rawFile;
      const ext = (fileToUpload.name.split(".").pop() || "png").toLowerCase();
      const folder = assetType === "background" ? "backgrounds" : assetType === "hanja" ? "hanja" : "seals";
      const filePath = `assets/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("talisman-images")
        .upload(filePath, fileToUpload, { cacheControl: "3600", upsert: false });
      if (uploadErr) throw new Error(uploadErr.message);

      const { data: pub } = supabase.storage.from("talisman-images").getPublicUrl(filePath);
      const imageUrl = pub.publicUrl;
      const fallbackLabel = rawFile.name.replace(/\.[^.]+$/, "");
      const label =
        assetType === "background"
          ? newBgLabel.trim() || fallbackLabel
          : assetType === "hanja"
            ? newHanjaLabel.trim() || fallbackLabel
            : newSealLabel.trim() || fallbackLabel;

      const saveRes = await fetch("/api/admin/talisman/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asset_type: assetType,
          label,
          image_url: imageUrl,
          element: assetType === "hanja" ? newHanjaElement : "공통",
          hanja_char: "",
          meaning: "",
        }),
      });
      const saved = await saveRes.json().catch(() => null);
      if (!saveRes.ok || saved?.success !== true) {
        throw new Error(saved?.error || "보관함 저장 실패");
      }

      if (assetType === "background") {
        setForm((p) => ({ ...p, background_url: imageUrl, use_random_bg: false }));
        setNewBgLabel("");
        setNotice(`배경 ‘${label}’이 보관함에 저장되고 왼쪽 부적에 바로 적용되었습니다.`);
      } else if (assetType === "hanja") {
        setForm((p) => ({ ...p, hanja_image_url: imageUrl, auto_hanja: false }));
        setNewHanjaLabel("");
        setNotice(`붓글씨 한자 ‘${label}’이 보관함에 저장되고 왼쪽 부적에 바로 적용되었습니다.`);
      } else {
        setForm((p) => ({ ...p, seal_url: imageUrl, seal_enabled: true }));
        setNewSealLabel("");
        setNotice(`인장 ‘${label}’이 투명 처리되어 보관함에 저장되었습니다. 다음 부적에서도 클릭만으로 쓰실 수 있습니다.`);
      }

      await loadAssets();
    } catch (err) {
      setError(err instanceof Error ? `업로드 실패: ${err.message}` : "소재 등록에 실패했습니다.");
    } finally {
      setUploading("");
      event.target.value = "";
    }
  };

  const handleDeleteAsset = async (e, asset) => {
    e.stopPropagation();
    if (!window.confirm(`보관함에서 ‘${asset.label}’ 소재를 삭제할까요?`)) return;
    setError("");
    try {
      const res = await fetch(`/api/admin/talisman/assets?id=${encodeURIComponent(asset.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "삭제 실패");
      setForm((prev) => ({
        ...prev,
        background_url: prev.background_url === asset.image_url ? "" : prev.background_url,
        hanja_image_url: prev.hanja_image_url === asset.image_url ? "" : prev.hanja_image_url,
        seal_url: prev.seal_url === asset.image_url ? "" : prev.seal_url,
        seal_enabled: prev.seal_url === asset.image_url ? false : prev.seal_enabled,
      }));
      setNotice(`‘${asset.label}’ 소재가 보관함에서 삭제되었습니다.`);
      await loadAssets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "삭제 중 오류");
    }
  };

  const applyServiceCopyAuto = (pages = form.display_pages) => {
    const template = getServiceCopyTemplate(pages);
    setForm((prev) => ({
      ...prev,
      modal_headline: template.headline,
      subtitle: template.subtitle,
      description: template.description,
      ai_theme_prompt: template.aiPrompt,
    }));
    setNotice("선택한 운세 서비스에 맞춘 ‘오직 당신만을 위한’ 문구가 자동으로 채워졌습니다.");
  };

  const toggleDisplayPage = (pageKey) => {
    setForm((prev) => {
      const exists = prev.display_pages.includes(pageKey);
      const nextPages = exists
        ? prev.display_pages.filter((k) => k !== pageKey)
        : [...prev.display_pages, pageKey];
      return { ...prev, display_pages: nextPages };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!form.name.trim()) {
      setError("부적 상품명을 입력해 주세요.");
      return;
    }
    if (form.display_pages.length === 0) {
      setError("이 부적이 표시될 페이지를 1개 이상 선택해 주세요.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch("/api/admin/talisman/products", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) {
        throw new Error(data?.error || "저장에 실패했습니다.");
      }
      setNotice(
        isEdit
          ? `‘${form.name}’ 부적 상품이 수정되었습니다.`
          : `‘${form.name}’ 새 부적 상품이 등록되었습니다.`,
      );
      setFormOpen(false);
      setForm(createEmptyForm(sealAssets[0]?.image_url || ""));
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 중 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (product, nextStatus) => {
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/talisman/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, quickStatus: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "상태 변경 실패");
      setNotice(`‘${product.name}’ 판매 상태가 변경되었습니다.`);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "상태 변경 오류");
    }
  };

  const handleDelete = async (product) => {
    if (!window.confirm(`‘${product.name}’ 상품을 정말 삭제할까요?`)) return;
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/talisman/products?id=${encodeURIComponent(product.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "삭제 실패");
      setNotice(`‘${product.name}’ 상품이 삭제되었습니다.`);
      if (form.id === product.id) setFormOpen(false);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "삭제 중 오류가 발생했습니다.");
    }
  };

  const sampleVars = {
    name: "홍길동",
    month: 1,
    element: "목(木)",
    hanja: `${form.default_hanja || "榮"}(영화 영)`,
    days: form.duration_days || 30,
  };
  const previewHeadline = formatPersonalizedCopy(
    form.modal_headline || getServiceCopyTemplate(form.display_pages).headline,
    sampleVars,
  );
  const previewDesc = formatPersonalizedCopy(
    form.description || getServiceCopyTemplate(form.display_pages).description,
    sampleVars,
  );

  return (
    <div style={{ display: "grid", gap: "1.2em" }}>
      {error && <p className={styles.alertErr}>{error}</p>}
      {notice && <p className={styles.alertOk}>{notice}</p>}

      {/* 숨겨진 파일 입력 3종 */}
      <input
        ref={bgInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => void handleQuickRegisterAsset(e, "background")}
      />
      <input
        ref={hanjaInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => void handleQuickRegisterAsset(e, "hanja")}
      />
      <input
        ref={sealInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => void handleQuickRegisterAsset(e, "seal")}
      />

      {/* 부적 등록 / 수정 영역: 왼쪽 고정 실시간 부적 + 오른쪽 보관함 선택형 수정 패널 */}
      {formOpen && (
        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <h2>{form.id ? "부적 상품 수정" : "새 부적 상품 등록"}</h2>
            <button type="button" className={styles.button} onClick={() => setFormOpen(false)}>
              닫기
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className={styles.talismanEditorLayout}>
              {/* 왼쪽: 전용 박스 안에 고정되는 실시간 부적 화면 + 단일 결제창 미리보기 버튼 */}
              <div className={styles.talismanPreviewBox}>
                <p className={styles.opsLabel} style={{ margin: 0, width: "100%", textAlign: "center" }}>
                  실시간 부적 편집 화면
                </p>

                <div
                  ref={canvasRef}
                  className={styles.talismanPreviewStage}
                  style={{
                    cursor: form.seal_enabled && form.seal_url ? "crosshair" : "default",
                    userSelect: "none",
                    touchAction: "none",
                  }}
                  onPointerDown={(e) => {
                    if (!form.seal_enabled || !form.seal_url) return;
                    setDraggingSeal(true);
                    updateSealPositionFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (draggingSeal) updateSealPositionFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => setDraggingSeal(false)}
                  onPointerLeave={() => setDraggingSeal(false)}
                >
                  {liveLoading && !liveBaseImg ? (
                    <div className={styles.placeholder} style={{ height: "100%" }}>
                      부적 불러오는 중…
                    </div>
                  ) : liveBaseImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={liveBaseImg}
                      alt="현재 수정 중인 부적"
                      draggable={false}
                      style={{ width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }}
                    />
                  ) : (
                    <div className={styles.placeholder} style={{ height: "100%", padding: 16 }}>
                      오른쪽에서 배경을 선택해 주세요
                    </div>
                  )}

                  {/* 인장 실시간 오버레이 */}
                  {form.seal_enabled && form.seal_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.seal_url}
                      alt="인장"
                      draggable={false}
                      style={{
                        position: "absolute",
                        left: `${form.seal_x}%`,
                        top: `${form.seal_y}%`,
                        width: `${(form.seal_size / 1080) * 100}%`,
                        transform: "translate(-50%, -50%)",
                        pointerEvents: "none",
                      }}
                    />
                  )}
                </div>

                <p className={styles.opsHelp} style={{ margin: 0, textAlign: "center", width: "100%" }}>
                  {form.seal_enabled && form.seal_url
                    ? `인장 위치: 가로 ${form.seal_x}% · 세로 ${form.seal_y}% (클릭·드래그)`
                    : form.auto_hanja
                      ? "사주 자동 배정 시 고객 오행에 맞춰 한자가 바뀝니다."
                      : "오른쪽에서 선택한 배경·한자·인장이 즉시 반영됩니다."}
                </p>

                <button
                  type="button"
                  className={`${styles.button} ${styles.buttonPrimary} ${styles.talismanWrapBtn}`}
                  onClick={() => setCheckoutModalOpen(true)}
                >
                  결제창 미리보기
                </button>
              </div>

              {/* 오른쪽: 보관함 클릭 선택 + 즉시 추가 가능한 수정 패널 */}
              <div className={styles.talismanControlsCol}>
                {/* 1. 부적 배경화면 선택 및 등록 (보관함 + 기본 시안) */}
                <div className={styles.dayCard}>
                  <p className={styles.opsLabel} style={{ margin: 0 }}>
                    1. 부적 배경화면 선택 · 추가 (클릭 시 왼쪽에 바로 표시)
                  </p>

                  {/* 보관함에 새 배경 즉시 추가 */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5em", alignItems: "center" }}>
                    <input
                      type="text"
                      value={newBgLabel}
                      onChange={(e) => setNewBgLabel(e.target.value)}
                      placeholder="새 배경 이름 (선택)"
                      className={styles.opsInput}
                      style={{ flex: "1 1 180px" }}
                    />
                    <button
                      type="button"
                      disabled={uploading === "background"}
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      onClick={() => bgInputRef.current?.click()}
                    >
                      {uploading === "background" ? "업로드 중…" : "+ 새 배경 등록"}
                    </button>
                  </div>

                  {/* 보관함에 등록된 배경 썸네일 카드 */}
                  {bgAssets.length > 0 && (
                    <div className={styles.assetGrid}>
                      {bgAssets.map((asset) => {
                        const active = !form.use_random_bg && form.background_url === asset.image_url;
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setForm((p) => ({ ...p, background_url: asset.image_url, use_random_bg: false }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                setForm((p) => ({ ...p, background_url: asset.image_url, use_random_bg: false }));
                              }
                            }}
                            className={`${styles.assetCard} ${active ? styles.assetCardActive : ""}`}
                          >
                            <button
                              type="button"
                              aria-label={`${asset.label} 삭제`}
                              className={styles.assetDeleteBtn}
                              onClick={(e) => void handleDeleteAsset(e, asset)}
                            >
                              ×
                            </button>
                            <div className={styles.assetThumbBg}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>{asset.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 기본 내장 시안 선택 (클릭 시 왼쪽 부적에 즉시 표시) */}
                  <div>
                    <p className={styles.opsHelp} style={{ margin: "0 0 6px" }}>
                      기본 내장 시안 (클릭하면 왼쪽 화면에 이미지가 표시됩니다):
                    </p>
                    <div className={styles.range}>
                      {BUILTIN_BG_PRESETS.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={!form.use_random_bg && !form.background_url && form.template_theme === id}
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              background_url: "",
                              template_theme: id,
                              use_random_bg: false,
                            }))
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className={`${styles.checkCard} ${form.use_random_bg ? styles.checkCardActive : ""}`}>
                    <input
                      type="checkbox"
                      checked={form.use_random_bg}
                      onChange={(e) => setForm((p) => ({ ...p, use_random_bg: e.target.checked }))}
                    />
                    고객 노출 시 기본 시안 중 랜덤 배정
                  </label>
                </div>

                {/* 2. 붓글씨 한자 선택 · 등록 및 사주 자동 배정 (불필요한 텍스트 입력칸 제거) */}
                <div className={styles.dayCard}>
                  <p className={styles.opsLabel} style={{ margin: 0 }}>
                    2. 붓글씨 한자 선택 · 사주 맞춤 설정
                  </p>

                  <label className={`${styles.checkCard} ${form.auto_hanja ? styles.checkCardActive : ""}`}>
                    <input
                      type="checkbox"
                      checked={form.auto_hanja}
                      onChange={(e) => setForm((p) => ({ ...p, auto_hanja: e.target.checked }))}
                    />
                    고객 사주에 맞춰 한자 자동 배정 (토정비결·운세 연동용)
                  </label>

                  {/* 붓글씨 한자 이미지 보관함 추가 */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5em", alignItems: "center" }}>
                    <input
                      type="text"
                      value={newHanjaLabel}
                      onChange={(e) => setNewHanjaLabel(e.target.value)}
                      placeholder="새 한자 이름 (예: 재물 복)"
                      className={styles.opsInput}
                      style={{ flex: "1 1 160px" }}
                    />
                    <select
                      aria-label="한자 오행"
                      value={newHanjaElement}
                      onChange={(e) => setNewHanjaElement(e.target.value)}
                      className={styles.opsSelect}
                    >
                      {ELEMENT_OPTIONS.map((el) => (
                        <option key={el} value={el}>오행: {el}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={uploading === "hanja"}
                      className={`${styles.button} ${!form.auto_hanja ? styles.buttonPrimary : ""}`}
                      onClick={() => hanjaInputRef.current?.click()}
                    >
                      {uploading === "hanja" ? "업로드 중…" : "+ 새 붓글씨 한자 등록"}
                    </button>
                  </div>

                  {/* 보관함에 등록된 붓글씨 한자 카드 목록 */}
                  {hanjaAssets.length > 0 ? (
                    <div className={styles.assetGrid}>
                      {hanjaAssets.map((asset) => {
                        const active = !form.auto_hanja && form.hanja_image_url === asset.image_url;
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                hanja_image_url: asset.image_url,
                                default_hanja: asset.hanja_char || p.default_hanja || "榮",
                                auto_hanja: false,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                setForm((p) => ({
                                  ...p,
                                  hanja_image_url: asset.image_url,
                                  default_hanja: asset.hanja_char || p.default_hanja || "榮",
                                  auto_hanja: false,
                                }));
                              }
                            }}
                            className={`${styles.assetCard} ${active ? styles.assetCardActive : ""}`}
                          >
                            <button
                              type="button"
                              aria-label={`${asset.label} 삭제`}
                              className={styles.assetDeleteBtn}
                              onClick={(e) => void handleDeleteAsset(e, asset)}
                            >
                              ×
                            </button>
                            <div className={styles.assetThumbSquare}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>{asset.label}</span>
                            <span className={styles.assetSubCaption}>오행: {asset.element}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={styles.opsHelp}>
                      직접 만든 붓글씨 한자 이미지를 등록하면 여기에 계속 보관되어 클릭 한 번으로 적용할 수 있습니다.
                    </p>
                  )}
                </div>

                {/* 3. 인장(낙관) 보관함 선택 및 위치·크기 조정 */}
                <div className={styles.dayCard}>
                  <p className={styles.opsLabel} style={{ margin: 0 }}>
                    3. 인장(낙관) 선택 및 위치 조정 (1회 등록 후 계속 재사용)
                  </p>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5em", alignItems: "center" }}>
                    <input
                      type="text"
                      value={newSealLabel}
                      onChange={(e) => setNewSealLabel(e.target.value)}
                      placeholder="새 인장 이름 (예: 운세인사이트 인장)"
                      className={styles.opsInput}
                      style={{ flex: "1 1 180px" }}
                    />
                    <button
                      type="button"
                      disabled={uploading === "seal"}
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      onClick={() => sealInputRef.current?.click()}
                    >
                      {uploading === "seal" ? "투명 처리 중…" : "+ 새 인장 등록"}
                    </button>
                    <label className={`${styles.checkCard} ${form.seal_enabled ? styles.checkCardActive : ""}`}>
                      <input
                        type="checkbox"
                        checked={form.seal_enabled}
                        onChange={(e) => setForm((p) => ({ ...p, seal_enabled: e.target.checked }))}
                      />
                      인장 찍기
                    </label>
                  </div>

                  {/* 보관함에 저장된 인장 썸네일 목록 */}
                  {sealAssets.length > 0 ? (
                    <div className={styles.assetGrid}>
                      {sealAssets.map((asset) => {
                        const active = form.seal_enabled && form.seal_url === asset.image_url;
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setForm((p) => ({ ...p, seal_url: asset.image_url, seal_enabled: true }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                setForm((p) => ({ ...p, seal_url: asset.image_url, seal_enabled: true }));
                              }
                            }}
                            className={`${styles.assetCard} ${active ? styles.assetCardActive : ""}`}
                          >
                            <button
                              type="button"
                              aria-label={`${asset.label} 삭제`}
                              className={styles.assetDeleteBtn}
                              onClick={(e) => void handleDeleteAsset(e, asset)}
                            >
                              ×
                            </button>
                            <div className={styles.assetThumbSquare} style={{ background: "#23201b" }}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>{asset.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={styles.opsHelp}>
                      인장을 한 번만 등록해 두시면 흰 배경이 자동 제거되어 여기에 계속 남습니다.
                    </p>
                  )}

                  {/* 인장이 선택되어 있으면 위치 프리셋 & 슬라이더 표시 */}
                  {form.seal_url && (
                    <div style={{ display: "grid", gap: "0.7em", paddingTop: "0.5em", borderTop: "1px solid var(--ops-border)" }}>
                      <div className={styles.range}>
                        {SEAL_POS_PRESETS.map((pos) => (
                          <button
                            key={pos.label}
                            type="button"
                            aria-pressed={form.seal_x === pos.x && form.seal_y === pos.y}
                            onClick={() =>
                              setForm((p) => ({ ...p, seal_enabled: true, seal_x: pos.x, seal_y: pos.y }))
                            }
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>

                      <div className={styles.formGridThree}>
                        <div>
                          <label htmlFor="seal-x" className={styles.opsLabel}>가로 ({form.seal_x}%)</label>
                          <input
                            id="seal-x"
                            type="range"
                            min={8}
                            max={92}
                            value={form.seal_x}
                            onChange={(e) => setForm((p) => ({ ...p, seal_x: Number(e.target.value) }))}
                            style={{ width: "100%", accentColor: "var(--ops-accent)" }}
                          />
                        </div>
                        <div>
                          <label htmlFor="seal-y" className={styles.opsLabel}>세로 ({form.seal_y}%)</label>
                          <input
                            id="seal-y"
                            type="range"
                            min={8}
                            max={92}
                            value={form.seal_y}
                            onChange={(e) => setForm((p) => ({ ...p, seal_y: Number(e.target.value) }))}
                            style={{ width: "100%", accentColor: "var(--ops-accent)" }}
                          />
                        </div>
                        <div>
                          <label htmlFor="seal-size" className={styles.opsLabel}>크기 ({form.seal_size}px)</label>
                          <input
                            id="seal-size"
                            type="range"
                            min={60}
                            max={240}
                            step={5}
                            value={form.seal_size}
                            onChange={(e) => setForm((p) => ({ ...p, seal_size: Number(e.target.value) }))}
                            style={{ width: "100%", accentColor: "var(--ops-accent)" }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. 노출할 페이지 선택 및 운세별 맞춤 문구 자동 작성 */}
                <div className={styles.dayCard}>
                  <div className={styles.toolbar}>
                    <p className={styles.opsLabel} style={{ margin: 0 }}>
                      4. 노출할 페이지 선택 *
                    </p>
                    <button
                      type="button"
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      onClick={() => applyServiceCopyAuto(form.display_pages)}
                    >
                      선택한 운세에 맞춰 문구 자동 작성
                    </button>
                  </div>
                  <div className={styles.checkGrid}>
                    {DISPLAY_PAGE_OPTIONS.map((opt) => {
                      const checked = form.display_pages.includes(opt.key);
                      return (
                        <label key={opt.key} className={`${styles.checkCard} ${checked ? styles.checkCardActive : ""}`}>
                          <input type="checkbox" checked={checked} onChange={() => toggleDisplayPage(opt.key)} />
                          {opt.label}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* 5. 상품명 · 코드 · 가격 · 이용 기간 */}
                <div className={styles.formGrid}>
                  <div>
                    <label htmlFor="talisman-name" className={styles.opsLabel}>부적 상품명 *</label>
                    <input
                      id="talisman-name"
                      type="text"
                      required
                      placeholder="예: 재물 누수 차단 금고 부적"
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      className={styles.opsInput}
                    />
                  </div>
                  <div>
                    <label htmlFor="talisman-code" className={styles.opsLabel}>상품 코드 (비우면 자동 생성)</label>
                    <input
                      id="talisman-code"
                      type="text"
                      placeholder="예: wealth_guard_30d"
                      value={form.code}
                      onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                      className={styles.opsInput}
                    />
                  </div>
                </div>

                <div className={styles.formGridThree}>
                  <div>
                    <label htmlFor="talisman-reg-price" className={styles.opsLabel}>정가 (원)</label>
                    <input
                      id="talisman-reg-price"
                      type="number"
                      min={0}
                      step={100}
                      value={form.regular_price}
                      onChange={(e) => setForm((p) => ({ ...p, regular_price: Number(e.target.value) || 0 }))}
                      className={styles.opsInput}
                    />
                  </div>
                  <div>
                    <label htmlFor="talisman-sale-price" className={styles.opsLabel}>실제 판매가 (원) *</label>
                    <input
                      id="talisman-sale-price"
                      type="number"
                      min={0}
                      step={100}
                      value={form.sale_price}
                      onChange={(e) => setForm((p) => ({ ...p, sale_price: Number(e.target.value) || 0 }))}
                      className={styles.opsInput}
                    />
                  </div>
                  <div>
                    <label htmlFor="talisman-days" className={styles.opsLabel}>이용 기간 (일)</label>
                    <input
                      id="talisman-days"
                      type="number"
                      min={1}
                      max={3650}
                      value={form.duration_days}
                      onChange={(e) => setForm((p) => ({ ...p, duration_days: Number(e.target.value) || 30 }))}
                      className={styles.opsInput}
                    />
                  </div>
                </div>

                {/* 6. 결제창 문구 및 AI 처방 방향 */}
                <div className={styles.formGrid}>
                  <div>
                    <label htmlFor="talisman-headline" className={styles.opsLabel}>
                      결제창 큰 제목 ({"{name}"}, {"{days}"} 자동 치환)
                    </label>
                    <textarea
                      id="talisman-headline"
                      rows={2}
                      value={form.modal_headline}
                      onChange={(e) => setForm((p) => ({ ...p, modal_headline: e.target.value }))}
                      className={styles.opsTextarea}
                    />
                  </div>
                  <div>
                    <label htmlFor="talisman-subtitle" className={styles.opsLabel}>한 줄 소개 문구</label>
                    <input
                      id="talisman-subtitle"
                      type="text"
                      value={form.subtitle}
                      onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                      className={styles.opsInput}
                    />
                    <label htmlFor="talisman-badge" className={styles.opsLabel} style={{ marginTop: "0.7em" }}>
                      강조 배지 (선택)
                    </label>
                    <input
                      id="talisman-badge"
                      type="text"
                      placeholder="예: 오픈 특가, BEST"
                      value={form.badge_text}
                      onChange={(e) => setForm((p) => ({ ...p, badge_text: e.target.value }))}
                      className={styles.opsInput}
                    />
                  </div>
                </div>

                <div className={styles.formGrid}>
                  <div>
                    <label htmlFor="talisman-desc" className={styles.opsLabel}>
                      결제창 상세 설명 ({"{name}"}, {"{month}"}, {"{element}"}, {"{hanja}"})
                    </label>
                    <textarea
                      id="talisman-desc"
                      rows={3}
                      value={form.description}
                      onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                      className={styles.opsTextarea}
                    />
                  </div>
                  <div>
                    <label htmlFor="talisman-ai" className={styles.opsLabel}>
                      매일 바뀌는 AI 처방 글귀 방향
                    </label>
                    <textarea
                      id="talisman-ai"
                      rows={3}
                      value={form.ai_theme_prompt}
                      onChange={(e) => setForm((p) => ({ ...p, ai_theme_prompt: e.target.value }))}
                      className={styles.opsTextarea}
                    />
                  </div>
                </div>

                <div className={styles.formGridThree}>
                  <div style={{ display: "flex", alignItems: "flex-end" }}>
                    <label className={`${styles.checkCard} ${form.is_living_talisman ? styles.checkCardActive : ""}`} style={{ width: "100%" }}>
                      <input
                        type="checkbox"
                        checked={form.is_living_talisman}
                        onChange={(e) => setForm((p) => ({ ...p, is_living_talisman: e.target.checked }))}
                      />
                      살아있는 매일 AI 처방 포함
                    </label>
                  </div>
                  <div>
                    <label htmlFor="talisman-status" className={styles.opsLabel}>판매 상태</label>
                    <select
                      id="talisman-status"
                      value={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                      className={styles.opsInput}
                    >
                      <option value="active">판매 중</option>
                      <option value="soldout">일시 품절</option>
                      <option value="hidden">숨김</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="talisman-order" className={styles.opsLabel}>진열 순서</label>
                    <input
                      id="talisman-order"
                      type="number"
                      min={0}
                      value={form.sort_order}
                      onChange={(e) => setForm((p) => ({ ...p, sort_order: Number(e.target.value) || 0 }))}
                      className={styles.opsInput}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6em", flexWrap: "wrap", paddingTop: "0.4em" }}>
                  <button type="button" className={styles.button} onClick={() => setFormOpen(false)}>
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={saving || Boolean(uploading)}
                    className={`${styles.button} ${styles.buttonPrimary}`}
                  >
                    {saving ? "저장 중…" : form.id ? "수정 내용 저장" : "부적 상품 등록 완료"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* 등록된 부적 상품 목록 */}
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <h2>등록된 부적 상품 목록 ({products.length}개)</h2>
            <p className={styles.opsHelp}>
              부적 상품을 등록·수정·삭제할 수 있으며, 선택한 페이지와 쇼핑몰에 즉시 반영됩니다.
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.6em", flexWrap: "wrap" }}>
            <button type="button" className={styles.button} onClick={() => void loadProducts()}>새로고침</button>
            <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={openCreateForm}>
              + 새 부적 상품 등록
            </button>
          </div>
        </div>

        {loading ? (
          <div className={styles.placeholder}>등록된 부적 상품을 불러오고 있습니다.</div>
        ) : products.length === 0 ? (
          <div className={styles.placeholder}>
            <p style={{ margin: 0 }}>아직 등록된 부적 상품이 없습니다.</p>
            <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={openCreateForm}>
              첫 부적 상품 등록하기
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "0.85em" }}>
            {products.map((product) => {
              const st = STATUS_MAP[product.status] || STATUS_MAP.active;
              const bgUrl = product.background_url || product.image_url || "";
              return (
                <article key={product.id} className={styles.productCard}>
                  <div className={styles.productThumb}>
                    {bgUrl && !product.use_random_bg ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={bgUrl} alt={product.name} />
                    ) : (
                      <div style={{ textAlign: "center", padding: 6 }}>
                        <div style={{ fontSize: "1.4em", lineHeight: 1.1 }}>
                          {product.use_random_bg ? "랜덤" : "시안"}
                        </div>
                        <div style={{ fontSize: "0.62em", marginTop: 6, color: "#c9b382" }}>
                          {product.use_random_bg ? "기본 1~5" : product.template_theme}
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: "grid", gap: "0.45em" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.45em" }}>
                      <span className={`${styles.badge} ${st.cls}`}>{st.label}</span>
                      {product.badge_text && <span className={`${styles.badge} ${styles.badgeWarn}`}>{product.badge_text}</span>}
                      {product.seal_enabled && product.seal_url && (
                        <span className={`${styles.badge} ${styles.badgeMint}`}>인장 적용</span>
                      )}
                      <span className={`${styles.badge} ${styles.badgeMuted}`}>
                        {product.auto_hanja
                          ? "사주 맞춤 한자 자동"
                          : product.hanja_image_url
                            ? "붓글씨 한자 적용"
                            : "기본 한자"}
                      </span>
                    </div>

                    <h3 style={{ margin: 0, fontSize: "1.15em", fontWeight: 800, color: "var(--ops-text)" }}>
                      {product.name}
                    </h3>
                    {product.subtitle && (
                      <p style={{ margin: 0, fontSize: "0.94em", color: "var(--ops-muted)" }}>{product.subtitle}</p>
                    )}

                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "0.7em" }}>
                      <strong style={{ fontSize: "1.1em", color: "var(--ops-price-accent)" }}>
                        판매가 {won(product.sale_price)}
                      </strong>
                      {product.regular_price > product.sale_price && (
                        <span className={styles.memberId} style={{ textDecoration: "line-through" }}>
                          정가 {won(product.regular_price)}
                        </span>
                      )}
                      <span className={styles.memberId}>{product.duration_days}일</span>
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.4em" }}>
                      <span className={styles.memberId} style={{ fontWeight: 700 }}>노출 페이지:</span>
                      {(product.display_pages || []).map((pageKey) => (
                        <span key={pageKey} className={`${styles.badge} ${styles.badgeMuted}`}>
                          {PAGE_LABEL_MAP[pageKey] || pageKey}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: "grid", gap: "0.5em", minWidth: "8em" }}>
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={() => openEditForm(product)}>
                      정보 수정
                    </button>
                    <select
                      aria-label={`${product.name} 판매 상태`}
                      value={product.status}
                      onChange={(e) => void handleQuickStatus(product, e.target.value)}
                      className={styles.opsSelect}
                    >
                      <option value="active">판매 중</option>
                      <option value="soldout">일시 품절</option>
                      <option value="hidden">숨김</option>
                    </select>
                    <button type="button" className={`${styles.button} ${styles.buttonDanger}`} onClick={() => void handleDelete(product)}>
                      삭제
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 실제 고객 결제창 미리보기 팝업 */}
      {checkoutModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="실제 고객 결제창 미리보기"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(10, 15, 25, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
          onClick={() => setCheckoutModalOpen(false)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 960,
              maxHeight: "92vh",
              overflowY: "auto",
              borderRadius: 22,
              background: "#faf7f0",
              color: "#15211d",
              padding: "24px 28px 30px",
              boxShadow: "0 28px 70px rgba(0, 0, 0, 0.45)",
              fontSize: 16,
              lineHeight: 1.55,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 18, borderBottom: "1px solid #e7e0d2" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: "#1a2420" }}>
                  이달의 살아있는 수호 부적
                </h3>
                <span style={{ padding: "3px 10px", borderRadius: 999, background: "#e9f3ee", color: "#155743", fontSize: 13, fontWeight: 800 }}>
                  실제 고객 결제창 미리보기
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutModalOpen(false)}
                style={{
                  border: "1px solid #d7d0c2",
                  background: "#ffffff",
                  color: "#1a2420",
                  borderRadius: 10,
                  padding: "8px 16px",
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                닫기
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 items-center gap-7 md:grid-cols-[330px_minmax(0,1fr)]">
              <div style={{ position: "relative", aspectRatio: "9 / 16", width: "100%", borderRadius: 18, overflow: "hidden", background: "#141310", border: "1px solid #d8d0c0", boxShadow: "0 16px 36px rgba(15,20,18,0.22)" }}>
                {modalPreviewLoading || !modalPreviewImg ? (
                  <div style={{ height: "100%", display: "grid", placeItems: "center", color: "#e8d4aa", fontWeight: 700 }}>
                    최종 부적 합성 중…
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={modalPreviewImg} alt="고객 결제창 부적 미리보기" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                )}
              </div>

              <div>
                <h4 style={{ margin: 0, fontSize: 24, fontWeight: 900, lineHeight: 1.4, color: "#15211d", whiteSpace: "pre-line" }}>
                  {previewHeadline}
                </h4>
                <p style={{ marginTop: 14, marginBottom: 0, fontSize: 16, lineHeight: 1.7, color: "#3d4742" }}>
                  {previewDesc}
                </p>

                <div style={{ marginTop: 22, padding: "22px 24px", borderRadius: 16, border: "1px solid #dfd8ca", background: "#ffffff" }}>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, paddingBottom: 16, borderBottom: "1px solid #ece7dc" }}>
                    <div>
                      <p style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#15211d" }}>
                        {form.name || "맞춤 수호 부적"} · {form.duration_days}일 이용권
                      </p>
                      <p style={{ margin: "4px 0 0", fontSize: 15, color: "#55605a" }}>
                        {form.subtitle || `잠금화면 고화질(1080×1920) + ${form.duration_days}일 매일 처방 글귀`}
                      </p>
                    </div>
                    <strong style={{ fontSize: 22, fontWeight: 900, color: "#152c25", whiteSpace: "nowrap" }}>
                      {won(form.sale_price)}
                    </strong>
                  </div>

                  <div style={{ marginTop: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16 }}>
                      <span style={{ fontWeight: 600, color: "#49544e" }}>내 보유 잔액</span>
                      <strong style={{ fontSize: 18, fontWeight: 800, color: "#152c25" }}>200,000원</strong>
                    </div>
                    <p style={{ margin: "8px 0 0", fontSize: 15, color: "#55605a" }}>
                      잔액으로 전액 결제됩니다 (결제 후 잔액 <strong>{won(Math.max(0, 200000 - form.sale_price))}</strong>)
                    </p>
                    <button
                      type="button"
                      disabled
                      style={{
                        marginTop: 18,
                        width: "100%",
                        minHeight: 54,
                        borderRadius: 12,
                        border: 0,
                        background: "#152c25",
                        color: "#ffffff",
                        fontSize: 17,
                        fontWeight: 800,
                      }}
                    >
                      {won(form.sale_price)} 결제하고 부적 받기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}