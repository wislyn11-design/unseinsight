"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/app/components/layout/site-header";
import FortuneSidebar from "@/app/components/fortune/FortuneSidebar";
import { notifyWalletUpdated } from "@/app/lib/billing/wallet-client";

const CATEGORIES = [
  { key: "all", label: "전체" },
  { key: "wealth", label: "재물 · 사업" },
  { key: "tojeong", label: "액운 방어" },
  { key: "compatibility", label: "연애 · 인연" },
  { key: "children", label: "자녀 · 합격" },
  { key: "saju", label: "건강 · 평안" },
  { key: "face", label: "귀인 · 행운" },
];

const SORTS = [
  { key: "recommended", label: "추천순" },
  { key: "popular", label: "인기순" },
  { key: "latest", label: "최신순" },
  { key: "price_asc", label: "낮은 가격순" },
];

const CARD_BACKDROPS = {
  wealth: "radial-gradient(circle at 50% 40%, #3a2d18 0%, #1b150c 100%)",
  tojeong: "radial-gradient(circle at 50% 40%, #1d2d57 0%, #0a1020 100%)",
  compatibility: "radial-gradient(circle at 50% 40%, #4d2834 0%, #201016 100%)",
  children: "radial-gradient(circle at 50% 40%, #1c3a6e 0%, #0b172e 100%)",
  saju: "radial-gradient(circle at 50% 40%, #174135 0%, #091d17 100%)",
  today: "radial-gradient(circle at 50% 40%, #2d261c 0%, #0c0c0e 100%)",
  face: "radial-gradient(circle at 50% 40%, #521b1e 0%, #1c090b 100%)",
  default: "radial-gradient(circle at 50% 40%, #3a2d18 0%, #1b150c 100%)",
};

const CATEGORY_LABEL_MAP = {
  wealth: "재물 · 사업",
  tojeong: "액운 방어",
  compatibility: "연애 · 인연",
  children: "자녀 · 합격",
  saju: "사주 균형",
  today: "매일 나침반",
  face: "귀인 · 행운",
  shop: "개운 수호",
};

const THEME_VARS = {
  A: {
    "--page-bg": "#070b14",
    "--page-surface": "#0e1424",
    "--page-surface-2": "#141d33",
    "--page-border": "rgba(212, 175, 55, 0.34)",
    "--page-border-subtle": "rgba(255, 255, 255, 0.14)",
    "--text-primary": "#f8f5ee",
    "--text-secondary": "#d8deea",
    "--text-muted": "#b2bcd3",
    "--accent-gold": "#e8c56f",
    "--accent-gold-strong": "#d4a644",
    "--accent-cta-bg": "linear-gradient(135deg, #ebd083 0%, #c89432 100%)",
    "--accent-cta-text": "#121622",
    "--hero-bg":
      "radial-gradient(circle at 73% 38%, rgba(218, 169, 64, 0.26) 0%, rgba(36, 36, 38, 0.88) 42%, rgba(12, 17, 30, 0.96) 72%, #070b14 100%)",
    "--pill-bg": "rgba(255, 255, 255, 0.08)",
    "--pill-text": "#e4ebf7",
    "--pill-active-bg": "linear-gradient(135deg, #ebd083 0%, #c89432 100%)",
    "--pill-active-text": "#101522",
    "--card-bg": "#0f1628",
    "--card-shadow": "0 18px 40px rgba(0, 0, 0, 0.45)",
    "--trust-card-bg":
      "linear-gradient(180deg, rgba(22, 31, 54, 0.92) 0%, rgba(12, 18, 32, 0.96) 100%)",
    "--dosa-banner-bg":
      "linear-gradient(120deg, #131c33 0%, #1d182d 55%, #2a1f16 100%)",
    "--modal-bg": "#101729",
    "--modal-panel": "#172038",
  },
  B: {
    "--page-bg": "#f8f5ef",
    "--page-surface": "#ffffff",
    "--page-surface-2": "#f2ede3",
    "--page-border": "rgba(182, 150, 92, 0.4)",
    "--page-border-subtle": "rgba(21, 44, 37, 0.14)",
    "--text-primary": "#15211d",
    "--text-secondary": "#2b3933",
    "--text-muted": "#4f5e58",
    "--accent-gold": "#a87e30",
    "--accent-gold-strong": "#8f6922",
    "--accent-cta-bg": "linear-gradient(135deg, #152c25 0%, #1f4036 100%)",
    "--accent-cta-text": "#fdfaf3",
    "--hero-bg":
      "radial-gradient(circle at 76% 38%, rgba(214, 179, 108, 0.22) 0%, rgba(244, 239, 229, 0.95) 52%, #efe9dc 100%)",
    "--pill-bg": "#ffffff",
    "--pill-text": "#2c3a34",
    "--pill-active-bg": "#152c25",
    "--pill-active-text": "#ffffff",
    "--card-bg": "#ffffff",
    "--card-shadow": "0 14px 32px rgba(21, 44, 37, 0.08)",
    "--trust-card-bg": "#ffffff",
    "--dosa-banner-bg":
      "linear-gradient(120deg, #152c25 0%, #1d3c33 60%, #2a493c 100%)",
    "--modal-bg": "#faf7f0",
    "--modal-panel": "#ffffff",
  },
};

const WISHLIST_KEY = "unseinsight:store_wishlist_v1";
const THEME_KEY = "unseinsight:store_design_theme_v2";

// 부적 배경 이미지별 밝기(어두운 배경 여부) 캐시
const bgDarknessCache = new Map();

const won = (n) => `${Number(n || 0).toLocaleString("ko-KR")}원`;

function getDiscountPercent(regular, sale) {
  if (!regular || regular <= sale) return 0;
  return Math.round(((regular - sale) / regular) * 100);
}

function getPrimaryCategoryKey(product) {
  const pages = Array.isArray(product?.display_pages) ? product.display_pages : [];
  for (const key of ["wealth", "tojeong", "compatibility", "children", "saju", "today", "face"]) {
    if (pages.includes(key)) return key;
  }
  const text = `${product?.name || ""} ${product?.subtitle || ""}`;
  if (/재물|금전|재복|사업|부자/.test(text)) return "wealth";
  if (/액운|삼재|구설|방어|토정/.test(text)) return "tojeong";
  if (/연애|인연|궁합|부부|재회/.test(text)) return "compatibility";
  if (/자녀|학업|합격|시험/.test(text)) return "children";
  if (/건강|평안|평온|마음/.test(text)) return "saju";
  return "wealth";
}

function getProductBgUrl(product) {
  if (!product) return "";
  if (!product.use_random_bg && (product.background_url || product.image_url)) {
    return product.background_url || product.image_url;
  }
  return `/talisman/${product.template_theme || "bg-talisman1"}.png`;
}

function guessDarkFromUrl(url, themeName) {
  const target = `${url || ""} ${themeName || ""}`.toLowerCase();
  return /dark|night|navy|black|midnight|cosmos|galaxy|star|moon|space|obsidian/.test(target);
}

/**
 * 부적 배경의 밝기에 따라 한자 붓글씨 오버레이 스타일 자동 결정
 * - 어두운 밤하늘/네이비 배경: 흰 배경 제거 + 검은 붓글씨를 선명한 금빛으로 반전(screen)
 * - 밝은 한지/황금 배경: 흰 배경 제거 + 먹색 붓글씨 유지(multiply)
 */
function getHanjaOverlayStyle(isDarkBg) {
  if (isDarkBg) {
    return {
      mixBlendMode: "screen",
      filter: "invert(1) sepia(1) saturate(3.2) hue-rotate(8deg) brightness(1.18)",
    };
  }
  return {
    mixBlendMode: "multiply",
  };
}

function useBgDarknessMap(products) {
  const [darkMap, setDarkMap] = useState({});

  const bgEntries = useMemo(
    () =>
      (products || [])
        .map((p) => ({
          url: getProductBgUrl(p),
          themeName: p?.template_theme || "",
        }))
        .filter((item) => Boolean(item.url)),
    [products],
  );

  const bgSignature = useMemo(
    () => Array.from(new Set(bgEntries.map((item) => item.url))).join("|"),
    [bgEntries],
  );

  useEffect(() => {
    let active = true;
    const uniqueMap = new Map();
    bgEntries.forEach((item) => {
      if (!uniqueMap.has(item.url)) uniqueMap.set(item.url, item.themeName);
    });
    if (uniqueMap.size === 0) return;

    const cachedUpdates = {};
    const toProbe = [];

    uniqueMap.forEach((themeName, url) => {
      if (bgDarknessCache.has(url)) {
        cachedUpdates[url] = bgDarknessCache.get(url);
      } else {
        toProbe.push({ url, themeName });
      }
    });

    if (Object.keys(cachedUpdates).length > 0) {
      setDarkMap((prev) => ({ ...prev, ...cachedUpdates }));
    }

    toProbe.forEach(({ url, themeName }) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const size = 24;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;

          // 한자가 배치되는 중앙 영역(가로 20~80%, 세로 25~70%)의 평균 밝기 계산
          const sx = Math.floor(img.naturalWidth * 0.2);
          const sy = Math.floor(img.naturalHeight * 0.25);
          const sw = Math.max(1, Math.floor(img.naturalWidth * 0.6));
          const sh = Math.max(1, Math.floor(img.naturalHeight * 0.45));
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);

          const { data } = ctx.getImageData(0, 0, size, size);
          let totalLum = 0;
          let count = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 20) continue;
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            totalLum += lum;
            count += 1;
          }
          const avgLum = count > 0 ? totalLum / count : 200;
          const isDark = avgLum < 135;

          bgDarknessCache.set(url, isDark);
          if (active) {
            setDarkMap((prev) => ({ ...prev, [url]: isDark }));
          }
        } catch {
          const fallback = guessDarkFromUrl(url, themeName);
          bgDarknessCache.set(url, fallback);
          if (active) {
            setDarkMap((prev) => ({ ...prev, [url]: fallback }));
          }
        }
      };
      img.onerror = () => {
        const fallback = guessDarkFromUrl(url, themeName);
        bgDarknessCache.set(url, fallback);
        if (active) {
          setDarkMap((prev) => ({ ...prev, [url]: fallback }));
        }
      };
      img.src = url;
    });

    return () => {
      active = false;
    };
  }, [bgSignature, bgEntries]);

  return darkMap;
}

function formatCopy(template, vars) {
  return (template || "")
    .replaceAll("{name}", vars.name?.trim() || "당신")
    .replaceAll("{month}", String(vars.month ?? "이달"))
    .replaceAll("{element}", vars.element || "부족한 오행")
    .replaceAll("{hanja}", vars.hanja || "榮")
    .replaceAll("{days}", String(vars.days ?? 30));
}

// 쿠팡형 광폭 컨테이너 공통 인라인 스타일 (어떤 모니터에서도 좌우 여백을 최소화하고 시원하게 펼침)
const WIDE_CONTAINER_STYLE = {
  width: "100%",
  maxWidth: "1840px",
  marginLeft: "auto",
  marginRight: "auto",
  paddingLeft: "clamp(20px, 3vw, 56px)",
  paddingRight: "clamp(20px, 3vw, 56px)",
};

export default function TalismanBoutiqueStorePage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState("A"); // A: 미드나잇 로열 & 골드 | B: 모던 한지 & 딥에메랄드
  const [currentUser, setCurrentUser] = useState(null);

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [activeSort, setActiveSort] = useState("recommended");
  const [wishlist, setWishlist] = useState([]);
  const [toastMsg, setToastMsg] = useState("");

  // 퀵 결제 모달 상태
  const [modalProduct, setModalProduct] = useState(null);
  const [modalViewMode, setModalViewMode] = useState("original"); // original | lockscreen
  const [modalImg, setModalImg] = useState("");
  const [modalImgLoading, setModalImgLoading] = useState(false);

  // 지갑 & 실제 결제 상태
  const [walletState, setWalletState] = useState("loading"); // loading | authed | guest
  const [wallet, setWallet] = useState(null);
  const [walletUseInput, setWalletUseInput] = useState(0);
  const [editingWalletUse, setEditingWalletUse] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [pendingOrder, setPendingOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [modalNotice, setModalNotice] = useState("");
  const [purchasedInfo, setPurchasedInfo] = useState(null);
  const [downloading, setDownloading] = useState(false);

  // 각 부적 배경의 밝기 자동 판별 (어두운 배경 → 금빛 한자, 밝은 한지 배경 → 먹색 한자)
  const bgDarknessMap = useBgDarknessMap(products);

  // 웹폰트(Noto Serif KR 700/900 + Pretendard) 로드
  useEffect(() => {
    const fonts = [
      {
        id: "unse-font-pretendard",
        href: "https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css",
      },
      {
        id: "unse-font-noto-serif-kr",
        href: "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;600;700;900&display=swap",
      },
    ];
    fonts.forEach(({ id, href }) => {
      if (!document.getElementById(id)) {
        const link = document.createElement("link");
        link.id = id;
        link.rel = "stylesheet";
        link.href = href;
        document.head.appendChild(link);
      }
    });
  }, []);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    window.clearTimeout(window.__unseStoreToastTimer);
    window.__unseStoreToastTimer = window.setTimeout(() => setToastMsg(""), 2800);
  }, []);

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(THEME_KEY);
      if (savedTheme === "A" || savedTheme === "B") setTheme(savedTheme);
      const savedWish = JSON.parse(window.localStorage.getItem(WISHLIST_KEY) || "[]");
      if (Array.isArray(savedWish)) setWishlist(savedWish);
    } catch {
      // localStorage 무시
    }
  }, []);

  const changeTheme = (next) => {
    setTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // 무시
    }
  };

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/fortune/talisman/products?page=shop", {
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error("부적 상품 목록을 불러오지 못했습니다.");
      }
      setProducts(json.products || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "상품 조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWallet = useCallback(async (targetPrice = 0) => {
    setWalletState("loading");
    try {
      const res = await fetch("/api/billing/wallet", { cache: "no-store" });
      if (res.status === 401) {
        setWalletState("guest");
        setWallet(null);
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        setWalletState("guest");
        return;
      }
      setWallet(json.wallet);
      notifyWalletUpdated(json.wallet);
      setWalletState("authed");
      if (targetPrice > 0) {
        setWalletUseInput(Math.min(Number(json.wallet?.totalBalance || 0), targetPrice));
      }
    } catch {
      setWalletState("guest");
    }
  }, []);

  useEffect(() => {
    void loadProducts();
    void loadWallet(0);
  }, [loadProducts, loadWallet]);

  const userDisplayName = useMemo(() => {
    const meta = currentUser?.user_metadata || {};
    return meta.nickname || meta.name || meta.full_name || "회원";
  }, [currentUser]);

  const toggleWishlist = (e, id) => {
    e.stopPropagation();
    setWishlist((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(next));
      } catch {
        // 무시
      }
      showToast(exists ? "관심 부적에서 해제했습니다." : "관심 부적에 저장했습니다.");
      return next;
    });
  };

  const filteredProducts = useMemo(() => {
    const list =
      activeCategory === "all"
        ? [...products]
        : products.filter((p) => {
            const pages = Array.isArray(p.display_pages) ? p.display_pages : [];
            if (pages.includes(activeCategory)) return true;
            if (
              activeCategory === "face" &&
              (pages.includes("compatibility") || pages.includes("wealth"))
            ) {
              return true;
            }
            return getPrimaryCategoryKey(p) === activeCategory;
          });

    if (activeSort === "popular") {
      list.sort((a, b) => {
        const ab = a.badge_text ? 1 : 0;
        const bb = b.badge_text ? 1 : 0;
        if (bb !== ab) return bb - ab;
        return Number(a.sort_order ?? 99) - Number(b.sort_order ?? 99);
      });
    } else if (activeSort === "latest") {
      list.sort(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime(),
      );
    } else if (activeSort === "price_asc") {
      list.sort((a, b) => Number(a.sale_price || 0) - Number(b.sale_price || 0));
    } else {
      list.sort((a, b) => Number(a.sort_order ?? 99) - Number(b.sort_order ?? 99));
    }
    return list;
  }, [products, activeCategory, activeSort]);

  const heroProduct = products[0] || null;
  const heroBgUrl = heroProduct ? getProductBgUrl(heroProduct) : "";
  const heroIsDarkBg = heroProduct
    ? bgDarknessMap[heroBgUrl] ?? guessDarkFromUrl(heroBgUrl, heroProduct.template_theme)
    : false;

  const openModal = (product) => {
    setModalProduct(product);
    setModalViewMode("original");
    setModalError("");
    setModalNotice("");
    setPendingOrder(null);
    setPurchasedInfo(null);
    setEditingWalletUse(false);
    setWalletUseInput(
      Math.min(Number(wallet?.totalBalance || 0), Number(product.sale_price || 0)),
    );
    if (walletState !== "authed") {
      void loadWallet(Number(product.sale_price || 0));
    }
  };

  const closeModal = () => {
    setModalProduct(null);
    setModalImg("");
    setPendingOrder(null);
    setPurchasedInfo(null);
    setModalError("");
    setModalNotice("");
  };

  useEffect(() => {
    if (!modalProduct) return;
    let cancelled = false;
    let objectUrl = "";

    const renderPreview = async () => {
      setModalImgLoading(true);
      try {
        const now = new Date();
        const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const bgUrl = modalProduct.background_url || modalProduct.image_url || "";
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId,
            hanja: modalProduct.default_hanja || "剛",
            allowTextGlyph: true,
            variant: purchasedInfo ? "download" : "preview",
            ...(bgUrl && !modalProduct.use_random_bg
              ? { backgroundUrl: bgUrl, theme: "custom" }
              : { theme: modalProduct.template_theme || "bg-talisman1" }),
            ...(!modalProduct.auto_hanja && modalProduct.hanja_image_url
              ? { hanjaImageUrl: modalProduct.hanja_image_url }
              : {}),
            ...(modalProduct.seal_enabled && modalProduct.seal_url
              ? {
                  sealUrl: modalProduct.seal_url,
                  sealX: modalProduct.seal_x ?? 50,
                  sealY: modalProduct.seal_y ?? 84,
                  sealSize: modalProduct.seal_size ?? 110,
                }
              : {}),
          }),
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setModalImg(objectUrl);
      } catch {
        if (!cancelled) setModalImg(getProductBgUrl(modalProduct));
      } finally {
        if (!cancelled) setModalImgLoading(false);
      }
    };

    void renderPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [modalProduct, purchasedInfo]);

  const completePurchase = async (orderId) => {
    let livingTalismanId = null;

    if (modalProduct?.is_living_talisman && orderId) {
      try {
        const now = new Date();
        const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const actRes = await fetch("/api/fortune/talisman/activate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId,
            recipientName: recipientName.trim() || userDisplayName || "나",
            monthId,
            hanja: (modalProduct.default_hanja || "榮").slice(0, 1),
            theme: modalProduct.template_theme || "bg-talisman1",
            cautionTitle: modalProduct.name,
            cautionDetail:
              modalProduct.ai_theme_prompt || modalProduct.subtitle || modalProduct.description,
            sajuSummary: `${recipientName.trim() || userDisplayName}님 부적 쇼핑몰 발급`,
          }),
        });
        const actJson = await actRes.json().catch(() => null);
        if (actRes.ok && actJson?.talismanId) {
          livingTalismanId = actJson.talismanId;
        }
      } catch {
        // 30일 활성화 실패 시에도 고화질 다운로드 정상 지원
      }
    }

    setPurchasedInfo({ orderId, livingTalismanId });
    setPendingOrder(null);
    setModalNotice("결제가 완료되었습니다! 지금 바로 고화질 원본 부적을 저장해 보세요.");
    showToast(`‘${modalProduct?.name}’ 발급이 완료되었습니다!`);
    await loadWallet(0);
  };

  const handleCreateOrder = async () => {
    if (!modalProduct || busy) return;
    setBusy(true);
    setModalError("");
    setModalNotice("");
    try {
      const price = Number(modalProduct.sale_price || 0);
      const maxUsable = Math.min(Number(wallet?.totalBalance || 0), price);
      const couponToUse = Math.max(0, Math.min(walletUseInput, maxUsable));

      const res = await fetch("/api/billing/talisman-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          productCode: modalProduct.code || "talisman_shop",
          productName: modalProduct.name,
          couponToUse,
          overrideAmount: price,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error(json?.error || "결제 요청을 처리하지 못했습니다.");
      }

      if (json.order?.status === "paid") {
        await completePurchase(json.order.order_id);
      } else {
        setPendingOrder(json.order);
        setModalNotice(
          `추가 결제 금액 ${won(json.order.cash_amount)}을 승인하시면 즉시 부적이 발급됩니다.`,
        );
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "결제 처리 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPendingOrder = async () => {
    if (!pendingOrder || busy) return;
    setBusy(true);
    setModalError("");
    try {
      const res = await fetch("/api/billing/talisman-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          orderId: pendingOrder.order_id,
          pgProvider: "test_cash_pg",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error(json?.error || "결제 확정에 실패했습니다.");
      }
      await completePurchase(pendingOrder.order_id);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "결제 확정 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadHighRes = async () => {
    if (!modalProduct || downloading) return;
    setDownloading(true);
    setModalError("");
    try {
      const now = new Date();
      const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const bgUrl = modalProduct.background_url || modalProduct.image_url || "";
      const res = await fetch("/api/fortune/talisman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthId,
          hanja: modalProduct.default_hanja || "剛",
          allowTextGlyph: true,
          variant: "download",
          ...(bgUrl && !modalProduct.use_random_bg
            ? { backgroundUrl: bgUrl, theme: "custom" }
            : { theme: modalProduct.template_theme || "bg-talisman1" }),
          ...(!modalProduct.auto_hanja && modalProduct.hanja_image_url
            ? { hanjaImageUrl: modalProduct.hanja_image_url }
            : {}),
          ...(modalProduct.seal_enabled && modalProduct.seal_url
            ? {
                sealUrl: modalProduct.seal_url,
                sealX: modalProduct.seal_x ?? 50,
                sealY: modalProduct.seal_y ?? 84,
                sealSize: modalProduct.seal_size ?? 110,
              }
            : {}),
        }),
      });
      if (!res.ok) throw new Error("고화질 부적을 저장하지 못했습니다.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `운세인사이트_${modalProduct.name}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "이미지 저장에 실패했습니다.");
    } finally {
      setDownloading(false);
    }
  };

  const totalBalance = Number(wallet?.totalBalance || 0);
  const modalPrice = Number(modalProduct?.sale_price || 0);
  const safeWalletUse = Math.max(0, Math.min(walletUseInput, Math.min(totalBalance, modalPrice)));
  const cashDiff = Math.max(0, modalPrice - safeWalletUse);

  const rootThemeStyle = {
    ...THEME_VARS[theme],
    backgroundColor: THEME_VARS[theme]["--page-bg"],
    color: THEME_VARS[theme]["--text-primary"],
    fontFamily: "'Pretendard', 'Noto Sans KR', sans-serif",
  };

  return (
    <>
      {/* 1. 운세인사이트 메인 공통 헤더 (쇼핑몰 페이지에서도 광폭으로 정렬되도록 확장 스타일 포함) */}
      <div className="unse-store-header-wrap">
        <SiteHeader onUserChange={setCurrentUser} />
      </div>

      {/* 모바일 전용 운세 메뉴 열기 바 (768px 미만에서만 표시) */}
      <div className="unse-store-mobile-menu-bar">
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="운세 메뉴 펼치기"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            height: "34px",
            borderRadius: "9999px",
            border: "1px solid #dce4f0",
            backgroundColor: "#f7f9fc",
            padding: "0 14px",
            fontSize: "14px",
            fontWeight: 700,
            color: "#1e2f4d",
            cursor: "pointer",
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
          <span>운세 메뉴</span>
        </button>
        <span style={{ fontSize: "13.5px", fontWeight: 600, color: "#667085" }}>
          사주·재물·토정비결 바로가기
        </span>
      </div>

      <div
        className={`unse-store-shell ${sidebarOpen ? "is-sidebar-open" : ""}`}
        style={{ backgroundColor: THEME_VARS[theme]["--page-bg"] }}
      >
        <FortuneSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onToggle={() => setSidebarOpen((prev) => !prev)}
          mode="sticky"
        />

        <div
          className="unse-store-root min-h-screen min-w-0 flex-1 antialiased transition-colors duration-300"
          style={rootThemeStyle}
        >
        {/* 2. FULL-WIDTH BOUTIQUE HERO BANNER (쿠팡 수준의 광폭 1840px · 큼직한 가독성) */}
        <section
          id="top"
          className="unse-lattice relative overflow-hidden"
          style={{ background: "var(--hero-bg)" }}
        >
          {/* 우측 금빛 후광 & 좌측 은은한 인디고 깊이감 */}
          <div
            className="pointer-events-none absolute -right-16 -top-20 h-[660px] w-[660px] rounded-full blur-3xl"
            style={{
              background:
                theme === "A"
                  ? "radial-gradient(circle, rgba(230, 194, 107, 0.25) 0%, rgba(212, 166, 68, 0.08) 48%, transparent 72%)"
                  : "radial-gradient(circle, rgba(214, 179, 108, 0.28) 0%, transparent 70%)",
            }}
          />
          <div className="pointer-events-none absolute -left-24 bottom-0 h-[400px] w-[400px] rounded-full bg-indigo-500/10 blur-3xl" />

          <div
            className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12"
            style={{
              ...WIDE_CONTAINER_STYLE,
              paddingTop: "76px",
              paddingBottom: "88px",
            }}
          >
            {/* 왼쪽 히어로 카피 (7 cols) */}
            <div className="space-y-7 lg:col-span-7">
              <div
                className="inline-flex items-center gap-3 rounded-full border uppercase tracking-wider"
                style={{
                  padding: "10px 24px",
                  fontSize: "18px",
                  fontWeight: 700,
                  lineHeight: 1.3,
                  borderColor: "var(--page-border)",
                  background: "var(--pill-bg)",
                  color: "var(--accent-gold)",
                }}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                UNSEINSIGHT BOUTIQUE · 30일 살아있는 수호 부적
              </div>

              <h1
                style={{
                  fontFamily: "'Noto Serif KR', serif",
                  fontSize: "clamp(42px, 4.1vw, 66px)",
                  fontWeight: 700,
                  lineHeight: 1.24,
                  letterSpacing: "-0.02em",
                  color: "var(--text-primary)",
                }}
              >
                내 사주의 빈 기운을 채우는
                <br />
                <span style={{ color: "var(--accent-gold)" }}>매일 아침 살아 숨 쉬는 부적</span>
              </h1>

              <p
                style={{
                  maxWidth: "820px",
                  fontSize: "clamp(20px, 1.45vw, 24px)",
                  lineHeight: 1.7,
                  color: "var(--text-secondary)",
                  wordBreak: "keep-all",
                }}
              >
                한 번 저장하고 잊는 그림이 아닙니다. 정밀 만세력 오행 분석과 매일 아침 바뀌는 AI 마음 처방이 당신의 스마트폰 잠금화면을 지킵니다.
              </p>

              {/* 사주 분석 추천 배너 */}
              <div
                className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border backdrop-blur-md"
                style={{
                  padding: "22px 28px",
                  borderColor: "var(--page-border)",
                  background: "var(--pill-bg)",
                }}
              >
                <div className="flex items-center gap-4">
                  <span
                    className="flex shrink-0 items-center justify-center rounded-xl bg-amber-400/20"
                    style={{ width: "54px", height: "54px", fontSize: "26px" }}
                  >
                    ✨
                  </span>
                  <div>
                    <div
                      style={{
                        fontSize: "21px",
                        fontWeight: 800,
                        lineHeight: 1.4,
                        color: "var(--text-primary)",
                      }}
                    >
                      {userDisplayName}님 사주 분석 추천 ·{" "}
                      <span style={{ color: "var(--accent-gold)" }}>
                        목(木) 보완 · 재물 누수 방어
                      </span>
                    </div>
                    <div
                      style={{
                        marginTop: "6px",
                        fontSize: "18px",
                        lineHeight: 1.5,
                        color: "var(--text-muted)",
                        wordBreak: "keep-all",
                      }}
                    >
                      지금 가장 비어 있는 오행을 채워주는 맞춤 부적이 준비되어 있습니다.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory("wealth");
                    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="whitespace-nowrap transition hover:underline"
                  style={{
                    fontSize: "19px",
                    fontWeight: 800,
                    color: "var(--accent-gold)",
                  }}
                >
                  맞춤 부적 바로 보기 →
                </button>
              </div>

              {/* CTA 버튼 2종 */}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <a
                  href="#catalog"
                  className="inline-flex items-center justify-center rounded-2xl shadow-lg transition hover:brightness-105"
                  style={{
                    height: "68px",
                    padding: "0 42px",
                    fontSize: "21px",
                    fontWeight: 800,
                    background: "var(--accent-cta-bg)",
                    color: "var(--accent-cta-text)",
                    boxShadow:
                      theme === "A"
                        ? "0 12px 28px rgba(200, 148, 50, 0.28)"
                        : "0 12px 24px rgba(21, 44, 37, 0.18)",
                  }}
                >
                  베스트 부적 둘러보기
                </a>
                <a
                  href="#dosa-bespoke"
                  className="inline-flex items-center justify-center rounded-2xl border transition hover:bg-amber-400/10"
                  style={{
                    height: "68px",
                    padding: "0 38px",
                    fontSize: "21px",
                    fontWeight: 800,
                    borderColor: "var(--page-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  1:1 도사 맞춤 의뢰
                </a>
              </div>
            </div>

            {/* 오른쪽 히어로 비주얼 쇼케이스 (5 cols: 9:16 기울어진 부적 + 스마트폰 잠금화면) */}
            <div className="relative flex items-center justify-center lg:col-span-5">
              <div className="unse-store-hero-showcase relative flex items-center justify-center py-4">
                {/* 부적 뒤 따뜻한 금빛 아우라 */}
                <div
                  className="pointer-events-none absolute h-[500px] w-[500px] rounded-full blur-3xl"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(230, 194, 107, 0.34) 0%, rgba(200, 148, 50, 0.14) 50%, transparent 74%)",
                  }}
                />

                {/* 1) 기울어진 9:16 부적 카드 (배경 밝기 자동 감지 → 어두운 배경은 금빛 한자, 밝은 배경은 먹색 한자) */}
                {heroProduct ? (
                  <div
                    onClick={() => openModal(heroProduct)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && openModal(heroProduct)}
                    className="unse-hero-float relative z-10 cursor-pointer overflow-hidden rounded-2xl border-2 border-[#d4af37] bg-[#141926]"
                    style={{
                      width: "300px",
                      height: "520px",
                      boxShadow: "0 28px 60px rgba(0, 0, 0, 0.52)",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={heroBgUrl}
                      alt={heroProduct.name}
                      className="h-full w-full object-cover"
                    />
                    {!heroProduct.auto_hanja && heroProduct.hanja_image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={heroProduct.hanja_image_url}
                        alt=""
                        className="pointer-events-none absolute left-1/2 top-[47%] w-[58%] -translate-x-1/2 -translate-y-1/2"
                        style={getHanjaOverlayStyle(heroIsDarkBg)}
                      />
                    )}
                    {heroProduct.seal_enabled && heroProduct.seal_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={heroProduct.seal_url}
                        alt=""
                        style={{
                          position: "absolute",
                          left: `${heroProduct.seal_x ?? 50}%`,
                          top: `${heroProduct.seal_y ?? 84}%`,
                          width: `${((heroProduct.seal_size ?? 110) / 1080) * 100}%`,
                          transform: "translate(-50%, -50%)",
                          pointerEvents: "none",
                        }}
                      />
                    )}
                  </div>
                ) : (
                  <div
                    className="unse-hero-float relative z-10 overflow-hidden rounded-2xl border-2 border-[#d4af37] bg-gradient-to-b from-[#f3dfb1] via-[#e7c784] to-[#cfa458] p-3"
                    style={{
                      width: "300px",
                      height: "520px",
                      boxShadow: "0 28px 60px rgba(0, 0, 0, 0.48)",
                    }}
                  >
                    <div className="relative flex h-full w-full flex-col items-center justify-between rounded-xl border border-[#7c5a20]/65 p-3">
                      <span className="absolute left-1.5 top-1.5 h-3 w-3 border-l-2 border-t-2 border-[#7c5a20]" />
                      <span className="absolute right-1.5 top-1.5 h-3 w-3 border-r-2 border-t-2 border-[#7c5a20]" />
                      <span className="absolute bottom-1.5 left-1.5 h-3 w-3 border-b-2 border-l-2 border-[#7c5a20]" />
                      <span className="absolute bottom-1.5 right-1.5 h-3 w-3 border-b-2 border-r-2 border-[#7c5a20]" />
                      <div className="mt-1 flex flex-col items-center">
                        <div className="h-6 w-[1.5px] bg-[#7c5a20]/70" />
                        <div className="h-2.5 w-2.5 rotate-45 border border-[#7c5a20]" />
                      </div>
                      <div className="flex flex-col items-center">
                        <span
                          className="leading-none text-[#5c3d0e]"
                          style={{
                            fontFamily: "'Noto Serif KR', serif",
                            fontWeight: 900,
                            fontSize: "120px",
                            textShadow: "0 3px 10px rgba(124,90,32,0.35)",
                          }}
                        >
                          剛
                        </span>
                        <span
                          className="mt-2 rounded-full bg-[#5c3d0e]/10 px-3.5 py-1 font-bold tracking-widest text-[#5c3d0e]"
                          style={{ fontSize: "15px" }}
                        >
                          재물 · 수호
                        </span>
                      </div>
                      <div className="relative w-full pt-4">
                        <div
                          className="unse-red-seal absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-1 text-center"
                          style={{ fontSize: "12px" }}
                        >
                          운세인
                          <br />
                          사이트
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2) 겹쳐진 스마트폰 잠금화면 목업 */}
                <div
                  className="relative z-20 -ml-14 mt-14 flex flex-col justify-between overflow-hidden rounded-[38px] border-[6px] border-[#181e2c] bg-gradient-to-b from-[#131b2e] via-[#1c2842] to-[#0d1322] text-white"
                  style={{
                    width: "290px",
                    height: "505px",
                    padding: "22px",
                    boxShadow: "0 24px 54px rgba(0, 0, 0, 0.62)",
                  }}
                >
                  <div>
                    <div className="mx-auto mb-4 h-3.5 w-20 rounded-full bg-black/70" />
                    <div className="text-center">
                      <div
                        className="text-amber-200/95"
                        style={{ fontSize: "17px", fontWeight: 600 }}
                      >
                        12월 17일 목요일
                      </div>
                      <div
                        className="tracking-tight"
                        style={{ fontSize: "52px", fontWeight: 800, lineHeight: 1.15 }}
                      >
                        09:00
                      </div>
                    </div>
                  </div>

                  <div className="my-2 flex justify-center">
                    <span
                      className="leading-none text-amber-300/95"
                      style={{
                        fontFamily: "'Noto Serif KR', serif",
                        fontWeight: 900,
                        fontSize: "80px",
                        textShadow: "0 0 18px rgba(251, 191, 36, 0.48)",
                      }}
                    >
                      {heroProduct?.default_hanja || "榮"}
                    </span>
                  </div>

                  <div
                    className="rounded-2xl border border-amber-300/35 bg-black/55 text-center backdrop-blur-md"
                    style={{ padding: "16px 14px" }}
                  >
                    <div
                      className="tracking-wide text-amber-300"
                      style={{ fontSize: "15px", fontWeight: 800 }}
                    >
                      오늘의 AI 마음 처방 · 1일차
                    </div>
                    <p
                      className="mt-2 text-amber-50"
                      style={{ fontSize: "16.5px", lineHeight: 1.55, wordBreak: "keep-all" }}
                    >
                      “깊은 물일수록 소리를 내지 않습니다. 오늘의 차분함이 복을 부릅니다.”
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. CATEGORY FILTER & SORTING BAR (절대 잘리지 않고 크고 선명한 2단 광폭 쇼핑 메뉴) */}
        <section
          id="catalog"
          className="border-y"
          style={{ borderColor: "var(--page-border-subtle)", background: "var(--page-surface)" }}
        >
          <div
            className="flex flex-col gap-5"
            style={{
              ...WIDE_CONTAINER_STYLE,
              paddingTop: "26px",
              paddingBottom: "26px",
            }}
          >
            {/* 1행: 카테고리 메뉴 (wrap 허용으로 '귀인 · 행운' 절대 잘림 방지 + 큼직한 19px) */}
            <div className="flex flex-wrap items-center gap-3">
              {CATEGORIES.map((cat) => {
                const active = cat.key === activeCategory;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveCategory(cat.key)}
                    className="shrink-0 whitespace-nowrap rounded-full border transition hover:brightness-110"
                    style={
                      active
                        ? {
                            padding: "13px 26px",
                            fontSize: "19px",
                            fontWeight: 800,
                            lineHeight: 1.2,
                            background: "var(--pill-active-bg)",
                            color: "var(--pill-active-text)",
                            borderColor: "transparent",
                          }
                        : {
                            padding: "13px 26px",
                            fontSize: "19px",
                            fontWeight: 700,
                            lineHeight: 1.2,
                            background: "var(--pill-bg)",
                            color: "var(--pill-text)",
                            borderColor: "var(--page-border-subtle)",
                          }
                    }
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* 2행: 총 개수 + 정렬 메뉴 + 내 부적함 / 테마 전환 버튼 */}
            <div
              className="flex flex-wrap items-center justify-between gap-4 border-t pt-5"
              style={{ borderColor: "var(--page-border-subtle)" }}
            >
              <div className="flex flex-wrap items-center gap-5">
                <span style={{ fontSize: "19px", fontWeight: 600, color: "var(--text-muted)" }}>
                  총 <strong style={{ color: "var(--text-primary)", fontWeight: 800 }}>{filteredProducts.length}</strong>개 부적
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {SORTS.map((s) => {
                    const active = s.key === activeSort;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => setActiveSort(s.key)}
                        className="rounded-xl transition hover:opacity-100"
                        style={
                          active
                            ? {
                                padding: "9px 16px",
                                fontSize: "18.5px",
                                fontWeight: 800,
                                color: "var(--accent-gold)",
                                background: "var(--pill-bg)",
                              }
                            : {
                                padding: "9px 16px",
                                fontSize: "18.5px",
                                fontWeight: 600,
                                color: "var(--text-muted)",
                              }
                        }
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/mypage"
                  className="inline-flex items-center justify-center rounded-full border transition hover:brightness-110"
                  style={{
                    height: "50px",
                    padding: "0 28px",
                    fontSize: "18px",
                    fontWeight: 800,
                    borderColor: "var(--page-border)",
                    color: "var(--accent-gold)",
                    background: "var(--pill-bg)",
                  }}
                >
                  내 부적함
                </Link>

                <button
                  type="button"
                  title="쇼핑몰 배경 분위기 전환 (로열 골드 / 모던 한지)"
                  onClick={() => changeTheme(theme === "A" ? "B" : "A")}
                  className="inline-flex items-center justify-center rounded-full border transition hover:brightness-110"
                  style={{
                    height: "50px",
                    padding: "0 26px",
                    fontSize: "18px",
                    fontWeight: 700,
                    borderColor: "var(--page-border-subtle)",
                    color: "var(--text-secondary)",
                    background: "var(--pill-bg)",
                  }}
                >
                  {theme === "A" ? "한지 테마" : "로열 테마"}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 4. HIGH-CONVERSION BOUTIQUE PRODUCT GRID (쿠팡형 광폭 4열 상품 진열) */}
        <section
          style={{
            ...WIDE_CONTAINER_STYLE,
            paddingTop: "56px",
            paddingBottom: "72px",
          }}
        >
          {error && (
            <div
              className="mb-6 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-6 py-4 font-bold text-rose-300"
              style={{ fontSize: "18px" }}
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="unse-store-product-grid grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="unse-boutique-card animate-pulse overflow-hidden rounded-[24px] p-5"
                >
                  <div className="h-[310px] w-full rounded-xl bg-white/10" />
                  <div className="mt-5 h-7 w-4/5 rounded bg-white/10" />
                  <div className="mt-3 h-5 w-1/2 rounded bg-white/10" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div
              className="rounded-3xl border px-6 py-24 text-center"
              style={{ borderColor: "var(--page-border-subtle)", background: "var(--page-surface)" }}
            >
              <p style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
                선택하신 카테고리에 등록된 부적이 아직 없습니다.
              </p>
              <p className="mt-3" style={{ fontSize: "19px", color: "var(--text-muted)" }}>
                전체 부적을 보시거나 관리자 페이지에서 새 부적 상품을 등록해 보세요.
              </p>
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className="mt-7 rounded-2xl font-extrabold"
                style={{
                  padding: "16px 36px",
                  fontSize: "19px",
                  background: "var(--accent-cta-bg)",
                  color: "var(--accent-cta-text)",
                }}
              >
                전체 부적 보기
              </button>
            </div>
          ) : (
            <div className="unse-store-product-grid grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((p) => {
                const catKey = getPrimaryCategoryKey(p);
                const backdrop = CARD_BACKDROPS[catKey] || CARD_BACKDROPS.default;
                const discount = getDiscountPercent(p.regular_price, p.sale_price);
                const isLiked = wishlist.includes(p.id);
                const bgUrl = getProductBgUrl(p);
                const isDarkBg =
                  bgDarknessMap[bgUrl] ?? guessDarkFromUrl(bgUrl, p.template_theme);

                return (
                  <article
                    key={p.id}
                    onClick={() => openModal(p)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && openModal(p)}
                    className="unse-boutique-card group flex cursor-pointer flex-col overflow-hidden rounded-[24px]"
                  >
                    {/* 상단 다크 럭셔리 쇼케이스 */}
                    <div
                      className="relative flex w-full items-center justify-center overflow-hidden p-5"
                      style={{ height: "320px", background: backdrop }}
                    >
                      {p.badge_text && (
                        <span
                          className="absolute left-4 top-4 z-10 rounded-full bg-gradient-to-r from-[#ebd083] to-[#c99535] text-[#121622] shadow-sm"
                          style={{ padding: "7px 16px", fontSize: "15px", fontWeight: 800 }}
                        >
                          {p.badge_text}
                        </span>
                      )}

                      <button
                        type="button"
                        aria-label={isLiked ? "찜 해제" : "관심 부적 찜하기"}
                        onClick={(e) => toggleWishlist(e, p.id)}
                        className="absolute right-4 top-4 z-10 flex items-center justify-center rounded-full bg-black/40 backdrop-blur-md transition hover:scale-110"
                        style={{ width: "44px", height: "44px", fontSize: "20px" }}
                      >
                        {isLiked ? "❤️" : "🤍"}
                      </button>

                      {/* 중앙 세로 9:16 실제 부적 카드 (배경 밝기 자동 감지 적용) */}
                      <div
                        className="relative overflow-hidden rounded-xl border border-[#d4af37]/80 bg-[#141926] shadow-[0_14px_30px_rgba(0,0,0,0.5)] transition duration-500 group-hover:scale-[1.05]"
                        style={{ width: "144px", height: "250px" }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={bgUrl} alt={p.name} className="h-full w-full object-cover" />
                        {!p.auto_hanja && p.hanja_image_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.hanja_image_url}
                            alt=""
                            className="pointer-events-none absolute left-1/2 top-[47%] w-[58%] -translate-x-1/2 -translate-y-1/2"
                            style={getHanjaOverlayStyle(isDarkBg)}
                          />
                        )}
                        {p.seal_enabled && p.seal_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.seal_url}
                            alt=""
                            style={{
                              position: "absolute",
                              left: `${p.seal_x ?? 50}%`,
                              top: `${p.seal_y ?? 84}%`,
                              width: `${((p.seal_size ?? 110) / 1080) * 100}%`,
                              transform: "translate(-50%, -50%)",
                              pointerEvents: "none",
                            }}
                          />
                        )}
                      </div>

                      <span
                        className="absolute bottom-4 right-4 rounded-full bg-black/65 text-amber-200 backdrop-blur-sm"
                        style={{ padding: "6px 16px", fontSize: "15px", fontWeight: 700 }}
                      >
                        {CATEGORY_LABEL_MAP[catKey] || "사주 맞춤"}
                      </span>
                    </div>

                    {/* 카드 하단 텍스트 & 가격 (쿠팡형 시인성 높은 제목·할인·가격) */}
                    <div className="flex flex-1 flex-col justify-between" style={{ padding: "26px" }}>
                      <div>
                        <h3
                          className="line-clamp-2"
                          style={{
                            fontSize: "23px",
                            fontWeight: 800,
                            lineHeight: 1.38,
                            color: "var(--text-primary)",
                            wordBreak: "keep-all",
                          }}
                        >
                          {p.name}
                        </h3>
                        {p.subtitle && (
                          <p
                            className="mt-2.5 line-clamp-2"
                            style={{
                              fontSize: "17.5px",
                              lineHeight: 1.6,
                              color: "var(--text-muted)",
                              wordBreak: "keep-all",
                            }}
                          >
                            {p.subtitle}
                          </p>
                        )}
                      </div>

                      <div
                        className="mt-6 border-t pt-5"
                        style={{ borderColor: "var(--page-border-subtle)" }}
                      >
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          {discount > 0 && (
                            <span
                              className="text-rose-500"
                              style={{ fontSize: "22px", fontWeight: 900 }}
                            >
                              {discount}%
                            </span>
                          )}
                          <strong
                            className="tracking-tight"
                            style={{
                              fontSize: "28px",
                              fontWeight: 900,
                              color: "var(--text-primary)",
                            }}
                          >
                            {won(p.sale_price)}
                          </strong>
                          {p.regular_price > p.sale_price && (
                            <span
                              className="line-through"
                              style={{
                                fontSize: "18px",
                                fontWeight: 500,
                                color: "var(--text-muted)",
                              }}
                            >
                              {won(p.regular_price)}
                            </span>
                          )}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
                          <span
                            style={{
                              fontSize: "16px",
                              fontWeight: 700,
                              color: "var(--accent-gold)",
                            }}
                          >
                            ★{" "}
                            {p.is_living_talisman
                              ? `${p.duration_days || 30}일 매일 AI 처방`
                              : "고화질 원본 소장"}
                          </span>
                          <span
                            className="rounded-xl border transition group-hover:brightness-110"
                            style={{
                              padding: "9px 16px",
                              fontSize: "16px",
                              fontWeight: 800,
                              borderColor: "var(--page-border)",
                              color: "var(--text-primary)",
                              background: "var(--pill-bg)",
                            }}
                          >
                            상세 보기 · 발급
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. WHY UNSEINSIGHT 3-COLUMN TRUST SHOWCASE */}
        <section
          className="border-t"
          style={{
            borderColor: "var(--page-border-subtle)",
            background: "var(--page-surface)",
            paddingTop: "88px",
            paddingBottom: "88px",
          }}
        >
          <div style={WIDE_CONTAINER_STYLE}>
            <div className="mb-14 text-center">
              <span
                className="uppercase tracking-widest"
                style={{ fontSize: "17px", fontWeight: 800, color: "var(--accent-gold)" }}
              >
                WHY UNSEINSIGHT
              </span>
              <h2
                className="mt-3"
                style={{
                  fontFamily: "'Noto Serif KR', serif",
                  fontSize: "clamp(34px, 3vw, 44px)",
                  fontWeight: 700,
                  lineHeight: 1.3,
                  color: "var(--text-primary)",
                }}
              >
                왜 운세인사이트 부적은 다를까요?
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              <div
                className="rounded-3xl border transition hover:-translate-y-1"
                style={{
                  padding: "38px",
                  background: "var(--trust-card-bg)",
                  borderColor: "var(--page-border-subtle)",
                }}
              >
                <div
                  className="mb-6 inline-flex items-center justify-center rounded-2xl bg-amber-400/15"
                  style={{ width: "64px", height: "64px", fontSize: "34px" }}
                >
                  📱
                </div>
                <h3
                  style={{
                    fontSize: "24px",
                    fontWeight: 800,
                    lineHeight: 1.4,
                    color: "var(--text-primary)",
                    wordBreak: "keep-all",
                  }}
                >
                  1080×1920 초고화질 잠금화면
                </h3>
                <p
                  className="mt-4"
                  style={{
                    fontSize: "19px",
                    lineHeight: 1.75,
                    color: "var(--text-secondary)",
                    wordBreak: "keep-all",
                  }}
                >
                  스마트폰 화면 비율에 완벽하게 맞춘 고해상도 금박 디자인과 선명한 전통 낙관이 합성되어 소장 가치를 높입니다.
                </p>
              </div>

              <div
                className="rounded-3xl border transition hover:-translate-y-1"
                style={{
                  padding: "38px",
                  background: "var(--trust-card-bg)",
                  borderColor: "var(--page-border-subtle)",
                }}
              >
                <div
                  className="mb-6 inline-flex items-center justify-center rounded-2xl bg-amber-400/15"
                  style={{ width: "64px", height: "64px", fontSize: "34px" }}
                >
                  ✨
                </div>
                <h3
                  style={{
                    fontSize: "24px",
                    fontWeight: 800,
                    lineHeight: 1.4,
                    color: "var(--text-primary)",
                    wordBreak: "keep-all",
                  }}
                >
                  30일간 매일 바뀌는 AI 마음 처방
                </h3>
                <p
                  className="mt-4"
                  style={{
                    fontSize: "19px",
                    lineHeight: 1.75,
                    color: "var(--text-secondary)",
                    wordBreak: "keep-all",
                  }}
                >
                  단순 그림 파일이 아닙니다. 매일 아침 그날의 일진과 사주 흐름에 맞춘 나만의 잠언과 실천 가이드가 새롭게 새겨집니다.
                </p>
              </div>

              <div
                className="rounded-3xl border transition hover:-translate-y-1"
                style={{
                  padding: "38px",
                  background: "var(--trust-card-bg)",
                  borderColor: "var(--page-border-subtle)",
                }}
              >
                <div
                  className="mb-6 inline-flex items-center justify-center rounded-2xl bg-amber-400/15"
                  style={{ width: "64px", height: "64px", fontSize: "34px" }}
                >
                  🔐
                </div>
                <h3
                  style={{
                    fontSize: "24px",
                    fontWeight: 800,
                    lineHeight: 1.4,
                    color: "var(--text-primary)",
                    wordBreak: "keep-all",
                  }}
                >
                  사주 오행 맞춤 &amp; 마이페이지 영구 소장
                </h3>
                <p
                  className="mt-4"
                  style={{
                    fontSize: "19px",
                    lineHeight: 1.75,
                    color: "var(--text-secondary)",
                    wordBreak: "keep-all",
                  }}
                >
                  내 사주의 부족한 오행에 맞춰 자동 배정되며, 결제 즉시 마이페이지 부적함에 보관되어 언제든 다시 저장할 수 있습니다.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 6. 1:1 DOSA BESPOKE BANNER */}
        <section
          id="dosa-bespoke"
          style={{
            ...WIDE_CONTAINER_STYLE,
            paddingTop: "72px",
            paddingBottom: "72px",
          }}
        >
          <div
            className="relative overflow-hidden rounded-[32px] border border-amber-400/30 text-white shadow-2xl"
            style={{
              padding: "clamp(32px, 4vw, 60px)",
              background: "var(--dosa-banner-bg)",
            }}
          >
            <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-amber-400/20 blur-3xl" />
            <div className="relative z-10 flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-4xl space-y-4">
                <span
                  className="inline-block rounded-full border border-amber-300/40 bg-amber-400/15 text-amber-200"
                  style={{ padding: "8px 20px", fontSize: "16px", fontWeight: 800 }}
                >
                  BESPOKE 1:1 DOSA STUDIO
                </span>
                <h2
                  style={{
                    fontFamily: "'Noto Serif KR', serif",
                    fontSize: "clamp(32px, 2.8vw, 42px)",
                    fontWeight: 700,
                    lineHeight: 1.32,
                    wordBreak: "keep-all",
                  }}
                >
                  내 사주와 고민에 꼭 맞춘 세상에 단 하나뿐인 부적
                </h2>
                <p
                  className="text-slate-200"
                  style={{ fontSize: "20px", lineHeight: 1.75, wordBreak: "keep-all" }}
                >
                  중요한 시험, 사업 계약, 가정의 평안 등 깊은 고민이 있으신가요? 전담 도사님이 직접 사주를 살펴 한자와 기원 문구, 인장까지 정성껏 빚어 마이페이지와 핸드폰으로 보내드립니다.
                </p>
              </div>
              <Link
                href="/fortune/consultation"
                className="inline-flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-r from-[#ebd083] to-[#c99535] text-[#121622] shadow-lg transition hover:brightness-105"
                style={{
                  height: "68px",
                  padding: "0 42px",
                  fontSize: "21px",
                  fontWeight: 800,
                }}
              >
                도사님 1:1 맞춤 부적 의뢰하기 →
              </Link>
            </div>
          </div>
        </section>

        {/* 7. FOOTER */}
        <footer
          className="border-t"
          style={{
            borderColor: "var(--page-border-subtle)",
            background: "var(--page-surface)",
            paddingTop: "44px",
            paddingBottom: "44px",
          }}
        >
          <div
            className="flex flex-col items-center justify-between gap-4 sm:flex-row"
            style={{
              ...WIDE_CONTAINER_STYLE,
              fontSize: "17px",
              color: "var(--text-muted)",
            }}
          >
            <div className="flex items-center gap-3">
              <span
                style={{
                  fontFamily: "'Noto Serif KR', serif",
                  fontSize: "22px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                }}
              >
                운세인사이트
              </span>
              <span>·</span>
              <span>초개인화 AI 명리 · 살아있는 디지털 부적 플랫폼</span>
            </div>
            <div className="flex items-center gap-6">
              <Link href="/home" className="hover:underline">
                홈으로
              </Link>
              <Link href="/mypage" className="hover:underline">
                마이페이지
              </Link>
              <span>© 2026 UNSEINSIGHT. All rights reserved.</span>
            </div>
          </div>
        </footer>

        {/* 8. INTERACTIVE QUICK-VIEW & REAL CHECKOUT MODAL */}
        {modalProduct && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modalProduct.name}
            onClick={closeModal}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[28px] border p-6 shadow-2xl sm:p-9"
              style={{
                background: "var(--modal-bg)",
                borderColor: "var(--page-border)",
                color: "var(--text-primary)",
              }}
            >
              <div
                className="flex items-center justify-between gap-3 border-b pb-5"
                style={{ borderColor: "var(--page-border-subtle)" }}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className="rounded-full bg-amber-400/20 font-bold text-amber-400"
                    style={{ padding: "6px 16px", fontSize: "16px" }}
                  >
                    {modalProduct.badge_text ||
                      CATEGORY_LABEL_MAP[getPrimaryCategoryKey(modalProduct)]}
                  </span>
                  <h3 style={{ fontSize: "26px", fontWeight: 800 }}>{modalProduct.name}</h3>
                </div>
                <div className="flex items-center gap-2.5">
                  <Link
                    href={`/store/${modalProduct.id}`}
                    className="hidden rounded-xl border font-bold transition hover:bg-white/10 sm:inline-flex"
                    style={{
                      padding: "10px 18px",
                      fontSize: "16.5px",
                      borderColor: "var(--page-border-subtle)",
                      color: "var(--accent-gold)",
                    }}
                  >
                    상세 페이지 ↗
                  </Link>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-xl border font-bold transition hover:bg-white/10"
                    style={{
                      padding: "10px 18px",
                      fontSize: "16.5px",
                      borderColor: "var(--page-border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    닫기
                  </button>
                </div>
              </div>

              <div className="mt-7 grid grid-cols-1 items-center gap-9 md:grid-cols-12">
                {/* 왼쪽: 9:16 부적 원본 / 잠금화면 토글 */}
                <div className="flex flex-col items-center md:col-span-5">
                  {modalViewMode === "original" ? (
                    <div
                      className="relative overflow-hidden rounded-2xl border-2 border-[#d4af37] bg-[#151412] shadow-2xl"
                      style={{ width: "240px", height: "420px" }}
                    >
                      {modalImgLoading || !modalImg ? (
                        <div
                          className="flex h-full items-center justify-center font-bold text-amber-200"
                          style={{ fontSize: "18px" }}
                        >
                          부적 합성 중…
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={modalImg}
                          alt={modalProduct.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                  ) : (
                    <div
                      className="relative overflow-hidden rounded-[34px] border-[5px] border-[#181e2c] bg-[#0d1322] text-white shadow-2xl"
                      style={{ width: "240px", height: "420px" }}
                    >
                      {modalImg && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={modalImg}
                          alt="잠금화면 적용 예시"
                          className="absolute inset-0 h-full w-full object-cover opacity-85"
                        />
                      )}
                      <div className="relative z-10 flex h-full flex-col justify-between p-4">
                        <div>
                          <div className="mx-auto mb-3 h-3.5 w-16 rounded-full bg-black/75" />
                          <div className="text-center drop-shadow">
                            <div
                              className="font-semibold text-amber-100"
                              style={{ fontSize: "14.5px" }}
                            >
                              12월 17일 목요일
                            </div>
                            <div
                              className="font-bold leading-tight"
                              style={{ fontSize: "44px" }}
                            >
                              09:00
                            </div>
                          </div>
                        </div>
                        <div className="rounded-xl border border-amber-300/30 bg-black/55 p-3.5 text-center backdrop-blur-md">
                          <div className="font-bold text-amber-300" style={{ fontSize: "13.5px" }}>
                            {userDisplayName}님 오늘의 AI 처방
                          </div>
                          <p
                            className="mt-1.5 text-amber-50"
                            style={{ fontSize: "14.5px", lineHeight: 1.5, wordBreak: "keep-all" }}
                          >
                            “서두르지 않는 한 걸음이 오늘의 재물과 복을 단단히 지킵니다.”
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div
                    className="mt-5 inline-flex rounded-full border p-1.5"
                    style={{
                      borderColor: "var(--page-border-subtle)",
                      background: "var(--pill-bg)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setModalViewMode("original")}
                      className="rounded-full font-bold transition"
                      style={
                        modalViewMode === "original"
                          ? {
                              padding: "10px 20px",
                              fontSize: "16.5px",
                              background: "var(--pill-active-bg)",
                              color: "var(--pill-active-text)",
                            }
                          : {
                              padding: "10px 20px",
                              fontSize: "16.5px",
                              color: "var(--text-muted)",
                            }
                      }
                    >
                      부적 원본
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalViewMode("lockscreen")}
                      className="rounded-full font-bold transition"
                      style={
                        modalViewMode === "lockscreen"
                          ? {
                              padding: "10px 20px",
                              fontSize: "16.5px",
                              background: "var(--pill-active-bg)",
                              color: "var(--pill-active-text)",
                            }
                          : {
                              padding: "10px 20px",
                              fontSize: "16.5px",
                              color: "var(--text-muted)",
                            }
                      }
                    >
                      잠금화면 적용 예시
                    </button>
                  </div>
                </div>

                {/* 오른쪽: 개인화 카피 & 실제 지갑 결제 박스 */}
                <div className="space-y-5 md:col-span-7">
                  <div>
                    <div
                      className="font-bold tracking-wider"
                      style={{ fontSize: "16.5px", color: "var(--accent-gold)" }}
                    >
                      {CATEGORY_LABEL_MAP[getPrimaryCategoryKey(modalProduct)]} ·{" "}
                      {modalProduct.duration_days || 30}일 수호
                    </div>
                    <h4
                      className="mt-2 whitespace-pre-line font-bold leading-snug"
                      style={{
                        fontFamily: "'Noto Serif KR', serif",
                        fontSize: "30px",
                        fontWeight: 700,
                      }}
                    >
                      {formatCopy(
                        modalProduct.modal_headline ||
                          "오직 {name}님만을 위해 빚은\n{days}일 살아있는 부적",
                        {
                          name: recipientName.trim() || userDisplayName,
                          days: modalProduct.duration_days || 30,
                          hanja: modalProduct.default_hanja || "剛",
                        },
                      )}
                    </h4>
                    <p
                      className="mt-3"
                      style={{
                        fontSize: "18px",
                        lineHeight: 1.7,
                        color: "var(--text-secondary)",
                        wordBreak: "keep-all",
                      }}
                    >
                      {formatCopy(
                        modalProduct.description ||
                          modalProduct.subtitle ||
                          "결제 즉시 워터마크 없는 1080×1920 고화질 원본과 매일 아침 AI 마음 처방이 제공됩니다.",
                        {
                          name: recipientName.trim() || userDisplayName,
                          month: new Date().getMonth() + 1,
                          element: "부족한 오행",
                          hanja: modalProduct.default_hanja || "剛",
                          days: modalProduct.duration_days || 30,
                        },
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <span
                      className="rounded-full border font-semibold"
                      style={{
                        padding: "7px 16px",
                        fontSize: "16px",
                        borderColor: "var(--page-border)",
                        color: "var(--accent-gold)",
                      }}
                    >
                      ✓ 1080×1920 고화질 PNG
                    </span>
                    <span
                      className="rounded-full border font-semibold"
                      style={{
                        padding: "7px 16px",
                        fontSize: "16px",
                        borderColor: "var(--page-border)",
                        color: "var(--accent-gold)",
                      }}
                    >
                      ✓ {modalProduct.duration_days || 30}일 매일 AI 마음 처방
                    </span>
                    <span
                      className="rounded-full border font-semibold"
                      style={{
                        padding: "7px 16px",
                        fontSize: "16px",
                        borderColor: "var(--page-border)",
                        color: "var(--accent-gold)",
                      }}
                    >
                      ✓ 공식 인장 날인
                    </span>
                  </div>

                  {modalError && (
                    <p
                      className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 font-bold text-rose-300"
                      style={{ fontSize: "16.5px" }}
                    >
                      {modalError}
                    </p>
                  )}
                  {modalNotice && (
                    <p
                      className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 font-bold text-emerald-300"
                      style={{ fontSize: "16.5px" }}
                    >
                      {modalNotice}
                    </p>
                  )}

                  <div
                    className="space-y-4 rounded-2xl border p-6"
                    style={{
                      background: "var(--modal-panel)",
                      borderColor: "var(--page-border-subtle)",
                    }}
                  >
                    <div
                      className="flex items-baseline justify-between border-b pb-4"
                      style={{ borderColor: "var(--page-border-subtle)" }}
                    >
                      <div>
                        <div style={{ fontSize: "19px", fontWeight: 800 }}>
                          {modalProduct.duration_days || 30}일 이용권 · 고화질 원본 포함
                        </div>
                        <div
                          className="mt-1"
                          style={{ fontSize: "16px", color: "var(--text-muted)" }}
                        >
                          결제 즉시 워터마크 제거 및 다운로드
                        </div>
                      </div>
                      <div className="text-right">
                        {modalProduct.regular_price > modalPrice && (
                          <span
                            className="mr-2 line-through"
                            style={{ fontSize: "17px", color: "var(--text-muted)" }}
                          >
                            {won(modalProduct.regular_price)}
                          </span>
                        )}
                        <strong
                          className="font-black"
                          style={{ fontSize: "30px", color: "var(--accent-gold)" }}
                        >
                          {won(modalPrice)}
                        </strong>
                      </div>
                    </div>

                    {purchasedInfo ? (
                      <div className="grid gap-3">
                        <button
                          type="button"
                          disabled={downloading}
                          onClick={() => void handleDownloadHighRes()}
                          className="w-full rounded-xl font-extrabold shadow-lg transition hover:brightness-105"
                          style={{
                            padding: "18px 20px",
                            fontSize: "20px",
                            background: "var(--accent-cta-bg)",
                            color: "var(--accent-cta-text)",
                          }}
                        >
                          {downloading ? "고화질 저장 중…" : "고화질 부적 원본 저장하기 (PNG)"}
                        </button>
                        {purchasedInfo.livingTalismanId && (
                          <Link
                            href={`/fortune/talisman/${purchasedInfo.livingTalismanId}`}
                            className="flex items-center justify-center rounded-xl border font-bold"
                            style={{
                              padding: "16px 20px",
                              fontSize: "18px",
                              borderColor: "var(--page-border)",
                              color: "var(--accent-gold)",
                            }}
                          >
                            30일 매일 마음 처방 열기 →
                          </Link>
                        )}
                      </div>
                    ) : walletState === "guest" ? (
                      <div className="space-y-3">
                        <p
                          style={{
                            fontSize: "17.5px",
                            lineHeight: 1.6,
                            color: "var(--text-secondary)",
                          }}
                        >
                          로그인하시면 보유 잔액으로 바로 결제하고 마이페이지에서 언제든 다시 저장할 수 있습니다.
                        </p>
                        <Link
                          href="/mypage#wallet"
                          className="flex w-full items-center justify-center rounded-xl font-extrabold shadow-lg"
                          style={{
                            padding: "18px 20px",
                            fontSize: "20px",
                            background: "var(--accent-cta-bg)",
                            color: "var(--accent-cta-text)",
                          }}
                        >
                          로그인하고 부적 발급받기
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div>
                          <label
                            htmlFor="modal-recipient-name"
                            className="block font-bold"
                            style={{ fontSize: "16.5px", color: "var(--text-muted)" }}
                          >
                            받으실 분 이름 (선택 · 비우면 {userDisplayName}님 기준)
                          </label>
                          <input
                            id="modal-recipient-name"
                            type="text"
                            value={recipientName}
                            onChange={(e) => setRecipientName(e.target.value)}
                            placeholder={`예: ${userDisplayName}`}
                            className="mt-2 w-full rounded-xl border px-4 py-3.5 outline-none"
                            style={{
                              fontSize: "18px",
                              background: "var(--pill-bg)",
                              borderColor: "var(--page-border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          />
                        </div>

                        <div
                          className="flex items-center justify-between"
                          style={{ fontSize: "18px" }}
                        >
                          <span style={{ color: "var(--text-secondary)" }}>내 보유 잔액</span>
                          <span className="font-extrabold text-[#4f83ff]">
                            {walletState === "loading" ? "조회 중…" : won(totalBalance)}
                            {totalBalance > 0 && (
                              <button
                                type="button"
                                onClick={() => setEditingWalletUse((v) => !v)}
                                className="ml-2.5 underline"
                                style={{ fontSize: "16.5px", color: "var(--text-muted)" }}
                              >
                                변경
                              </button>
                            )}
                          </span>
                        </div>

                        {editingWalletUse && (
                          <input
                            type="number"
                            min={0}
                            max={Math.min(totalBalance, modalPrice)}
                            step={100}
                            value={walletUseInput}
                            onChange={(e) =>
                              setWalletUseInput(Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-full rounded-lg border px-4 py-3"
                            style={{
                              fontSize: "18px",
                              background: "var(--pill-bg)",
                              borderColor: "var(--page-border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          />
                        )}

                        {!pendingOrder ? (
                          <button
                            type="button"
                            disabled={busy || walletState === "loading"}
                            onClick={() => void handleCreateOrder()}
                            className="w-full rounded-xl font-extrabold shadow-lg transition hover:brightness-105"
                            style={{
                              padding: "18px 20px",
                              fontSize: "20px",
                              background: "var(--accent-cta-bg)",
                              color: "var(--accent-cta-text)",
                            }}
                          >
                            {busy
                              ? "결제 처리 중…"
                              : cashDiff === 0
                                ? `${won(modalPrice)} 결제하고 즉시 발급받기`
                                : `잔액 ${won(safeWalletUse)} + 추가 ${won(cashDiff)} 결제`}
                          </button>
                        ) : (
                          <div className="flex gap-2.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleConfirmPendingOrder()}
                              className="flex-1 rounded-xl font-extrabold shadow-lg"
                              style={{
                                padding: "18px 20px",
                                fontSize: "19px",
                                background: "var(--accent-cta-bg)",
                                color: "var(--accent-cta-text)",
                              }}
                            >
                              {busy ? "발급 중…" : "추가 결제 승인 및 발급"}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setPendingOrder(null)}
                              className="rounded-xl border font-bold"
                              style={{
                                padding: "18px 24px",
                                fontSize: "18px",
                                borderColor: "var(--page-border-subtle)",
                                color: "var(--text-secondary)",
                              }}
                            >
                              취소
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {toastMsg && (
          <div
            className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full border border-amber-400/40 bg-[#101729]/95 px-7 py-4 font-bold text-amber-100 shadow-2xl backdrop-blur-md"
            style={{ fontSize: "18px" }}
          >
            {toastMsg}
          </div>
        )}
        </div>
      </div>

      {/* 표준 style 태그 사용 (Next.js 16 App Router + Turbopack에서 100% 적용 보장) */}
      <style>{`
        /* 상단 공통 헤더를 스크롤 시 상단에 고정해 왼쪽 사이드바와 빈틈없이 연결 */
        .unse-store-header-wrap {
          position: sticky;
          top: 0;
          z-index: 40;
        }
        .unse-store-mobile-menu-bar {
          display: flex;
          align-items: center;
          gap: 10px;
          border-bottom: 1px solid #e6edf7;
          background-color: #ffffff;
          padding: 8px 16px;
        }
        @media (min-width: 768px) {
          .unse-store-mobile-menu-bar {
            display: none;
          }
        }
        .unse-store-shell {
          display: flex;
          align-items: flex-start;
          width: 100%;
          min-width: 0;
        }
        @media (min-width: 1280px) and (max-width: 1759px) {
          .unse-store-shell.is-sidebar-open .unse-store-product-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (min-width: 1024px) and (max-width: 1560px) {
          .unse-store-shell.is-sidebar-open .unse-store-hero-showcase {
            transform: scale(0.84);
            transform-origin: center center;
          }
        }

        /* 상단 공통 헤더 내부 폭도 쇼핑몰 본문(1840px)에 맞춰 시원하게 확장 */
        .unse-store-header-wrap header > div {
          max-width: 1840px !important;
          padding-left: clamp(20px, 3vw, 56px) !important;
          padding-right: clamp(20px, 3vw, 56px) !important;
        }

        .unse-lattice {
          background-image: radial-gradient(
            circle at 1px 1px,
            rgba(212, 175, 55, 0.12) 1px,
            transparent 0
          );
          background-size: 28px 28px;
        }

        .unse-boutique-card {
          background: var(--card-bg);
          border: 1px solid var(--page-border-subtle);
          box-shadow: var(--card-shadow);
          transition:
            transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
            border-color 0.32s ease,
            box-shadow 0.32s ease;
        }
        .unse-boutique-card:hover {
          transform: translateY(-6px);
          border-color: var(--accent-gold);
          box-shadow: 0 24px 48px rgba(212, 166, 68, 0.18);
        }

        @keyframes unseTalismanFloat {
          0%,
          100% {
            transform: translateY(0px) rotate(-4deg);
          }
          50% {
            transform: translateY(-10px) rotate(-2.5deg);
          }
        }
        .unse-hero-float {
          animation: unseTalismanFloat 5.5s ease-in-out infinite;
        }

        .unse-red-seal {
          border: 1.5px solid #b91c1c;
          color: #b91c1c;
          background: rgba(255, 245, 240, 0.85);
          font-family: "Noto Serif KR", serif;
          font-weight: 900;
          line-height: 1.05;
          letter-spacing: -0.04em;
        }
      `}</style>
    </>
  );
}
