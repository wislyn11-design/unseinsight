"use client";

import SeolhwaBottomPromptBar from "@/app/components/fortune/SeolhwaBottomPromptBar";
import { isFortuneSectionVisible } from "@/app/lib/fortune/service-visibility";
import Link from "next/link";
import DailyFortuneWait from "@/app/components/fortune/DailyFortuneWait";
import { recordTodayFortuneView } from "@/app/lib/operations/metrics";
import { DAILY_PROMPT_VERSION } from "@/app/lib/fortune/daily-content-version";
import { loadActiveSajuChart } from "@/app/lib/saju/chart-storage";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type SectionKey = "overall" | "wealth" | "workStudy" | "love" | "health";

type FortuneSection = {
  score?: number;
  title?: string;
  description?: string;
  advice?: string;
  detail?: {
    reason?: string;
    flow?: string;
    goodActions?: string[];
    avoidActions?: string[];
    evidenceKeys?: string[];
  };
  [key: string]: unknown;
};

type TimeFlow = {
  period?: string;
  score?: number;
  description?: string;
};

type TodayCaution = {
  area?: string;
  level?: string;
  title?: string;
  reason?: string;
  action?: string;
  evidenceKeys?: string[];
};

type DailyInsight = {
  headline?: string;
  scene?: string;
  reason?: string;
  basis?: string;
  caution?: string;
  prescription?: string;
  doActions?: string[];
  dontActions?: string[];
  keyword?: string;
  moodScore?: number;
  evidenceKeys?: string[];
};

type TodayFortune = {
  date: string;
  dayPillar?: string;
  overall: FortuneSection;
  wealth: FortuneSection;
  love: FortuneSection;
  workStudy: FortuneSection;
  health: FortuneSection;
  dailyInsight?: DailyInsight;
  timeFlow?: TimeFlow[];
  luckyColor?: string;
  luckyNumbers?: number[];
  recommendedActivity?: string;
  caution?: string;
  cautions?: TodayCaution[];
  advice?: string;
};

type PlanAnalysisItem = {
  task: string;
  reason: string;
};

type PlanAnalysis = {
  summary: string;
  favorable: PlanAnalysisItem[];
  caution: PlanAnalysisItem[];
  postpone: PlanAnalysisItem[];
  recommendedOrder: string[];
};

type MatchedPlanAnalysis = {
  item: PlanAnalysisItem;
  label: string;
  tone: "good" | "care" | "later";
};

type TodayContentView = "today-fortune" | "today-plan" | "today-review" | "today-report";

const LOADING_MESSAGE = "오늘의 흐름을 꼼꼼히 살펴 오늘의 운세를 풀이하고 있습니다.";

const DETAIL_SECTIONS: ReadonlyArray<{
  key: SectionKey;
  label: string;
  eyebrow: string;
  color: string;
}> = [
  { key: "overall", label: "오늘의 총평", eyebrow: "OVERALL", color: "#2158dc" },
  { key: "wealth", label: "재물운", eyebrow: "WEALTH", color: "#0e7c53" },
  { key: "workStudy", label: "직장·학업운", eyebrow: "WORK & STUDY", color: "#b44b1a" },
  { key: "love", label: "대인·애정운", eyebrow: "RELATIONSHIPS", color: "#c7356d" },
  { key: "health", label: "건강·컨디션", eyebrow: "WELLNESS", color: "#6750c7" },
];

const QUICK_PLAN_CHIPS = [
  { label: "+ 중요한 미팅·대화", text: "중요한 미팅 및 대화" },
  { label: "+ 계약·큰 지출", text: "계약서 서명 및 큰 지출" },
  { label: "+ 미뤄둔 연락", text: "미뤄둔 지인·거래처 연락" },
  { label: "+ 문서·업무 정리", text: "밀린 문서 및 업무 정리" },
  { label: "+ 운동·병원 예약", text: "운동 및 병원 예약" },
] as const;

const ALL_TODAY_CONTENT_TABS: Array<{
  id: TodayContentView;
  label: string;
  disabled?: boolean;
}> = [
  { id: "today-fortune", label: "오늘의 운세" },
  { id: "today-plan", label: "오늘 일정 점보기" },
  { id: "today-review", label: "운세일기", disabled: true },
  { id: "today-report", label: "운세 리포트", disabled: true },
];

const TODAY_CONTENT_TABS = ALL_TODAY_CONTENT_TABS.filter((item) =>
  isFortuneSectionVisible(item.id),
);
const DEFAULT_TODAY_VIEW: TodayContentView =
  TODAY_CONTENT_TABS.find((item) => !item.disabled)?.id ?? "today-fortune";

const WEEKDAY_KR = ["일", "월", "화", "수", "목", "금", "토"];
const CIRCLED_NUMS = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"];

function luckyColorSwatch(color?: string): string {
  const cleaned = (color || "").trim();
  const palette: Record<string, string> = {
    남색: "#173568", "깊은 남색": "#173568", 네이비: "#173568",
    파랑: "#2862e3", 파란색: "#2862e3", 청색: "#2862e3", 하늘색: "#60a5fa",
    빨강: "#d94a48", 빨간색: "#d94a48", 적색: "#d94a48", 버건디: "#9b2b48",
    주황: "#ee9257", 주황색: "#ee9257", 코랄: "#f97316",
    노랑: "#e9bf43", 노란색: "#e9bf43", 겨자색: "#ca8a04",
    초록: "#0e7c53", 초록색: "#0e7c53", 녹색: "#0e7c53", "에메랄드 그린": "#0e7c53", 민트: "#34d399", 올리브: "#65a30d",
    보라: "#8c73b7", 보라색: "#8c73b7", 라벤더: "#a78bfa",
    분홍: "#e3a0b4", 분홍색: "#e3a0b4", 핑크: "#f472b6",
    흰색: "#ffffff", 백색: "#ffffff", 아이보리: "#f8f5ee",
    검정: "#222b3b", 검정색: "#222b3b", 검은색: "#222b3b", 차콜: "#334155",
    회색: "#929aa5", 갈색: "#967457", 브라운: "#967457",
    베이지: "#d7c4a6", "따뜻한 베이지": "#d7c4a6", 금색: "#c5a256", 골드: "#c5a256", 은색: "#bdc4ce",
  };
  if (palette[cleaned]) return palette[cleaned];
  for (const [key, hex] of Object.entries(palette)) {
    if (cleaned.includes(key)) return hex;
  }
  return "#3b82f6";
}

function seoulToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function monthParts(dateTextValue: string) {
  const [year, month, day] = dateTextValue.split("-").map(Number);
  return { year, month, day };
}

function formatDateText(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function daysInMonth(dateValue: string) {
  const { year, month } = monthParts(dateValue);
  return new Date(year, month, 0).getDate();
}

function getWeekdayLabel(dateValue: string) {
  const { year, month, day } = monthParts(dateValue);
  return WEEKDAY_KR[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] || "";
}

function shiftMonth(dateValue: string, amount: number) {
  const { year, month, day } = monthParts(dateValue);
  const target = new Date(year, month - 1 + amount, 1);
  const targetYear = target.getFullYear();
  const targetMonth = target.getMonth() + 1;
  const targetDay = Math.min(day, new Date(targetYear, targetMonth, 0).getDate());
  return formatDateText(targetYear, targetMonth, targetDay);
}

function monthTitle(dateValue: string) {
  const { year, month } = monthParts(dateValue);
  return `${year}년 ${month}월`;
}

function fullSelectedDateLabel(dateValue: string, today: string) {
  if (!dateValue) return "";
  const { month, day } = monthParts(dateValue);
  const dow = getWeekdayLabel(dateValue);
  return `${month}월 ${day}일 ${dow}요일${dateValue === today ? " · 오늘" : ""}`;
}

function splitParagraphs(text?: string): string[] {
  const raw = String(text || "").trim();
  if (!raw) return [];
  return raw
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function getSectionStatus(scoreRaw?: number): {
  label: "기회" | "무난" | "주의";
  chipClass: string;
  badgeClass: string;
  barClass: string;
} {
  const score = Number(scoreRaw ?? 70);
  if (score >= 78) {
    return {
      label: "기회",
      chipClass: "border-[#a7f3d0] bg-[#ecfdf5] text-[#0e7c53]",
      badgeClass: "bg-[#ecfdf5] text-[#0e7c53] border-[#a7f3d0]",
      barClass: "bg-[#0e7c53]",
    };
  }
  if (score < 66) {
    return {
      label: "주의",
      chipClass: "border-[#fed7aa] bg-[#fff7ed] text-[#b44b1a]",
      badgeClass: "bg-[#fff7ed] text-[#b44b1a] border-[#fed7aa]",
      barClass: "bg-[#b44b1a]",
    };
  }
  return {
    label: "무난",
    chipClass: "border-[#dce5f2] bg-[#f7f9fc] text-[#172f57]",
    badgeClass: "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]",
    barClass: "bg-[#2158dc]",
  };
}

function getDayTheme(fortune: TodayFortune | null) {
  const keyword = String(fortune?.dailyInsight?.keyword || "").trim();
  const score = Math.round(Number(fortune?.overall?.score ?? 75));

  const isCaution =
    /조심|주의|신중|닫|멈춤|피하|아끼|느긋|과욕|충돌|흔들/.test(keyword) || score < 68;
  const isProactive =
    !isCaution &&
    (/움직|기회|풀리|추진|열리|도전|활기|빛|상승|실속|먼저/.test(keyword) || score >= 80);

  if (isCaution) {
    return {
      tone: "caution" as const,
      modeLabel: "신중 모드",
      cardBg: "sm:bg-[#fffaf5] sm:border-[#fed7aa]",
      badgeBg: "bg-[#b44b1a] text-white",
      scoreBorder: "border-[#fdba74] text-[#b44b1a]",
      planPill: "bg-[#fff7ed] text-[#b44b1a] border border-[#fed7aa]",
    };
  }
  if (isProactive) {
    return {
      tone: "proactive" as const,
      modeLabel: "추진 모드",
      cardBg: "sm:bg-[#f0fdf7] sm:border-[#a7f3d0]",
      badgeBg: "bg-[#0e7c53] text-white",
      scoreBorder: "border-[#6ee7b7] text-[#0e7c53]",
      planPill: "bg-[#ecfdf5] text-[#0e7c53] border border-[#a7f3d0]",
    };
  }
  return {
    tone: "steady" as const,
    modeLabel: "안정 모드",
    cardBg: "sm:bg-[#f4f7fc] sm:border-[#cbd5e1]",
    badgeBg: "bg-[#172f57] text-white",
    scoreBorder: "border-[#cbd5e1] text-[#172f57]",
    planPill: "bg-[#f1f5f9] text-[#172f57] border border-[#cbd5e1]",
  };
}

function matchPlanAnalysis(
  analysis: PlanAnalysis | null,
  task: string,
): MatchedPlanAnalysis | null {
  if (!analysis || !task.trim()) return null;

  const normalizedTask = task.replace(/\s+/g, " ").trim();
  const groups: Array<{
    items: PlanAnalysisItem[];
    label: string;
    tone: MatchedPlanAnalysis["tone"];
  }> = [
    { items: analysis.favorable || [], label: "오늘 진행하기 좋음", tone: "good" },
    { items: analysis.caution || [], label: "신중하게 진행", tone: "care" },
    { items: analysis.postpone || [], label: "가능하면 다른 날로 조정", tone: "later" },
  ];

  for (const group of groups) {
    const item = group.items.find((candidate) => {
      const normalizedCandidate = candidate.task.replace(/\s+/g, " ").trim();
      return (
        normalizedCandidate === normalizedTask ||
        normalizedCandidate.includes(normalizedTask) ||
        normalizedTask.includes(normalizedCandidate)
      );
    });
    if (item) return { item, label: group.label, tone: group.tone };
  }

  return null;
}

function toneBadgeStyle(tone: "good" | "care" | "later") {
  if (tone === "good") {
    return {
      wrap: "bg-[#edf8f3] text-[#177a55] border-[#a7f3d0]",
      dot: "bg-[#177a55]",
      rank: 1,
    };
  }
  if (tone === "later") {
    return {
      wrap: "bg-[#f7f1fb] text-[#73548f] border-[#e2d4f0]",
      dot: "bg-[#73548f]",
      rank: 3,
    };
  }
  return {
    wrap: "bg-[#fff7e9] text-[#a56014] border-[#fde2b8]",
    dot: "bg-[#a56014]",
    rank: 2,
  };
}

function FourLeafCloverIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 11.2c-.3-2.5-2.1-4.7-4.5-4.7-2 0-3.5 1.5-3.5 3.4 0 2.3 2.2 3.9 5.3 3.9-.3 2.5-2.1 4.7-4.5 4.7-.4 0-.8-.1-1.1-.2 1.2 1.2 2.9 1.7 4.4 1.2 1.8-.6 3.1-2.2 3.5-4.3.6 1.7 1.3 3.5 2.4 4.8.4.4 1 .4 1.3 0 .4-.4.3-1-.1-1.4-1-1.1-1.6-2.5-2-3.9 2.9 0 5.3-1.6 5.3-3.9 0-1.9-1.5-3.4-3.5-3.4-2.4 0-4.2 2.2-4.5 4.7.9-2.2 2.6-4.2 2.6-6.3 0-1.9-1.5-3.4-3.4-3.4S6.3 3.5 6.3 5.4c0 2.1 1.7 4.1 2.6 6.3.7-.4 1.5-.6 3.1-.5Z" />
    </svg>
  );
}

function CautionTriangleIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function LightbulbIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.4 1 2.3h6c0-.9.3-1.7 1-2.3A7 7 0 0 0 12 2Z" />
    </svg>
  );
}

function CompassIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" />
    </svg>
  );
}

function ScrollBookIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    </svg>
  );
}

function ArrowIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function LockIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function CalendarIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

export default function TodayFortunePage() {
  const activeFortuneController = useRef<AbortController | null>(null);
  const dateStripRef = useRef<HTMLDivElement | null>(null);

  const [selectedDate, setSelectedDate] = useState("");
  const [activeChartId, setActiveChartId] = useState("");
  const [fortune, setFortune] = useState<TodayFortune | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsBirthProfile, setNeedsBirthProfile] = useState(false);

  const [activeTodayView, setActiveTodayView] =
    useState<TodayContentView>(DEFAULT_TODAY_VIEW);

  // 아코디언 및 명리 근거 열림 상태
  const [openFortuneSections, setOpenFortuneSections] = useState<SectionKey[]>(["overall"]);
  const [openReasons, setOpenReasons] = useState<SectionKey[]>([]);
  const [goodBasisOpen, setGoodBasisOpen] = useState(false);
  const [flashSectionKey, setFlashSectionKey] = useState<SectionKey | null>(null);

  // 오늘 일정 점보기 상태
  const [todayTask, setTodayTask] = useState("");
  const [newTaskInput, setNewTaskInput] = useState("");
  const [planAnalysis, setPlanAnalysis] = useState<PlanAnalysis | null>(null);
  const [analyzedPlanText, setAnalyzedPlanText] = useState("");
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState("");
  const [editingTaskIndex, setEditingTaskIndex] = useState<number | null>(null);
  const [taskDraft, setTaskDraft] = useState("");
  const [savingTaskIndex, setSavingTaskIndex] = useState<number | null>(null);
  const [pendingAddedTask, setPendingAddedTask] = useState<string | null>(null);
  const [deletedPlan, setDeletedPlan] = useState<{
    text: string;
    removedLabel: string;
  } | null>(null);

  const loadFortune = useCallback(
    async (date: string, requestSignal?: AbortSignal) => {
      if (requestSignal?.aborted) return;
      activeFortuneController.current?.abort();
      const controller = new AbortController();
      activeFortuneController.current = controller;
      const signal = controller.signal;
      const abortRequest = () => controller.abort();
      requestSignal?.addEventListener("abort", abortRequest, { once: true });

      setLoading(true);
      setError("");
      setNeedsBirthProfile(false);
      setActiveChartId("");
      let showedCachedFortune = false;

      try {
        const activeEntry = await loadActiveSajuChart({
          requirePersisted: true,
          requireAuthenticated: true,
          signal,
        });
        if (signal?.aborted) return;
        if (!activeEntry) {
          setNeedsBirthProfile(true);
          throw new Error(
            "아직 이 계정에 저장된 사주정보가 없습니다. 사주정보를 한 번 등록하면 다시 입력하지 않아도 됩니다.",
          );
        }

        const chartId = activeEntry?.chartId;
        setActiveChartId(String(chartId || ""));

        if (!chartId) {
          throw new Error("저장된 사주와 연결하지 못했습니다. 잠시 후 다시 시도해주세요.");
        }

        const fortuneCacheKey = `unseinsight:today-fortune:${chartId}:${date}`;
        try {
          const cachedText = sessionStorage.getItem(fortuneCacheKey);
          if (cachedText) {
            const cached = JSON.parse(cachedText);
            if (
              cached?.fortune &&
              cached?.date === date &&
              cached?.chartId === chartId &&
              cached?.promptVersion === DAILY_PROMPT_VERSION
            ) {
              showedCachedFortune = true;
              setFortune(cached.fortune as TodayFortune);
              void recordTodayFortuneView();
              setLoading(false);
              return;
            } else {
              sessionStorage.removeItem(fortuneCacheKey);
            }
          }
        } catch {
          try {
            sessionStorage.removeItem(fortuneCacheKey);
          } catch {
            // ignore storage errors
          }
        }

        const response = await fetch("/api/fortune/today", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chartId, date }),
          signal,
        });

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          throw new Error(data?.error || "오늘의 운세를 불러오지 못했습니다.");
        }

        if (!response.body) {
          throw new Error("Gemini 스트리밍 응답을 받을 수 없습니다.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let completedFortune: TodayFortune | null = null;
        let nextInterpretationId = "";

        const handleEvent = (event: Record<string, unknown>) => {
          if (signal.aborted) return;
          if (event?.type === "complete" && event?.fortune) {
            if (event.promptVersion !== DAILY_PROMPT_VERSION) {
              throw new Error(
                "오늘의 운세 업데이트가 아직 반영되지 않았습니다. 잠시 후 새로고침해 주세요.",
              );
            }
            completedFortune = event.fortune as TodayFortune;
            nextInterpretationId = String(event.interpretationId || "");
            return;
          }
          if (event?.type === "error") {
            throw new Error(
              String(event.error || "Gemini 운세 생성에 실패했습니다. 다시 시도해 주세요."),
            );
          }
        };

        let streamFinished = false;
        try {
          while (true) {
            const { value, done } = await reader.read();
            signal.throwIfAborted();
            if (done) {
              streamFinished = true;
              break;
            }
            buffer += decoder.decode(value, { stream: true });

            let newlineIndex = buffer.indexOf("\n");
            while (newlineIndex >= 0) {
              const line = buffer.slice(0, newlineIndex).trim();
              buffer = buffer.slice(newlineIndex + 1);
              if (line) handleEvent(JSON.parse(line));
              newlineIndex = buffer.indexOf("\n");
            }
          }
          buffer += decoder.decode();
          if (buffer.trim()) handleEvent(JSON.parse(buffer.trim()));
        } finally {
          if (!streamFinished) await reader.cancel().catch(() => {});
          reader.releaseLock();
        }

        signal.throwIfAborted();
        if (!completedFortune) {
          throw new Error("Gemini 운세 생성이 완료되지 않았습니다. 다시 시도해 주세요.");
        }

        setFortune(completedFortune);
        void recordTodayFortuneView();
        setLoading(false);

        try {
          sessionStorage.setItem(
            fortuneCacheKey,
            JSON.stringify({
              fortune: completedFortune,
              promptVersion: DAILY_PROMPT_VERSION,
              interpretationId: nextInterpretationId,
              chartId,
              date,
              cachedAt: Date.now(),
            }),
          );
        } catch {
          // ignore storage errors
        }
      } catch (reason) {
        if (signal.aborted || (reason instanceof Error && reason.name === "AbortError")) return;
        if (showedCachedFortune) {
          console.error("오늘의 운세 백그라운드 갱신 오류:", reason);
          return;
        }
        setFortune(null);
        setError(
          reason instanceof Error ? reason.message : "오늘의 운세를 불러오지 못했습니다.",
        );
      } finally {
        requestSignal?.removeEventListener("abort", abortRequest);
        if (activeFortuneController.current === controller) {
          activeFortuneController.current = null;
        }
        if (!signal?.aborted) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    return () => activeFortuneController.current?.abort();
  }, []);

  useEffect(() => {
    setSelectedDate(seoulToday());
  }, []);

  useEffect(() => {
    if (!selectedDate || !dateStripRef.current) return;
    const activeChip = dateStripRef.current.querySelector<HTMLElement>(
      `[data-date="${selectedDate}"]`,
    );
    activeChip?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [selectedDate]);

  useEffect(() => {
    if (!selectedDate || !activeChartId) return;

    const controller = new AbortController();
    setTodayTask("");
    setNewTaskInput("");
    setEditingTaskIndex(null);
    setTaskDraft("");
    setDeletedPlan(null);
    setAnalyzedPlanText("");
    setPlanAnalysis(null);
    setPlanError("");
    setPendingAddedTask(null);

    void (async () => {
      try {
        const response = await fetch(
          `/api/fortune/today-plan?chartId=${encodeURIComponent(activeChartId)}&date=${encodeURIComponent(selectedDate)}`,
          { cache: "no-store", signal: controller.signal },
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error || "오늘의 계획을 불러오지 못했습니다.");
        }
        const loadedText = String(data?.plan?.planText || "");
        setTodayTask(loadedText);
        setPlanAnalysis((data?.analysis as PlanAnalysis) || null);
        setAnalyzedPlanText(loadedText);
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setTodayTask("");
        setPlanError(
          reason instanceof Error ? reason.message : "오늘의 계획을 불러오지 못했습니다.",
        );
      }
    })();

    return () => controller.abort();
  }, [selectedDate, activeChartId]);

  useEffect(() => {
    if (!selectedDate) return;
    setOpenFortuneSections(["overall"]);
    setOpenReasons([]);
    setGoodBasisOpen(false);
    const controller = new AbortController();
    void loadFortune(selectedDate, controller.signal);
    return () => controller.abort();
  }, [selectedDate, loadFortune]);

  useEffect(() => {
    const syncTodayView = () => {
      const hash = window.location.hash.replace("#", "");
      if (!hash) {
        setActiveTodayView(DEFAULT_TODAY_VIEW);
        return;
      }
      if (hash === "today-review" || hash === "today-report") {
        setActiveTodayView("today-plan");
        window.history.replaceState(null, "", "/fortune/today#today-plan");
        return;
      }
      if (TODAY_CONTENT_TABS.some((item) => item.id === hash && !item.disabled)) {
        setActiveTodayView(hash as TodayContentView);
      }
    };

    syncTodayView();
    window.addEventListener("hashchange", syncTodayView);
    window.addEventListener("popstate", syncTodayView);
    return () => {
      window.removeEventListener("hashchange", syncTodayView);
      window.removeEventListener("popstate", syncTodayView);
    };
  }, []);

  const today = selectedDate ? seoulToday() : "";
  const savedTaskLines = useMemo(
    () =>
      todayTask
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    [todayTask],
  );
  const displayTaskLines = useMemo(
    () => (pendingAddedTask ? [...savedTaskLines, pendingAddedTask] : savedTaskLines),
    [savedTaskLines, pendingAddedTask],
  );
  const previouslyAnalyzedTasks = useMemo(
    () =>
      new Set(
        analyzedPlanText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      ),
    [analyzedPlanText],
  );

  const scrollToTabsTop = useCallback((forceScroll = false) => {
    const runScroll = () => {
      const target = document.getElementById("today-content-tabs");
      const scrollBox = document.getElementById("fortune-content");
      if (target) {
        const rect = target.getBoundingClientRect();
        if (forceScroll || rect.top < 0 || rect.top > window.innerHeight * 0.45) {
          target.scrollIntoView({ behavior: "auto", block: "start" });
        }
      } else if (scrollBox && scrollBox.scrollHeight > scrollBox.clientHeight) {
        scrollBox.scrollTop = 0;
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(runScroll);
    });
    window.setTimeout(runScroll, 80);
  }, []);

  const moveToTodayView = (id: TodayContentView, forceScrollTop = false) => {
    if (!TODAY_CONTENT_TABS.some((item) => item.id === id && !item.disabled)) return;
    setActiveTodayView(id);
    window.history.replaceState(null, "", `/fortune/today#${id}`);
    window.dispatchEvent(new Event("hashchange"));
    scrollToTabsTop(forceScrollTop);
  };

  const showPreviousMonth = () => setSelectedDate((date) => shiftMonth(date, -1));
  const showNextMonth = () => {
    setSelectedDate((date) => {
      const next = shiftMonth(date, 1);
      return next > today ? today : next;
    });
  };

  const analyzeTodayPlan = async (nextText: string): Promise<boolean> => {
    const planText = nextText.trim();
    if (!selectedDate || !activeChartId || !fortune) {
      setPlanError("운세 정보를 불러온 뒤 다시 시도해 주세요.");
      return false;
    }

    setPlanLoading(true);
    setPlanError("");

    try {
      if (!planText) {
        const response = await fetch(
          `/api/fortune/today-plan?chartId=${encodeURIComponent(activeChartId)}&date=${encodeURIComponent(selectedDate)}`,
          { method: "DELETE" },
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || "일정 삭제를 저장하지 못했습니다.");
        setPlanAnalysis(null);
        setAnalyzedPlanText("");
        return true;
      }

      const response = await fetch("/api/fortune/today-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chartId: activeChartId,
          date: selectedDate,
          planText,
          fortuneContext: {
            dayPillar: fortune.dayPillar,
            keyword: fortune.dailyInsight?.keyword,
            headline: fortune.dailyInsight?.headline || fortune.overall?.title,
            reason: fortune.dailyInsight?.reason || fortune.overall?.description,
            caution: fortune.dailyInsight?.caution || fortune.caution,
            prescription: fortune.dailyInsight?.prescription || fortune.overall?.advice,
            cautions: fortune.cautions || [],
            timeFlow: fortune.timeFlow || [],
          },
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || "오늘의 계획을 분석하지 못했습니다.");
      }
      setPlanAnalysis(data.analysis as PlanAnalysis);
      setAnalyzedPlanText(planText);
      return true;
    } catch (reason) {
      setPlanError(
        reason instanceof Error ? reason.message : "오늘의 계획을 분석하지 못했습니다.",
      );
      return false;
    } finally {
      setPlanLoading(false);
    }
  };

  const addTaskWithAnalysis = async (rawText: string) => {
    const clean = rawText.replace(/\s+/g, " ").trim();
    if (!clean) {
      setPlanError("오늘 할 일을 먼저 입력해 주세요.");
      return;
    }
    if (planLoading) return;
    if (savedTaskLines.length >= 10) {
      setPlanError("오늘 일정은 최대 10개까지 등록할 수 있습니다.");
      return;
    }
    if (savedTaskLines.includes(clean)) {
      setPlanError("이미 등록된 일정입니다.");
      return;
    }
    const nextLines = [...savedTaskLines, clean];
    const nextValue = nextLines.join("\n");
    if (nextValue.length > 2000) {
      setPlanError("일정은 전체 2,000자 이내로 작성해 주세요.");
      return;
    }

    setDeletedPlan(null);
    setPendingAddedTask(clean);
    const ok = await analyzeTodayPlan(nextValue);
    setPendingAddedTask(null);
    if (ok) {
      setTodayTask(nextValue);
      setNewTaskInput("");
    }
  };

  const handleAddFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void addTaskWithAnalysis(newTaskInput);
  };

  const beginTaskEdit = (index: number) => {
    if (planLoading) return;
    setEditingTaskIndex(index);
    setTaskDraft(savedTaskLines[index] || "");
    setPlanError("");
  };

  const cancelTaskEdit = () => {
    if (planLoading) return;
    setEditingTaskIndex(null);
    setTaskDraft("");
    setPlanError("");
  };

  const saveTaskEdit = async (index: number) => {
    if (planLoading) return;
    const clean = taskDraft.replace(/\s+/g, " ").trim();
    if (!clean) {
      setPlanError("수정할 일정 내용을 입력해 주세요.");
      return;
    }
    const nextLines = [...savedTaskLines];
    nextLines[index] = clean;
    const nextValue = nextLines.filter(Boolean).join("\n");
    if (nextValue.length > 2000) {
      setPlanError("일정은 전체 2,000자 이내로 작성해 주세요.");
      return;
    }

    setSavingTaskIndex(index);
    const ok = await analyzeTodayPlan(nextValue);
    setSavingTaskIndex(null);
    if (ok) {
      setTodayTask(nextValue);
      setEditingTaskIndex(null);
      setTaskDraft("");
      setDeletedPlan(null);
    }
  };

  const deleteTask = async (index: number) => {
    if (planLoading) return;
    const removedLabel = savedTaskLines[index] || "일정";
    const previousText = todayTask;
    const nextValue = savedTaskLines.filter((_, i) => i !== index).join("\n");
    if (editingTaskIndex === index) {
      setEditingTaskIndex(null);
      setTaskDraft("");
    }
    if (await analyzeTodayPlan(nextValue)) {
      setTodayTask(nextValue);
      setDeletedPlan({ text: previousText, removedLabel });
    }
  };

  const undoDelete = async () => {
    if (!deletedPlan || planLoading) return;
    const restoreText = deletedPlan.text;
    if (await analyzeTodayPlan(restoreText)) {
      setTodayTask(restoreText);
      setDeletedPlan(null);
    }
  };

  const toggleAccordion = (key: SectionKey) => {
    setOpenFortuneSections((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const toggleAllAccordions = () => {
    if (openFortuneSections.length === DETAIL_SECTIONS.length) {
      setOpenFortuneSections([]);
    } else {
      setOpenFortuneSections(DETAIL_SECTIONS.map((item) => item.key));
    }
  };

  const toggleReason = (key: SectionKey) => {
    setOpenReasons((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const jumpToSection = (key: SectionKey) => {
    setOpenFortuneSections((current) => (current.includes(key) ? current : [...current, key]));
    setFlashSectionKey(key);
    window.setTimeout(() => {
      document.getElementById(`acc-${key}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 30);
    window.setTimeout(() => {
      setFlashSectionKey((prev) => (prev === key ? null : prev));
    }, 950);
  };

  // 달력 계산
  const selectedMonth = selectedDate ? monthParts(selectedDate) : null;
  const calendarDates = selectedDate
    ? Array.from({ length: daysInMonth(selectedDate) }, (_, index) =>
        formatDateText(selectedMonth!.year, selectedMonth!.month, index + 1),
      )
    : [];
  const currentMonthKey = today ? today.slice(0, 7) : "";
  const selectedMonthKey = selectedDate ? selectedDate.slice(0, 7) : "";
  const nextMonthDisabled = Boolean(currentMonthKey && selectedMonthKey >= currentMonthKey);

  // 히어로 / 요약 카드 계산
  const dayTheme = getDayTheme(fortune);
  const overallScore = Math.round(Number(fortune?.overall?.score ?? 75));
  const verdictText = (
    fortune?.dailyInsight?.keyword ||
    fortune?.overall?.title ||
    "오늘의 핵심 흐름"
  ).trim();
  const headlineText = (
    fortune?.dailyInsight?.headline ||
    fortune?.overall?.title ||
    ""
  ).replace(/^[\s“”"]+|[\s“”"]+$/g, "");
  const sceneText =
    fortune?.dailyInsight?.scene ||
    splitParagraphs(fortune?.overall?.description)[0] ||
    "";
  const goodSummaryText =
    fortune?.dailyInsight?.reason ||
    fortune?.overall?.detail?.flow ||
    "오늘 강점이 살아나는 영역에 먼저 집중해 보세요.";
  const goodBasisText = (
    fortune?.dailyInsight?.basis ||
    fortune?.overall?.detail?.reason ||
    ""
  ).trim();
  const goodDoList =
    fortune?.dailyInsight?.doActions && fortune.dailyInsight.doActions.length > 0
      ? fortune.dailyInsight.doActions
      : fortune?.overall?.detail?.goodActions || [];
  const cautionSummaryText =
    fortune?.dailyInsight?.caution ||
    fortune?.caution ||
    "서두르거나 확인 없이 결정하는 선택만 한 번 더 점검하세요.";
  const cautionDontList =
    fortune?.dailyInsight?.dontActions && fortune.dailyInsight.dontActions.length > 0
      ? fortune.dailyInsight.dontActions
      : fortune?.overall?.detail?.avoidActions || [];

  // 일정 점보기 집계 및 추천 진행 순서
  const matchedTasks = useMemo(
    () =>
      savedTaskLines.map((task) => ({
        task,
        matched: previouslyAnalyzedTasks.has(task)
          ? matchPlanAnalysis(planAnalysis, task)
          : null,
      })),
    [savedTaskLines, previouslyAnalyzedTasks, planAnalysis],
  );

  const planCounts = useMemo(() => {
    let good = 0;
    let care = 0;
    let later = 0;
    for (const row of matchedTasks) {
      if (row.matched?.tone === "good") good += 1;
      else if (row.matched?.tone === "care") care += 1;
      else if (row.matched?.tone === "later") later += 1;
    }
    return { good, care, later };
  }, [matchedTasks]);

  const orderedPlanFlow = useMemo(() => {
    const analyzedRows = matchedTasks.filter(
      (row): row is { task: string; matched: MatchedPlanAnalysis } => Boolean(row.matched),
    );
    return [...analyzedRows].sort(
      (a, b) => toneBadgeStyle(a.matched.tone).rank - toneBadgeStyle(b.matched.tone).rank,
    );
  }, [matchedTasks]);

  const canShowPlanTab = TODAY_CONTENT_TABS.some(
    (item) => item.id === "today-plan" && !item.disabled,
  );

  return (
    <main className="today-fortune-page min-h-full overflow-x-hidden bg-white text-[#111827]">
      <div className="mx-auto w-full max-w-[1640px] px-0 pb-16 pt-4 sm:px-2 sm:pt-8">
        {/* 공통 상단 헤더 & 날짜 가로 캘린더 바 */}
        <header id="today-compass-top" className="mb-4 sm:mb-8">
          <div className="flex items-end justify-between gap-2.5">
            <div className="min-w-0">
              <h1 className="break-keep text-[22px] font-black tracking-[-0.035em] text-[#0f1e3a] sm:text-[42px]">
                오늘의 나침반
              </h1>
              <p className="mt-0.5 break-keep text-[13px] font-medium text-[#526584] sm:mt-2 sm:text-[21px]">
                하루의 흐름을 읽고, 내 일정을 미리 점쳐보세요.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate(seoulToday())}
              disabled={planLoading}
              className="inline-flex h-8 shrink-0 items-center rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-3 text-[12px] font-extrabold text-[#2158dc] transition hover:bg-[#dbeafe] disabled:opacity-50 sm:h-12 sm:px-5 sm:text-[17px]"
            >
              오늘{today ? ` (${monthParts(today).month}/${monthParts(today).day})` : ""}
            </button>
          </div>

          {/* 날짜 가로 캘린더 바 (모바일 컴팩트 / PC 카드형) */}
          <section
            id="today-map"
            className="mt-3.5 scroll-mt-24 border-y border-[#edf2f7] bg-white py-2.5 sm:mt-6 sm:rounded-[22px] sm:border sm:border-[#e2eaf6] sm:bg-[#f5f8fd] sm:p-5"
          >
            <div className="mb-2 flex items-center justify-between gap-2 sm:mb-3.5 sm:px-1">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={showPreviousMonth}
                  disabled={planLoading}
                  aria-label="이전 달"
                  className="grid h-7 w-7 place-items-center rounded-full border border-[#d6e0f0] bg-white text-[#334155] transition hover:border-[#2158dc] hover:text-[#2158dc] disabled:opacity-40 sm:h-10 sm:w-10"
                >
                  <ArrowIcon className="h-3.5 w-3.5 rotate-180 sm:h-5 sm:w-5" />
                </button>
                <strong className="min-w-[90px] text-center text-[14px] font-extrabold text-[#0f1e3a] sm:min-w-[132px] sm:text-[21px]">
                  {selectedDate ? monthTitle(selectedDate) : "날짜 확인 중"}
                </strong>
                <button
                  type="button"
                  onClick={showNextMonth}
                  disabled={nextMonthDisabled || planLoading}
                  aria-label="다음 달"
                  className="grid h-7 w-7 place-items-center rounded-full border border-[#d6e0f0] bg-white text-[#334155] transition hover:border-[#2158dc] hover:text-[#2158dc] disabled:cursor-not-allowed disabled:opacity-35 sm:h-10 sm:w-10"
                >
                  <ArrowIcon className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
                </button>
              </div>
              <span className="hidden text-[12px] font-semibold text-[#64748b] sm:inline sm:text-[16px]">
                날짜를 눌러 지난 기록과 오늘 흐름을 비교해 보세요
              </span>
            </div>

            <div
              ref={dateStripRef}
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:gap-2 sm:pb-1 [scrollbar-width:thin]"
            >
              {calendarDates.map((dateValue) => {
                const day = monthParts(dateValue).day;
                const dow = getWeekdayLabel(dateValue);
                const active = dateValue === selectedDate;
                const isRealToday = dateValue === today;
                const disabled = Boolean(today && dateValue > today);

                return (
                  <button
                    key={dateValue}
                    type="button"
                    data-date={dateValue}
                    disabled={disabled || planLoading}
                    onClick={() => setSelectedDate(dateValue)}
                    aria-label={`${dateValue}${isRealToday ? " 오늘" : ""}`}
                    aria-current={active ? "date" : undefined}
                    className={`flex min-w-[42px] shrink-0 flex-col items-center rounded-xl border px-1.5 py-1.5 transition disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[62px] sm:rounded-2xl sm:px-2.5 sm:py-2.5 ${
                      active
                        ? "border-[#2158dc] bg-[#2158dc] text-white shadow-xs"
                        : isRealToday
                          ? "border-[#93c5fd] bg-[#f5f9ff] text-[#0f1e3a] sm:bg-white"
                          : "border-transparent bg-[#f7f9fc] text-[#334155] hover:border-[#cbd5e1] sm:bg-white/80 sm:hover:bg-white"
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold sm:text-[14px] ${
                        active
                          ? "text-white/90"
                          : isRealToday
                            ? "text-[#2158dc]"
                            : "text-[#64748b]"
                      }`}
                    >
                      {isRealToday ? "오늘" : dow}
                    </span>
                    <span className="mt-0.5 text-[13.5px] font-black sm:mt-1 sm:text-[19px]">{day}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </header>

        {loading && <DailyFortuneWait status={LOADING_MESSAGE} />}

        {!loading && error && (
          <section className="border-y border-red-100 bg-white py-5 sm:rounded-2xl sm:border sm:p-8 sm:shadow-sm">
            <h2 className="text-[18px] font-extrabold text-red-600 sm:text-[26px]">
              오늘의 운세를 불러오지 못했습니다
            </h2>
            <p className="mt-2 break-words text-[15px] leading-relaxed text-[#5c6678] sm:text-[21px]">
              {error}
            </p>
            <div className="mt-4 flex flex-wrap gap-2 sm:mt-5 sm:gap-3">
              <button
                type="button"
                onClick={() => void loadFortune(selectedDate)}
                className="rounded-xl bg-[#2158dc] px-4 py-2 text-[13.5px] font-extrabold text-white transition hover:bg-[#1843ad] sm:px-6 sm:py-3.5 sm:text-[18px]"
              >
                다시 시도
              </button>
              <Link
                href={needsBirthProfile ? "/saju/input" : "/home"}
                className="rounded-xl border border-[#dce3ed] px-4 py-2 text-[13.5px] font-bold text-[#263149] transition hover:bg-[#f8fafd] sm:px-6 sm:py-3.5 sm:text-[18px]"
              >
                {needsBirthProfile ? "사주정보 입력하기" : "메인으로 돌아가기"}
              </Link>
            </div>
          </section>
        )}

        {!loading && fortune && (
          <>
            {/* 메인 탭 바 */}
            <nav
              id="today-content-tabs"
              className="mb-4 scroll-mt-[72px] overflow-x-auto border-b border-[#e5ebf4] bg-white sm:mb-8 sm:scroll-mt-[110px]"
              aria-label="오늘의 나침반 세부 메뉴"
            >
              <div
                role="tablist"
                aria-label="오늘의 나침반"
                className="grid w-full"
                style={{
                  gridTemplateColumns: `repeat(${TODAY_CONTENT_TABS.length}, minmax(0, 1fr))`,
                }}
              >
                {TODAY_CONTENT_TABS.map((item) => {
                  const active = activeTodayView === item.id;
                  return (
                    <button
                      key={item.id}
                      id={`${item.id}-tab`}
                      type="button"
                      role="tab"
                      aria-controls={item.id}
                      aria-selected={active}
                      disabled={item.disabled}
                      aria-disabled={item.disabled || undefined}
                      onClick={() => moveToTodayView(item.id)}
                      className={`relative flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap px-2 py-2.5 text-center text-[14.5px] tracking-[-0.02em] transition sm:min-h-[62px] sm:gap-2.5 sm:px-4 sm:py-4 sm:text-[24px] ${
                        active
                          ? "font-extrabold text-[#2158dc] after:absolute after:inset-x-0 after:bottom-0 after:h-[2.5px] after:bg-[#2158dc] sm:after:h-[3px]"
                          : item.disabled
                            ? "cursor-not-allowed font-bold text-[#9ca8b9]"
                            : "font-bold text-[#64748b] hover:text-[#172f57]"
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.id === "today-plan" && displayTaskLines.length > 0 && (
                        <span
                          className={`inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-black sm:h-7 sm:min-w-[26px] sm:px-2 sm:text-[15px] ${
                            active ? "bg-[#2158dc] text-white" : "bg-[#e2eaf6] text-[#475569]"
                          }`}
                        >
                          {displayTaskLines.length}
                        </span>
                      )}
                      {item.disabled && (
                        <span className="rounded-full bg-[#f0f2f6] px-1.5 py-0.5 text-[10px] font-semibold text-[#8996a9] sm:px-2 sm:text-[11px]">
                          준비 중
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* =========================================================
                TAB 1: 오늘의 운세 (모바일: 기사형 테두리 없는 흰 바탕 / PC: 카드형)
               ========================================================= */}
            <section
              id="today-fortune"
              role="tabpanel"
              aria-labelledby="today-fortune-tab"
              hidden={activeTodayView !== "today-fortune"}
              className="space-y-5 sm:space-y-8"
            >
              {/* 10초 요약 히어로 (모바일: 기사 리드문 스타일 / PC: 컬러 카드) */}
              <section
                className={`border-b border-[#e5ebf4] bg-white pb-5 pt-1 transition-colors sm:rounded-[24px] sm:border sm:p-9 ${dayTheme.cardBg}`}
                aria-labelledby="today-flow-title"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">
                    <span className="text-[12.5px] font-bold text-[#64748b] sm:text-[19px] sm:font-extrabold sm:text-[#475569]">
                      {fullSelectedDateLabel(selectedDate, today)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold sm:px-4 sm:py-1.5 sm:text-[17px] ${dayTheme.badgeBg}`}
                    >
                      {verdictText}
                    </span>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 rounded-lg border bg-white px-2.5 py-1 text-[11.5px] font-extrabold sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-[17px] ${dayTheme.scoreBorder}`}
                  >
                    <span>{overallScore}점</span>
                    <span className="text-[#cbd5e1]">·</span>
                    <span>{dayTheme.modeLabel}</span>
                  </div>
                </div>

                <h2
                  id="today-flow-title"
                  className="mt-3 break-keep text-[20px] font-black leading-[1.4] tracking-[-0.03em] text-[#0f1e3a] sm:mt-5 sm:text-[34px] sm:leading-[1.36]"
                >
                  “{headlineText}”
                </h2>
                {sceneText && (
                  <p className="mt-2.5 break-words text-[16.5px] font-normal leading-[1.82] tracking-[-0.015em] text-[#111827] sm:mt-4 sm:break-keep sm:text-[23px] sm:font-medium sm:leading-[1.82] sm:text-[#334155]">
                    {sceneText}
                  </p>
                )}
              </section>

              {/* 오늘 좋은 일 vs 오늘 조심할 일 (모바일: 좌측 포인트 바 기사형 / PC: 2단 카드) */}
              <section className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2">
                <article className="flex flex-col justify-between border-b border-[#edf2f7] bg-white pb-5 sm:rounded-[24px] sm:border sm:border-[#bbf7d0] sm:bg-[#ecfdf5]/75 sm:p-8">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#0e7c53] px-2.5 py-0.5 text-[11.5px] font-extrabold text-white sm:gap-2 sm:px-4 sm:py-1.5 sm:text-[17px]">
                        <FourLeafCloverIcon className="h-3 w-3 text-white sm:h-4 sm:w-4" />
                        <span>오늘 좋은 일</span>
                      </span>
                      <span className="text-[11.5px] font-bold text-[#0e7c53] sm:text-[16.5px]">
                        살아나는 기회
                      </span>
                    </div>
                    <p className="mt-2.5 break-words text-[16.5px] font-normal leading-[1.82] tracking-[-0.015em] text-[#111827] sm:mt-5 sm:break-keep sm:text-[23px] sm:font-semibold sm:leading-[1.82] sm:text-[#0f2e22]">
                      {goodSummaryText}
                    </p>
                  </div>
                  {goodDoList.length > 0 && (
                    <div className="mt-3 border-l-[3px] border-[#0e7c53] pl-3 sm:mt-6 sm:rounded-2xl sm:border sm:border-[#a7f3d0] sm:bg-white/90 sm:p-6">
                      <div className="text-[12px] font-extrabold tracking-tight text-[#0e7c53] sm:text-[17px]">
                        하면 좋은 것 (Do)
                      </div>
                      <ul className="mt-1.5 space-y-1.5 text-[15px] font-medium leading-[1.65] text-[#1f2937] sm:mt-3 sm:space-y-3 sm:text-[21px] sm:font-semibold sm:leading-[1.72]">
                        {goodDoList.map((action, idx) => (
                          <li key={idx} className="flex items-start gap-1.5 sm:gap-2">
                            <span className="mt-0.5 font-black text-[#0e7c53]">✓</span>
                            <span className="break-words sm:break-keep">{action}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {goodBasisText && (
                    <div className="mt-3 sm:mt-4">
                      <button
                        type="button"
                        onClick={() => setGoodBasisOpen((prev) => !prev)}
                        aria-expanded={goodBasisOpen}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#a7f3d0] bg-white px-2.5 text-[12px] font-bold text-[#0e7c53] transition hover:bg-[#ecfdf5] sm:h-auto sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-[17px]"
                      >
                        <ScrollBookIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        <span>이렇게 풀이했어요 (명리 근거)</span>
                        <span className="text-[10.5px] sm:text-[14px]">
                          {goodBasisOpen ? "접기 ▲" : "보기 ▼"}
                        </span>
                      </button>
                      {goodBasisOpen && (
                        <div className="mt-2.5 border-l-[3px] border-[#0e7c53] bg-[#f4fbf8] px-3.5 py-2.5 text-[14px] leading-[1.72] text-[#1f3b2e] sm:mt-3.5 sm:rounded-xl sm:border sm:border-[#bbf7d0] sm:bg-white/95 sm:px-5 sm:py-4 sm:text-[20px] sm:leading-[1.82]">
                          {goodBasisText}
                        </div>
                      )}
                    </div>
                  )}
                </article>

                <article className="flex flex-col justify-between border-b border-[#edf2f7] bg-white pb-5 sm:rounded-[24px] sm:border sm:border-[#fed7aa] sm:bg-[#fff7ed]/85 sm:p-8">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#b44b1a] px-2.5 py-0.5 text-[11.5px] font-extrabold text-white sm:gap-2 sm:px-4 sm:py-1.5 sm:text-[17px]">
                        <CautionTriangleIcon className="h-3 w-3 text-white sm:h-4 sm:w-4" />
                        <span>오늘 조심할 일</span>
                      </span>
                      <span className="text-[11.5px] font-bold text-[#9b2b48] sm:text-[16.5px]">
                        피해야 할 지뢰
                      </span>
                    </div>
                    <p className="mt-2.5 break-words text-[16.5px] font-normal leading-[1.82] tracking-[-0.015em] text-[#111827] sm:mt-5 sm:break-keep sm:text-[23px] sm:font-semibold sm:leading-[1.82] sm:text-[#431407]">
                      {cautionSummaryText}
                    </p>
                  </div>
                  {cautionDontList.length > 0 && (
                    <div className="mt-3 border-l-[3px] border-[#b44b1a] pl-3 sm:mt-6 sm:rounded-2xl sm:border sm:border-[#fdba74]/70 sm:bg-white/90 sm:p-6">
                      <div className="text-[12px] font-extrabold tracking-tight text-[#9b2b48] sm:text-[17px]">
                        피해야 할 것 (Don&apos;t)
                      </div>
                      <ul className="mt-1.5 space-y-1.5 text-[15px] font-medium leading-[1.65] text-[#1f2937] sm:mt-3 sm:space-y-3 sm:text-[21px] sm:font-semibold sm:leading-[1.72]">
                        {cautionDontList.map((action, idx) => (
                          <li key={idx} className="flex items-start gap-1.5 sm:gap-2">
                            <span className="mt-0.5 font-black text-[#b44b1a]">✕</span>
                            <span className="break-words sm:break-keep">{action}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              </section>

              {/* 오늘의 작은 제안 & 행운 포인트 */}
              <section className="grid grid-cols-1 gap-3 border-b border-[#edf2f7] bg-white pb-5 sm:gap-6 sm:rounded-[24px] sm:border sm:border-[#e2eaf6] sm:bg-[#f5f8fd] sm:p-7 md:grid-cols-[minmax(0,1fr)_auto]">
                <div className="flex items-start gap-3 sm:gap-3.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#2158dc] text-white sm:h-14 sm:w-14 sm:rounded-2xl sm:shadow-xs">
                    <LightbulbIcon className="h-4 w-4 sm:h-7 sm:w-7" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-extrabold text-[#2158dc] sm:text-[16.5px]">
                      오늘의 작은 제안
                    </div>
                    <p className="mt-0.5 break-words text-[15.5px] font-bold leading-[1.65] text-[#0f1e3a] sm:mt-1 sm:break-keep sm:text-[22px] sm:leading-[1.55]">
                      {fortune.dailyInsight?.prescription ||
                        fortune.overall?.advice ||
                        "오늘 핵심 1가지만 또렷하게 챙겨보세요."}
                    </p>
                    {fortune.recommendedActivity && (
                      <p className="mt-1 break-words text-[13.5px] font-medium text-[#526584] sm:mt-2 sm:break-keep sm:text-[18.5px] sm:font-semibold">
                        추천 행동: {fortune.recommendedActivity}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 pt-1 sm:gap-6 md:border-l md:border-[#e2eaf6] md:pl-7 md:pt-0">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-7 w-7 shrink-0 rounded-full border border-black/10 shadow-inner sm:h-12 sm:w-12"
                      style={{ backgroundColor: luckyColorSwatch(fortune.luckyColor) }}
                    />
                    <div>
                      <div className="text-[11px] font-bold text-[#64748b] sm:text-[15px]">
                        행운의 색
                      </div>
                      <div className="text-[14px] font-extrabold text-[#0f1e3a] sm:text-[20px]">
                        {fortune.luckyColor || "-"}
                      </div>
                    </div>
                  </div>
                  <div className="h-6 w-px bg-[#dce5f2] sm:h-10" />
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-[#0f1e3a] bg-white text-[14px] font-black text-[#0f1e3a] sm:h-12 sm:w-12 sm:text-[22px]">
                      {fortune.luckyNumbers?.[0] ?? "-"}
                    </span>
                    <div>
                      <div className="text-[11px] font-bold text-[#64748b] sm:text-[15px]">
                        행운의 숫자
                      </div>
                      <div className="text-[12.5px] font-extrabold text-[#0f1e3a] sm:text-[17px]">
                        오늘의 수
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 일정 점보기 바로가기 CTA */}
              {canShowPlanTab && (
                <section className="flex items-center justify-between gap-3 rounded-xl border border-[#dbeafe] bg-[#f5f9ff] px-3.5 py-3 sm:rounded-[22px] sm:border-[#bfdbfe] sm:bg-gradient-to-r sm:from-[#eff6ff] sm:to-[#f5f8fd] sm:px-8 sm:py-6">
                  <div className="min-w-0">
                    <strong className="block text-[14px] font-black text-[#0f1e3a] sm:text-[22px]">
                      오늘 일정이 있으신가요?
                    </strong>
                    <p className="mt-0.5 break-keep text-[12.5px] font-medium text-[#475569] sm:mt-1 sm:text-[18.5px]">
                      오늘 스케줄을 적고, 지금 해도 좋을지 미리 점쳐보세요.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => moveToTodayView("today-plan", true)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#2158dc] px-3 text-[12.5px] font-extrabold text-white shadow-xs transition hover:bg-[#1843ad] sm:h-[52px] sm:gap-2 sm:rounded-xl sm:px-6 sm:text-[18px]"
                  >
                    <span>일정 점보기 →</span>
                  </button>
                </section>
              )}

              {/* 5대 분야 강약 스코어 바 (모바일 컴팩트 가로 칩) */}
              <section className="pt-1">
                <div className="mb-2.5 flex items-center justify-between gap-2 sm:mb-4">
                  <h3 className="text-[16px] font-black tracking-tight text-[#0f1e3a] sm:text-[27px]">
                    분야별 오늘의 강약
                  </h3>
                  <span className="text-[11.5px] font-semibold text-[#64748b] sm:text-[16.5px]">
                    누르면 상세로 이동
                  </span>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:gap-4 sm:overflow-visible sm:pb-0 [scrollbar-width:thin]">
                  {DETAIL_SECTIONS.map((item) => {
                    const sec = fortune[item.key];
                    const score = Math.round(Number(sec?.score ?? 70));
                    const st = getSectionStatus(score);

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => jumpToSection(item.key)}
                        className={`flex min-w-[96px] shrink-0 flex-col items-start rounded-xl border p-2.5 text-left transition hover:-translate-y-0.5 sm:min-w-0 sm:rounded-2xl sm:p-5 sm:hover:shadow-xs ${st.chipClass}`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="truncate text-[11.5px] font-extrabold text-[#0f1e3a] sm:text-[18px]">
                            {item.label}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-extrabold sm:rounded-lg sm:border sm:px-2.5 sm:py-1 sm:text-[14.5px] ${st.badgeClass}`}
                          >
                            {st.label}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-baseline gap-0.5 sm:mt-2 sm:gap-1">
                          <strong className="text-[18px] font-black leading-none text-[#0f1e3a] sm:text-[30px]">
                            {score}
                          </strong>
                          <span className="text-[10.5px] font-bold text-[#64748b] sm:text-[16px]">
                            점
                          </span>
                        </div>
                        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/80 sm:mt-3 sm:h-2">
                          <div
                            className={`h-full rounded-full ${st.barClass}`}
                            style={{ width: `${Math.max(10, Math.min(100, score))}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 분야별 상세 풀이 (모바일: 양옆 테두리 없는 기사형 아티클 / PC: 카드 아코디언) */}
              <section className="pt-1">
                <div className="mb-2 flex items-center justify-between border-b-2 border-[#0f1e3a] pb-2 sm:mb-4 sm:border-b-0 sm:pb-0">
                  <h3 className="text-[16px] font-black tracking-tight text-[#0f1e3a] sm:text-[27px]">
                    분야별 상세 풀이
                  </h3>
                  <button
                    type="button"
                    onClick={toggleAllAccordions}
                    className="rounded-lg px-2 py-1 text-[12px] font-bold text-[#2158dc] hover:bg-[#eff6ff] sm:px-0 sm:py-0 sm:text-[17px] sm:hover:bg-transparent sm:hover:underline"
                  >
                    {openFortuneSections.length === DETAIL_SECTIONS.length
                      ? "전체 접기"
                      : "전체 펼치기"}
                  </button>
                </div>

                <div className="divide-y divide-[#e5ebf4] sm:space-y-4 sm:divide-y-0">
                  {DETAIL_SECTIONS.map((item) => {
                    const sec = fortune[item.key];
                    const score = Math.round(Number(sec?.score ?? 70));
                    const st = getSectionStatus(score);
                    const isOpen = openFortuneSections.includes(item.key);
                    const reasonOpen = openReasons.includes(item.key);
                    const paragraphs = splitParagraphs(sec?.description);
                    const goodActions = sec?.detail?.goodActions || [];
                    const avoidActions = sec?.detail?.avoidActions || [];

                    return (
                      <article
                        key={item.key}
                        id={`acc-${item.key}`}
                        className={`bg-white transition sm:overflow-hidden sm:rounded-2xl sm:border ${
                          flashSectionKey === item.key
                            ? "sm:border-[#2158dc] sm:ring-2 sm:ring-[#bfdbfe]"
                            : "sm:border-[#dce5f2]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleAccordion(item.key)}
                          aria-expanded={isOpen}
                          className="grid w-full grid-cols-[1fr_auto] items-center gap-x-2 gap-y-0.5 px-0 py-3.5 text-left transition sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:gap-x-4 sm:px-7 sm:py-5 sm:hover:bg-[#fafcff]"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[15.5px] font-black text-[#0f1e3a] sm:text-[21px]">
                              {item.label}
                            </span>
                          </div>
                          <div className="order-3 col-span-2 min-w-0 sm:order-none sm:col-span-1">
                            <span className="block truncate text-[13.5px] font-semibold text-[#526584] sm:text-[21px] sm:font-bold sm:text-[#475569]">
                              {sec?.title || item.label}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold sm:px-3.5 sm:py-1 sm:text-[16px] ${st.badgeClass}`}
                            >
                              {score}점 · {st.label}
                            </span>
                            <span
                              className={`inline-block text-[16px] font-bold text-[#2158dc] transition-transform sm:text-[22px] ${
                                isOpen ? "rotate-180" : ""
                              }`}
                              aria-hidden="true"
                            >
                              ⌄
                            </span>
                          </div>
                        </button>

                        {isOpen && (
                          <div className="px-0 pb-6 pt-2 sm:border-t sm:border-[#edf2f9] sm:px-8 sm:pb-8 sm:pt-6">
                            {/* 모바일 뉴스 기사 스타일 본문 (흰 바탕, 진한 글씨, 양옆 꽉 찬 자연스러운 줄바꿈) */}
                            <div className="space-y-4 text-[16.5px] font-normal leading-[1.82] tracking-[-0.015em] text-[#111827] sm:space-y-4 sm:text-[23px] sm:leading-[1.85] sm:text-[#334155]">
                              {paragraphs.length > 0 ? (
                                paragraphs.map((p, idx) => (
                                  <p key={idx} className="break-words sm:break-keep">
                                    {p}
                                  </p>
                                ))
                              ) : (
                                <p className="break-words sm:break-keep">
                                  {sec?.advice || "오늘의 흐름을 차분히 살펴보세요."}
                                </p>
                              )}
                              {sec?.detail?.flow && (
                                <p className="break-words text-[15.5px] font-medium leading-[1.75] text-[#374151] sm:break-keep sm:text-[21px] sm:font-semibold sm:leading-[1.8] sm:text-[#526584]">
                                  {sec.detail.flow}
                                </p>
                              )}
                            </div>

                            {(goodActions.length > 0 || avoidActions.length > 0) && (
                              <div className="mt-4 grid grid-cols-1 gap-3 sm:mt-6 sm:gap-5 sm:grid-cols-2">
                                <div className="border-l-[3px] border-[#0e7c53] pl-3 sm:rounded-2xl sm:border sm:border-[#bbf7d0] sm:bg-[#ecfdf5]/60 sm:p-5">
                                  <div className="text-[12px] font-extrabold text-[#0e7c53] sm:text-[16.5px]">
                                    하면 좋은 행동
                                  </div>
                                  <p className="mt-1 break-words text-[15px] font-medium leading-[1.68] text-[#1f2937] sm:mt-2 sm:break-keep sm:text-[19.5px] sm:font-semibold sm:leading-[1.72] sm:text-[#0f2e22]">
                                    {goodActions.length > 0
                                      ? goodActions.join(" · ")
                                      : "오늘 정한 핵심 1가지를 차분히 챙겨보세요."}
                                  </p>
                                </div>
                                <div className="border-l-[3px] border-[#b44b1a] pl-3 sm:rounded-2xl sm:border sm:border-[#fed7aa] sm:bg-[#fff7ed]/70 sm:p-5">
                                  <div className="text-[12px] font-extrabold text-[#b44b1a] sm:text-[16.5px]">
                                    피하면 좋은 행동
                                  </div>
                                  <p className="mt-1 break-words text-[15px] font-medium leading-[1.68] text-[#1f2937] sm:mt-2 sm:break-keep sm:text-[19.5px] sm:font-semibold sm:leading-[1.72] sm:text-[#431407]">
                                    {avoidActions.length > 0
                                      ? avoidActions.join(" · ")
                                      : "확인하지 않은 내용을 서둘러 확정하지 마세요."}
                                  </p>
                                </div>
                              </div>
                            )}

                            {sec?.detail?.reason && (
                              <div className="mt-4">
                                <button
                                  type="button"
                                  onClick={() => toggleReason(item.key)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dce5f2] bg-[#f7f9fc] px-2.5 text-[12px] font-bold text-[#475569] transition hover:border-[#2158dc] hover:text-[#2158dc] sm:h-auto sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-[17px]"
                                >
                                  <ScrollBookIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                  <span>이렇게 풀이했어요 (명리 근거)</span>
                                  <span className="text-[10.5px] sm:text-[14px]">
                                    {reasonOpen ? "접기 ▲" : "보기 ▼"}
                                  </span>
                                </button>
                                {reasonOpen && (
                                  <div className="mt-2.5 border-l-[3px] border-[#2158dc] bg-[#f7f9fc] px-3.5 py-2.5 text-[14.5px] leading-[1.72] text-[#374151] sm:mt-3.5 sm:rounded-xl sm:px-5 sm:py-4 sm:text-[20px] sm:leading-[1.82] sm:text-[#475569]">
                                    {sec.detail.reason}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            </section>

            {/* =========================================================
                TAB 2: 오늘 일정 점보기 (모바일 컴팩트 + 깔끔한 리스트)
               ========================================================= */}
            <section
              id="today-plan"
              role="tabpanel"
              aria-labelledby="today-plan-tab"
              hidden={activeTodayView !== "today-plan"}
              className="space-y-5 sm:space-y-8"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="border-l-[3.5px] border-[#2158dc] pl-3 text-[18px] font-black tracking-tight text-[#0f1e3a] sm:border-l-[5px] sm:pl-4 sm:text-[32px]">
                    오늘 일정 점보기
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold sm:px-4 sm:py-1.5 sm:text-[16.5px] ${dayTheme.planPill}`}
                  >
                    {verdictText}
                  </span>
                </div>
                <p className="mt-1.5 break-words text-[14px] leading-relaxed text-[#526584] sm:mt-2.5 sm:break-keep sm:text-[21px]">
                  오늘 예정된 일정을 적으면 흐름에 맞춰{" "}
                  <strong>진행할 일, 신중할 일, 미루면 좋은 일</strong>을 짚어드립니다.
                </p>
              </div>

              {/* 상단 일정 입력 영역 */}
              <section className="rounded-xl border border-[#bfdbfe] bg-white p-3.5 shadow-2xs sm:rounded-[24px] sm:border-2 sm:p-7 sm:shadow-[0_8px_24px_rgba(33,88,220,0.07)]">
                <form
                  onSubmit={handleAddFormSubmit}
                  className="flex flex-col items-stretch gap-2 sm:flex-row sm:gap-2.5"
                >
                  <label htmlFor="new-task-input" className="sr-only">
                    오늘 할 일 입력
                  </label>
                  <input
                    id="new-task-input"
                    type="text"
                    maxLength={120}
                    value={newTaskInput}
                    disabled={planLoading}
                    onChange={(e) => {
                      setNewTaskInput(e.target.value);
                      if (planError) setPlanError("");
                    }}
                    placeholder="오늘 할 일 입력 (예: 팀장님 면담, 큰 결제)"
                    className="min-w-0 flex-1 rounded-lg border border-[#cfdcf0] bg-[#f8fafd] px-3.5 py-2.5 text-[14.5px] font-semibold text-[#0f1e3a] outline-none transition placeholder:text-[#94a3b8] focus:border-[#2158dc] focus:bg-white focus:ring-2 focus:ring-[#bfdbfe] disabled:opacity-60 sm:rounded-xl sm:px-5 sm:py-4 sm:text-[20px]"
                  />
                  <button
                    type="submit"
                    disabled={planLoading || !newTaskInput.trim()}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#2158dc] px-4 text-[14px] font-extrabold text-white shadow-xs transition hover:bg-[#1843ad] disabled:cursor-not-allowed disabled:opacity-50 sm:h-auto sm:rounded-xl sm:px-7 sm:text-[19px]"
                  >
                    <span>{pendingAddedTask ? "점보는 중..." : "+ 추가 · 점보기"}</span>
                  </button>
                </form>

                {/* 빠른 예시 칩 */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:mt-3.5 sm:gap-2">
                  <span className="text-[11.5px] font-bold text-[#64748b] sm:text-[16px]">
                    빠른 추가:
                  </span>
                  {QUICK_PLAN_CHIPS.map((chip) => (
                    <button
                      key={chip.text}
                      type="button"
                      disabled={planLoading}
                      onClick={() => void addTaskWithAnalysis(chip.text)}
                      className="rounded-full border border-[#dce6f7] bg-[#f5f8fd] px-2.5 py-1 text-[12px] font-bold text-[#172f57] transition hover:border-[#2158dc] hover:bg-[#eff6ff] hover:text-[#2158dc] disabled:opacity-40 sm:px-4 sm:py-2 sm:text-[16.5px]"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 border-t border-[#edf2f9] pt-2.5 text-[12px] font-semibold text-[#64748b] sm:mt-4 sm:pt-3.5 sm:text-[16px]">
                  현재 {displayTaskLines.length} / 10개 등록됨 · 새 일정만 추가로 분석됩니다.
                </div>

                {planError && (
                  <p
                    role="alert"
                    className="mt-2.5 rounded-lg bg-[#fff4f1] px-3.5 py-2.5 text-[13px] font-bold text-[#b94b35] sm:rounded-xl sm:px-5 sm:py-3.5 sm:text-[17px]"
                  >
                    {planError}
                  </p>
                )}
              </section>

              {/* 오늘 일정 한눈에 요약 & 추천 진행 순서 */}
              {displayTaskLines.length > 0 && planAnalysis && (
                <section className="border-y border-[#e5ebf4] bg-white py-4 sm:rounded-[24px] sm:border sm:border-[#dce6f7] sm:bg-[#f5f8fd] sm:p-8">
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-5">
                    <div>
                      <div className="text-[12px] font-extrabold text-[#2158dc] sm:text-[17px]">
                        오늘 일정 한눈에 요약
                      </div>
                      <p className="mt-1 break-words text-[15.5px] font-medium leading-[1.72] text-[#111827] sm:mt-2 sm:break-keep sm:text-[22px] sm:font-bold sm:leading-[1.68] sm:text-[#0f1e3a]">
                        {planAnalysis.summary}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#a7f3d0] bg-[#edf8f3] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#177a55] sm:px-4 sm:py-1.5 sm:text-[16px]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#177a55] sm:h-2 sm:w-2" />
                          진행 좋음 {planCounts.good}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#fde2b8] bg-[#fff7e9] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#a56014] sm:px-4 sm:py-1.5 sm:text-[16px]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#a56014] sm:h-2 sm:w-2" />
                          신중 진행 {planCounts.care}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e2d4f0] bg-[#f7f1fb] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#73548f] sm:px-4 sm:py-1.5 sm:text-[16px]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#73548f] sm:h-2 sm:w-2" />
                          조정 권장 {planCounts.later}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#f7f9fc] p-3.5 sm:rounded-2xl sm:border sm:border-[#e2eaf6] sm:bg-white sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[12px] font-extrabold text-[#0f1e3a] sm:gap-2 sm:text-[17px]">
                          <CompassIcon className="h-3.5 w-3.5 text-[#2158dc] sm:h-4 sm:w-4" />
                          <span>추천 진행 순서</span>
                        </span>
                        <span className="text-[11px] font-semibold text-[#64748b] sm:text-[15px]">
                          유리한 일부터 먼저 배치
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:mt-3 sm:gap-2">
                        {orderedPlanFlow.length > 0 ? (
                          orderedPlanFlow.map((row, idx) => {
                            const st = toneBadgeStyle(row.matched.tone);
                            return (
                              <span
                                key={`${row.task}-${idx}`}
                                className="inline-flex max-w-full items-center gap-1"
                              >
                                <span
                                  className={`inline-flex max-w-full items-center gap-1 rounded-lg border px-2 py-1 text-[12px] font-bold sm:gap-2 sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-[16px] ${st.wrap}`}
                                >
                                  <span className="font-black">
                                    {CIRCLED_NUMS[idx] || idx + 1}
                                  </span>
                                  <span className="max-w-[140px] truncate sm:max-w-[220px]">
                                    {row.task}
                                  </span>
                                </span>
                                {idx < orderedPlanFlow.length - 1 && (
                                  <span className="text-[11px] font-black text-[#94a3b8]">→</span>
                                )}
                              </span>
                            );
                          })
                        ) : (
                          <span className="text-[12.5px] font-semibold text-[#64748b]">
                            일정을 분석하는 중입니다...
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* 삭제 되돌리기 배너 */}
              {deletedPlan && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] px-3.5 py-2.5 text-[13px] font-bold text-[#1d4ed8] sm:rounded-2xl sm:px-6 sm:py-4 sm:text-[18px]"
                >
                  <span className="break-keep">
                    ‘{deletedPlan.removedLabel}’ 일정을 삭제했습니다.
                  </span>
                  <button
                    type="button"
                    disabled={planLoading || editingTaskIndex !== null}
                    onClick={() => void undoDelete()}
                    className="rounded-lg border border-[#93c5fd] bg-white px-3 py-1 text-[12px] font-extrabold text-[#1d4ed8] transition hover:bg-[#dbeafe] disabled:opacity-40 sm:rounded-xl sm:px-5 sm:py-2 sm:text-[16.5px]"
                  >
                    ↺ 되돌리기
                  </button>
                </div>
              )}

              {/* 일정별 점보기 결과 리스트 (모바일: 양옆 테두리 없는 깔끔한 리스트 / PC: 2단 테이블 카드) */}
              <section className="bg-white sm:overflow-hidden sm:rounded-[22px] sm:border sm:border-[#dce6f7] sm:shadow-[0_10px_28px_rgba(15,30,58,0.05)]">
                <div className="hidden grid-cols-[42%_58%] border-b border-[#e2eaf6] bg-[#f8fafd] md:grid">
                  <div className="px-7 py-4 text-[19px] font-black text-[#0f1e3a]">
                    오늘 할 일
                  </div>
                  <div className="border-l border-[#e2eaf6] px-7 py-4 text-[19px] font-black text-[#0f1e3a]">
                    오늘의 흐름 점보기 결과
                  </div>
                </div>

                {displayTaskLines.length === 0 ? (
                  <div className="py-10 text-center sm:px-6 sm:py-12">
                    <p className="text-[15px] font-bold text-[#475569] sm:text-[20px]">
                      아직 등록된 오늘 일정이 없습니다.
                    </p>
                    <p className="mt-1 text-[13px] text-[#64748b] sm:mt-2 sm:text-[17px]">
                      위 입력창에 일정을 적거나 빠른 추가 칩을 눌러 점을 쳐보세요.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#e8eef7]">
                    {displayTaskLines.map((task, idx) => {
                      const isPendingNew = Boolean(
                        pendingAddedTask && idx === displayTaskLines.length - 1,
                      );
                      const isRowLoading = isPendingNew || savingTaskIndex === idx;
                      const isEditing = !isPendingNew && editingTaskIndex === idx;
                      const matched =
                        !isPendingNew && previouslyAnalyzedTasks.has(task)
                          ? matchPlanAnalysis(planAnalysis, task)
                          : null;
                      const st = matched ? toneBadgeStyle(matched.tone) : null;

                      return (
                        <div
                          key={`${idx}-${task}`}
                          className="grid grid-cols-1 md:grid-cols-[42%_58%]"
                        >
                          {/* 좌측: 순번 + 일정 내용 + 수정/삭제 */}
                          <div className="flex items-start gap-2.5 px-0 pb-3 pt-4 sm:gap-4 sm:px-7 sm:py-6">
                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#edf3ff] text-[12px] font-black text-[#2158dc] sm:h-10 sm:w-10 sm:text-[17px]">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              {isEditing ? (
                                <>
                                  <label className="sr-only" htmlFor={`today-task-edit-${idx}`}>
                                    {idx + 1}번째 일정 수정
                                  </label>
                                  <input
                                    id={`today-task-edit-${idx}`}
                                    type="text"
                                    value={taskDraft}
                                    maxLength={120}
                                    disabled={planLoading}
                                    onChange={(e) => {
                                      setTaskDraft(e.target.value);
                                      if (planError) setPlanError("");
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.nativeEvent.isComposing) return;
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        void saveTaskEdit(idx);
                                      }
                                      if (e.key === "Escape") cancelTaskEdit();
                                    }}
                                    className="w-full rounded-lg border border-[#2158dc] bg-[#f8fbff] px-3 py-1.5 text-[14.5px] font-bold text-[#0f1e3a] outline-none ring-2 ring-[#bfdbfe] sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-[19px]"
                                  />
                                  <div className="mt-2 flex flex-wrap gap-1.5 sm:mt-2.5 sm:gap-2">
                                    <button
                                      type="button"
                                      disabled={planLoading}
                                      onClick={() => void saveTaskEdit(idx)}
                                      className="h-8 rounded-lg bg-[#2158dc] px-3 text-[12.5px] font-extrabold text-white transition hover:bg-[#1843ad] disabled:opacity-40 sm:h-10 sm:px-4 sm:text-[16px]"
                                    >
                                      적용
                                    </button>
                                    <button
                                      type="button"
                                      disabled={planLoading}
                                      onClick={cancelTaskEdit}
                                      className="h-8 rounded-lg border border-[#cbd5e1] bg-white px-3 text-[12.5px] font-bold text-[#475569] transition hover:bg-[#f8fafd] sm:h-10 sm:px-4 sm:text-[16px]"
                                    >
                                      취소
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <div className="flex items-start justify-between gap-2 md:block">
                                  <p className="break-words text-[15.5px] font-extrabold leading-snug text-[#0f1e3a] sm:text-[21px]">
                                    {task}
                                  </p>
                                  <div className="flex shrink-0 items-center gap-1.5 md:mt-3 md:gap-2">
                                    <button
                                      type="button"
                                      disabled={planLoading || editingTaskIndex !== null}
                                      onClick={() => beginTaskEdit(idx)}
                                      className="h-7 rounded-md border border-[#c7dafc] bg-[#f4f8ff] px-2.5 text-[12px] font-bold text-[#2158dc] transition hover:bg-[#e6efff] disabled:opacity-40 sm:h-10 sm:rounded-lg sm:px-4 sm:text-[16px]"
                                    >
                                      수정
                                    </button>
                                    <button
                                      type="button"
                                      disabled={planLoading || editingTaskIndex !== null}
                                      onClick={() => void deleteTask(idx)}
                                      className="h-7 rounded-md border border-[#f1d5d2] bg-white px-2.5 text-[12px] font-bold text-[#b44b1a] transition hover:bg-[#fff4f2] disabled:opacity-40 sm:h-10 sm:rounded-lg sm:px-4 sm:text-[16px]"
                                    >
                                      삭제
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 우측: 점보기 분석 결과 (기사형 본문) */}
                          <div
                            id={idx === 0 ? "today-plan-analysis" : undefined}
                            className="scroll-mt-24 px-0 pb-4 pt-1 sm:px-7 sm:py-6 md:border-l md:border-dashed md:border-[#dfe6f0]"
                          >
                            {isRowLoading ? (
                              <div
                                role="status"
                                aria-live="polite"
                                className="flex items-center gap-2 py-1 text-[14px] font-bold text-[#2158dc] sm:text-[18px]"
                              >
                                <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#2158dc] border-t-transparent sm:h-4 sm:w-4" />
                                <span>오늘 흐름과 일정을 맞춰 점보는 중...</span>
                              </div>
                            ) : matched && st ? (
                              <>
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-extrabold sm:px-4 sm:py-1.5 sm:text-[16px] ${st.wrap}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full sm:h-2 sm:w-2 ${st.dot}`} />
                                  {matched.label}
                                </span>
                                {isEditing && (
                                  <p className="mt-2 text-[12px] font-semibold text-[#8b601e] sm:text-[16px]">
                                    수정 중입니다. 적용을 누르면 다시 점쳐 드립니다.
                                  </p>
                                )}
                                <p className="mt-2 break-words text-[15.5px] font-normal leading-[1.78] tracking-[-0.015em] text-[#111827] sm:mt-3.5 sm:break-keep sm:text-[21px] sm:font-medium sm:leading-[1.82] sm:text-[#334155]">
                                  {matched.item.reason}
                                </p>
                              </>
                            ) : (
                              <p className="break-words text-[14px] leading-relaxed text-[#8996a9]">
                                일정 분석 결과를 불러오는 중입니다.
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </section>

            {/* 하단 자정 안내 배너 (모바일 2줄 컴팩트 / PC 가로형 유지) */}
            <section className="mt-5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 rounded-xl border border-[#dbeafe] bg-[#f7f9ff] px-3 py-2.5 sm:mt-10 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:rounded-[22px] sm:border-[#c7dafc] sm:bg-gradient-to-r sm:from-[#f3f7ff] sm:to-[#f8f6ff] sm:px-8 sm:py-6">
              {/* 모바일 1줄: 아이콘 + 제목 + 자정 오픈 배지 */}
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-[#2158dc] shadow-2xs sm:hidden">
                <CalendarIcon className="h-3.5 w-3.5" />
              </span>
              <strong className="min-w-0 text-[13px] font-extrabold leading-tight tracking-[-0.02em] text-[#0f1e3a] sm:hidden">
                내일의 운세는 자정부터 열려요
              </strong>
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#d6e0f0] bg-white px-2 py-0.5 text-[10.5px] font-extrabold text-[#475569] sm:hidden">
                <LockIcon className="h-2.5 w-2.5" />
                <span>자정 오픈</span>
              </span>
              {/* 모바일 2줄: 전체 폭 설명 문구 */}
              <p className="col-span-3 text-[11.5px] font-medium leading-snug tracking-[-0.02em] text-[#526584] sm:hidden">
                한국 시간(KST) 기준 자정에 새 일진으로 풀이됩니다.
              </p>

              {/* PC(sm 이상) 기존 레이아웃 유지 */}
              <div className="hidden min-w-0 items-center gap-3.5 sm:flex">
                <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-white text-[#2158dc] shadow-2xs">
                  <CalendarIcon className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <strong className="block text-[21px] font-extrabold text-[#0f1e3a]">
                    내일의 운세는 자정부터 열려요
                  </strong>
                  <p className="mt-1 text-[17px] font-medium text-[#526584]">
                    한국 시간(KST) 기준 자정에 새 일진으로 풀이됩니다.
                  </p>
                </div>
              </div>
              <span className="hidden shrink-0 items-center gap-2 rounded-xl border border-[#d6e0f0] bg-white px-5 py-2.5 text-[16.5px] font-extrabold text-[#475569] sm:inline-flex">
                <LockIcon className="h-3.5 w-3.5" />
                <span>자정 오픈</span>
              </span>
            </section>

            <SeolhwaBottomPromptBar
              serviceKey="today"
              title="오늘의 운세, 설화에게 바로 물어보세요"
              subtitle="오늘 일정·결정·인간관계 중 궁금한 점을 적으면 설화 상담창으로 바로 이어져요."
              placeholder="예: 오늘 미뤄둔 연락을 먼저 해도 될까요?"
              quickExamples={[
                "오늘 꼭 챙길 행동은?",
                "오늘 피할 말이나 선택은?",
              ]}
            />

            <p className="mx-auto mt-4 max-w-4xl text-center text-[11.5px] leading-relaxed text-[#7c8ca3] sm:mt-7 sm:text-[15.5px]">
              이 운세는 만세력 계산에 따른 명리학적 경향을 일상 언어로 풀어낸 참고 정보입니다.
              건강·투자·법률·계약 등 중요한 결정은 객관적인 정보와 전문가 판단을 함께 확인해
              주세요.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
