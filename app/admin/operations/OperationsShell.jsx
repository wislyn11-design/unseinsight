"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import {
  ADMIN_UI_PREFS_EVENT,
  DEFAULT_ADMIN_UI_PREFS,
  buildAdminUiStyleVars,
  normalizeAdminUiPrefs,
  readLocalAdminUiPrefs,
  writeLocalAdminUiPrefs,
} from "./admin-ui-prefs";
import styles from "./Operations.module.css";

const SIDEBAR_WIDTH_STORAGE_KEY = "unseinsight_admin_sidebar_width_v1";
const MIN_SIDEBAR_WIDTH = 220;
const MAX_SIDEBAR_WIDTH = 560;

const CORE_MENU = [
  { key: "overview", label: "운영 현황", href: "/admin/operations", icon: "overview" },
  { key: "billing", label: "결제 · 매출 관리", href: "/admin/operations/billing", icon: "coin" },
  { key: "members", label: "회원 관리", href: "/admin/operations/members", icon: "members" },
  { key: "advisers", label: "도사님 관리", href: "/admin/operations/members?tab=advisers", icon: "spark" },
  { key: "consult", label: "상담 관리", href: "/admin/operations/consult", icon: "consult" },
];

const STATS_SUBMENU = [
  { key: "logs", label: "로그 정보", href: "/admin/operations/logs" },
  { key: "ai", label: "AI 풀이", href: "/admin/operations/stats" },
  { key: "seolhwa", label: "설화 상담 · 학습", href: "/admin/operations/seolhwa" },
];

const FORTUNE_CHAPTERS = [
  {
    key: "fortune-today",
    label: "오늘의 나침반",
    icon: "sun",
    items: [
      { key: "wait", label: "대기 페이지 관리", href: "/admin/fortune-wait" },
      { key: "config", label: "문구 · 노출 관리", href: "/admin/operations/fortune/today" },
    ],
  },
  {
    key: "fortune-saju",
    label: "사주총평",
    icon: "book",
    items: [{ key: "config", label: "사주총평 관리", href: "/admin/operations/fortune/saju" }],
  },
  {
    key: "fortune-wealth",
    label: "재물운",
    icon: "coin",
    items: [{ key: "config", label: "재물운 관리", href: "/admin/operations/fortune/wealth" }],
  },
  {
    key: "fortune-children",
    label: "자녀운",
    icon: "heart",
    items: [{ key: "config", label: "자녀운 관리", href: "/admin/operations/fortune/children" }],
  },
  {
    key: "fortune-compatibility",
    label: "궁합",
    icon: "pair",
    items: [{ key: "config", label: "궁합 관리", href: "/admin/operations/fortune/compatibility" }],
  },
  {
    key: "fortune-face",
    label: "관상",
    icon: "eye",
    items: [{ key: "config", label: "관상 관리", href: "/admin/operations/fortune/face" }],
  },
  {
    key: "fortune-tojeong",
    label: "토정비결",
    icon: "scroll",
    items: [{ key: "config", label: "토정비결 관리", href: "/admin/operations/fortune/tojeong" }],
  },
];

const SHOP_TALISMAN_SUBMENU = [
  { key: "studio", label: "부적 제작 · 발송", href: "/admin/operations/talisman?tab=studio" },
  { key: "auto", label: "운세별 자동 부적", href: "/admin/operations/talisman?tab=auto" },
  { key: "products", label: "부적 상품 관리", href: "/admin/operations/talisman?tab=products" },
  { key: "overview", label: "발급 · 구독 현황", href: "/admin/operations/talisman?tab=overview" },
  { key: "prescriptions", label: "30일 처방 검수", href: "/admin/operations/talisman?tab=prescriptions" },
];


const SETTINGS_SUBMENU = [
  { key: "display", label: "화면 설정 (글씨 · 색상)", href: "/admin/operations/settings" },
];

const icons = {
  overview: "M4 19h16 M6 16v-4m6 4V8m6 8V4",
  fortune: "M4 5h16v11H4z M9 20h6m-3-4v4",
  members: "M16 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2",
  signup: "M15 7a3 3 0 1 0-6 0 3 3 0 0 0 6 0ZM4 19a7 7 0 0 1 11-5m4-1v8m-4-4h8",
  consult: "M20 11a8 8 0 0 1-8 8H5l1-4a8 8 0 1 1 14-4Z",
  spark: "M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z",
  sun: "M12 4v2m0 12v2M4 12h2m12 0h2m-2.9-5.1-1.4 1.4M8.3 15.7l-1.4 1.4m0-10.2 1.4 1.4m7.4 7.4 1.4 1.4M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Zm0 0v14",
  coin: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4v8m-2.5-6h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3H15",
  heart: "M12 20s-7-4.4-8.5-9A5 5 0 0 1 12 6.8 5 5 0 0 1 20.5 11C19 15.6 12 20 12 20Z",
  pair: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7 1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3 20v-1a5 5 0 0 1 10 0v1m2 0v-1a4 4 0 0 1 6-3.4",
  eye: "M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  scroll: "M6 4h12v16H6z M9 8h6M9 12h6M9 16h4",
  shop: "M4 9h16l-1.5 11h-13L4 9Zm3 0V7a5 5 0 0 1 10 0v2",
  talisman: "M7 3h10a1 1 0 0 1 1 1v16l-6-3-6 3V4a1 1 0 0 1 1-1Zm5 4v5m-2.5-2.5h5",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-2a7.5 7.5 0 0 0 0-2l2-1.5-2-3.5-2.3.9a7.3 7.3 0 0 0-1.7-1L15 3.5h-6l-.4 2.4a7.3 7.3 0 0 0-1.7 1L4.6 6l-2 3.5 2 1.5a7.5 7.5 0 0 0 0 2l-2 1.5 2 3.5 2.3-.9a7.3 7.3 0 0 0 1.7 1l.4 2.4h6l.4-2.4a7.3 7.3 0 0 0 1.7-1l2.3.9 2-3.5-2-1.5Z",
};

export function OperationsIcon({ name }) {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name] || icons.spark} />
    </svg>
  );
}

export function useOperator() {
  const [db] = useState(createClient);
  const [access, setAccess] = useState({
    status: "loading",
    consultLink: "/admin/operations/consult",
    user: null,
  });

  useEffect(() => {
    let active = true;
    let generation = 0;
    const consultLink = "/admin/operations/consult";

    async function verify() {
      const request = ++generation;
      function update(status, link = consultLink, user = null) {
        if (active && request === generation) {
          setAccess({ status, consultLink: link, user });
        }
      }

      try {
        const { data: auth, error: authError } = await db.auth.getUser();
        if (!auth?.user && (!authError || authError.name === "AuthSessionMissingError")) {
          update("login");
          return;
        }
        if (authError) throw authError;
        const userId = auth.user.id;
        const { data: operator, error } = await db
          .from("consult_admins")
          .select("user_id")
          .eq("user_id", userId)
          .maybeSingle();
        if (error) throw error;
        if (!operator) {
          update("forbidden");
          return;
        }

        const { data: adviser } = await db
          .from("dosa_chat_advisers")
          .select("user_id")
          .eq("user_id", userId)
          .eq("active", true)
          .maybeSingle();
        update("ready", adviser ? "/consult/me" : consultLink, auth.user);
      } catch {
        update("error");
      }
    }

    void verify();
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        generation++;
        setAccess({ status: "login", consultLink, user: null });
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [db]);

  return { db, ...access };
}

const accessMessages = {
  loading: "운영자 권한을 확인하고 있어요.",
  login: "운영자 계정으로 로그인해 주세요.",
  forbidden: "운영자 권한이 필요한 페이지입니다.",
  error: "운영자 권한을 확인하지 못했습니다. 잠시 후 다시 열어 주세요.",
};

export default function OperationsShell({ section, subSection = "", title, access, children }) {
  const [openChapter, setOpenChapter] = useState(
    section?.startsWith("fortune-") ? section : "",
  );
  const [statsOpen, setStatsOpen] = useState(true);
  const [shopOpen, setShopOpen] = useState(true);
  const [talismanOpen, setTalismanOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [uiPrefs, setUiPrefs] = useState(DEFAULT_ADMIN_UI_PREFS);

  // 왼쪽 메뉴 너비 드래그 조절 상태
  const [sidebarWidth, setSidebarWidth] = useState(null);
  const [isResizing, setIsResizing] = useState(false);

  // 저장된 화면 설정 & 사이드바 너비 불러오기
  useEffect(() => {
    setUiPrefs(readLocalAdminUiPrefs());

    try {
      const savedWidth = Number(window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY));
      if (Number.isFinite(savedWidth) && savedWidth >= MIN_SIDEBAR_WIDTH && savedWidth <= MAX_SIDEBAR_WIDTH) {
        setSidebarWidth(savedWidth);
      }
    } catch {
      // storage 접근 불가 시 기본 너비 사용
    }

    const handleChange = (event) => {
      if (event?.detail) {
        setUiPrefs(normalizeAdminUiPrefs(event.detail));
      } else {
        setUiPrefs(readLocalAdminUiPrefs());
      }
    };

    window.addEventListener(ADMIN_UI_PREFS_EVENT, handleChange);
    window.addEventListener("storage", handleChange);
    return () => {
      window.removeEventListener(ADMIN_UI_PREFS_EVENT, handleChange);
      window.removeEventListener("storage", handleChange);
    };
  }, []);

  // 마우스 드래그로 왼쪽 메뉴 너비 실시간 조절
  useEffect(() => {
    if (!isResizing) return;

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    let latestWidth = null;

    const handleMove = (event) => {
      const maxAllowed = Math.min(MAX_SIDEBAR_WIDTH, Math.floor(window.innerWidth * 0.5));
      const nextWidth = Math.max(MIN_SIDEBAR_WIDTH, Math.min(maxAllowed, Math.round(event.clientX)));
      latestWidth = nextWidth;
      setSidebarWidth(nextWidth);
    };

    const handleUp = () => {
      setIsResizing(false);
      if (latestWidth !== null) {
        try {
          window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(latestWidth));
        } catch {
          // 저장 실패 무시
        }
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [isResizing]);

  const resetSidebarWidth = () => {
    setSidebarWidth(null);
    try {
      window.localStorage.removeItem(SIDEBAR_WIDTH_STORAGE_KEY);
    } catch {
      // 무시
    }
  };

  // 관리자 계정(Supabase user_metadata)에 저장된 설정이 더 최신이면 자동 동기화
  useEffect(() => {
    const remoteRaw = access?.user?.user_metadata?.admin_ui_prefs;
    if (!remoteRaw) return;
    const remote = normalizeAdminUiPrefs(remoteRaw);
    const local = readLocalAdminUiPrefs();
    if (remote.updatedAt > local.updatedAt) {
      const synced = writeLocalAdminUiPrefs(remote);
      setUiPrefs(synced);
    }
  }, [access?.user]);

  useEffect(() => {
    if (section?.startsWith("fortune-")) setOpenChapter(section);
    if (section === "talisman") {
      setShopOpen(true);
      setTalismanOpen(true);
    }
    if (section === "stats") setStatsOpen(true);
    if (section === "settings") setSettingsOpen(true);
  }, [section]);

  const shellStyle = useMemo(() => {
    const vars = buildAdminUiStyleVars(uiPrefs);
    if (sidebarWidth !== null) {
      vars["--ops-sidebar-width"] = `${sidebarWidth}px`;
    }
    return vars;
  }, [uiPrefs, sidebarWidth]);

  return (
    <div className={styles.shell} style={shellStyle}>
      <aside className={styles.sidebar}>
        <Link href={access.status === "ready" ? "/admin/operations" : "/home"} className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">☉</span>운세인사이트 관리자
        </Link>

        {access.status === "ready" && (
          <nav className={styles.nav} aria-label="운영자 메뉴">
            {/* 1. 기본 운영 메뉴 */}
            <p className={styles.sectionLabel}>기본 운영</p>
            <Link
              href="/admin/operations"
              aria-current={section === "overview" ? "page" : undefined}
            >
              <OperationsIcon name="overview" />
              운영 현황
            </Link>

            {/* 운영 현황 바로 아래: 서비스 통계 > 로그 정보 / AI 풀이 */}
            <div className={styles.navGroup}>
              <button
                type="button"
                aria-expanded={statsOpen}
                onClick={() => setStatsOpen((prev) => !prev)}
                className={`${styles.navGroupButton} ${section === "stats" ? styles.navGroupActive : ""}`}
              >
                <span className={styles.navGroupLabel}>
                  <OperationsIcon name="overview" />
                  서비스 통계
                </span>
                <span className={styles.chevron} aria-hidden="true">
                  {statsOpen ? "▾" : "▸"}
                </span>
              </button>

              {statsOpen && (
                <div className={styles.subNav}>
                  {STATS_SUBMENU.map((sub) => (
                    <Link
                      key={sub.key}
                      href={sub.href}
                      aria-current={section === "stats" && subSection === sub.key ? "page" : undefined}
                    >
                      {sub.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {CORE_MENU.filter((item) => item.key !== "overview").map((item) => (
              <Link
                key={item.key}
                href={item.key === "consult" ? access.consultLink : item.href}
                aria-current={section === item.key ? "page" : undefined}
              >
                <OperationsIcon name={item.icon} />
                {item.label}
              </Link>
            ))}

            {/* 2. 쇼핑몰 > 부적 > 서브메뉴 */}
            <p className={styles.sectionLabel}>쇼핑몰 관리</p>
            <div className={styles.navGroup}>
              <button
                type="button"
                aria-expanded={shopOpen}
                onClick={() => setShopOpen((prev) => !prev)}
                className={`${styles.navGroupButton} ${section === "talisman" ? styles.navGroupActive : ""}`}
              >
                <span className={styles.navGroupLabel}>
                  <OperationsIcon name="shop" />
                  쇼핑몰
                </span>
                <span className={styles.chevron} aria-hidden="true">
                  {shopOpen ? "▾" : "▸"}
                </span>
              </button>

              {shopOpen && (
                <div className={styles.subNav}>
                  <button
                    type="button"
                    aria-expanded={talismanOpen}
                    onClick={() => setTalismanOpen((prev) => !prev)}
                    className={`${styles.subGroupButton} ${section === "talisman" ? styles.subGroupActive : ""}`}
                  >
                    <span className={styles.navGroupLabel}>
                      <OperationsIcon name="talisman" />
                      부적
                    </span>
                    <span className={styles.chevron} aria-hidden="true">
                      {talismanOpen ? "▾" : "▸"}
                    </span>
                  </button>

                  {talismanOpen && (
                    <div className={styles.subNavDeep}>
                      {SHOP_TALISMAN_SUBMENU.map((sub) => (
                        <Link
                          key={sub.key}
                          href={sub.href}
                          aria-current={section === "talisman" && subSection === sub.key ? "page" : undefined}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. 운세별 관리 챕터 */}
            <p className={styles.sectionLabel}>운세별 관리</p>
            {FORTUNE_CHAPTERS.map((chapter) => {
              const isOpen = openChapter === chapter.key;
              const isCurrent =
                section === chapter.key || (section === "fortune" && chapter.key === "fortune-today");
              return (
                <div key={chapter.key} className={styles.navGroup}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenChapter((prev) => (prev === chapter.key ? "" : chapter.key))}
                    className={`${styles.navGroupButton} ${isCurrent ? styles.navGroupActive : ""}`}
                  >
                    <span className={styles.navGroupLabel}>
                      <OperationsIcon name={chapter.icon} />
                      {chapter.label}
                    </span>
                    <span className={styles.chevron} aria-hidden="true">
                      {isOpen ? "▾" : "▸"}
                    </span>
                  </button>

                  {isOpen && (
                    <div className={styles.subNav}>
                      {chapter.items.map((sub) => (
                        <Link
                          key={sub.key}
                          href={sub.href}
                          aria-current={isCurrent && subSection === sub.key ? "page" : undefined}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {/* 4. 관리자 개인 환경 설정 */}
            <p className={styles.sectionLabel}>시스템 · 화면</p>
            <div className={styles.navGroup}>
              <button
                type="button"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen((prev) => !prev)}
                className={`${styles.navGroupButton} ${section === "settings" ? styles.navGroupActive : ""}`}
              >
                <span className={styles.navGroupLabel}>
                  <OperationsIcon name="settings" />
                  설정
                </span>
                <span className={styles.chevron} aria-hidden="true">
                  {settingsOpen ? "▾" : "▸"}
                </span>
              </button>

              {settingsOpen && (
                <div className={styles.subNav}>
                  {SETTINGS_SUBMENU.map((sub) => (
                    <Link
                      key={sub.key}
                      href={sub.href}
                      aria-current={section === "settings" && subSection === sub.key ? "page" : undefined}
                    >
                      {sub.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </nav>
        )}

        <Link className={styles.home} href="/home">← 사이트 홈으로</Link>
      </aside>

      {/* 마우스 드래그용 메뉴 너비 조절 바 */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="왼쪽 메뉴 너비 조절 (드래그하여 조절, 더블클릭 시 초기화)"
        tabIndex={0}
        title="드래그하여 메뉴 너비 조절 (더블클릭 시 기본 너비로 초기화)"
        className={`${styles.resizer} ${isResizing ? styles.resizerActive : ""}`}
        onPointerDown={(e) => {
          e.preventDefault();
          setIsResizing(true);
        }}
        onDoubleClick={resetSidebarWidth}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            const current = sidebarWidth ?? 300;
            const delta = e.key === "ArrowRight" ? 20 : -20;
            const next = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, current + delta));
            setSidebarWidth(next);
            try {
              window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(next));
            } catch {
              // 무시
            }
          }
        }}
      >
        <span className={styles.resizerGrip} aria-hidden="true" />
      </div>

      <main
        className={styles.main}
        style={{ minWidth: 0, scrollbarGutter: "stable" }}
      >
        <header
          className={styles.heading}
          style={{ width: "100%", maxWidth: "1460px", boxSizing: "border-box" }}
        >
          <h1>{title}</h1>
        </header>
        {access.status === "ready" ? (
          <div
            data-admin-width-lock="1460"
            style={{ width: "100%", maxWidth: "1460px", minWidth: 0, boxSizing: "border-box" }}
          >
            {children}
          </div>
        ) : (
          <p role="status" className={styles.panel}>{accessMessages[access.status]}</p>
        )}
      </main>
    </div>
  );
}