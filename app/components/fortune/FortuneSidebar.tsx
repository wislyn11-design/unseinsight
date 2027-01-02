"use client";

import { isFortuneSectionVisible } from "@/app/lib/fortune/service-visibility";
import {
  openTojeongView,
  TOJEONG_2027_PATH,
  tojeongHref,
  useTojeongView,
} from "../../lib/fortune/tojeong-navigation";
import {
  COMPATIBILITY_PATH,
  COMPATIBILITY_VIEWS,
  compatibilityHref,
  useCompatibilityView,
} from "../../lib/fortune/compatibility-navigation";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ChevronDown, Menu } from "lucide-react";

type IconName =
  | "sun"
  | "profile"
  | "wallet"
  | "child"
  | "people"
  | "face"
  | "briefcase"
  | "book"
  | "consult";

type MenuItem = {
  label: string;
  href: string | null;
  icon: IconName;
};

const PENDING_AREA_KEY = "unseinsight:tojeongPendingArea";

const TOJEONG_AREA_SUBMENUS = [
  { key: "wealth", label: "재물·자산" },
  { key: "work", label: "일·직업" },
  { key: "love", label: "연애·인연" },
  { key: "home", label: "가정생활" },
] as const;

function ServiceIcon({ name, size = 22 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    sun: (
      <>
        <circle cx="12" cy="12" r="3.6" />
        <path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7" />
      </>
    ),
    profile: (
      <>
        <rect x="4.5" y="3" width="15" height="18" rx="2.5" />
        <circle cx="12" cy="9.2" r="2.3" />
        <path d="M8.2 17.2c.65-2.3 1.9-3.4 3.8-3.4s3.15 1.1 3.8 3.4" />
      </>
    ),
    wallet: (
      <>
        <path d="M3.5 7.5h15a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V6A2.5 2.5 0 0 1 6 3.5h11.5" />
        <path d="M15.5 12.2h5v3.6h-5a1.8 1.8 0 0 1 0-3.6Z" />
      </>
    ),
    child: (
      <>
        <circle cx="12" cy="7.5" r="3.1" />
        <path d="M7.2 21v-3.2c0-2.9 2.1-5.2 4.8-5.2s4.8 2.3 4.8 5.2V21M8.2 15.2 4.5 18M15.8 15.2l3.7 2.8M10 21v-2.8M14 21v-2.8" />
      </>
    ),
    people: (
      <>
        <circle cx="8.2" cy="8.2" r="2.9" />
        <circle cx="16.2" cy="8.6" r="2.6" />
        <path d="M2.8 20a5.4 5.4 0 0 1 10.8 0M11.6 20a4.9 4.9 0 0 1 9.6 0" />
      </>
    ),
    face: (
      <>
        <circle cx="12" cy="12" r="8.8" />
        <path d="M9.2 10h.1M14.8 10h.1M9.2 15c.9 1.1 1.8 1.6 2.8 1.6s1.9-.5 2.8-1.6" />
      </>
    ),
    briefcase: (
      <>
        <rect x="3" y="7" width="18" height="13" rx="2.4" />
        <path d="M8.5 7V5.2A1.7 1.7 0 0 1 10.2 3.5h3.6a1.7 1.7 0 0 1 1.7 1.7V7" />
        <path d="M3 12.2h18" />
        <path d="M10.5 12.2v1.6h3v-1.6" />
      </>
    ),
    book: (
      <>
        <path d="M2.8 6.5A2.5 2.5 0 0 1 5.3 4H10a2.5 2.5 0 0 1 2 1 2.5 2.5 0 0 1 2-1h4.7a2.5 2.5 0 0 1 2.5 2.5v11.8a1.2 1.2 0 0 1-1.2 1.2H14a2.5 2.5 0 0 0-2 1 2.5 2.5 0 0 0-2-1H4a1.2 1.2 0 0 1-1.2-1.2V6.5Z" />
        <path d="M12 5v15.5" />
      </>
    ),
    consult: (
      <>
        <path d="M5 4h14a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H9.2L4.5 21v-3.5H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
        <path d="M8 9.2h8M8 13h5.5" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        minWidth: size,
        minHeight: size,
        maxWidth: size,
        maxHeight: size,
        flexShrink: 0,
        display: "block",
      }}
    >
      {paths[name]}
    </svg>
  );
}

const MENUS: MenuItem[] = [
  { label: "오늘의 나침반", href: "/fortune/today", icon: "sun" },
  { label: "사주총평", href: "/fortune/saju", icon: "profile" },
  { label: "재물운", href: "/fortune/wealth", icon: "wallet" },
  { label: "자녀운", href: "/fortune/children", icon: "child" },
  { label: "궁합", href: COMPATIBILITY_PATH, icon: "people" },
  { label: "직업운", href: "/fortune/career", icon: "briefcase" },
  { label: "토정비결", href: TOJEONG_2027_PATH, icon: "book" },
];

const CHILDREN_SUBMENUS = [
  { label: "자녀 인연 · 타고난 기질", hash: "children-nature" },
  { label: "성장 · 삶의 방향", hash: "children-direction" },
  { label: "앞으로의 운 · 타이밍", hash: "children-timing" },
  { label: "부모·자식 궁합", hash: "children-compat" },
  { label: "자녀운 상담", hash: "children-relation" },
] as const;

const WEALTH_SUBMENUS = [
  { label: "평생 재물사주 & 전성기", hash: "wealth-lifetime" },
  { label: "지금 돈이 막힌 이유", hash: "wealth-block" },
  { label: "다가오는 돈복 타이밍", hash: "wealth-timing" },
  { label: "내 돈 고민 상담", hash: "wealth-consult" },
] as const;

const CAREER_SUBMENUS = [
  { label: "평생 직업사주", hash: "career-lifetime" },
  { label: "이직·도전 타이밍", hash: "career-timing" },
  { label: "취업·시험·승진운", hash: "career-growth" },
  { label: "직장 인간관계", hash: "career-relation" },
  { label: "내 일 고민 상담", hash: "career-consult" },
] as const;

const TODAY_SUBMENUS = [
  { label: "나의 30일 지도", hash: "today-map" },
  { label: "오늘의 운세", hash: "today-fortune" },
  { label: "오늘 일정 점보기", hash: "today-plan" },
  { label: "운세일기", hash: "today-review", disabled: true },
  { label: "운세 리포트", hash: "today-report", disabled: true },
] as const;

const SAJU_SUBMENU_GROUPS = [
  {
    label: "나의 본질",
    items: [
      { id: 1, label: "한눈에 보는 나의 사주" },
      { id: 2, label: "타고난 성격과 기질" },
      { id: 3, label: "나의 강점과 숨은 가능성" },
    ],
  },
  {
    label: "균형과 관계",
    items: [
      { id: 4, label: "주의해야 할 사항" },
      { id: 5, label: "인간관계 방식" },
      { id: 6, label: "오행으로 보는 에너지 균형" },
    ],
  },
  {
    label: "직업·돈·사랑",
    items: [
      { id: 7, label: "일과 직업 성향" },
      { id: 8, label: "돈을 대하는 기본 성향" },
      { id: 9, label: "사랑과 연애의 기본 성향" },
    ],
  },
  {
    label: "현재의 흐름과 조언",
    items: [
      { id: 10, label: "지금까지 이어진 성장 흐름" },
      { id: 11, label: "현재 내가 지나고 있는 시기" },
      { id: 12, label: "나를 위한 실천 조언" },
    ],
  },
];

const SIDEBAR_THUMB_HEIGHT = 76;
const SIDEBAR_TRACK_PADDING = 10;

// 모든 확장 메뉴 공통 인라인 스타일 (PC 기존 크기 유지 + 모바일 드로어 컴팩트 비율 분리)
function getExpandedCardStyle(mobile: boolean): CSSProperties {
  return {
    borderRadius: mobile ? "13px" : "20px",
    border: "1px solid #d6e3f7",
    backgroundColor: "#f6f9ff",
    padding: mobile ? "8px" : "14px",
  };
}

function getSubListStyle(mobile: boolean): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: mobile ? "4px" : "8px",
    marginTop: mobile ? "6px" : "10px",
  };
}

function subPillStyle(active: boolean, mobile = false): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: mobile ? "8px" : "12px",
    borderRadius: mobile ? "9px" : "13px",
    padding: mobile ? "8px 10px" : "13px 16px",
    fontSize: mobile ? "13.5px" : "22px",
    fontWeight: active ? 800 : 600,
    lineHeight: 1.35,
    textDecoration: "none",
    border: active ? "1px solid #dce6f7" : "1px solid transparent",
    backgroundColor: active ? "#ffffff" : "transparent",
    color: active ? "#2158dc" : "#445674",
    boxShadow: active ? "0 2px 8px rgba(33, 88, 220, 0.08)" : "none",
    transition: "all 0.15s ease",
  };
}

function getSubDisabledStyle(mobile: boolean): CSSProperties {
  return {
    display: "flex",
    width: "100%",
    alignItems: "center",
    justifyContent: "space-between",
    gap: mobile ? "6px" : "8px",
    borderRadius: mobile ? "9px" : "13px",
    padding: mobile ? "7px 10px" : "12px 16px",
    border: 0,
    backgroundColor: "transparent",
    fontSize: mobile ? "13px" : "21px",
    fontWeight: 500,
    color: "#98a5ba",
    cursor: "not-allowed",
    textAlign: "left",
  };
}

function dotStyle(
  active: boolean,
  tone: "normal" | "soft" | "muted" = "normal",
  mobile = false,
): CSSProperties {
  const bg = active
    ? "#2158dc"
    : tone === "soft"
      ? "#90b2ef"
      : tone === "muted"
        ? "#d6dfe9"
        : "#c2d1e8";
  const sz = mobile ? "6px" : "9px";
  return {
    width: sz,
    height: sz,
    minWidth: sz,
    minHeight: sz,
    borderRadius: "9999px",
    backgroundColor: bg,
    flexShrink: 0,
  };
}

function collapsedItemStyle(active: boolean, disabled = false): CSSProperties {
  return {
    marginLeft: "auto",
    marginRight: "auto",
    display: "grid",
    placeItems: "center",
    width: "52px",
    height: "52px",
    borderRadius: "15px",
    border: active ? "1px solid #cdddf9" : "1px solid transparent",
    backgroundColor: active ? "#ebf2ff" : "transparent",
    color: active ? "#2158dc" : disabled ? "#a5b1c4" : "#3a4d6d",
    cursor: disabled ? "not-allowed" : "pointer",
    textDecoration: "none",
    boxShadow: active ? "0 3px 10px rgba(33, 88, 220, 0.12)" : "none",
    transition: "all 0.15s ease",
  };
}

function mainHeaderStyle(active: boolean, expanded: boolean, mobile = false): CSSProperties {
  return {
    display: "flex",
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: mobile ? "9px" : "14px",
    minHeight: mobile ? "42px" : "62px",
    padding: mobile ? "7px 9px" : "12px 14px",
    borderRadius: mobile ? "10px" : "14px",
    fontSize: mobile ? "15px" : "25px",
    fontWeight: active || expanded ? 800 : 700,
    letterSpacing: "-0.02em",
    color: active || expanded ? "#1d56d8" : "#1f2e4b",
    textDecoration: "none",
    transition: "all 0.15s ease",
  };
}

function getChevronBtnStyle(mobile: boolean): CSSProperties {
  return {
    display: "grid",
    placeItems: "center",
    width: mobile ? "32px" : "40px",
    height: mobile ? "32px" : "40px",
    borderRadius: mobile ? "8px" : "12px",
    border: 0,
    backgroundColor: "transparent",
    color: "#6e81a0",
    cursor: "pointer",
    flexShrink: 0,
  };
}

function getLeafWrapStyle(mobile: boolean, withTopMargin = false): CSSProperties {
  return {
    marginLeft: mobile ? "13px" : "20px",
    ...(withTopMargin ? { marginTop: mobile ? "3px" : "4px" } : {}),
    paddingLeft: mobile ? "10px" : "14px",
    paddingTop: mobile ? "2px" : "4px",
    paddingBottom: mobile ? "2px" : "4px",
    borderLeft: mobile ? "1.5px solid #dce6f7" : "2px solid #dce6f7",
    display: "flex",
    flexDirection: "column",
    gap: mobile ? "2px" : "4px",
  };
}

function getLeafItemStyle(active: boolean, mobile: boolean, isButton = false): CSSProperties {
  return {
    display: "flex",
    ...(isButton ? { width: "100%", border: 0, textAlign: "left" as const, cursor: "pointer" } : { textDecoration: "none" }),
    alignItems: "center",
    gap: mobile ? "7px" : "10px",
    borderRadius: mobile ? "8px" : "10px",
    padding: mobile ? "6px 9px" : "10px 14px",
    fontSize: mobile ? "13px" : "20px",
    fontWeight: active ? 700 : 500,
    lineHeight: 1.38,
    backgroundColor: active ? "#e9f1ff" : "transparent",
    color: active ? "#2158dc" : "#516484",
    transition: "all 0.15s ease",
  };
}

function RailToggleIcon({ open }: { open: boolean }) {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ width: 22, height: 22, display: "block" }}
    >
      <rect x="3" y="4" width="18" height="16" rx="3.2" />
      <line x1="9" y1="4" x2="9" y2="20" />
      {open ? (
        <path d="m16 9.5-2.5 2.5L16 14.5" />
      ) : (
        <path d="m13.5 9.5 2.5 2.5-2.5 2.5" />
      )}
    </svg>
  );
}

function SidebarScrollArea({
  children,
  className = "",
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ startY: 0, startScrollTop: 0 });
  const [thumb, setThumb] = useState({ visible: false, top: 0 });

  const updateThumb = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;

    const maxScroll = element.scrollHeight - element.clientHeight;
    const maxThumbTop = Math.max(
      0,
      element.clientHeight - SIDEBAR_THUMB_HEIGHT - SIDEBAR_TRACK_PADDING * 2,
    );
    const top =
      SIDEBAR_TRACK_PADDING +
      (maxScroll > 0 ? (element.scrollTop / maxScroll) * maxThumbTop : 0);

    setThumb({ visible: maxScroll > 2, top });
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return undefined;

    updateThumb();
    element.addEventListener("scroll", updateThumb, { passive: true });
    window.addEventListener("resize", updateThumb);

    const resizeObserver = new ResizeObserver(updateThumb);
    resizeObserver.observe(element);
    if (element.firstElementChild) {
      resizeObserver.observe(element.firstElementChild);
    }

    return () => {
      element.removeEventListener("scroll", updateThumb);
      window.removeEventListener("resize", updateThumb);
      resizeObserver.disconnect();
    };
  }, [updateThumb]);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;

    const element = scrollRef.current;
    if (!element) return;

    const maxScroll = element.scrollHeight - element.clientHeight;
    const maxThumbTop = Math.max(
      1,
      element.clientHeight - SIDEBAR_THUMB_HEIGHT - SIDEBAR_TRACK_PADDING * 2,
    );
    const deltaY = event.clientY - dragRef.current.startY;
    element.scrollTop =
      dragRef.current.startScrollTop + (deltaY / maxThumbTop) * maxScroll;
  };

  return (
    <div className={`relative ${className}`} style={style}>
      <div ref={scrollRef} className="fortune-sidebar-scroll h-full overflow-y-auto">
        {children}
      </div>
      {thumb.visible && (
        <div
          role="scrollbar"
          aria-controls="fortune-sidebar"
          aria-orientation="vertical"
          style={{
            position: "absolute",
            right: "2px",
            top: 0,
            zIndex: 30,
            width: "5px",
            height: `${SIDEBAR_THUMB_HEIGHT}px`,
            transform: `translateY(${thumb.top}px)`,
            borderRadius: "9999px",
            backgroundColor: "#d4dfef",
            cursor: "grab",
            touchAction: "none",
          }}
          onPointerDown={(event) => {
            const element = scrollRef.current;
            if (!element) return;
            dragRef.current = {
              startY: event.clientY,
              startScrollTop: element.scrollTop,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={handlePointerMove}
        />
      )}
    </div>
  );
}

function SidebarBody({
  open,
  onToggle,
  onNavigate,
  mobile = false,
}: {
  open: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
  mobile?: boolean;
}) {
  const expandedCardStyle = getExpandedCardStyle(mobile);
  const subListStyle = getSubListStyle(mobile);
  const subDisabledStyle = getSubDisabledStyle(mobile);
  const chevronBtnStyle = getChevronBtnStyle(mobile);
  const iconSize = mobile ? 18 : 26;
  const chevronSize = mobile ? 16 : 21;
  const subChevronSize = mobile ? 15 : 19;
  const pathname = usePathname();
  const router = useRouter();
  const todayActive = pathname === "/fortune/today";
  const tojeongActive = pathname === TOJEONG_2027_PATH;
  const compatibilityActive = pathname === COMPATIBILITY_PATH;
  const sajuActive = pathname === "/fortune/saju";
  const childrenActive = pathname === "/fortune/children";
  const wealthActive = pathname === "/fortune/wealth";
  const careerActive = pathname === "/fortune/career";

  const tojeongView = useTojeongView();
  const compatibilityView = useCompatibilityView();

  const [tojeongExpanded, setTojeongExpanded] = useState(tojeongActive);
  const [compatibilityExpanded, setCompatibilityExpanded] = useState(compatibilityActive);
  const [childrenExpanded, setChildrenExpanded] = useState(childrenActive);
  const [wealthExpanded, setWealthExpanded] = useState(wealthActive);
  const [careerExpanded, setCareerExpanded] = useState(careerActive);
  const [todayExpanded, setTodayExpanded] = useState(todayActive);
  const [sajuExpanded, setSajuExpanded] = useState(sajuActive);

  const [activeTojeongArea, setActiveTojeongArea] = useState<string>("");
  const [activeTodayHash, setActiveTodayHash] = useState("today-fortune");
  const [activeCareerHash, setActiveCareerHash] = useState("career-lifetime");
  const [activeWealthHash, setActiveWealthHash] = useState("wealth-lifetime");
  const [activeChildrenHash, setActiveChildrenHash] = useState("children-nature");
  const [activeSajuHash, setActiveSajuHash] = useState("#saju-life-map");
  const [openSajuGroups, setOpenSajuGroups] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    setTojeongExpanded(tojeongActive);
    setSajuExpanded(sajuActive);
    setTodayExpanded(todayActive);
    setWealthExpanded(wealthActive);
    setCareerExpanded(careerActive);
    setChildrenExpanded(childrenActive);
    setCompatibilityExpanded(compatibilityActive);
  }, [tojeongActive, sajuActive, todayActive, wealthActive, careerActive, childrenActive, compatibilityActive]);

  useEffect(() => {
    const onActiveArea = (event: Event) => {
      const area = (event as CustomEvent<{ area?: string }>).detail?.area || "";
      setActiveTojeongArea(area);
    };
    window.addEventListener("tojeong:active-area", onActiveArea);
    return () => window.removeEventListener("tojeong:active-area", onActiveArea);
  }, []);

  function openTojeong(
    event: MouseEvent<HTMLAnchorElement>,
    view: "year" | "months" | "areas",
  ) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    setTojeongExpanded(true);
    setActiveTojeongArea("");
    event.preventDefault();
    if (tojeongActive) {
      if (view === "areas") {
        window.dispatchEvent(new Event("tojeong:jump-areas"));
      } else {
        openTojeongView(view);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } else {
      router.push(tojeongHref(view));
    }
    onNavigate?.();
  }

  function openTojeongArea(
    event: MouseEvent<HTMLButtonElement>,
    areaKey: (typeof TOJEONG_AREA_SUBMENUS)[number]["key"],
  ) {
    event.preventDefault();
    setTojeongExpanded(true);
    setActiveTojeongArea(areaKey);
    if (tojeongActive) {
      window.dispatchEvent(new CustomEvent("tojeong:open-area", { detail: { area: areaKey } }));
    } else {
      try {
        sessionStorage.setItem(PENDING_AREA_KEY, areaKey);
      } catch {
        // ignore storage errors
      }
      router.push(tojeongHref("year"));
    }
    onNavigate?.();
  }

  const toggleSajuGroup = (groupIndex: number) => {
    setOpenSajuGroups((previous) => {
      const next = new Set(previous);
      if (next.has(groupIndex)) next.delete(groupIndex);
      else next.add(groupIndex);
      return next;
    });
  };

  function dispatchSajuSelection(hash: string) {
    if (hash === "#saju-life-map") {
      window.dispatchEvent(new Event("saju:scroll-life-map"));
      return;
    }
    const id = hash.match(/^#saju-insight-(\d+)$/)?.[1];
    if (id) {
      window.dispatchEvent(new CustomEvent("saju:open-insight", { detail: { id: Number(id) } }));
    }
  }

  function openSajuSection(hash: string, event?: MouseEvent<HTMLAnchorElement>) {
    if (event && (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)) return;
    event?.preventDefault();
    setActiveSajuHash(hash);
    if (sajuActive) {
      window.history.replaceState(window.history.state, "", hash);
      dispatchSajuSelection(hash);
    } else {
      router.push(`/fortune/saju${hash}`);
    }
    if (event || !sajuActive) onNavigate?.();
  }

  useEffect(() => {
    if (!sajuActive || onNavigate) return;
    const syncSelection = () => {
      const hash = window.location.hash || "#saju-life-map";
      setActiveSajuHash(hash);
      const groupIndex = SAJU_SUBMENU_GROUPS.findIndex((group) =>
        group.items.some(({ id }) => hash === `#saju-insight-${id}`),
      );
      if (groupIndex >= 0) {
        setOpenSajuGroups((previous) =>
          previous.has(groupIndex) ? previous : new Set([...previous, groupIndex]),
        );
      }
      dispatchSajuSelection(hash);
    };
    const frame = window.requestAnimationFrame(syncSelection);
    window.addEventListener("hashchange", syncSelection);
    window.addEventListener("popstate", syncSelection);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", syncSelection);
      window.removeEventListener("popstate", syncSelection);
    };
  }, [sajuActive, onNavigate]);

  useEffect(() => {
    if (!todayActive) return;
    const syncTodayHash = () => {
      const hash = window.location.hash.replace("#", "");
      setActiveTodayHash(
        TODAY_SUBMENUS.some((item) => item.hash === hash) ? hash : "today-fortune",
      );
    };
    syncTodayHash();
    window.addEventListener("hashchange", syncTodayHash);
    window.addEventListener("popstate", syncTodayHash);
    return () => {
      window.removeEventListener("hashchange", syncTodayHash);
      window.removeEventListener("popstate", syncTodayHash);
    };
  }, [todayActive]);

  useEffect(() => {
    if (!careerActive) return;
    const syncCareerHash = () => {
      const hash = window.location.hash.replace("#", "");
      setActiveCareerHash(
        CAREER_SUBMENUS.some((item) => item.hash === hash) ? hash : "career-lifetime",
      );
    };
    const onCareerSection = (event: Event) => {
      const hash = (event as CustomEvent<{ hash?: string }>).detail?.hash || "";
      if (CAREER_SUBMENUS.some((item) => item.hash === hash)) {
        setActiveCareerHash(hash);
      }
    };
    syncCareerHash();
    window.addEventListener("hashchange", syncCareerHash);
    window.addEventListener("popstate", syncCareerHash);
    window.addEventListener("career:active-section", onCareerSection);
    return () => {
      window.removeEventListener("hashchange", syncCareerHash);
      window.removeEventListener("popstate", syncCareerHash);
      window.removeEventListener("career:active-section", onCareerSection);
    };
  }, [careerActive]);

  useEffect(() => {
    if (!wealthActive) return;
    const syncWealthHash = () => {
      const hash = window.location.hash.replace("#", "");
      setActiveWealthHash(
        WEALTH_SUBMENUS.some((item) => item.hash === hash) ? hash : "wealth-lifetime",
      );
    };
    const onWealthSection = (event: Event) => {
      const hash = (event as CustomEvent<{ hash?: string }>).detail?.hash || "";
      if (WEALTH_SUBMENUS.some((item) => item.hash === hash)) {
        setActiveWealthHash(hash);
      }
    };
    syncWealthHash();
    window.addEventListener("hashchange", syncWealthHash);
    window.addEventListener("popstate", syncWealthHash);
    window.addEventListener("wealth:active-section", onWealthSection);
    return () => {
      window.removeEventListener("hashchange", syncWealthHash);
      window.removeEventListener("popstate", syncWealthHash);
      window.removeEventListener("wealth:active-section", onWealthSection);
    };
  }, [wealthActive]);

  useEffect(() => {
    if (!childrenActive) return;
    const syncChildrenHash = () => {
      const hash = window.location.hash.replace("#", "");
      setActiveChildrenHash(
        CHILDREN_SUBMENUS.some((item) => item.hash === hash) ? hash : "children-nature",
      );
    };
    const onChildrenSection = (event: Event) => {
      const hash = (event as CustomEvent<{ hash?: string }>).detail?.hash || "";
      if (CHILDREN_SUBMENUS.some((item) => item.hash === hash)) {
        setActiveChildrenHash(hash);
      }
    };
    syncChildrenHash();
    window.addEventListener("hashchange", syncChildrenHash);
    window.addEventListener("popstate", syncChildrenHash);
    window.addEventListener("children:active-section", onChildrenSection);
    return () => {
      window.removeEventListener("hashchange", syncChildrenHash);
      window.removeEventListener("popstate", syncChildrenHash);
      window.removeEventListener("children:active-section", onChildrenSection);
    };
  }, [childrenActive]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100%",
        backgroundColor: open ? "#ffffff" : "#f8fafd",
        paddingTop: mobile ? "10px" : "20px",
        paddingBottom: mobile ? "84px" : "96px",
        paddingRight: mobile ? "10px" : open ? "14px" : "8px",
        paddingLeft: mobile ? "10px" : open ? "18px" : "8px",
        transition: "background-color 0.2s ease, padding 0.2s ease",
      }}
    >
      {/* 상단 '메뉴' 헤더 + 제미나이 스타일 접기/펼치기 버튼 (모바일 드로어에서는 중복 헤더 제거) */}
      {!mobile && (
        <div
          style={{
            marginBottom: open ? "20px" : "18px",
            display: "flex",
            height: "48px",
            alignItems: "center",
            justifyContent: open ? "space-between" : "center",
            paddingLeft: open ? "8px" : 0,
            paddingRight: open ? "4px" : 0,
          }}
        >
          {open && (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#132240" }}>
              <Menu
                size={25}
                style={{ width: 25, height: 25, color: "#2158dc", flexShrink: 0 }}
                aria-hidden="true"
              />
              <span style={{ fontSize: "25px", fontWeight: 800, letterSpacing: "-0.025em" }}>
                메뉴
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onToggle}
            className="unse-sidebar-toggle"
            title={open ? "운세 메뉴 접기" : "운세 메뉴 펼치기"}
            style={{
              display: "grid",
              placeItems: "center",
              width: open ? "44px" : "48px",
              height: open ? "44px" : "48px",
              borderRadius: "14px",
              border: open ? "1px solid #dce5f4" : "1px solid transparent",
              backgroundColor: open ? "#ffffff" : "transparent",
              color: "#3a4d6d",
              cursor: "pointer",
              flexShrink: 0,
              boxShadow: open ? "0 2px 8px rgba(24, 45, 84, 0.06)" : "none",
              transition: "all 0.16s ease",
            }}
            aria-label={open ? "운세 메뉴 접기" : "운세 메뉴 펼치기"}
            aria-expanded={open}
            aria-controls="fortune-sidebar"
          >
            <RailToggleIcon open={open} />
          </button>
        </div>
      )}

      {/* 여유로운 메뉴 간격 + 모든 메뉴 동일 아이콘 & 동일 카드 UI */}
      <nav
        aria-label="운세 서비스 메뉴"
        style={{ display: "flex", flexDirection: "column", gap: mobile ? "4px" : "12px" }}
      >
        {MENUS.map((menu) => {
          const comingSoon = menu.href === null;
          const active = !comingSoon && pathname === menu.href;

          /* ===== 1. 토정비결 ===== */
          if (menu.href === TOJEONG_2027_PATH) {
            const yearSelected = tojeongActive && tojeongView !== "months";
            const monthsSelected = tojeongActive && tojeongView === "months";

            if (!open) {
              return (
                <Link
                  key={menu.href}
                  href={tojeongHref("year")}
                  onClick={(event) => openTojeong(event, "year")}
                  title={menu.label}
                  aria-label={menu.label}
                  aria-current={tojeongActive ? "page" : undefined}
                  className="unse-sb-collapsed"
                  style={collapsedItemStyle(tojeongActive)}
                >
                  <ServiceIcon name={menu.icon} size={24} />
                </Link>
              );
            }

            return (
              <div key={menu.href} style={tojeongExpanded ? expandedCardStyle : undefined}>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Link
                    href={tojeongHref("year")}
                    onClick={(event) => openTojeong(event, "year")}
                    aria-current={tojeongActive ? "page" : undefined}
                    className="unse-sb-row"
                    style={mainHeaderStyle(tojeongActive, tojeongExpanded, mobile)}
                  >
                    <ServiceIcon name={menu.icon} size={iconSize} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {menu.label}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTojeongExpanded((v) => !v)}
                    aria-label={tojeongExpanded ? "토정비결 접기" : "토정비결 펼치기"}
                    aria-expanded={tojeongExpanded}
                    style={chevronBtnStyle}
                  >
                    <ChevronDown
                      size={chevronSize}
                      style={{
                        width: chevronSize,
                        height: chevronSize,
                        transform: tojeongExpanded ? "rotate(180deg)" : "none",
                        transition: "transform 0.16s ease",
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {tojeongExpanded && (
                  <div style={subListStyle}>
                    <Link
                      href={tojeongHref("year")}
                      onClick={(event) => openTojeong(event, "year")}
                      aria-current={yearSelected && !activeTojeongArea ? "location" : undefined}
                      className="unse-sb-sub"
                      style={subPillStyle(yearSelected, mobile)}
                    >
                      <span style={dotStyle(yearSelected, "normal", mobile)} aria-hidden="true" />
                      <span>올해 총운</span>
                    </Link>

                    <div style={getLeafWrapStyle(mobile)}>
                      {TOJEONG_AREA_SUBMENUS.map(({ key, label }) => {
                        const areaSelected = yearSelected && activeTojeongArea === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={(event) => openTojeongArea(event, key)}
                            aria-current={areaSelected ? "location" : undefined}
                            className="unse-sb-leaf"
                            style={getLeafItemStyle(areaSelected, mobile, true)}
                          >
                            <span style={dotStyle(areaSelected, "soft", mobile)} aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <Link
                      href={tojeongHref("months")}
                      onClick={(event) => openTojeong(event, "months")}
                      aria-current={monthsSelected ? "location" : undefined}
                      className="unse-sb-sub"
                      style={subPillStyle(monthsSelected, mobile)}
                    >
                      <span style={dotStyle(monthsSelected, "normal", mobile)} aria-hidden="true" />
                      <span>열두 달의 흐름</span>
                    </Link>

                    <Link
                      href={tojeongHref("areas")}
                      onClick={(event) => openTojeong(event, "areas")}
                      className="unse-sb-sub"
                      style={subPillStyle(false, mobile)}
                    >
                      <span style={dotStyle(false, "normal", mobile)} aria-hidden="true" />
                      <span>분야별 운세</span>
                    </Link>
                  </div>
                )}
              </div>
            );
          }

          /* ===== 2. 오늘의 나침반 ===== */
          if (menu.href === "/fortune/today") {
            if (!open) {
              return (
                <Link
                  key={menu.href}
                  href="/fortune/today#today-fortune"
                  onClick={onNavigate}
                  title={menu.label}
                  aria-label={menu.label}
                  aria-current={todayActive ? "page" : undefined}
                  className="unse-sb-collapsed"
                  style={collapsedItemStyle(todayActive)}
                >
                  <ServiceIcon name={menu.icon} size={24} />
                </Link>
              );
            }

            return (
              <div key={menu.href} style={todayExpanded ? expandedCardStyle : undefined}>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Link
                    href="/fortune/today#today-fortune"
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                      setTodayExpanded(true);
                      setActiveTodayHash("today-fortune");
                      if (todayActive) {
                        event.preventDefault();
                        window.history.replaceState(null, "", "/fortune/today#today-fortune");
                        window.dispatchEvent(new Event("hashchange"));
                        document
                          .getElementById("today-content-tabs")
                          ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }
                      onNavigate?.();
                    }}
                    aria-current={todayActive ? "page" : undefined}
                    className="unse-sb-row"
                    style={mainHeaderStyle(todayActive, todayExpanded, mobile)}
                  >
                    <ServiceIcon name={menu.icon} size={iconSize} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {menu.label}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTodayExpanded((v) => !v)}
                    aria-label="오늘의 나침반 하위 메뉴 토글"
                    aria-expanded={todayExpanded}
                    style={chevronBtnStyle}
                  >
                    <ChevronDown
                      size={chevronSize}
                      style={{
                        width: chevronSize,
                        height: chevronSize,
                        transform: todayExpanded ? "rotate(180deg)" : "none",
                        transition: "transform 0.16s ease",
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {todayExpanded && (
                  <div style={subListStyle}>
                    {TODAY_SUBMENUS.filter((item) => isFortuneSectionVisible(item.hash)).map((item) => {
                      if ("disabled" in item && item.disabled) {
                        return (
                          <button key={item.hash} type="button" disabled style={subDisabledStyle}>
                            <span style={{ display: "flex", alignItems: "center", gap: mobile ? "7px" : "10px" }}>
                              <span style={dotStyle(false, "muted", mobile)} aria-hidden="true" />
                              <span>{item.label}</span>
                            </span>
                            <span
                              style={{
                                borderRadius: "9999px",
                                backgroundColor: "#edf1f7",
                                padding: mobile ? "2px 7px" : "4px 11px",
                                fontSize: mobile ? "11px" : "15px",
                                fontWeight: 700,
                                color: "#8a97ac",
                              }}
                            >
                              준비중
                            </span>
                          </button>
                        );
                      }
                      const selected = todayActive && activeTodayHash === item.hash;
                      return (
                        <Link
                          key={item.hash}
                          href={`/fortune/today#${item.hash}`}
                          onClick={(event) => {
                            setActiveTodayHash(item.hash);
                            if (todayActive) {
                              event.preventDefault();
                              window.history.replaceState(null, "", `/fortune/today#${item.hash}`);
                              window.dispatchEvent(new Event("hashchange"));
                              const isContentView = [
                                "today-plan",
                                "today-review",
                                "today-report",
                                "today-fortune",
                              ].includes(item.hash);
                              document
                                .getElementById(isContentView ? "today-content-tabs" : item.hash)
                                ?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }
                            onNavigate?.();
                          }}
                          className="unse-sb-sub"
                          style={subPillStyle(selected, mobile)}
                        >
                          <span style={dotStyle(selected, "normal", mobile)} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          /* ===== 3. 사주총평 ===== */
          if (menu.href === "/fortune/saju") {
            if (!open) {
              return (
                <Link
                  key={menu.href}
                  href={menu.href}
                  onClick={onNavigate}
                  title={menu.label}
                  aria-label={menu.label}
                  aria-current={sajuActive ? "page" : undefined}
                  className="unse-sb-collapsed"
                  style={collapsedItemStyle(sajuActive)}
                >
                  <ServiceIcon name={menu.icon} size={24} />
                </Link>
              );
            }

            return (
              <div key={menu.href} style={sajuExpanded ? expandedCardStyle : undefined}>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Link
                    href={menu.href}
                    onClick={() => {
                      setSajuExpanded(true);
                      onNavigate?.();
                    }}
                    aria-current={sajuActive ? "page" : undefined}
                    className="unse-sb-row"
                    style={mainHeaderStyle(sajuActive, sajuExpanded, mobile)}
                  >
                    <ServiceIcon name={menu.icon} size={iconSize} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {menu.label}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSajuExpanded((v) => !v)}
                    aria-label="사주총평 하위 메뉴 토글"
                    aria-expanded={sajuExpanded}
                    style={chevronBtnStyle}
                  >
                    <ChevronDown
                      size={chevronSize}
                      style={{
                        width: chevronSize,
                        height: chevronSize,
                        transform: sajuExpanded ? "rotate(180deg)" : "none",
                        transition: "transform 0.16s ease",
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {sajuExpanded && (
                  <div style={subListStyle}>
                    <Link
                      href="/fortune/saju#saju-life-map"
                      onClick={(event) => openSajuSection("#saju-life-map", event)}
                      className="unse-sb-sub"
                      style={subPillStyle(sajuActive && activeSajuHash === "#saju-life-map", mobile)}
                    >
                      <span
                        style={dotStyle(sajuActive && activeSajuHash === "#saju-life-map", "soft", mobile)}
                        aria-hidden="true"
                      />
                      <span>나의 인생 지도</span>
                    </Link>

                    {SAJU_SUBMENU_GROUPS.map((group, groupIndex) => {
                      const groupOpen = openSajuGroups.has(groupIndex);
                      const groupHasActive =
                        sajuActive &&
                        group.items.some((item) => activeSajuHash === `#saju-insight-${item.id}`);
                      return (
                        <div key={group.label}>
                          <button
                            type="button"
                            onClick={() => {
                              toggleSajuGroup(groupIndex);
                              if (!groupOpen) openSajuSection(`#saju-insight-${group.items[0].id}`);
                            }}
                            aria-expanded={groupOpen}
                            className="unse-sb-sub"
                            style={{
                              ...subPillStyle(groupHasActive, mobile),
                              width: "100%",
                              justifyContent: "space-between",
                              cursor: "pointer",
                            }}
                          >
                            <span style={{ display: "flex", alignItems: "center", gap: mobile ? "8px" : "10px" }}>
                              <span style={dotStyle(groupHasActive, "normal", mobile)} aria-hidden="true" />
                              <span>{group.label}</span>
                            </span>
                            <ChevronDown
                              size={subChevronSize}
                              style={{
                                width: subChevronSize,
                                height: subChevronSize,
                                flexShrink: 0,
                                transform: groupOpen ? "rotate(180deg)" : "none",
                                transition: "transform 0.16s ease",
                              }}
                              aria-hidden="true"
                            />
                          </button>

                          {groupOpen && (
                            <div style={getLeafWrapStyle(mobile, true)}>
                              {group.items.map((item) => {
                                const itemActive =
                                  sajuActive && activeSajuHash === `#saju-insight-${item.id}`;
                                return (
                                  <Link
                                    key={item.id}
                                    href={`/fortune/saju#saju-insight-${item.id}`}
                                    onClick={(event) =>
                                      openSajuSection(`#saju-insight-${item.id}`, event)
                                    }
                                    className="unse-sb-leaf"
                                    style={getLeafItemStyle(itemActive, mobile)}
                                  >
                                    <span style={dotStyle(itemActive, "soft", mobile)} aria-hidden="true" />
                                    <span>{item.label}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          /* ===== 4. 재물운 ===== */
          if (menu.href === "/fortune/wealth") {
            if (!open) {
              return (
                <Link
                  key={menu.href}
                  href="/fortune/wealth"
                  onClick={onNavigate}
                  title={menu.label}
                  aria-label={menu.label}
                  aria-current={wealthActive ? "page" : undefined}
                  className="unse-sb-collapsed"
                  style={collapsedItemStyle(wealthActive)}
                >
                  <ServiceIcon name={menu.icon} size={24} />
                </Link>
              );
            }

            return (
              <div key={menu.href} style={wealthExpanded ? expandedCardStyle : undefined}>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Link
                    href="/fortune/wealth"
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                      setWealthExpanded(true);
                      setActiveWealthHash("wealth-lifetime");
                      if (wealthActive) {
                        event.preventDefault();
                        window.history.replaceState(null, "", "/fortune/wealth#wealth-lifetime");
                        window.dispatchEvent(new Event("hashchange"));
                        window.dispatchEvent(
                          new CustomEvent("wealth:select-section", {
                            detail: { hash: "wealth-lifetime" },
                          }),
                        );
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }
                      onNavigate?.();
                    }}
                    aria-current={wealthActive ? "page" : undefined}
                    className="unse-sb-row"
                    style={mainHeaderStyle(wealthActive, wealthExpanded, mobile)}
                  >
                    <ServiceIcon name={menu.icon} size={iconSize} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {menu.label}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setWealthExpanded((v) => !v)}
                    aria-label="재물운 하위 메뉴 토글"
                    aria-expanded={wealthExpanded}
                    style={chevronBtnStyle}
                  >
                    <ChevronDown
                      size={chevronSize}
                      style={{
                        width: chevronSize,
                        height: chevronSize,
                        transform: wealthExpanded ? "rotate(180deg)" : "none",
                        transition: "transform 0.16s ease",
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {wealthExpanded && (
                  <div style={subListStyle}>
                    {WEALTH_SUBMENUS.map((item) => {
                      const selected = wealthActive && activeWealthHash === item.hash;
                      return (
                        <Link
                          key={item.hash}
                          href={`/fortune/wealth#${item.hash}`}
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                            setActiveWealthHash(item.hash);
                            if (wealthActive) {
                              event.preventDefault();
                              window.history.replaceState(
                                window.history.state,
                                "",
                                `/fortune/wealth#${item.hash}`,
                              );
                              window.dispatchEvent(new Event("hashchange"));
                              window.dispatchEvent(
                                new CustomEvent("wealth:select-section", {
                                  detail: { hash: item.hash },
                                }),
                              );
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }
                            onNavigate?.();
                          }}
                          className="unse-sb-sub"
                          style={subPillStyle(selected, mobile)}
                        >
                          <span style={dotStyle(selected, "normal", mobile)} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          /* ===== 5. 자녀운 ===== */
          if (menu.href === "/fortune/children") {
            if (!open) {
              return (
                <Link
                  key={menu.href}
                  href="/fortune/children"
                  onClick={onNavigate}
                  title={menu.label}
                  aria-label={menu.label}
                  aria-current={childrenActive ? "page" : undefined}
                  className="unse-sb-collapsed"
                  style={collapsedItemStyle(childrenActive)}
                >
                  <ServiceIcon name={menu.icon} size={24} />
                </Link>
              );
            }

            return (
              <div key={menu.href} style={childrenExpanded ? expandedCardStyle : undefined}>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Link
                    href="/fortune/children"
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                      setChildrenExpanded(true);
                      setActiveChildrenHash("children-nature");
                      if (childrenActive) {
                        event.preventDefault();
                        window.history.replaceState(null, "", "/fortune/children#children-nature");
                        window.dispatchEvent(new Event("hashchange"));
                        window.dispatchEvent(
                          new CustomEvent("children:select-section", {
                            detail: { hash: "children-nature" },
                          }),
                        );
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }
                      onNavigate?.();
                    }}
                    aria-current={childrenActive ? "page" : undefined}
                    className="unse-sb-row"
                    style={mainHeaderStyle(childrenActive, childrenExpanded, mobile)}
                  >
                    <ServiceIcon name={menu.icon} size={iconSize} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {menu.label}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setChildrenExpanded((v) => !v)}
                    aria-label="자녀운 하위 메뉴 토글"
                    aria-expanded={childrenExpanded}
                    style={chevronBtnStyle}
                  >
                    <ChevronDown
                      size={chevronSize}
                      style={{
                        width: chevronSize,
                        height: chevronSize,
                        transform: childrenExpanded ? "rotate(180deg)" : "none",
                        transition: "transform 0.16s ease",
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {childrenExpanded && (
                  <div style={subListStyle}>
                    {CHILDREN_SUBMENUS.map((item) => {
                      const selected = childrenActive && activeChildrenHash === item.hash;
                      return (
                        <Link
                          key={item.hash}
                          href={`/fortune/children#${item.hash}`}
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                            setActiveChildrenHash(item.hash);
                            if (childrenActive) {
                              event.preventDefault();
                              window.history.replaceState(
                                window.history.state,
                                "",
                                `/fortune/children#${item.hash}`,
                              );
                              window.dispatchEvent(new Event("hashchange"));
                              window.dispatchEvent(
                                new CustomEvent("children:select-section", {
                                  detail: { hash: item.hash },
                                }),
                              );
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }
                            onNavigate?.();
                          }}
                          className="unse-sb-sub"
                          style={subPillStyle(selected, mobile)}
                        >
                          <span style={dotStyle(selected, "normal", mobile)} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          /* ===== 6. 궁합 ===== */
          if (menu.href === COMPATIBILITY_PATH) {
            if (!open) {
              return (
                <Link
                  key={menu.href}
                  href={compatibilityHref("basic")}
                  onClick={onNavigate}
                  title={menu.label}
                  aria-label={menu.label}
                  aria-current={compatibilityActive ? "page" : undefined}
                  className="unse-sb-collapsed"
                  style={collapsedItemStyle(compatibilityActive)}
                >
                  <ServiceIcon name={menu.icon} size={24} />
                </Link>
              );
            }

            return (
              <div key={menu.href} style={compatibilityExpanded ? expandedCardStyle : undefined}>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Link
                    href={compatibilityHref("basic")}
                    onClick={(event) => {
                      if (
                        compatibilityActive &&
                        !event.metaKey &&
                        !event.ctrlKey &&
                        !event.altKey &&
                        !event.shiftKey
                      ) {
                        event.preventDefault();
                        window.location.hash = new URL(event.currentTarget.href).hash;
                        document.getElementById("compatibility-menu")?.scrollIntoView({ block: "start" });
                      }
                      setCompatibilityExpanded(true);
                      onNavigate?.();
                    }}
                    aria-current={compatibilityActive ? "page" : undefined}
                    className="unse-sb-row"
                    style={mainHeaderStyle(compatibilityActive, compatibilityExpanded, mobile)}
                  >
                    <ServiceIcon name={menu.icon} size={iconSize} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {menu.label}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setCompatibilityExpanded((v) => !v)}
                    aria-label="궁합 하위 메뉴 토글"
                    aria-expanded={compatibilityExpanded}
                    style={chevronBtnStyle}
                  >
                    <ChevronDown
                      size={chevronSize}
                      style={{
                        width: chevronSize,
                        height: chevronSize,
                        transform: compatibilityExpanded ? "rotate(180deg)" : "none",
                        transition: "transform 0.16s ease",
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {compatibilityExpanded && (
                  <div style={subListStyle}>
                    {COMPATIBILITY_VIEWS.map((item) => {
                      const current = compatibilityActive && item.id === compatibilityView;
                      return (
                        <Link
                          key={item.id}
                          href={compatibilityHref(item.id)}
                          scroll={false}
                          onClick={(event) => {
                            if (
                              compatibilityActive &&
                              !event.metaKey &&
                              !event.ctrlKey &&
                              !event.altKey &&
                              !event.shiftKey
                            ) {
                              event.preventDefault();
                              window.location.hash = new URL(event.currentTarget.href).hash;
                              document
                                .getElementById("compatibility-menu")
                                ?.scrollIntoView({ block: "start" });
                            }
                            onNavigate?.();
                          }}
                          className="unse-sb-sub"
                          style={subPillStyle(current, mobile)}
                        >
                          <span style={dotStyle(current, "normal", mobile)} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          /* ===== 6-2. 직업운 ===== */
          if (menu.href === "/fortune/career") {
            if (!open) {
              return (
                <Link
                  key={menu.href}
                  href="/fortune/career"
                  onClick={onNavigate}
                  title={menu.label}
                  aria-label={menu.label}
                  aria-current={careerActive ? "page" : undefined}
                  className="unse-sb-collapsed"
                  style={collapsedItemStyle(careerActive)}
                >
                  <ServiceIcon name={menu.icon} size={24} />
                </Link>
              );
            }

            return (
              <div key={menu.href} style={careerExpanded ? expandedCardStyle : undefined}>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Link
                    href="/fortune/career"
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                      setCareerExpanded(true);
                      if (careerActive) {
                        event.preventDefault();
                        window.history.replaceState(null, "", "/fortune/career");
                        window.dispatchEvent(
                          new CustomEvent("career:select-section", { detail: { hash: "career-home" } }),
                        );
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }
                      onNavigate?.();
                    }}
                    aria-current={careerActive ? "page" : undefined}
                    className="unse-sb-row"
                    style={mainHeaderStyle(careerActive, careerExpanded, mobile)}
                  >
                    <ServiceIcon name={menu.icon} size={iconSize} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {menu.label}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setCareerExpanded((v) => !v)}
                    aria-label="직업운 하위 메뉴 토글"
                    aria-expanded={careerExpanded}
                    style={chevronBtnStyle}
                  >
                    <ChevronDown
                      size={chevronSize}
                      style={{
                        width: chevronSize,
                        height: chevronSize,
                        transform: careerExpanded ? "rotate(180deg)" : "none",
                        transition: "transform 0.16s ease",
                      }}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {careerExpanded && (
                  <div style={subListStyle}>
                    {CAREER_SUBMENUS.map((item) => {
                      const selected = careerActive && activeCareerHash === item.hash;
                      return (
                        <Link
                          key={item.hash}
                          href={`/fortune/career#${item.hash}`}
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                            setActiveCareerHash(item.hash);
                            if (careerActive) {
                              event.preventDefault();
                              window.history.replaceState(null, "", `/fortune/career#${item.hash}`);
                              window.dispatchEvent(new Event("hashchange"));
                              window.dispatchEvent(
                                new CustomEvent("career:select-section", { detail: { hash: item.hash } }),
                              );
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }
                            onNavigate?.();
                          }}
                          className="unse-sb-sub"
                          style={subPillStyle(selected, mobile)}
                        >
                          <span style={dotStyle(selected, "normal", mobile)} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          /* ===== 7. 준비중 (범용) ===== */
          if (menu.href === null) {
            if (!open) {
              return (
                <button
                  key={menu.label}
                  type="button"
                  disabled
                  aria-disabled="true"
                  title={`${menu.label} (준비중)`}
                  aria-label={`${menu.label} (준비 중)`}
                  style={collapsedItemStyle(false, true)}
                >
                  <ServiceIcon name={menu.icon} size={24} />
                </button>
              );
            }

            return (
              <button
                key={menu.label}
                aria-label={`${menu.label} (준비 중)`}
                type="button"
                disabled
                aria-disabled="true"
                title={`${menu.label} (준비중)`}
                style={{
                  display: "flex",
                  width: "100%",
                  alignItems: "center",
                  justifyContent: "space-between",
                  minHeight: mobile ? "42px" : "62px",
                  padding: mobile ? "7px 9px" : "12px 14px",
                  borderRadius: mobile ? "10px" : "14px",
                  border: 0,
                  backgroundColor: "transparent",
                  fontSize: mobile ? "15px" : "25px",
                  fontWeight: 600,
                  color: "#96a3b8",
                  cursor: "not-allowed",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: mobile ? "9px" : "14px", minWidth: 0 }}>
                  <ServiceIcon name={menu.icon} size={iconSize} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {menu.label}
                  </span>
                </span>
                <span
                  style={{
                    borderRadius: "9999px",
                    backgroundColor: "#f0f3f8",
                    padding: mobile ? "2px 8px" : "5px 12px",
                    fontSize: mobile ? "11px" : "15px",
                    fontWeight: 700,
                    color: "#818fa6",
                    flexShrink: 0,
                  }}
                >
                  준비중
                </span>
              </button>
            );
          }

          /* ===== 8. 1:1 운세상담 등 단일 메뉴 ===== */
          if (!open) {
            return (
              <Link
                key={menu.href}
                href={menu.href}
                onClick={onNavigate}
                title={menu.label}
                aria-label={menu.label}
                aria-current={active ? "page" : undefined}
                className="unse-sb-collapsed"
                style={collapsedItemStyle(active)}
              >
                <ServiceIcon name={menu.icon} size={24} />
              </Link>
            );
          }

          return (
            <Link
              key={menu.href}
              href={menu.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className="unse-sb-row"
              style={{
                ...mainHeaderStyle(active, false, mobile),
                backgroundColor: active ? "#edf3ff" : "transparent",
              }}
            >
              <ServiceIcon name={menu.icon} size={iconSize} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {menu.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

type FortuneSidebarProps = {
  open: boolean;
  onClose: () => void;
  onToggle: () => void;
  mode?: "fill" | "sticky";
};

export default function FortuneSidebar({
  open,
  onClose,
  onToggle,
  mode = "fill",
}: FortuneSidebarProps) {
  const sidebarWidth = open ? "368px" : "72px";

  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches && open) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;

    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", closeWithEscape);
    return () => window.removeEventListener("keydown", closeWithEscape);
  }, [open, onClose]);

  return (
    <>
      <aside
        id="fortune-sidebar"
        className={`unse-desktop-sidebar ${mode === "sticky" ? "is-sticky-mode" : "is-fill-mode"}`}
        style={{
          flexShrink: 0,
          alignSelf: mode === "sticky" ? "flex-start" : "stretch",
          overflow: "hidden",
          backgroundColor: open ? "#ffffff" : "#f8fafd",
          borderRight: "1px solid #e6edf7",
          boxShadow: open ? "4px 0 24px rgba(17, 31, 60, 0.045)" : "none",
          width: sidebarWidth,
          transition:
            "width 0.22s cubic-bezier(0.2, 0, 0, 1), background-color 0.2s ease, box-shadow 0.2s ease",
        }}
      >
        <SidebarScrollArea
          className="h-full"
          style={{
            width: sidebarWidth,
            transition: "width 0.22s cubic-bezier(0.2, 0, 0, 1)",
          }}
        >
          <SidebarBody open={open} onToggle={onToggle} />
        </SidebarScrollArea>
      </aside>

      {open && (
        <div className="unse-mobile-sidebar-backdrop">
          <button
            type="button"
            onClick={onClose}
            aria-label="운세 메뉴 닫기"
            style={{
              position: "absolute",
              inset: 0,
              border: 0,
              backgroundColor: "rgba(15, 23, 42, 0.38)",
              cursor: "pointer",
            }}
          />
          <aside
            style={{
              position: "relative",
              height: "100%",
              width: "268px",
              maxWidth: "78vw",
              backgroundColor: "#ffffff",
              boxShadow: "0 20px 44px rgba(15, 23, 42, 0.24)",
            }}
          >
            <div
              style={{
                display: "flex",
                height: "48px",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottom: "1px solid #e8eef7",
                padding: "0 14px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "7px", color: "#12203b" }}>
                <Menu
                  size={17}
                  style={{ width: 17, height: 17, color: "#2158dc", flexShrink: 0 }}
                  aria-hidden="true"
                />
                <span style={{ fontSize: "16.5px", fontWeight: 800, letterSpacing: "-0.02em" }}>
                  운세 메뉴
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="운세 메뉴 닫기"
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: "32px",
                  height: "32px",
                  borderRadius: "8px",
                  border: 0,
                  backgroundColor: "transparent",
                  fontSize: "20px",
                  color: "#4a5b77",
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>
            <SidebarScrollArea style={{ height: "calc(100% - 48px)" }}>
              <SidebarBody open mobile onToggle={onClose} onNavigate={onClose} />
            </SidebarScrollArea>
          </aside>
        </div>
      )}

      <style>{`
        .unse-desktop-sidebar {
          display: none;
        }
        .unse-desktop-sidebar.is-fill-mode {
          position: relative;
          height: 100%;
        }
        .unse-desktop-sidebar.is-sticky-mode {
          position: sticky;
          top: 75px;
          height: calc(100dvh - 75px);
          z-index: 30;
        }
        @media (min-width: 1024px) {
          .unse-desktop-sidebar.is-sticky-mode {
            top: 101px;
            height: calc(100dvh - 101px);
          }
        }
        .unse-mobile-sidebar-backdrop {
          position: fixed;
          inset: 0;
          z-index: 50;
        }
        @media (min-width: 768px) {
          .unse-desktop-sidebar {
            display: block;
          }
          .unse-mobile-sidebar-backdrop {
            display: none;
          }
        }
        .unse-sb-row:hover {
          background-color: #f3f7fe !important;
          color: #1d56d8 !important;
        }
        .unse-sb-sub:hover {
          background-color: rgba(255, 255, 255, 0.9) !important;
          color: #2158dc !important;
        }
        .unse-sb-leaf:hover {
          background-color: rgba(255, 255, 255, 0.9) !important;
          color: #2158dc !important;
        }
        .unse-sb-collapsed:hover {
          background-color: #eaf2ff !important;
          color: #2158dc !important;
        }
        .unse-sidebar-toggle:hover {
          border-color: #2158dc !important;
          background-color: #eaf2ff !important;
          color: #2158dc !important;
        }
        .fortune-sidebar-scroll {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .fortune-sidebar-scroll::-webkit-scrollbar {
          width: 0;
          height: 0;
        }
      `}</style>
    </>
  );
}
