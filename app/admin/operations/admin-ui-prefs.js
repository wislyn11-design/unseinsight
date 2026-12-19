export const ADMIN_UI_STORAGE_KEY = "unseinsight_admin_ui_prefs_v1";
export const ADMIN_UI_PREFS_EVENT = "unseinsight-admin-ui-prefs-changed";

export const FONT_SIZE_PRESETS = [
  { size: 16, label: "보통", desc: "16px" },
  { size: 20, label: "크게", desc: "20px" },
  { size: 24, label: "매우 크게", desc: "24px" },
  { size: 28, label: "특대", desc: "28px" },
  { size: 32, label: "최대", desc: "32px" },
];

export const THEME_PRESETS = {
  navy: {
    id: "navy",
    label: "다크 네이비 (기본)",
    desc: "짙은 남색 바탕에 민트 포인트",
    isDark: true,
    bg: "#0a1120",
    sidebar: "#0e182b",
    panel: "#111c30",
    surface: "#0d1627",
    inputBg: "#0b1322",
    border: "#334763",
    text: "#f6f9fc",
    muted: "#c8d6e8",
    hover: "#1c2d48",
    activeBg: "#165c4e",
    activeText: "#e8fff5",
    accent: "#7deac2",
    accentText: "#07251e",
    primaryBg: "#166a58",
    primaryBorder: "#27947d",
    primaryText: "#ffffff",
    priceAccent: "#8af3cc",
  },
  white: {
    id: "white",
    label: "밝은 화이트",
    desc: "흰색 바탕에 진한 검정 글씨 (주간 권장)",
    isDark: false,
    bg: "#f2f5fa",
    sidebar: "#ffffff",
    panel: "#ffffff",
    surface: "#f7f9fc",
    inputBg: "#ffffff",
    border: "#c7d3e3",
    text: "#0f172a",
    muted: "#475569",
    hover: "#e9f0fb",
    activeBg: "#1d4ed8",
    activeText: "#ffffff",
    accent: "#1d4ed8",
    accentText: "#ffffff",
    primaryBg: "#1d4ed8",
    primaryBorder: "#1e40af",
    primaryText: "#ffffff",
    priceAccent: "#1d4ed8",
  },
  cream: {
    id: "cream",
    label: "따뜻한 크림",
    desc: "눈부심이 적은 미색 바탕에 짙은 먹색 글씨",
    isDark: false,
    bg: "#f5f1e8",
    sidebar: "#fbf8f1",
    panel: "#fffdf8",
    surface: "#f7f3e9",
    inputBg: "#ffffff",
    border: "#d5cbb8",
    text: "#1a231f",
    muted: "#4f5b55",
    hover: "#ece5d6",
    activeBg: "#174f41",
    activeText: "#ffffff",
    accent: "#174f41",
    accentText: "#ffffff",
    primaryBg: "#174f41",
    primaryBorder: "#103b30",
    primaryText: "#ffffff",
    priceAccent: "#155e4c",
  },
  contrast: {
    id: "contrast",
    label: "고대비 블랙",
    desc: "완전 검정 바탕에 선명한 흰 글씨 · 노랑 강조",
    isDark: true,
    bg: "#000000",
    sidebar: "#09090b",
    panel: "#111114",
    surface: "#0a0a0d",
    inputBg: "#000000",
    border: "#52525b",
    text: "#ffffff",
    muted: "#e4e4e7",
    hover: "#27272a",
    activeBg: "#facc15",
    activeText: "#09090b",
    accent: "#facc15",
    accentText: "#09090b",
    primaryBg: "#facc15",
    primaryBorder: "#eab308",
    primaryText: "#09090b",
    priceAccent: "#fde047",
  },
};

export const DEFAULT_ADMIN_UI_PREFS = {
  fontSize: 18,
  fontWeight: "normal", // normal | bold
  lineHeight: "normal", // normal | relaxed
  themeId: "navy",      // navy | white | cream | contrast | custom
  customColors: {
    bg: "#0a1120",
    panel: "#111c30",
    text: "#f6f9fc",
    accent: "#7deac2",
  },
  updatedAt: 0,
};

function isHexColor(value) {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function getLuminance(hex) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function normalizeAdminUiPrefs(raw) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ADMIN_UI_PREFS };
  const fontSize = Math.max(14, Math.min(34, Math.round(Number(raw.fontSize) || DEFAULT_ADMIN_UI_PREFS.fontSize)));
  const fontWeight = raw.fontWeight === "bold" ? "bold" : "normal";
  const lineHeight = raw.lineHeight === "relaxed" ? "relaxed" : "normal";
  const themeId =
    raw.themeId === "custom" || THEME_PRESETS[raw.themeId]
      ? raw.themeId
      : DEFAULT_ADMIN_UI_PREFS.themeId;

  const c = raw.customColors || {};
  const customColors = {
    bg: isHexColor(c.bg) ? c.bg : DEFAULT_ADMIN_UI_PREFS.customColors.bg,
    panel: isHexColor(c.panel) ? c.panel : DEFAULT_ADMIN_UI_PREFS.customColors.panel,
    text: isHexColor(c.text) ? c.text : DEFAULT_ADMIN_UI_PREFS.customColors.text,
    accent: isHexColor(c.accent) ? c.accent : DEFAULT_ADMIN_UI_PREFS.customColors.accent,
  };

  return {
    fontSize,
    fontWeight,
    lineHeight,
    themeId,
    customColors,
    updatedAt: Number(raw.updatedAt) || 0,
  };
}

export function readLocalAdminUiPrefs() {
  if (typeof window === "undefined") return { ...DEFAULT_ADMIN_UI_PREFS };
  try {
    const raw = window.localStorage.getItem(ADMIN_UI_STORAGE_KEY);
    return raw ? normalizeAdminUiPrefs(JSON.parse(raw)) : { ...DEFAULT_ADMIN_UI_PREFS };
  } catch {
    return { ...DEFAULT_ADMIN_UI_PREFS };
  }
}

export function writeLocalAdminUiPrefs(prefs) {
  const normalized = normalizeAdminUiPrefs({ ...prefs, updatedAt: prefs.updatedAt || Date.now() });
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ADMIN_UI_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // storage quota 무시
    }
    window.dispatchEvent(new CustomEvent(ADMIN_UI_PREFS_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function buildAdminUiStyleVars(prefsInput) {
  const prefs = normalizeAdminUiPrefs(prefsInput);
  let palette;

  if (prefs.themeId === "custom") {
    const { bg, panel, text, accent } = prefs.customColors;
    const isDark = getLuminance(bg) < 0.5;
    const accentIsLight = getLuminance(accent) > 0.55;
    palette = {
      isDark,
      bg,
      sidebar: panel,
      panel,
      surface: bg,
      inputBg: isDark ? bg : "#ffffff",
      border: isDark ? "#475569" : "#cbd5e1",
      text,
      muted: isDark ? "#cbd5e1" : "#475569",
      hover: isDark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.07)",
      activeBg: accent,
      activeText: accentIsLight ? "#09090b" : "#ffffff",
      accent,
      accentText: accentIsLight ? "#09090b" : "#ffffff",
      primaryBg: accent,
      primaryBorder: accent,
      primaryText: accentIsLight ? "#09090b" : "#ffffff",
      priceAccent: accent,
    };
  } else {
    palette = THEME_PRESETS[prefs.themeId] || THEME_PRESETS.navy;
  }

  const darkBadges = {
    "--ops-badge-mint-bg": "#14443b",
    "--ops-badge-mint-text": "#96f7d2",
    "--ops-badge-warn-bg": "#463313",
    "--ops-badge-warn-text": "#ffe094",
    "--ops-badge-danger-bg": "#4d1d2a",
    "--ops-badge-danger-text": "#ffb3c4",
    "--ops-badge-muted-bg": "#22314a",
    "--ops-badge-muted-text": "#d4e2f3",
    "--ops-alert-ok-bg": "#10352d",
    "--ops-alert-ok-border": "#297a66",
    "--ops-alert-ok-text": "#c2fae4",
    "--ops-alert-err-bg": "#3a1721",
    "--ops-alert-err-border": "#8f3046",
    "--ops-alert-err-text": "#ffc2cf",
    "--ops-danger-bg": "#4d1d2a",
    "--ops-danger-border": "#8f354c",
    "--ops-danger-text": "#ffd0da",
  };

  const lightBadges = {
    "--ops-badge-mint-bg": "#dcfce7",
    "--ops-badge-mint-text": "#166534",
    "--ops-badge-warn-bg": "#fef3c7",
    "--ops-badge-warn-text": "#92400e",
    "--ops-badge-danger-bg": "#fee2e2",
    "--ops-badge-danger-text": "#991b1b",
    "--ops-badge-muted-bg": "#e2e8f0",
    "--ops-badge-muted-text": "#1e293b",
    "--ops-alert-ok-bg": "#ecfdf5",
    "--ops-alert-ok-border": "#6ee7b7",
    "--ops-alert-ok-text": "#065f46",
    "--ops-alert-err-bg": "#fef2f2",
    "--ops-alert-err-border": "#fca5a5",
    "--ops-alert-err-text": "#991b1b",
    "--ops-danger-bg": "#fee2e2",
    "--ops-danger-border": "#f87171",
    "--ops-danger-text": "#991b1b",
  };

  return {
    "--ops-font-size": `${prefs.fontSize}px`,
    "--ops-font-weight": prefs.fontWeight === "bold" ? "700" : "500",
    "--ops-line-height": prefs.lineHeight === "relaxed" ? "1.75" : "1.55",
    "--ops-bg": palette.bg,
    "--ops-sidebar": palette.sidebar,
    "--ops-panel": palette.panel,
    "--ops-surface": palette.surface,
    "--ops-input-bg": palette.inputBg,
    "--ops-border": palette.border,
    "--ops-text": palette.text,
    "--ops-muted": palette.muted,
    "--ops-hover": palette.hover,
    "--ops-active-bg": palette.activeBg,
    "--ops-active-text": palette.activeText,
    "--ops-accent": palette.accent,
    "--ops-accent-text": palette.accentText,
    "--ops-primary-bg": palette.primaryBg,
    "--ops-primary-border": palette.primaryBorder,
    "--ops-primary-text": palette.primaryText,
    "--ops-price-accent": palette.priceAccent,
    ...(palette.isDark ? darkBadges : lightBadges),
  };
}