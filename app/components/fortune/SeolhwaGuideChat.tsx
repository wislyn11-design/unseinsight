"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUp, Maximize2, MessagesSquare, Minimize2, RotateCcw, X } from "lucide-react";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  loadActiveSajuChart,
  readActiveSajuChart,
} from "@/app/lib/saju/chart-storage";
import styles from "./SeolhwaGuideChat.module.css";

type SeolhwaState = "idle" | "listen" | "think" | "talk";
type ResizeDir = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

type ServiceKey =
  | "today"
  | "saju"
  | "tojeong"
  | "wealth"
  | "career"
  | "compatibility"
  | "children"
  | "oracle"
  | "manseryeok"
  | "general";

type ChatMessage = {
  id: string;
  role: "user" | "seolhwa";
  headline?: string;
  text: string;
  serviceKey?: ServiceKey;
  reason?: string;
  followups?: string[];
  suggestDosa?: boolean;
  suggestStore?: boolean;
  recommendedProducts?: {
    id: string;
    name: string;
    priceText: string;
    badge?: string;
    url: string;
  }[];
  isGreeting?: boolean;
  isClarifying?: boolean;
  clarifyChoices?: string[];
};

type WindowPos = {
  left: number;
  top: number;
};

type WindowSize = {
  width: number;
  height: number;
};

const STORAGE_CLOSED_SESSION = "unseinsight:seolhwa-closed-v1";
const STORAGE_CLOSED_PERSIST = "unseinsight:seolhwa-closed-persist-v1";

function isUserClosedSeolhwa(): boolean {
  try {
    return (
      localStorage.getItem(STORAGE_CLOSED_PERSIST) === "1" ||
      sessionStorage.getItem(STORAGE_CLOSED_SESSION) === "1"
    );
  } catch {
    return false;
  }
}

function setUserClosedSeolhwa(closed: boolean) {
  try {
    if (closed) {
      localStorage.setItem(STORAGE_CLOSED_PERSIST, "1");
      sessionStorage.setItem(STORAGE_CLOSED_SESSION, "1");
    } else {
      localStorage.removeItem(STORAGE_CLOSED_PERSIST);
      sessionStorage.removeItem(STORAGE_CLOSED_SESSION);
    }
  } catch {
    // 무시
  }
}
const STORAGE_POS = "unseinsight:seolhwa-pos-v3";
const STORAGE_SIZE = "unseinsight:seolhwa-size-v3";
const STORAGE_VIEW_MODE = "unseinsight:seolhwa-view-v2";
const STORAGE_FONT_LARGE = "unseinsight:seolhwa-font-large-v3";
const STORAGE_CHAT_PREFIX = "unseinsight:seolhwa-chat-v3:";

const DEFAULT_WIDTH = 420;
const DEFAULT_HEIGHT = 740;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 360;

const VIDEO_PATHS: Record<SeolhwaState, string> = {
  idle: "/images/seolhwa/seolhwa-idle.mp4",
  listen: "/images/seolhwa/seolhwa-listen.mp4",
  talk: "/images/seolhwa/seolhwa-talk.mp4",
  think: "/images/seolhwa/seolhwa-think.mp4",
};

const FALLBACK_IDLE_VIDEO = "/images/mobile/seolhwa-idle-loop.mp4";
const PRIMARY_POSTER = "/images/seolhwa/seolhwa-poster.webp";
const FALLBACK_POSTER = "/images/mobile/guide-character.png";

const STATE_LABELS: Record<SeolhwaState, string> = {
  idle: "편하게 말씀하세요",
  listen: "듣고 있어요",
  think: "사주를 살피는 중",
  talk: "답해드리고 있어요",
};

const SERVICE_GREETINGS: Record<
  ServiceKey,
  {
    menuLead: string;
    body: string;
    teaser: string;
    chips: string[];
  }
> = {
  today: {
    menuLead: "오늘의 운세가 궁금하시군요.",
    body: "하루 흐름이나 일정 고민이 생기면\n언제든 편하게 말씀해 주세요.",
    teaser: "안녕하세요, 설화예요.\n오늘의 운세가 궁금하시군요!",
    chips: ["오늘 꼭 챙길 행동은?", "오늘 피할 말이나 선택은?"],
  },
  saju: {
    menuLead: "사주총평을 보고 계시네요.",
    body: "타고난 기질이나 대운의 흐름 중\n궁금한 부분을 편하게 물어보세요.",
    teaser: "사주총평을 함께 살펴볼까요?",
    chips: ["내 가장 큰 강점은 뭐예요?", "지금 시기 주의할 점은?"],
  },
  tojeong: {
    menuLead: "2027년 토정비결을 살펴보고 계시군요.",
    body: "다가올 한 해의 기회나 조심할 달이\n궁금하시면 언제든 말씀하세요.",
    teaser: "2027년 흐름을 물어보세요!",
    chips: ["2027년 제일 좋은 달은?", "새해 조심할 부분은?"],
  },
  wealth: {
    menuLead: "재물운을 보고 계시네요.",
    body: "돈이 모이는 흐름이나 지출·투자 타이밍 중\n고민되는 부분을 들려주세요.",
    teaser: "재물 흐름이 궁금하시군요!",
    chips: ["올해 돈 새는 구멍은?", "재물운 열리는 타이밍은?"],
  },
  career: {
    menuLead: "직업운을 살펴보고 계시네요.",
    body: "이직, 도전, 승진이나 직장 안의 고민을\n편하게 털어놓아 주세요.",
    teaser: "일과 진로 고민 있으세요?",
    chips: ["이직·변화해도 괜찮을까요?", "직장에서 강점 살리는 법은?"],
  },
  compatibility: {
    menuLead: "궁합 풀이를 보고 계시네요.",
    body: "두 사람이 잘 맞는 지점이나 부딪히는 이유 중\n궁금한 걸 편하게 물어보세요.",
    teaser: "두 사람 궁합을 풀어드릴까요?",
    chips: ["갈등 줄이는 대화법은?", "서로 잘 맞는 포인트는?"],
  },
  children: {
    menuLead: "자녀운과 가족 궁합을 살펴보고 계시군요.",
    body: "아이의 기질, 진로, 부모와의 소통 고민을\n편하게 말씀해 주세요.",
    teaser: "자녀·가족 고민 있으신가요?",
    chips: ["아이 마음을 여는 말투는?", "요즘 아이가 예민한 이유는?"],
  },
  oracle: {
    menuLead: "고민 점괘를 보고 계시네요.",
    body: "지금 마음에 걸리는 선택이 있으시면\n편하게 들려주세요.",
    teaser: "지금 고민을 함께 정리해요!",
    chips: ["지금 바로 결정해도 될까요?", "조심해야 할 변수는?"],
  },
  manseryeok: {
    menuLead: "만세력 원국표를 확인하고 계시군요.",
    body: "내 사주에서 강한 기운과 부족한 기운을\n알기 쉽게 풀어드릴까요?",
    teaser: "만세력을 쉽게 설명해드릴게요!",
    chips: ["내 부족한 기운은 뭐예요?", "내 사주 한 줄 요약은?"],
  },
  general: {
    menuLead: "운세 풀이를 보고 계시네요.",
    body: "궁금한 게 생기면\n언제든 편하게 말씀해 주세요.",
    teaser: "궁금한 점을 설화에게 물어보세요!",
    chips: ["오늘 내 운세 핵심은?", "요즘 가장 신경 쓸 일은?"],
  },
};

function resolveServiceKey(pathname: string): ServiceKey {
  if (pathname.startsWith("/fortune/today")) return "today";
  if (pathname.startsWith("/fortune/saju")) return "saju";
  if (pathname.startsWith("/fortune/tojeong")) return "tojeong";
  if (pathname.startsWith("/fortune/wealth")) return "wealth";
  if (pathname.startsWith("/fortune/career")) return "career";
  if (pathname.startsWith("/fortune/compatibility")) return "compatibility";
  if (pathname.startsWith("/fortune/children")) return "children";
  if (pathname.startsWith("/fortune/oracle")) return "oracle";
  if (pathname.startsWith("/fortune/manseryeok")) return "manseryeok";
  return "general";
}

function makeMsgId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * 설화가 이야기할 때 답답한 긴 덩어리가 되지 않도록 문장 단위 자동 줄바꿈
 */
function splitReadableLines(rawText: string): string[] {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const result: string[] = [];
  for (const block of normalized.split("\n")) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    const sentences = trimmed
      .replace(/([가-힣"'”’])([.!?])\s+(?=[가-힣A-Za-z0-9"'“‘])/g, "$1$2\n")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    result.push(...sentences);
  }
  return result;
}

function buildGreetingMessage(serviceKey: ServiceKey): ChatMessage {
  return {
    id: makeMsgId(),
    role: "seolhwa",
    headline: "안녕하세요, 설화예요.",
    text: "궁금한 것이 있으면 언제든지 말씀해 주세요.",
    serviceKey,
    isGreeting: true,
  };
}

function isLegacyGreetingMessage(msg: ChatMessage | null | undefined): boolean {
  if (!msg) return true;
  if (msg.isGreeting) return true;
  if (msg.role === "seolhwa" && !msg.reason) {
    const combined = `${msg.headline || ""} ${msg.text || ""}`;
    if (
      combined.includes("하루 흐름이나 일정 고민이 생기면") ||
      combined.includes("타고난 기질이나 대운의 흐름 중") ||
      combined.includes("다가올 한 해의 기회나 조심할 달이") ||
      combined.includes("돈이 모이는 흐름이나 지출·투자 타이밍 중") ||
      combined.includes("이직, 도전, 승진이나 직장 안의 고민을") ||
      combined.includes("두 사람이 잘 맞는 지점이나 부딪히는 이유 중") ||
      combined.includes("아이의 기질, 진로, 부모와의 소통 고민을") ||
      combined.includes("지금 마음에 걸리는 선택이 있으시면") ||
      combined.includes("내 사주에서 강한 기운과 부족한 기운을") ||
      combined.includes("궁금한 것이 있으면 언제든지 말씀해 주세요.")
    ) {
      return true;
    }
  }
  return false;
}

function clampSize(size: WindowSize): WindowSize {
  const maxW = Math.max(MIN_WIDTH, Math.min(860, window.innerWidth - 16));
  const maxH = Math.max(MIN_HEIGHT, window.innerHeight - 16);
  return {
    width: Math.round(Math.min(Math.max(MIN_WIDTH, size.width), maxW)),
    height: Math.round(Math.min(Math.max(MIN_HEIGHT, size.height), maxH)),
  };
}

function clampPosition(pos: WindowPos, winWidth: number, winHeight: number): WindowPos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxLeft = Math.max(8, vw - winWidth - 8);
  const maxTop = Math.max(8, vh - Math.min(winHeight, vh - 16) - 8);
  return {
    left: Math.round(Math.min(Math.max(8, pos.left), maxLeft)),
    top: Math.round(Math.min(Math.max(8, pos.top), maxTop)),
  };
}

export default function SeolhwaGuideChat() {
  const pathname = usePathname() || "";
  const isFortuneRoute = pathname === "/fortune" || pathname.startsWith("/fortune/");
  const serviceKey = resolveServiceKey(pathname);
  const serviceMeta = SERVICE_GREETINGS[serviceKey];

  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [open, setOpen] = useState(false);
  const [showTeaser, setShowTeaser] = useState(false);
  const [sheetMaxHeight, setSheetMaxHeight] = useState<number | null>(null);

  // 보기 모드 & 큰 글씨 모드
  const [showHistory, setShowHistory] = useState(false);
  const [largeFont, setLargeFont] = useState(false);

  // 사주 연결 상태 (chartId)
  const [chartId, setChartId] = useState("");
  const [chartReady, setChartReady] = useState(false);
  const [historyHydrated, setHistoryHydrated] = useState(false);

  // 대화 및 입력 상태
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [mobileQuickInput, setMobileQuickInput] = useState("");
  const [pinnedContext, setPinnedContext] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // 설화 동적 영상 상태 (idle / listen / think / talk)
  const [isTyping, setIsTyping] = useState(false);
  const [isTalking, setIsTalking] = useState(false);
  const [posterSrc, setPosterSrc] = useState(PRIMARY_POSTER);
  const [idleSrc, setIdleSrc] = useState(VIDEO_PATHS.idle);
  const [videoMissing, setVideoMissing] = useState<Partial<Record<SeolhwaState, boolean>>>({});
  const [preloadOthers, setPreloadOthers] = useState(false);

  // PC 드래그 위치 & 자유 크기 조절 상태
  const [pos, setPos] = useState<WindowPos | null>(null);
  const [size, setSize] = useState<WindowSize | null>(null);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
  } | null>(null);

  const resizeRef = useRef<{
    pointerId: number;
    dir: ResizeDir;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    origWidth: number;
    origHeight: number;
  } | null>(null);

  const windowRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const latestPosRef = useRef<WindowPos | null>(null);
  const latestSizeRef = useRef<WindowSize | null>(null);
  const openRef = useRef(false);
  const sendMessageRef = useRef<
    | ((
        rawText: string,
        options?: { isClarifyingReply?: boolean; overridePinnedContext?: string },
      ) => Promise<void>)
    | null
  >(null);
  const wasFortuneRouteRef = useRef(false);
  const prevMobileRef = useRef<boolean | null>(null);
  const prevServiceKeyRef = useRef<ServiceKey | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const talkTimerRef = useRef<number | null>(null);
  const teaserTimerRef = useRef<number | null>(null);
  const videoRefs = useRef<Record<SeolhwaState, HTMLVideoElement | null>>({
    idle: null,
    listen: null,
    talk: null,
    think: null,
  });

  // 1) 클라이언트 마운트 + 모바일 감지 + 저장된 위치·크기·보기모드·글자크기 복원
  useEffect(() => {
    setMounted(true);
    const mobile = window.innerWidth < 768;
    setIsMobile(mobile);
    prevMobileRef.current = mobile;

    try {
      const savedView = localStorage.getItem(STORAGE_VIEW_MODE);
      if (savedView === "history") setShowHistory(true);
      if (localStorage.getItem(STORAGE_FONT_LARGE) === "1") setLargeFont(true);
    } catch {
      // 무시
    }

    const onResize = () => {
      const nextMobile = window.innerWidth < 768;
      const wasMobile = prevMobileRef.current;
      prevMobileRef.current = nextMobile;
      setIsMobile(nextMobile);
      if (wasMobile === true && !nextMobile) {
        // 모바일 폭에서 PC 폭으로 전환 시, 사용자가 X로 닫아 두지 않은 경우에만 열어 둠
        if (!isUserClosedSeolhwa()) {
          setOpen(true);
          setShowTeaser(false);
        }
      } else if (wasMobile === false && nextMobile) {
        // PC 폭에서 모바일 폭으로 줄어들면 기본 닫힘(하단 빠른 입력창)으로 전환
        setOpen(false);
      }
      if (!nextMobile) {
        setSize((prev) => {
          if (!prev) return null;
          const clamped = clampSize(prev);
          latestSizeRef.current = clamped;
          setPos((prevPos) => {
            if (!prevPos) return null;
            const cPos = clampPosition(prevPos, clamped.width, clamped.height);
            latestPosRef.current = cPos;
            return cPos;
          });
          return clamped;
        });
      }
    };
    window.addEventListener("resize", onResize);

    if (!mobile) {
      let restoredSize: WindowSize | null = null;
      try {
        const rawSize = localStorage.getItem(STORAGE_SIZE);
        if (rawSize) {
          const parsedSize = JSON.parse(rawSize) as WindowSize;
          if (Number.isFinite(parsedSize?.width) && Number.isFinite(parsedSize?.height)) {
            restoredSize = clampSize(parsedSize);
            setSize(restoredSize);
            latestSizeRef.current = restoredSize;
          }
        }
      } catch {
        // 무시
      }

      try {
        const rawPos = localStorage.getItem(STORAGE_POS);
        if (rawPos) {
          const parsed = JSON.parse(rawPos) as WindowPos;
          if (Number.isFinite(parsed?.left) && Number.isFinite(parsed?.top)) {
            const w = restoredSize?.width ?? DEFAULT_WIDTH;
            const h = restoredSize?.height ?? Math.min(DEFAULT_HEIGHT, window.innerHeight - 120);
            const cPos = clampPosition(parsed, w, h);
            setPos(cPos);
            latestPosRef.current = cPos;
          }
        }
      } catch {
        // 무시
      }

      // PC는 사용자가 X로 닫아 두지 않았을 때만 기본 열림 상태로 표시
      setOpen(!isUserClosedSeolhwa());
      setShowTeaser(false);
    } else {
      // 모바일은 기본 닫힘 (하단 빠른 채팅창 + 설화 버튼)
      setOpen(false);
      setShowTeaser(false);
    }

    return () => window.removeEventListener("resize", onResize);
  }, []);

  // 1-2) 홈 등 외부 페이지에서 운세 서비스로 진입할 때: 사용자가 X로 닫았으면 계속 닫힘 유지
  useEffect(() => {
    if (!mounted) return;
    const enteringService = !wasFortuneRouteRef.current && isFortuneRoute;
    wasFortuneRouteRef.current = isFortuneRoute;

    if (!isFortuneRoute) return;

    if (enteringService) {
      if (!isMobile) {
        if (!isUserClosedSeolhwa()) {
          setOpen(true);
          setShowTeaser(false);
        } else {
          setOpen(false);
        }
      } else {
        setOpen(false);
      }
    }
  }, [mounted, isFortuneRoute, isMobile]);

  // 2) 활성 사주(chartId) 로드 및 전환 연동 (이벤트 수신 시 재요청 루프 차단)
  const applyActiveEntry = useCallback((active: ReturnType<typeof readActiveSajuChart>) => {
    setChartId(active?.chartId || "");
    setChartReady(true);
  }, []);

  useEffect(() => {
    if (!mounted || !isFortuneRoute) return;
    let cancelled = false;

    const local = readActiveSajuChart();
    if (local?.chartId) {
      applyActiveEntry(local);
    } else {
      void loadActiveSajuChart({
        requirePersisted: false,
        requireAuthenticated: false,
      })
        .then((active) => {
          if (!cancelled) applyActiveEntry(active);
        })
        .catch(() => {
          if (!cancelled) applyActiveEntry(null);
        });
    }

    const onChanged = () => {
      // 이미 저장된 최신 활성 사주만 즉시 읽어 반영 (네트워크 재호출·이벤트 재발송 금지)
      applyActiveEntry(readActiveSajuChart());
    };
    window.addEventListener(ACTIVE_SAJU_CHANGED_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(ACTIVE_SAJU_CHANGED_EVENT, onChanged);
    };
  }, [mounted, isFortuneRoute, applyActiveEntry]);

  // 3) DB에서 대화 기록 불러오기 (실패/미생성 시 localStorage 폴백)
  useEffect(() => {
    if (!mounted || !chartReady || !isFortuneRoute) return;
    let cancelled = false;
    setHistoryHydrated(false);

    async function hydrateHistory() {
      let localMsgs: ChatMessage[] = [];
      try {
        const raw = localStorage.getItem(STORAGE_CHAT_PREFIX + (chartId || "default"));
        if (raw) {
          const parsed = JSON.parse(raw) as ChatMessage[];
          if (Array.isArray(parsed)) {
            localMsgs = parsed.filter((m) => !isLegacyGreetingMessage(m)).slice(-24);
          }
        }
      } catch {
        // 무시
      }

      if (!cancelled) setMessages(localMsgs);

      try {
        const q = encodeURIComponent(chartId || "default");
        const res = await fetch(`/api/fortune/seolhwa-chat?chartId=${q}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && data?.success && data?.dbReady && Array.isArray(data.messages)) {
          if (data.messages.length > 0) {
            setMessages(data.messages as ChatMessage[]);
          }
        }
      } catch {
        // localStorage 유지
      } finally {
        if (!cancelled) setHistoryHydrated(true);
      }
    }

    void hydrateHistory();
    return () => {
      cancelled = true;
    };
  }, [mounted, chartReady, chartId, isFortuneRoute]);

  // localStorage 동기화 백업 (인사말 제외, 실제 대화만 저장)
  useEffect(() => {
    if (!mounted || !chartReady || !historyHydrated) return;
    const realMsgs = messages.filter((m) => !isLegacyGreetingMessage(m));
    try {
      if (realMsgs.length > 0) {
        localStorage.setItem(
          STORAGE_CHAT_PREFIX + (chartId || "default"),
          JSON.stringify(realMsgs.slice(-24)),
        );
      } else {
        localStorage.removeItem(STORAGE_CHAT_PREFIX + (chartId || "default"));
      }
    } catch {
      // 무시
    }
  }, [messages, mounted, chartReady, historyHydrated, chartId]);

  // 4) 대화가 없을 때만 기본 인사 1회 표시 · 채팅 시작 후에는 인사말 제거
  useEffect(() => {
    if (!mounted || !isFortuneRoute || !chartReady || !historyHydrated) return;
    prevServiceKeyRef.current = serviceKey;

    setMessages((prev) => {
      const realMsgs = prev.filter((m) => !isLegacyGreetingMessage(m));
      if (realMsgs.length > 0) {
        return realMsgs.length === prev.length ? prev : realMsgs;
      }
      if (prev.length === 1 && prev[0]?.isGreeting) return prev;
      return [buildGreetingMessage(serviceKey)];
    });
  }, [serviceKey, mounted, isFortuneRoute, chartReady, historyHydrated]);

  // 5) 외부 버튼·하단 입력창 연동 이벤트 ('seolhwa:open' / autoSend 지원)
  useEffect(() => {
    if (!mounted) return;
    const onOpenSeolhwa = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        contextText?: string;
        promptText?: string;
        autoSend?: boolean;
      }>).detail;
      const nextContext = detail?.contextText ? String(detail.contextText).slice(0, 300) : "";
      const nextPrompt = detail?.promptText ? String(detail.promptText).slice(0, 400) : "";
      const shouldAutoSend = Boolean(detail?.autoSend && nextPrompt.trim());

      if (nextContext && !shouldAutoSend) setPinnedContext(nextContext);
      setOpen(true);
      setShowTeaser(false);
      setUserClosedSeolhwa(false);

      if (shouldAutoSend) {
        setInput("");
        window.requestAnimationFrame(() => {
          void sendMessageRef.current?.(nextPrompt, {
            overridePinnedContext: nextContext || undefined,
          });
        });
      } else {
        if (nextPrompt) setInput(nextPrompt);
        window.requestAnimationFrame(() => textareaRef.current?.focus());
      }
    };
    window.addEventListener("seolhwa:open", onOpenSeolhwa);
    return () => window.removeEventListener("seolhwa:open", onOpenSeolhwa);
  }, [mounted]);

  // 6) 모바일 가상 키보드 올라올 때 바텀 시트 높이 자동 조정
  useEffect(() => {
    if (!open || !isMobile) {
      setSheetMaxHeight(null);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;
    const syncHeight = () => {
      const maxH = Math.max(320, Math.round(vv.height));
      setSheetMaxHeight(maxH);
    };
    syncHeight();
    vv.addEventListener("resize", syncHeight);
    return () => vv.removeEventListener("resize", syncHeight);
  }, [open, isMobile]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  // 7) 창이 열리면 나머지 영상 지연 프리로드
  useEffect(() => {
    if (open && !preloadOthers) {
      const timer = window.setTimeout(() => setPreloadOthers(true), 250);
      return () => window.clearTimeout(timer);
    }
  }, [open, preloadOthers]);

  // 마지막 메시지가 설화의 확인 질문(되묻기)인지 여부
  const lastMessage = messages[messages.length - 1] || null;
  const waitingClarify = Boolean(
    !sending &&
      lastMessage?.role === "seolhwa" &&
      lastMessage?.isClarifying &&
      Array.isArray(lastMessage?.clarifyChoices) &&
      lastMessage.clarifyChoices.length > 0,
  );

  // 8) 현재 설화 상태 계산 (되묻기 답변 대기 중에도 '경청' 영상으로 자연스럽게 대기)
  const rawSeolhwaState: SeolhwaState = sending
    ? "think"
    : isTalking
      ? "talk"
      : isTyping || waitingClarify
        ? "listen"
        : "idle";

  const activeVideoState: SeolhwaState = videoMissing[rawSeolhwaState]
    ? rawSeolhwaState === "think" && !videoMissing.listen
      ? "listen"
      : "idle"
    : rawSeolhwaState;

  useEffect(() => {
    if (!mounted || !isFortuneRoute) return;
    const states: SeolhwaState[] = ["idle", "listen", "talk", "think"];
    if (!open) {
      states.forEach((st) => {
        videoRefs.current[st]?.pause();
      });
      return;
    }

    const activeEl = videoRefs.current[activeVideoState];
    if (activeEl) {
      if (activeVideoState === "talk" || activeVideoState === "think") {
        try {
          activeEl.currentTime = 0;
        } catch {
          // 무시
        }
      }
      const p = activeEl.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }

    const pauseTimer = window.setTimeout(() => {
      states.forEach((st) => {
        if (st !== activeVideoState) {
          videoRefs.current[st]?.pause();
        }
      });
    }, 420);

    return () => window.clearTimeout(pauseTimer);
  }, [open, activeVideoState, mounted, isFortuneRoute]);

  useEffect(() => {
    if (!open || !showHistory) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, open, showHistory]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 92)}px`;
  }, [input, open]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (talkTimerRef.current) window.clearTimeout(talkTimerRef.current);
      if (teaserTimerRef.current) window.clearTimeout(teaserTimerRef.current);
    };
  }, []);

  const handleToggleViewMode = () => {
    setShowHistory((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_VIEW_MODE, next ? "history" : "subtitle");
      } catch {
        // 무시
      }
      return next;
    });
  };

  const handleToggleLargeFont = () => {
    setLargeFont((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_FONT_LARGE, next ? "1" : "0");
      } catch {
        // 무시
      }
      return next;
    });
  };

  const handleResetBounds = () => {
    if (isMobile) return;
    setPos(null);
    setSize(null);
    latestPosRef.current = null;
    latestSizeRef.current = null;
    try {
      localStorage.removeItem(STORAGE_POS);
      localStorage.removeItem(STORAGE_SIZE);
    } catch {
      // 무시
    }
  };

  const isTallExpanded = Boolean(
    !isMobile && size && typeof window !== "undefined" && size.height >= window.innerHeight - 40,
  );

  const handleToggleFullHeight = () => {
    if (isMobile) return;
    const winEl = windowRef.current;
    const rect = winEl?.getBoundingClientRect();
    const curW = Math.round(size?.width ?? rect?.width ?? DEFAULT_WIDTH);
    const curLeft = Math.round(pos?.left ?? rect?.left ?? Math.max(8, window.innerWidth - curW - 24));

    if (isTallExpanded) {
      const nextH = Math.min(DEFAULT_HEIGHT, window.innerHeight - 120);
      const nextSize = clampSize({ width: curW, height: nextH });
      const nextPos = clampPosition(
        { left: curLeft, top: Math.max(12, window.innerHeight - nextSize.height - 20) },
        nextSize.width,
        nextSize.height,
      );
      latestSizeRef.current = nextSize;
      latestPosRef.current = nextPos;
      setSize(nextSize);
      setPos(nextPos);
      try {
        localStorage.setItem(STORAGE_SIZE, JSON.stringify(nextSize));
        localStorage.setItem(STORAGE_POS, JSON.stringify(nextPos));
      } catch {
        // 무시
      }
    } else {
      const nextSize = clampSize({ width: curW, height: window.innerHeight - 20 });
      const nextPos = clampPosition({ left: curLeft, top: 10 }, nextSize.width, nextSize.height);
      latestSizeRef.current = nextSize;
      latestPosRef.current = nextPos;
      setSize(nextSize);
      setPos(nextPos);
      try {
        localStorage.setItem(STORAGE_SIZE, JSON.stringify(nextSize));
        localStorage.setItem(STORAGE_POS, JSON.stringify(nextPos));
      } catch {
        // 무시
      }
    }
  };

  const handleInputChange = (val: string) => {
    setInput(val);
    setError("");
    if (val.trim().length > 0) {
      setIsTyping(true);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        setIsTyping(false);
      }, 3600);
    } else {
      setIsTyping(false);
    }
  };

  const sendMessage = async (
    rawText: string,
    options?: { isClarifyingReply?: boolean; overridePinnedContext?: string },
  ) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const prevLast = messages[messages.length - 1];
    const isClarifyingReply = Boolean(
      options?.isClarifyingReply ||
        (prevLast?.role === "seolhwa" && prevLast?.isClarifying),
    );

    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    setIsTyping(false);
    setIsTalking(false);
    setInput("");
    setError("");

    const usedPin = options?.overridePinnedContext ?? pinnedContext;
    setPinnedContext("");

    const userMsg: ChatMessage = {
      id: makeMsgId(),
      role: "user",
      text,
      serviceKey,
    };
    const nextHistory = [...messages.filter((m) => !isLegacyGreetingMessage(m)), userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await fetch("/api/fortune/seolhwa-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          question: text,
          chartId,
          serviceKey,
          pinnedContext: usedPin,
          isClarifyingReply,
          history: nextHistory
            .filter((m) => !m.isGreeting)
            .slice(-6)
            .map((m) => ({
              role: m.role,
              text: [m.headline, m.text].filter(Boolean).join(" ").slice(0, 260),
              isClarifying: Boolean(m.isClarifying),
            })),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.reply) {
        throw new Error(data?.error || "설화의 답변을 받아오지 못했어요.\n다시 말씀해 주세요.");
      }

      const replyHeadline = String(data.reply.headline || "").trim();
      const replyText = String(data.reply.answer || "").trim();
      const replyIsClarifying = Boolean(data.reply.needsClarification);
      const replyClarifyChoices = Array.isArray(data.reply.clarifyChoices)
        ? data.reply.clarifyChoices.map((c: unknown) => String(c || "").trim()).filter(Boolean)
        : [];

      setMessages((prev) => [
        ...prev,
        {
          id: makeMsgId(),
          role: "seolhwa",
          headline: replyHeadline,
          text: replyText,
          serviceKey,
          reason: String(data.reply.reason || ""),
          followups: Array.isArray(data.reply.followups) ? data.reply.followups : [],
          suggestDosa: Boolean(data.reply.suggestDosa),
          suggestStore: Boolean(data.reply.suggestStore),
          recommendedProducts: Array.isArray(data.reply.recommendedProducts)
            ? data.reply.recommendedProducts
            : [],
          isClarifying: replyIsClarifying,
          clarifyChoices: replyClarifyChoices,
        },
      ]);

      setIsTalking(true);
      if (talkTimerRef.current) window.clearTimeout(talkTimerRef.current);
      const totalChars = replyHeadline.length + replyText.length;
      const talkDuration = replyIsClarifying
        ? Math.min(4800, Math.max(3000, totalChars * 80))
        : Math.min(12000, Math.max(4500, totalChars * 110));
      talkTimerRef.current = window.setTimeout(() => {
        setIsTalking(false);
      }, talkDuration);
    } catch (err) {
      setError(err instanceof Error ? err.message : "답변 생성 중 문제가 생겼어요.");
    } finally {
      setSending(false);
    }
  };

  sendMessageRef.current = sendMessage;

  const handleClose = () => {
    setOpen(false);
    setShowTeaser(false);
    setUserClosedSeolhwa(true);
  };

  const handleOpen = () => {
    setOpen(true);
    setShowTeaser(false);
    setUserClosedSeolhwa(false);
  };

  const handleMobileQuickSubmit = () => {
    const q = mobileQuickInput.trim();
    if (!q || sending) return;
    setMobileQuickInput("");
    handleOpen();
    void sendMessage(q);
  };

  const handleResetChat = () => {
    const freshGreeting = buildGreetingMessage(serviceKey);
    setMessages([freshGreeting]);
    setPinnedContext("");
    setError("");
    setIsTalking(false);
    setShowHistory(false);
    try {
      localStorage.removeItem(STORAGE_CHAT_PREFIX + (chartId || "default"));
      localStorage.setItem(STORAGE_VIEW_MODE, "subtitle");
    } catch {
      // 무시
    }
    void fetch("/api/fortune/seolhwa-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset", chartId }),
    }).catch(() => {});
  };

  // PC 헤더 드래그 이동
  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile) return;
    const target = e.target as HTMLElement;
    if (target.closest("button")) return;
    const winEl = windowRef.current;
    if (!winEl) return;
    const rect = winEl.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
    };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const winEl = windowRef.current;
    const w = winEl?.offsetWidth || size?.width || DEFAULT_WIDTH;
    const h = winEl?.offsetHeight || size?.height || DEFAULT_HEIGHT;
    const next = clampPosition(
      {
        left: drag.origLeft + (e.clientX - drag.startX),
        top: drag.origTop + (e.clientY - drag.startY),
      },
      w,
      h,
    );
    latestPosRef.current = next;
    setPos(next);
  };

  const onHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // 무시
    }
    const finalPos = latestPosRef.current ?? pos;
    if (finalPos) {
      try {
        localStorage.setItem(STORAGE_POS, JSON.stringify(finalPos));
      } catch {
        // 무시
      }
    }
  };

  // PC 8방향 자유 크기 조절
  const onResizePointerDown =
    (dir: ResizeDir) => (e: React.PointerEvent<HTMLDivElement>) => {
      if (isMobile) return;
      e.stopPropagation();
      e.preventDefault();
      const winEl = windowRef.current;
      if (!winEl) return;
      const rect = winEl.getBoundingClientRect();
      resizeRef.current = {
        pointerId: e.pointerId,
        dir,
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        origWidth: rect.width,
        origHeight: rect.height,
      };
      latestPosRef.current = { left: Math.round(rect.left), top: Math.round(rect.top) };
      latestSizeRef.current = { width: Math.round(rect.width), height: Math.round(rect.height) };
      setPos(latestPosRef.current);
      setSize(latestSizeRef.current);
      setResizing(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    };

  const onResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rs = resizeRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    const dx = e.clientX - rs.startX;
    const dy = e.clientY - rs.startY;
    const maxW = Math.max(MIN_WIDTH, Math.min(860, window.innerWidth - 16));
    const maxH = Math.max(MIN_HEIGHT, window.innerHeight - 16);
    const rightLimit = window.innerWidth - 8;
    const bottomLimit = window.innerHeight - 8;

    let nextLeft = rs.origLeft;
    let nextTop = rs.origTop;
    let nextWidth = rs.origWidth;
    let nextHeight = rs.origHeight;

    if (rs.dir.includes("e")) {
      const desiredW = Math.min(Math.max(MIN_WIDTH, rs.origWidth + dx), maxW);
      if (rs.origLeft + desiredW > rightLimit) {
        nextLeft = Math.max(8, rightLimit - desiredW);
      }
      nextWidth = Math.min(desiredW, rightLimit - nextLeft);
    }
    if (rs.dir.includes("w")) {
      const desiredW = Math.min(Math.max(MIN_WIDTH, rs.origWidth - dx), maxW, rs.origLeft + rs.origWidth - 8);
      nextLeft = rs.origLeft + (rs.origWidth - desiredW);
      nextWidth = desiredW;
    }
    if (rs.dir.includes("s")) {
      // 하단에 붙어 있을 때도 아래로 끌어당기면 위쪽 여백을 자동으로 활용해 높이가 시원하게 커집니다
      const desiredH = Math.min(Math.max(MIN_HEIGHT, rs.origHeight + dy), maxH);
      if (rs.origTop + desiredH > bottomLimit) {
        nextTop = Math.max(8, bottomLimit - desiredH);
      }
      nextHeight = Math.min(desiredH, bottomLimit - nextTop);
    }
    if (rs.dir.includes("n")) {
      const desiredH = Math.min(Math.max(MIN_HEIGHT, rs.origHeight - dy), maxH, rs.origTop + rs.origHeight - 8);
      nextTop = rs.origTop + (rs.origHeight - desiredH);
      nextHeight = desiredH;
    }

    const finalSize = { width: Math.round(nextWidth), height: Math.round(nextHeight) };
    const finalPos = clampPosition({ left: nextLeft, top: nextTop }, finalSize.width, finalSize.height);
    latestSizeRef.current = finalSize;
    latestPosRef.current = finalPos;
    setSize(finalSize);
    setPos(finalPos);
  };

  const onResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const rs = resizeRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    resizeRef.current = null;
    setResizing(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // 무시
    }
    try {
      if (latestSizeRef.current) localStorage.setItem(STORAGE_SIZE, JSON.stringify(latestSizeRef.current));
      if (latestPosRef.current) localStorage.setItem(STORAGE_POS, JSON.stringify(latestPosRef.current));
    } catch {
      // 무시
    }
  };

  const activeChips = useMemo(() => {
    const lastSeolhwa = [...messages].reverse().find((m) => m.role === "seolhwa" && !m.isGreeting);
    if (lastSeolhwa?.followups && lastSeolhwa.followups.length > 0) {
      return lastSeolhwa.followups;
    }
    return serviceMeta.chips;
  }, [messages, serviceMeta.chips]);

  const latestPair = useMemo(() => {
    let lastSeolhwa: ChatMessage | null = null;
    let lastUser: ChatMessage | null = null;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (!lastSeolhwa && m.role === "seolhwa") {
        lastSeolhwa = m;
        continue;
      }
      if (lastSeolhwa && m.role === "user") {
        lastUser = m;
        break;
      }
    }
    return {
      lastSeolhwa,
      lastUser: lastSeolhwa?.isGreeting ? null : lastUser,
    };
  }, [messages]);

  const userTurnCount = useMemo(
    () => messages.filter((m) => m.role === "user").length,
    [messages],
  );

  if (!mounted || !isFortuneRoute) return null;

  const dotClass =
    rawSeolhwaState === "listen"
      ? styles.stateDotListen
      : rawSeolhwaState === "think"
        ? styles.stateDotThink
        : rawSeolhwaState === "talk"
          ? styles.stateDotTalk
          : "";

  const windowInlineStyle = !isMobile
    ? {
        ...(pos
          ? { left: `${pos.left}px`, top: `${pos.top}px`, right: "auto", bottom: "auto" }
          : { right: "24px", bottom: "20px" }),
        ...(size ? { width: `${size.width}px`, height: `${size.height}px` } : {}),
      }
    : sheetMaxHeight
      ? { height: `${sheetMaxHeight}px` }
      : undefined;

  const renderSeolhwaBubble = (msg: ChatMessage, compact: boolean) => {
    const bodyLines = splitReadableLines(msg.text);
    const hasExplicitHeadline = Boolean(msg.headline && msg.headline.trim());
    const leadText = hasExplicitHeadline
      ? msg.headline!.trim()
      : bodyLines.length >= 2
        ? bodyLines[0]
        : "";
    const restLines = hasExplicitHeadline
      ? bodyLines
      : bodyLines.length >= 2
        ? bodyLines.slice(1)
        : bodyLines;

    const isLatestClarify = Boolean(
      waitingClarify &&
        lastMessage?.id === msg.id &&
        Array.isArray(msg.clarifyChoices) &&
        msg.clarifyChoices.length > 0,
    );

    return (
      <div key={msg.id} className={styles.msgRowSeolhwa}>
        <div
          className={`${styles.bubbleSeolhwa} ${compact ? styles.bubbleSeolhwaSubtitle : ""} ${isLatestClarify ? styles.bubbleSeolhwaClarify : ""}`}
        >
          {isLatestClarify && (
            <span className={styles.clarifyBadge}>정확한 풀이를 위한 확인</span>
          )}
          {leadText && <p className={styles.leadLine}>{leadText}</p>}
          {restLines.length > 0 && (
            <div className={styles.bodyLines}>
              {restLines.map((line, idx) => (
                <p key={idx} className={styles.bodyLine}>
                  {line}
                </p>
              ))}
            </div>
          )}
          {isLatestClarify && msg.clarifyChoices && (
            <>
              <div className={styles.clarifyChoicesWrap} role="group" aria-label="상황 선택지">
                {msg.clarifyChoices.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    disabled={sending}
                    className={styles.clarifyChoiceBtn}
                    onClick={() => void sendMessage(choice, { isClarifyingReply: true })}
                  >
                    <span>{choice}</span>
                    <ArrowRight size={15} className={styles.clarifyChoiceArrow} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <p className={styles.clarifyHint}>선택지를 누르거나 아래에 직접 적어 주세요</p>
            </>
          )}
          {msg.reason && (
            <div className={styles.bubbleActionRow}>
              <details className={styles.reasonToggle}>
                <summary>명리 근거 보기 ▾</summary>
                <p>{msg.reason}</p>
              </details>
            </div>
          )}
        </div>
        {Array.isArray(msg.recommendedProducts) && msg.recommendedProducts.length > 0 && (
          <div className={styles.recProductList} aria-label="추천 부적 상품">
            {msg.recommendedProducts.map((prod) => (
              <Link key={prod.id} href={prod.url || "/store"} className={styles.recProductCard}>
                <span className={styles.recProductInfo}>
                  <span className={styles.recProductName}>{prod.name}</span>
                  <span className={styles.recProductPrice}>{prod.priceText}</span>
                </span>
                <ArrowRight size={14} className={styles.recProductArrow} aria-hidden="true" />
              </Link>
            ))}
          </div>
        )}
        {(msg.suggestDosa || msg.suggestStore) && (
          <div className={styles.serviceLinkRow}>
            {msg.suggestDosa && (
              <Link href="/consult" className={styles.dosaLinkBtn}>
                <span>전문가와 1:1 심층 상담</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
            {msg.suggestStore && (
              <Link href="/store" className={styles.storeLinkBtn}>
                <span>부적 쇼핑몰 둘러보기</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* 닫힘 상태: PC는 우측 하단 버튼, 모바일은 하단 채팅 입력창 + 오른쪽 설화 버튼 */}
      {!open && (
        <aside className={styles.launcherWrap} aria-label="설화 AI 상담 열기">
          {showTeaser && !isMobile && (
            <div role="status" className={styles.teaserBubble} onClick={handleOpen}>
              <button
                type="button"
                className={styles.teaserClose}
                aria-label="인사 말풍선 닫기"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowTeaser(false);
                }}
              >
                <X size={11} strokeWidth={2.5} aria-hidden="true" />
              </button>
              {serviceMeta.teaser}
            </div>
          )}

          {isMobile ? (
            <div className={styles.mobileBottomDock}>
              <form
                className={styles.mobileQuickForm}
                onSubmit={(e) => {
                  e.preventDefault();
                  handleMobileQuickSubmit();
                }}
              >
                <input
                  type="text"
                  maxLength={500}
                  disabled={sending}
                  value={mobileQuickInput}
                  onChange={(e) => setMobileQuickInput(e.target.value)}
                  placeholder="궁금한 점을 바로 물어보세요"
                  className={styles.mobileQuickInput}
                  aria-label="설화에게 바로 질문 입력"
                />
                <button
                  type="submit"
                  className={styles.mobileQuickSendBtn}
                  disabled={sending || !mobileQuickInput.trim()}
                  aria-label="질문 전송"
                >
                  <ArrowUp size={16} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </form>

              <button
                type="button"
                className={styles.launcherBtn}
                onClick={handleOpen}
                aria-label="설화 대화창 열기"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={posterSrc}
                  alt="설화"
                  className={styles.launcherAvatar}
                  onError={() => {
                    if (posterSrc !== FALLBACK_POSTER) setPosterSrc(FALLBACK_POSTER);
                  }}
                />
                <span className={styles.launcherTextGroup}>
                  <span className={styles.launcherLabel}>설화</span>
                </span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={styles.launcherBtn}
              onClick={handleOpen}
              aria-label="설화를 불러주세요"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={posterSrc}
                alt="설화"
                className={styles.launcherAvatar}
                onError={() => {
                  if (posterSrc !== FALLBACK_POSTER) setPosterSrc(FALLBACK_POSTER);
                }}
              />
              <span className={styles.launcherTextGroup}>
                <span className={styles.launcherLabel}>설화를 불러주세요</span>
                <span className={styles.launcherSub}>내 사주 아는 AI 가이드</span>
              </span>
            </button>
          )}
        </aside>
      )}

      {/* 열림 상태: 모바일 어두운 배경 */}
      {open && isMobile && (
        <div className={styles.mobileBackdrop} onClick={handleClose} aria-hidden="true" />
      )}

      {/* 열림 상태: 설화 4종 동적 배경 상담창 */}
      {open && (
        <section
          ref={windowRef}
          role="dialog"
          aria-modal={isMobile ? "true" : undefined}
          aria-label="설화 AI 상담창"
          className={`${styles.windowRoot} ${largeFont ? styles.windowFontLarge : ""} ${dragging || resizing ? styles.windowActiveMove : ""}`}
          style={windowInlineStyle}
        >
          {/* PC 전용 8방향 자유 크기 조절 핸들 */}
          {!isMobile && (
            <>
              <div
                className={`${styles.resizeHandle} ${styles.resizeN}`}
                title="위아래로 드래그해 높이 조절"
                onPointerDown={onResizePointerDown("n")}
                onPointerMove={onResizePointerMove}
                onPointerUp={onResizePointerUp}
                onPointerCancel={onResizePointerUp}
                aria-hidden="true"
              />
              <div
                className={`${styles.resizeHandle} ${styles.resizeS}`}
                title="위아래로 드래그해 높이 조절"
                onPointerDown={onResizePointerDown("s")}
                onPointerMove={onResizePointerMove}
                onPointerUp={onResizePointerUp}
                onPointerCancel={onResizePointerUp}
                aria-hidden="true"
              />
              <div
                className={`${styles.resizeHandle} ${styles.resizeE}`}
                onPointerDown={onResizePointerDown("e")}
                onPointerMove={onResizePointerMove}
                onPointerUp={onResizePointerUp}
                onPointerCancel={onResizePointerUp}
                aria-hidden="true"
              />
              <div
                className={`${styles.resizeHandle} ${styles.resizeW}`}
                onPointerDown={onResizePointerDown("w")}
                onPointerMove={onResizePointerMove}
                onPointerUp={onResizePointerUp}
                onPointerCancel={onResizePointerUp}
                aria-hidden="true"
              />
              <div
                className={`${styles.resizeHandle} ${styles.resizeNW}`}
                onPointerDown={onResizePointerDown("nw")}
                onPointerMove={onResizePointerMove}
                onPointerUp={onResizePointerUp}
                onPointerCancel={onResizePointerUp}
                aria-hidden="true"
              />
              <div
                className={`${styles.resizeHandle} ${styles.resizeNE}`}
                onPointerDown={onResizePointerDown("ne")}
                onPointerMove={onResizePointerMove}
                onPointerUp={onResizePointerUp}
                onPointerCancel={onResizePointerUp}
                aria-hidden="true"
              />
              <div
                className={`${styles.resizeHandle} ${styles.resizeSW}`}
                onPointerDown={onResizePointerDown("sw")}
                onPointerMove={onResizePointerMove}
                onPointerUp={onResizePointerUp}
                onPointerCancel={onResizePointerUp}
                aria-hidden="true"
              />
              <div
                className={`${styles.resizeHandle} ${styles.resizeSE}`}
                onPointerDown={onResizePointerDown("se")}
                onPointerMove={onResizePointerMove}
                onPointerUp={onResizePointerUp}
                onPointerCancel={onResizePointerUp}
                onDoubleClick={handleResetBounds}
                title="드래그해 크기 조절 (더블클릭: 기본 크기 복원)"
                aria-label="창 크기 조절"
              >
                <span className={styles.resizeGripDots} />
              </div>
            </>
          )}

          {/* 배경 영상 4종 레이어 + 가독성 그라데이션 스크림 */}
          <div className={styles.videoStage} aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterSrc}
              alt=""
              className={styles.posterImg}
              onError={() => {
                if (posterSrc !== FALLBACK_POSTER) setPosterSrc(FALLBACK_POSTER);
              }}
            />

            {!videoMissing.idle && (
              <video
                ref={(el) => {
                  videoRefs.current.idle = el;
                }}
                src={idleSrc}
                poster={posterSrc}
                muted
                playsInline
                loop
                preload="auto"
                disablePictureInPicture
                className={`${styles.bgVideo} ${activeVideoState === "idle" ? styles.bgVideoActive : ""}`}
                onError={() => {
                  if (idleSrc !== FALLBACK_IDLE_VIDEO) {
                    setIdleSrc(FALLBACK_IDLE_VIDEO);
                  } else {
                    setVideoMissing((prev) => ({ ...prev, idle: true }));
                  }
                }}
              />
            )}

            {preloadOthers && !videoMissing.listen && (
              <video
                ref={(el) => {
                  videoRefs.current.listen = el;
                }}
                src={VIDEO_PATHS.listen}
                poster={posterSrc}
                muted
                playsInline
                loop
                preload="auto"
                disablePictureInPicture
                className={`${styles.bgVideo} ${activeVideoState === "listen" ? styles.bgVideoActive : ""}`}
                onError={() => setVideoMissing((prev) => ({ ...prev, listen: true }))}
              />
            )}

            {preloadOthers && !videoMissing.talk && (
              <video
                ref={(el) => {
                  videoRefs.current.talk = el;
                }}
                src={VIDEO_PATHS.talk}
                poster={posterSrc}
                muted
                playsInline
                loop
                preload="auto"
                disablePictureInPicture
                className={`${styles.bgVideo} ${activeVideoState === "talk" ? styles.bgVideoActive : ""}`}
                onError={() => setVideoMissing((prev) => ({ ...prev, talk: true }))}
              />
            )}

            {preloadOthers && !videoMissing.think && (
              <video
                ref={(el) => {
                  videoRefs.current.think = el;
                }}
                src={VIDEO_PATHS.think}
                poster={posterSrc}
                muted
                playsInline
                loop
                preload="auto"
                disablePictureInPicture
                className={`${styles.bgVideo} ${activeVideoState === "think" ? styles.bgVideoActive : ""}`}
                onError={() => setVideoMissing((prev) => ({ ...prev, think: true }))}
              />
            )}

            <div className={styles.topScrim} />
            <div className={styles.bottomScrim} />
          </div>

          {/* 전경 UI */}
          <div className={styles.foreground}>
            <div
              className={styles.header}
              onPointerDown={onHeaderPointerDown}
              onPointerMove={onHeaderPointerMove}
              onPointerUp={onHeaderPointerUp}
              onPointerCancel={onHeaderPointerUp}
              onDoubleClick={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                handleResetBounds();
              }}
              title={!isMobile ? "드래그해 이동 · 더블클릭해 기본 위치/크기 복원" : undefined}
            >
              <span className={styles.sheetGrabBar} aria-hidden="true" />
              <div className={styles.headerLeft}>
                <span className={styles.brandTitle}>설화</span>
                <span className={styles.statePill}>
                  <span className={`${styles.stateDot} ${dotClass}`} aria-hidden="true" />
                  <span>
                    {waitingClarify && !isTalking && !sending && !isTyping
                      ? "답변을 기다리고 있어요"
                      : STATE_LABELS[rawSeolhwaState]}
                  </span>
                </span>
              </div>
              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={`${styles.modeToggleBtn} ${largeFont ? styles.modeToggleBtnActive : ""}`}
                  onClick={handleToggleLargeFont}
                  title={largeFont ? "기본 글씨 크기로 전환" : "큰 글씨로 보기"}
                  aria-pressed={largeFont}
                >
                  <span>{largeFont ? "가-" : "가+"}</span>
                </button>
                <button
                  type="button"
                  className={`${styles.modeToggleBtn} ${showHistory ? styles.modeToggleBtnActive : ""}`}
                  onClick={handleToggleViewMode}
                  title={showHistory ? "설화 크게 보기 (자막 모드)" : "이전 대화 전체 보기"}
                  aria-pressed={showHistory}
                >
                  <MessagesSquare size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>{showHistory ? "자막" : userTurnCount > 0 ? `대화 ${userTurnCount}` : "대화"}</span>
                </button>
                {!isMobile && (
                  <button
                    type="button"
                    className={styles.headerIconBtn}
                    onClick={handleToggleFullHeight}
                    title={isTallExpanded ? "기본 높이로 줄이기" : "화면 세로 전체로 키우기"}
                    aria-label={isTallExpanded ? "기본 높이로 줄이기" : "화면 세로 전체로 키우기"}
                  >
                    {isTallExpanded ? (
                      <Minimize2 size={14} strokeWidth={2.2} aria-hidden="true" />
                    ) : (
                      <Maximize2 size={14} strokeWidth={2.2} aria-hidden="true" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.headerIconBtn}
                  onClick={handleResetChat}
                  title="새 대화 시작"
                  aria-label="새 대화 시작"
                >
                  <RotateCcw size={14} strokeWidth={2.2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={styles.headerIconBtn}
                  onClick={handleClose}
                  title="닫기"
                  aria-label="설화 상담창 닫기"
                >
                  <X size={16} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 설화 얼굴이 가려지지 않는 투명 공간 */}
            <div
              className={showHistory ? styles.faceSpacer : styles.faceSpacerCompact}
              aria-hidden="true"
            />

            {/* 자막 모드(기본): 최신 답변 1개만 깔끔하게 / 대화 모드: 하단 정렬 + 전체 스크롤 */}
            {showHistory ? (
              <div
                ref={scrollRef}
                className={styles.messagesArea}
                style={{ display: "flex", flexDirection: "column" }}
              >
                <div
                  style={{
                    marginTop: "auto",
                    width: "100%",
                    flexShrink: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: "inherit",
                  }}
                >
                  {messages.map((msg) =>
                    msg.role === "user" ? (
                      <div key={msg.id} className={styles.msgRowUser}>
                        <div className={styles.bubbleUser}>{msg.text}</div>
                      </div>
                    ) : (
                      renderSeolhwaBubble(msg, false)
                    ),
                  )}

                  {sending && (
                    <div className={styles.msgRowSeolhwa}>
                      <div className={styles.typingIndicator} role="status">
                        <span>설화가 사주를 살피고 있어요</span>
                        <span className={styles.typingDot} />
                        <span className={styles.typingDot} />
                        <span className={styles.typingDot} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className={styles.subtitleStage}>
                {sending ? (
                  <>
                    {messages[messages.length - 1]?.role === "user" && (
                      <div className={styles.compactQuestionEcho}>
                        {messages[messages.length - 1].text}
                      </div>
                    )}
                    <div className={styles.msgRowSeolhwa}>
                      <div className={styles.typingIndicator} role="status">
                        <span>설화가 사주를 살피고 있어요</span>
                        <span className={styles.typingDot} />
                        <span className={styles.typingDot} />
                        <span className={styles.typingDot} />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {latestPair.lastUser && (
                      <div className={styles.compactQuestionEcho}>
                        {latestPair.lastUser.text}
                      </div>
                    )}
                    {latestPair.lastSeolhwa &&
                      renderSeolhwaBubble(latestPair.lastSeolhwa, true)}
                  </>
                )}
              </div>
            )}

            {/* 추천(예상) 질문 칩 (되묻기 선택지가 떠 있을 때는 숨겨서 집중도 유지) */}
            {!waitingClarify && activeChips.length > 0 && (
              <div className={styles.quickChips}>
                {activeChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={styles.quickChip}
                    disabled={sending}
                    onClick={() => void sendMessage(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {/* 고정 문맥 표시 */}
            {pinnedContext && (
              <div className={styles.pinRow}>
                <span className={styles.pinText}>선택 문맥: {pinnedContext}</span>
                <button
                  type="button"
                  className={styles.pinClear}
                  onClick={() => setPinnedContext("")}
                  aria-label="선택 문맥 해제"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            )}

            {/* 입력 바 */}
            <div className={styles.inputArea}>
              <div className={styles.inputPill}>
                <textarea
                  ref={textareaRef}
                  rows={1}
                  maxLength={500}
                  disabled={sending}
                  value={input}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onFocus={() => {
                    if (input.trim()) setIsTyping(true);
                  }}
                  onBlur={() => setIsTyping(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void sendMessage(input);
                    }
                  }}
                  placeholder={
                    sending
                      ? "답변을 적고 있어요…"
                      : waitingClarify
                        ? "위 선택지를 누르거나 상황을 직접 적어 주세요"
                        : "설화에게 편하게 말씀해 주세요"
                  }
                  className={styles.textarea}
                  aria-label="설화에게 질문 입력"
                />
                <button
                  type="button"
                  className={styles.sendBtn}
                  disabled={sending || !input.trim()}
                  onClick={() => void sendMessage(input)}
                  aria-label="전송"
                >
                  <ArrowUp size={18} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </div>
              {error && (
                <p role="alert" className={styles.errorText}>
                  {error}
                </p>
              )}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
