"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import FortuneMinimalChatBar from "@/app/components/fortune/FortuneMinimalChatBar";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  loadActiveSajuChart,
} from "../../../lib/saju/chart-storage";
import {
  openTojeongView,
  useTojeongView,
} from "../../../lib/fortune/tojeong-navigation";
import {
  ReadingRateLimitError,
  useProgressiveReading,
} from "../../../lib/fortune/use-progressive-reading";
import { annotateTojeongTerms } from "../../../lib/fortune/tojeong-term-guide";
import { TOJEONG_SIGNAL_GUIDE } from "../../../lib/fortune/tojeong-signal-guide";
import { notifyWalletUpdated } from "@/app/lib/billing/wallet-client";
import styles from "./Tojeong.module.css";
import MonthlyRemedyCard, { type MonthlyRemedyData } from "./MonthlyRemedyCard";

const categories = [
  {
    key: "wealth",
    label: "재물·자산",
    sub: "수입 · 지출 · 실속 관리와 기회의 흐름",
    icon: "💰",
  },
  {
    key: "work",
    label: "일·직업",
    sub: "역할 변화 · 성과 · 일의 방향성",
    icon: "💼",
  },
  {
    key: "love",
    label: "연애·인연",
    sub: "감정 속도 · 소통 · 가까운 인연",
    icon: "💞",
  },
  {
    key: "home",
    label: "가정생활",
    sub: "가족 분위기 · 일상 안정 · 거리감",
    icon: "🏡",
  },
] as const;

const yearlySections = [
  { key: "bigFlow", label: "올해의 큰 흐름" },
  { key: "firstHalf", label: "상반기 흐름" },
  { key: "secondHalf", label: "하반기 흐름" },
] as const;

const PENDING_AREA_KEY = "unseinsight:tojeongPendingArea";

type Category = (typeof categories)[number]["key"];
type Reason = { reason?: string; evidenceLabels?: string[] };
type Text = { text: string } & Reason;
type Month = { monthId: string; body: string } & Reason;

const annualKeys = ["coreSentence", "bigFlow", "firstHalf", "secondHalf"] as const;
const monthKeys = Array.from(
  { length: 12 },
  (_, index) => `2027-${String(index + 1).padStart(2, "0")}`,
);

type Section = string;
type TransitSignal = {
  code: string;
  label: string;
  tone: "positive" | "neutral" | "caution";
  basis: string;
  guidance: string;
};
type Timing = {
  annualSignals?: TransitSignal[];
  monthBasis: string;
  periods: {
    monthId: string;
    month: number;
    start: { term: string; month: number; day: number; hour: number; minute: number };
    signals?: TransitSignal[];
    remedy?: MonthlyRemedyData;
  }[];
};
type Result = Timing & {
  success: true;
  warning?: string;
  provisional?: boolean;
  billing?: { wallet?: any };
  reading: Partial<{
    yearlyOverview: Record<"coreSentence" | (typeof yearlySections)[number]["key"], Text>;
    categories: Record<Category, { opportunity: Text; caution: Text }>;
    months: Month[];
  }>;
};

type QaMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  reason?: string;
  followUps?: string[];
  contextKey?: string;
  contextLabel?: string;
  quote?: string;
  createdAt?: string;
};

type QaQuota = {
  freeEventActive: boolean;
  freeEventUntil: string;
  eventFreeLimit: number;
  eventFreeUsed: number;
  eventFreeRemaining: number;
  packSize: number;
  packPrice: number;
  packsPurchased: number;
  paidUsed: number;
  paidRemaining: number;
  totalRemaining: number;
  needsPurchase: boolean;
};

type QaContext = {
  key: string;
  label: string;
  quote?: string;
};

function wrapQuotes(text: string) {
  const cleaned = text.trim().replace(/^[“"']|[”"']$/g, "");
  return `“${cleaned}”`;
}

async function requestTojeong<T>(
  chartId: string,
  method: "POST" | "DELETE",
  section?: Section,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/fortune/tojeong", {
    method,
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chartId, section }),
  });
  if (response.redirected || response.status === 401 || response.status === 403) {
    throw new Error("로그인 상태를 확인한 뒤 다시 시도해 주세요.");
  }
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json().catch(() => null) : null;
  if (response.status === 429) {
    const value = response.headers.get("retry-after");
    const retryAt =
      value && /^\d+$/.test(value)
        ? Date.now() + Number(value) * 1000
        : value
          ? Date.parse(value)
          : NaN;
    throw new ReadingRateLimitError(
      typeof data?.error === "string"
        ? data.error
        : "풀이 요청이 몰렸습니다. 잠시 후 다시 시도해 주세요.",
      Number.isFinite(retryAt) ? retryAt : Date.now() + 15_000,
    );
  }
  if (response.ok && data?.success === true) {
    if (data?.billing?.wallet) notifyWalletUpdated(data.billing.wallet);
    if (method === "DELETE") return data;
    if (section && Array.isArray(data.periods)) {
      if (section === "signals" && Array.isArray(data.annualSignals)) return data;
      const reading = data.reading;
      if (
        reading?.yearlyOverview?.[section] ||
        reading?.categories?.[section] ||
        reading?.months?.[0]?.monthId === section
      ) {
        return data;
      }
    }
  }
  if (!response.ok && typeof data?.error === "string" && data.error.trim()) {
    throw new Error(data.error);
  }
  if (response.status === 404 || response.status === 405) {
    throw new Error(
      `토정비결 API에 접근할 수 없습니다 (HTTP ${response.status}). app/api/fortune/tojeong/route.js가 적용되었는지 확인해 주세요.`,
    );
  }
  if (!data) {
    throw new Error(
      `토정비결 API에서 풀이 응답을 받지 못했습니다 (HTTP ${response.status}). 서버 로그를 확인해 주세요.`,
    );
  }
  throw new Error("토정비결 풀이 응답이 올바르지 않습니다.");
}

function fetchSection(chartId: string, section: Section, signal?: AbortSignal) {
  return requestTojeong<Result>(chartId, "POST", section, signal);
}

const isFavorable = (tone: TransitSignal["tone"]) => tone === "positive";

function SignalPill({ label, tone }: Pick<TransitSignal, "label" | "tone">) {
  return (
    <span
      className={`${styles.signalPill} ${isFavorable(tone) ? styles.pillFavorable : styles.pillCaution}`}
    >
      {label}
    </span>
  );
}

const ANNUAL_SIGNAL_GROUPS = [
  {
    key: "favorable",
    className: styles.signalCardFavorable,
    title: "올해 밀고 나가야 할 운",
    tag: "기회",
    intro: "올해 당신에게 힘을 실어 주는 흐름이에요. 망설이기보다 먼저 손을 내밀어 붙잡으세요.",
    match: isFavorable,
  },
  {
    key: "caution",
    className: styles.signalCardCaution,
    title: "올해 피해 가야 할 운",
    tag: "주의",
    intro: "올해 발목을 잡기 쉬운 흐름이에요. 문제가 생기기 쉬운 상황을 미리 알아 두고 대처하세요.",
    match: (tone: TransitSignal["tone"]) => !isFavorable(tone),
  },
] as const;

function AnnualSignalGroups({ signals }: { signals?: TransitSignal[] }) {
  if (!signals?.length) return null;
  return (
    <div className={styles.signalGrid}>
      {ANNUAL_SIGNAL_GROUPS.map(({ key, className, title, tag, intro, match }) => {
        const items = signals.filter(({ tone }) => match(tone));
        return items.length ? (
          <section
            key={key}
            className={`${styles.signalCard} ${className}`}
            aria-label={`${title} (${tag})`}
          >
            <h3 className={styles.signalCardTitle}>
              {title} <span className={styles.signalCardTag}>{tag}</span>
            </h3>
            <p className={styles.signalCardIntro}>{intro}</p>
            <ul className={styles.signalItems}>
              {items.map(({ code, label, tone, guidance }) => (
                <li key={code}>
                  <SignalPill label={label} tone={tone} />
                  <p>{guidance?.trim() || TOJEONG_SIGNAL_GUIDE[code]}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </div>
  );
}

function ReadingReason({
  items,
  title = "당신의 사주로 토정비결을 이렇게 풀이했어요",
}: {
  items: { label: string; entry?: Reason }[];
  title?: string;
}) {
  const available = items.filter(({ entry }) => entry?.reason || entry?.evidenceLabels?.length);
  return (
    <details className={styles.readingReason}>
      <summary>
        <span>▸</span>
        <span>{title}</span>
      </summary>
      {available.length === 0 && (
        <p style={{ marginTop: 10, fontSize: 13.5, color: "#64748b" }}>
          풀이가 준비되면 여기에 명리 근거가 표시됩니다.
        </p>
      )}
      {available.map(({ label, entry }) => (
        <div key={label} className={styles.reasonEntry}>
          <h4>{label}</h4>
          {entry?.reason && <p>{annotateTojeongTerms(entry.reason)}</p>}
          {!!entry?.evidenceLabels?.length && (
            <p className={styles.reasonLabels}>참고한 근거 · {entry.evidenceLabels.join(" · ")}</p>
          )}
        </div>
      ))}
    </details>
  );
}

export default function Tojeong2027Page() {
  const rawView = useTojeongView();
  const isMonthTab = rawView === "months";

  const [monthIndex, setMonthIndex] = useState(0);
  const [openAreas, setOpenAreas] = useState<Category[]>([]);
  const [highlightedArea, setHighlightedArea] = useState<Category | null>(null);
  const [areasTabActive, setAreasTabActive] = useState(false);
  const [timing, setTiming] = useState<Timing>();
  const [chartId, setChartId] = useState("");
  const [profileName, setProfileName] = useState("");
  const [starting, setStarting] = useState(true);
  const [reload, setReload] = useState(0);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [needsChart, setNeedsChart] = useState(false);

  // 하단 실시간 Q&A 상태
  const [qaMessages, setQaMessages] = useState<QaMessage[]>([]);
  const [qaQuota, setQaQuota] = useState<QaQuota | null>(null);
  const [qaInput, setQaInput] = useState("");
  const [qaSending, setQaSending] = useState(false);
  const [qaError, setQaError] = useState("");
  const [pendingPaidQuestion, setPendingPaidQuestion] = useState<string | null>(null);
  const [autoContext, setAutoContext] = useState<QaContext>({
    key: "coreSentence",
    label: "올해의 핵심 한 문장",
  });
  const [pinnedContext, setPinnedContext] = useState<QaContext | null>(null);
  const [selectionTip, setSelectionTip] = useState<{
    x: number;
    y: number;
    text: string;
    sectionKey: string;
    sectionLabel: string;
  } | null>(null);

  const progress = useProgressiveReading(fetchSection);
  const { start, sections, loading } = progress;
  const lifecycle = useRef<AbortController | null>(null);
  const chatInputRef = useRef<HTMLTextAreaElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const activeContext = pinnedContext ?? autoContext;

  const desired = useMemo(
    () => (isMonthTab ? [monthKeys[monthIndex]] : [...annualKeys, ...openAreas]),
    [isMonthTab, monthIndex, openAreas],
  );
  const next = desired.find((key) => !sections[key]);

  const [clock, setClock] = useState(() => Date.now());
  const retryAt = Math.max(
    0,
    ...Object.values(sections).map((state) => (state?.status === "error" ? state.retryAt ?? 0 : 0)),
  );

  useEffect(() => {
    if (retryAt <= clock) return;
    const timer = window.setTimeout(
      () => setClock(Date.now()),
      Math.max(1, retryAt - Date.now() + 1),
    );
    return () => window.clearTimeout(timer);
  }, [retryAt, clock]);

  useEffect(() => {
    if (starting || resetting || loading || !chartId || !next || retryAt > clock) return;
    void start(chartId, [next], lifecycle.current?.signal);
  }, [starting, resetting, loading, chartId, next, retryAt, clock, start]);

  const result = useCallback(
    (key: string) => {
      const state = sections[key];
      return state?.status === "ready" ? state.value : undefined;
    },
    [sections],
  );

  // 아코디언 열기 + 스크롤 + 하이라이트 (좌측 서브메뉴 및 분야별 탭 연동)
  const focusAreaAccordion = useCallback((areaKey: Category) => {
    openTojeongView("year");
    setAreasTabActive(true);
    setOpenAreas((prev) => (prev.includes(areaKey) ? prev : [...prev, areaKey]));
    setHighlightedArea(areaKey);
    window.dispatchEvent(new CustomEvent("tojeong:active-area", { detail: { area: areaKey } }));

    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedArea((cur) => (cur === areaKey ? null : cur));
    }, 2200);

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        document
          .getElementById(`tojeong-area-${areaKey}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    });
  }, []);

  const jumpToAreasSection = useCallback(() => {
    openTojeongView("year");
    setAreasTabActive(true);
    setOpenAreas((prev) => (prev.length ? prev : ["wealth"]));
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        document
          .getElementById("tojeong-areas-section")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 70);
    });
  }, []);

  useEffect(() => {
    if (rawView !== "areas") return;
    jumpToAreasSection();
  }, [rawView, jumpToAreasSection]);

  useEffect(() => {
    const onOpenArea = (event: Event) => {
      const area = (event as CustomEvent<{ area?: Category }>).detail?.area;
      if (area && categories.some((c) => c.key === area)) {
        focusAreaAccordion(area);
      }
    };
    const onJumpAreas = () => jumpToAreasSection();
    window.addEventListener("tojeong:open-area", onOpenArea);
    window.addEventListener("tojeong:jump-areas", onJumpAreas);

    try {
      const pendingArea = sessionStorage.getItem(PENDING_AREA_KEY) as Category | null;
      if (pendingArea && categories.some((c) => c.key === pendingArea)) {
        sessionStorage.removeItem(PENDING_AREA_KEY);
        focusAreaAccordion(pendingArea);
      }
    } catch {
      // ignore storage errors
    }

    return () => {
      window.removeEventListener("tojeong:open-area", onOpenArea);
      window.removeEventListener("tojeong:jump-areas", onJumpAreas);
    };
  }, [focusAreaAccordion, jumpToAreasSection]);

  // 상단 사주 선택 바에서 다른 사주로 전환 시 자동 재로딩
  useEffect(() => {
    const onSajuChanged = (event: Event) => {
      const nextChartId = (event as CustomEvent<{ chartId?: string }>).detail?.chartId;
      if (nextChartId && nextChartId !== chartId) {
        progress.clear();
        setTiming(undefined);
        setOpenAreas([]);
        setQaMessages([]);
        setQaQuota(null);
        setPinnedContext(null);
        setReload((v) => v + 1);
      }
    };
    window.addEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
    return () => window.removeEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
  }, [chartId, progress]);

  // 사주 및 기본 시그널 로드
  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    const { signal } = controller;

    async function loadReading() {
      setStarting(true);
      setError("");
      setNeedsChart(false);
      try {
        const entry = await loadActiveSajuChart({
          requirePersisted: true,
          requireAuthenticated: true,
          signal,
        });
        if (signal.aborted) return;
        if (!entry?.chartId) {
          setNeedsChart(true);
          return;
        }
        setChartId(entry.chartId);
        const currentChartId = entry.chartId;
        void requestTojeong<Timing>(currentChartId, "POST", "signals", signal)
          .then((data) => {
            if (!signal.aborted) setTiming(data);
          })
          .catch(() => {});

        void fetch(`/api/fortune/tojeong/qa?chartId=${encodeURIComponent(currentChartId)}`, {
          cache: "no-store",
          signal,
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (!signal.aborted && data?.success) {
              setQaMessages(Array.isArray(data.messages) ? data.messages : []);
              if (data.quota) setQaQuota(data.quota);
            }
          })
          .catch(() => {});

        const name = entry.birthProfile?.profileName?.trim();
        setProfileName(name && name !== "내 사주" ? name : "");
      } catch (cause) {
        if (signal.aborted) return;
        setError(
          cause instanceof SyntaxError
            ? "저장된 만세력 조회 API의 응답이 올바르지 않습니다."
            : cause instanceof Error
              ? cause.message
              : "풀이를 불러오지 못했습니다.",
        );
      } finally {
        if (!signal.aborted) setStarting(false);
      }
    }
    void loadReading();
    return () => controller.abort();
  }, [reload, start]);

  // 스크롤 위치 자동 감지 (IntersectionObserver)
  useEffect(() => {
    if (!chartId) return;
    if (isMonthTab) {
      const mKey = monthKeys[monthIndex];
      const p = timing?.periods?.[monthIndex];
      setAutoContext({
        key: mKey,
        label: p ? `${p.month}월 · ${p.start.term}` : `${monthIndex + 1}월 흐름`,
      });
      return;
    }

    const elements = Array.from(document.querySelectorAll<HTMLElement>("[data-qa-section]"));
    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (!visible.length) return;
        const el = visible[0].target as HTMLElement;
        const key = el.dataset.qaSection || "coreSentence";
        const label = el.dataset.qaLabel || "올해의 핵심 한 문장";
        setAutoContext((prev) => (prev.key === key && prev.label === label ? prev : { key, label }));
        const isAreaKey = categories.some((c) => c.key === key);
        setAreasTabActive(isAreaKey);
      },
      { rootMargin: "-14% 0px -50% 0px", threshold: [0.15, 0.4, 0.7] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [chartId, isMonthTab, monthIndex, timing, openAreas, sections]);

  // 본문 문장 드래그 선택 → 플로팅 질문 툴팁
  useEffect(() => {
    const handleSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelectionTip(null);
        return;
      }
      const text = sel.toString().replace(/\s+/g, " ").trim();
      if (text.length < 6 || text.length > 240) {
        setSelectionTip(null);
        return;
      }
      const anchorNode = sel.anchorNode;
      const anchorEl =
        anchorNode instanceof HTMLElement ? anchorNode : anchorNode?.parentElement;
      const readableHost = anchorEl?.closest<HTMLElement>("[data-qa-readable]");
      const sectionHost = anchorEl?.closest<HTMLElement>("[data-qa-section]");
      if (!readableHost || !sectionHost) {
        setSelectionTip(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) {
        setSelectionTip(null);
        return;
      }
      setSelectionTip({
        x: Math.min(window.innerWidth - 110, Math.max(110, rect.left + rect.width / 2)),
        y: Math.max(54, rect.top - 10),
        text,
        sectionKey: sectionHost.dataset.qaSection || "bigFlow",
        sectionLabel: sectionHost.dataset.qaLabel || "올해 총운",
      });
    };

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest("[data-selection-tooltip]")) {
        setSelectionTip(null);
      }
    };

    document.addEventListener("mouseup", handleSelection);
    document.addEventListener("touchend", handleSelection);
    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("mouseup", handleSelection);
      document.removeEventListener("touchend", handleSelection);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, []);

  const hasScrolledQaRef = useRef(false);
  useEffect(() => {
    if (!hasScrolledQaRef.current) {
      hasScrolledQaRef.current = true;
      return;
    }
    if (qaMessages.length > 0 || qaSending) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [qaMessages.length, qaSending]);

  function statusNode(key: string, label: string) {
    const state = sections[key];
    if (state?.status === "ready") {
      return state.value.warning ? (
        <div className={styles.statusBox} role="status">
          <span>{state.value.warning}</span>
        </div>
      ) : null;
    }
    if (state?.status === "error") {
      return (
        <div className={`${styles.statusBox} ${styles.statusAlert}`} role="alert">
          <span>
            {label} · {state.message}
          </span>
          <button
            type="button"
            className={styles.statusActionBtn}
            disabled={loading || resetting || retryAt > clock}
            onClick={() => void start(chartId, [key], lifecycle.current?.signal)}
          >
            이 항목 다시 시도
          </button>
        </div>
      );
    }
    if (state?.status === "loading" || key === next) {
      return (
        <p className={styles.loadingPlaceholder} role="status">
          {label} 풀이를 정밀하게 작성하고 있어요…
        </p>
      );
    }
    return null;
  }

  const summary = result("coreSentence")?.reading.yearlyOverview?.coreSentence;
  const monthly = result(monthKeys[monthIndex]);
  const month = monthly?.reading.months?.[0];
  const period = (timing ?? monthly)?.periods[monthIndex];
  const monthlyRemedy = period?.remedy ?? monthly?.periods[monthIndex]?.remedy;

  const getSectionBodyText = useCallback(
    (key: string) => {
      if (key === "coreSentence") {
        return [
          summary?.text ? `올해의 핵심 한 문장: ${summary.text}` : "",
          result("bigFlow")?.reading.yearlyOverview?.bigFlow?.text || "",
        ]
          .filter(Boolean)
          .join("\n\n");
      }
      if (key === "bigFlow" || key === "firstHalf" || key === "secondHalf") {
        return result(key)?.reading.yearlyOverview?.[key]?.text || "";
      }
      if (categories.some((c) => c.key === key)) {
        const areaData = result(key)?.reading.categories?.[key as Category];
        if (!areaData) return "";
        return `[활용할 기회]\n${areaData.opportunity.text}\n\n[살펴볼 점]\n${areaData.caution.text}`;
      }
      if (/^\d{4}-\d{2}$/.test(key)) {
        return result(key)?.reading.months?.[0]?.body || "";
      }
      return [
        summary?.text ? `핵심 한 문장: ${summary.text}` : "",
        result("bigFlow")?.reading.yearlyOverview?.bigFlow?.text || "",
      ]
        .filter(Boolean)
        .join("\n\n");
    },
    [result, summary],
  );

  function pinAndFocusChat(key: string, label: string, quote?: string) {
    setPinnedContext({ key, label, quote });
    setSelectionTip(null);
    window.setTimeout(() => {
      chatInputRef.current?.focus();
    }, 60);
  }

  async function sendQaQuestion(rawQuestion: string, confirmPurchase = false) {
    const question = rawQuestion.replace(/\s+/g, " ").trim();
    if (!chartId || !question || qaSending) return;
    setQaSending(true);
    setQaError("");
    setPendingPaidQuestion(null);

    const ctx = activeContext;
    const sectionText = getSectionBodyText(ctx.key);

    try {
      const response = await fetch("/api/fortune/tojeong/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chartId,
          question,
          sectionKey: ctx.key,
          sectionLabel: ctx.label,
          sectionText,
          quotedText: ctx.quote || "",
          confirmPurchase,
        }),
      });
      const data = await response.json().catch(() => null);

      if (response.status === 402 && data?.code === "QA_PACK_REQUIRED") {
        if (data.quota) setQaQuota(data.quota);
        setPendingPaidQuestion(question);
        setQaError("");
        return;
      }

      if (!response.ok || !data?.success) {
        if (data?.quota) setQaQuota(data.quota);
        setQaError(data?.error || "질문 답변을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
        return;
      }

      if (data?.billing?.wallet) {
        notifyWalletUpdated(data.billing.wallet);
      }
      setQaMessages(Array.isArray(data.messages) ? data.messages : []);
      if (data.quota) setQaQuota(data.quota);
      setQaInput("");
      if (pinnedContext?.quote) {
        setPinnedContext({ key: pinnedContext.key, label: pinnedContext.label });
      }
    } catch {
      setQaError("네트워크 연결이 불안정해요. 잠시 후 다시 질문해 주세요.");
    } finally {
      setQaSending(false);
    }
  }

  async function clearQaHistory() {
    if (!chartId || !qaMessages.length) return;
    if (!window.confirm("화면에 표시된 질문 대화 내역만 비울까요? (남은 질문 횟수는 유지됩니다)")) {
      return;
    }
    try {
      const res = await fetch("/api/fortune/tojeong/qa", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chartId }),
      });
      if (res.ok) setQaMessages([]);
    } catch {
      // ignore
    }
  }

  async function deleteReading() {
    if (
      !chartId ||
      !window.confirm(
        "현재 선택한 만세력의 2027년 토정비결 풀이를 새로 작성할까요? 기존 저장본은 삭제됩니다.",
      )
    ) {
      return;
    }
    setResetting(true);
    setError("");
    setNotice("");
    setNeedsChart(false);
    try {
      await requestTojeong(chartId, "DELETE");
      progress.clear();
      setTiming(undefined);
      setMonthIndex(0);
      setOpenAreas([]);
      setNotice("저장된 풀이를 초기화했어요. 올해 총운부터 다시 작성합니다.");
      setStarting(true);
      setReload((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "저장된 풀이를 삭제하지 못했습니다.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <article className={styles.page}>
      {/* ===== 히어로 배너 (기존 붉은 양 이미지 + 시안 v2 스타일) ===== */}
      <div className={styles.heroWrap}>
        <header className={styles.hero}>
          <div className={styles.heroContent}>
            <span className={styles.heroBadge}>정미년 · 붉은 양의 해</span>
            <h1 className={styles.heroTitle}>2027년 토정비결</h1>
            <p className={styles.heroDesc}>
              내 정확한 만세력 사주로 읽는 2027년 신년운세 · 분야별 상세풀이와 실시간 맞춤 질문
            </p>
          </div>
        </header>
      </div>

      <div className={styles.container}>
        {/* ===== 제목 + 드래그/질문 안내 문구 ===== */}
        <div className={styles.pageTopRow}>
          <div className={styles.pageTitleGroup}>
            <h2 id="annual-title" className={styles.pageTitle}>
              {isMonthTab
                ? profileName
                  ? `${profileName}님의 열두 달 흐름`
                  : "열두 달의 흐름"
                : profileName
                  ? `${profileName}님의 올해 총운`
                  : "올해 총운"}
            </h2>
            <p className={styles.pageGuide}>
              읽다가 궁금한 문장을 마우스로 드래그하거나, 각 항목의{" "}
              <strong>이 부분 질문하기</strong>를 눌러 하단 채팅창으로 바로 물어보세요.
            </p>
          </div>
          {chartId && (
            <div className={styles.topActions}>
              <button
                type="button"
                className={styles.subtleBtn}
                disabled={resetting || loading}
                onClick={() => void deleteReading()}
              >
                {resetting ? "초기화 중…" : "풀이 다시 받기"}
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className={`${styles.statusBox} ${styles.statusAlert}`} role="alert">
            <span>{error}</span>
            {!chartId && !starting && (
              <button
                type="button"
                className={styles.statusActionBtn}
                onClick={() => setReload((v) => v + 1)}
              >
                다시 시도
              </button>
            )}
          </div>
        )}
        {needsChart && (
          <div className={styles.statusBox}>
            <span>등록된 만세력 사주가 아직 없어요. 사주를 먼저 입력해 주세요.</span>
            <Link href="/saju/input" className={styles.statusActionBtn}>
              사주정보 입력하기
            </Link>
          </div>
        )}
        {notice && (
          <div className={styles.statusBox} role="status">
            <span>{notice}</span>
          </div>
        )}
        {starting && !needsChart && (
          <div className={styles.statusBox} role="status">
            <span>저장된 만세력을 확인하고 있어요…</span>
          </div>
        )}

        {/* ===== 시안 v2 3단 밑줄 탭 바 ===== */}
        <nav aria-label="토정비결 결과 메뉴" className={styles.tabBar}>
          <button
            type="button"
            className={styles.tabBtn}
            aria-pressed={!isMonthTab && !areasTabActive}
            onClick={() => {
              setAreasTabActive(false);
              openTojeongView("year");
              window.dispatchEvent(new CustomEvent("tojeong:active-area", { detail: { area: "" } }));
            }}
          >
            올해 총운
          </button>
          <button
            type="button"
            className={styles.tabBtn}
            aria-pressed={isMonthTab}
            onClick={() => {
              setAreasTabActive(false);
              openTojeongView("months");
            }}
          >
            열두 달의 흐름
          </button>
          <button
            type="button"
            className={styles.tabBtn}
            aria-pressed={!isMonthTab && areasTabActive}
            onClick={jumpToAreasSection}
          >
            분야별 운세
          </button>
        </nav>

        {/* ===== TAB 1: 올해 총운 + 하단 4개 분야 아코디언 ===== */}
        {!isMonthTab && chartId && (
          <section aria-labelledby="annual-title">
            {summary?.text && (
              <div
                className={styles.summaryCard}
                data-qa-section="coreSentence"
                data-qa-label="올해의 핵심 한 문장"
              >
                <div className={styles.summaryTop}>
                  <span className={styles.summaryBadge}>올해의 핵심 한 문장</span>
                  <button
                    type="button"
                    className={styles.askSectionBtn}
                    onClick={() => pinAndFocusChat("coreSentence", "올해의 핵심 한 문장")}
                  >
                    이 부분 질문하기
                  </button>
                </div>
                <p className={styles.summaryText} data-qa-readable="true">
                  {wrapQuotes(summary.text)}
                </p>
              </div>
            )}
            {statusNode("coreSentence", "올해의 한 문장")}

            <AnnualSignalGroups
              signals={(timing ?? result("coreSentence") ?? result("bigFlow"))?.annualSignals}
            />

            <div className={styles.sectionStack}>
              {yearlySections.map(({ key, label }) => {
                const entry = result(key)?.reading.yearlyOverview?.[key];
                return (
                  <div
                    key={key}
                    className={styles.readingCard}
                    data-qa-section={key}
                    data-qa-label={label}
                  >
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>
                        <span className={styles.cardAccentBar} aria-hidden="true" />
                        <span>{label}</span>
                      </h3>
                      <button
                        type="button"
                        className={styles.askSectionBtn}
                        onClick={() => pinAndFocusChat(key, label)}
                      >
                        이 부분 질문하기
                      </button>
                    </div>
                    <div className={styles.cardBody}>
                      {entry?.text && (
                        <p className={styles.bodyText} data-qa-readable="true">
                          {entry.text}
                        </p>
                      )}
                      {result(key)?.provisional && (
                        <div className={styles.statusBox}>
                          <span>만세력 근거로 먼저 정리한 요약입니다.</span>
                          <button
                            type="button"
                            className={styles.statusActionBtn}
                            disabled={loading || resetting || retryAt > clock}
                            onClick={() => void start(chartId, [key], lifecycle.current?.signal)}
                          >
                            상세 풀이 다시 시도
                          </button>
                        </div>
                      )}
                      {statusNode(key, label)}
                      {!sections[key] && key !== next && (
                        <p className={styles.loadingPlaceholder}>
                          앞선 풀이가 끝나면 이어서 불러옵니다.
                        </p>
                      )}
                      {sections[key]?.status === "ready" && !entry?.text && (
                        <button
                          type="button"
                          className={styles.statusActionBtn}
                          disabled={loading || resetting || retryAt > clock}
                          onClick={() => void start(chartId, [key], lifecycle.current?.signal)}
                        >
                          이 항목 다시 시도
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <ReadingReason
              items={[
                { label: "올해의 한 문장", entry: summary },
                ...yearlySections.map(({ key, label }) => ({
                  label,
                  entry: result(key)?.reading.yearlyOverview?.[key],
                })),
              ]}
            />

            {/* ===== 올해 총운 하위 4개 분야 아코디언 ===== */}
            <section
              id="tojeong-areas-section"
              className={styles.accordionSection}
              aria-labelledby="tojeong-areas-heading"
            >
              <div className={styles.accordionSectionHeader}>
                <div>
                  <h3 id="tojeong-areas-heading" className={styles.accordionSectionTitle}>
                    분야별 상세 풀이
                  </h3>
                  <p className={styles.accordionSectionDesc}>
                    궁금한 분야를 눌러 펼쳐 보세요. 왼쪽 메뉴의 하위 항목을 눌러도 바로 이동해요.
                  </p>
                </div>
              </div>

              <div className={styles.accordionList}>
                {categories.map(({ key, label, sub, icon }) => {
                  const isOpen = openAreas.includes(key);
                  const isHighlighted = highlightedArea === key;
                  const areaData = result(key)?.reading.categories?.[key];
                  const isAreaLoading =
                    sections[key]?.status === "loading" || (isOpen && key === next);

                  return (
                    <div
                      key={key}
                      id={`tojeong-area-${key}`}
                      className={styles.accordionItem}
                      data-open={isOpen}
                      data-highlighted={isHighlighted}
                      data-qa-section={key}
                      data-qa-label={`분야별 · ${label}`}
                    >
                      <button
                        type="button"
                        className={styles.accordionTrigger}
                        aria-expanded={isOpen}
                        aria-controls={`tojeong-area-panel-${key}`}
                        onClick={() => {
                          setOpenAreas((prev) =>
                            prev.includes(key)
                              ? prev.filter((item) => item !== key)
                              : [...prev, key],
                          );
                          if (!isOpen) {
                            setAreasTabActive(true);
                            window.dispatchEvent(
                              new CustomEvent("tojeong:active-area", { detail: { area: key } }),
                            );
                          }
                        }}
                      >
                        <div className={styles.accordionTriggerLeft}>
                          <span className={styles.accordionIcon} aria-hidden="true">
                            {icon}
                          </span>
                          <div className={styles.accordionMeta}>
                            <div className={styles.accordionLabelRow}>
                              <span className={styles.accordionLabel}>{label}</span>
                              {areaData && <span className={styles.accordionReadyPill}>풀이 완료</span>}
                              {isAreaLoading && (
                                <span className={styles.accordionReadyPill}>불러오는 중…</span>
                              )}
                            </div>
                            <p className={styles.accordionSub}>{sub}</p>
                          </div>
                        </div>
                        <span className={styles.accordionChevron} aria-hidden="true">
                          <ChevronDown size={16} />
                        </span>
                      </button>

                      {isOpen && (
                        <div id={`tojeong-area-panel-${key}`} className={styles.accordionPanel}>
                          <div className={styles.accordionPanelTop}>
                            <p className={styles.accordionTip}>
                              문장을 마우스로 드래그하면 그 문장만 콕 집어 질문할 수 있어요.
                            </p>
                            <button
                              type="button"
                              className={styles.askSectionBtn}
                              onClick={() => pinAndFocusChat(key, `분야별 · ${label}`)}
                            >
                              이 부분 질문하기
                            </button>
                          </div>

                          {statusNode(key, `${label} 운세`)}

                          {areaData && (
                            <>
                              <div className={styles.areaCardsGrid}>
                                <div className={`${styles.areaCard} ${styles.areaCardOpportunity}`}>
                                  <h4 className={styles.areaCardTitle}>✦ 활용할 기회</h4>
                                  <p className={styles.bodyText} data-qa-readable="true">
                                    {areaData.opportunity.text}
                                  </p>
                                </div>
                                <div className={`${styles.areaCard} ${styles.areaCardCaution}`}>
                                  <h4 className={styles.areaCardTitle}>◈ 살펴볼 점</h4>
                                  <p className={styles.bodyText} data-qa-readable="true">
                                    {areaData.caution.text}
                                  </p>
                                </div>
                              </div>
                              <ReadingReason
                                title={`${label} 운세의 명리 풀이 근거 보기`}
                                items={[
                                  { label: "활용할 기회", entry: areaData.opportunity },
                                  { label: "살펴볼 점", entry: areaData.caution },
                                ]}
                              />
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </section>
        )}

        {/* ===== TAB 2: 열두 달의 흐름 ===== */}
        {isMonthTab && chartId && (
          <section aria-labelledby="monthly-title">
            <div className={styles.headingRow}>
              <h3 id="monthly-title">절기별 월운 선택</h3>
              <span>{(timing ?? monthly)?.monthBasis}</span>
            </div>

            <div className={styles.timelineScroll}>
              <ol className={styles.timeline} aria-label="절기월 선택">
                {monthKeys.map((monthId, index) => {
                  const selected = index === monthIndex;
                  return (
                    <li key={monthId}>
                      <button
                        type="button"
                        className={styles.monthBtn}
                        aria-pressed={selected}
                        aria-controls="monthly-reading"
                        onClick={() => setMonthIndex(index)}
                      >
                        {selected && (
                          <span className={styles.monthSelectedTag} aria-hidden="true">
                            선택
                          </span>
                        )}
                        <span className={styles.monthDot} aria-hidden="true" />
                        <span>{index + 1}월</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            {statusNode(monthKeys[monthIndex], `${monthIndex + 1}월`)}

            {month && period && (
              <div
                id="monthly-reading"
                className={styles.readingCard}
                aria-live="polite"
                aria-atomic="true"
                data-qa-section={monthKeys[monthIndex]}
                data-qa-label={`${period.month}월 · ${period.start.term}`}
              >
                <div className={styles.cardHeader}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <h3 className={styles.cardTitle}>
                      <span className={styles.cardAccentBar} aria-hidden="true" />
                      <span>
                        {period.month}월 · {period.start.term}
                      </span>
                    </h3>
                    {!!period.signals?.length && (
                      <span className={styles.monthSignals}>
                        {period.signals.slice(0, 2).map(({ code, label, tone }) => (
                          <SignalPill key={code} label={label} tone={tone} />
                        ))}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className={styles.askSectionBtn}
                    onClick={() =>
                      pinAndFocusChat(
                        monthKeys[monthIndex],
                        `${period.month}월 · ${period.start.term}`,
                      )
                    }
                  >
                    이 부분 질문하기
                  </button>
                </div>
                <div className={styles.cardBody}>
                  <p className={styles.monthTermSub}>
                    절기 시작 · {period.start.month}월 {period.start.day}일 {period.start.hour}:
                    {String(period.start.minute).padStart(2, "0")}
                  </p>
                  <p className={styles.bodyText} data-qa-readable="true">
                    {month.body}
                  </p>
                </div>
              </div>
            )}

            <ReadingReason
              key={monthIndex}
              items={[{ label: `${monthIndex + 1}월`, entry: month }]}
            />
            {monthlyRemedy && <MonthlyRemedyCard key={monthlyRemedy.monthId} data={monthlyRemedy} />}
          </section>
        )}

        {/* ===== 화면 본문에 바로 표시되는 실시간 질문 & 답변 ===== */}
        {chartId && (qaMessages.length > 0 || qaSending) && (
          <section
            id="tojeong-inline-qa"
            aria-label="2027 토정비결 질문과 답변"
            style={{
              marginTop: "32px",
              borderRadius: "20px",
              border: "1px solid #dbe5f4",
              backgroundColor: "#f8faff",
              padding: "22px 24px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "16px",
              }}
            >
              <h3
                style={{
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  fontSize: "18px",
                  fontWeight: 800,
                  color: "#132240",
                }}
              >
                <Sparkles size={17} color="#2158dc" aria-hidden="true" />
                <span>질문과 맞춤 풀이</span>
              </h3>
              {qaMessages.length > 0 && (
                <button
                  type="button"
                  className={styles.chatHeaderSmallBtn}
                  onClick={() => void clearQaHistory()}
                >
                  대화 비우기
                </button>
              )}
            </div>

            <div className={styles.chatMessages} style={{ maxHeight: "none", padding: 0 }}>
              {qaMessages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className={styles.msgRowUser}>
                    {msg.contextLabel && (
                      <span className={styles.msgContextTag}>참고 · {msg.contextLabel}</span>
                    )}
                    <div className={styles.msgBubbleUser}>
                      {msg.quote && <p className={styles.msgQuoteInline}>“{msg.quote}”</p>}
                      <span>{msg.content}</span>
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className={styles.msgRowAssistant}>
                    <div className={styles.msgBubbleAssistant}>
                      <div style={{ whiteSpace: "pre-line" }}>{msg.content}</div>
                      {msg.reason && (
                        <details className={styles.msgReasonDetails}>
                          <summary>명리 풀이 근거 보기</summary>
                          <p>{annotateTojeongTerms(msg.reason)}</p>
                        </details>
                      )}
                      {!!msg.followUps?.length && (
                        <div className={styles.followUpRow}>
                          {msg.followUps.map((fup) => (
                            <button
                              key={fup}
                              type="button"
                              className={styles.followUpBtn}
                              disabled={qaSending}
                              onClick={() => void sendQaQuestion(fup)}
                            >
                              ↳ {fup}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )}

              {qaSending && (
                <div className={styles.msgRowAssistant}>
                  <div className={styles.msgBubbleAssistant}>
                    사주 원국과 ‘{activeContext.label}’ 흐름을 대조해 답변을 쓰고 있어요…
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          </section>
        )}
      </div>

      {/* ===== 본문 문장 드래그 시 뜨는 툴팁 ===== */}
      {selectionTip && (
        <button
          type="button"
          data-selection-tooltip="true"
          className={styles.selectionTooltip}
          style={{ left: selectionTip.x, top: selectionTip.y }}
          onClick={() =>
            pinAndFocusChat(selectionTip.sectionKey, selectionTip.sectionLabel, selectionTip.text)
          }
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>선택한 문장 질문하기</span>
        </button>
      )}

      {/* ===== 토정비결 · 직업운 공통 초미니멀 하단 채팅창 ===== */}
      {chartId && (
        <FortuneMinimalChatBar
          value={qaInput}
          onChange={setQaInput}
          onSubmit={(text) => void sendQaQuestion(text)}
          sending={qaSending}
          minLength={2}
          accent="blue"
          placeholder="토정비결에서 궁금한 점을 입력하고 화살표를 눌러주세요"
          pinnedLabel={pinnedContext ? pinnedContext.label : undefined}
          quotedText={pinnedContext?.quote}
          onClearPin={pinnedContext ? () => setPinnedContext(null) : undefined}
          error={qaError}
          inputRef={chatInputRef}
          ariaLabel="2027 토정비결 질문 입력"
          pendingAction={
            pendingPaidQuestion
              ? {
                  message: `질문 ${qaQuota?.packSize ?? 10}회권(${(qaQuota?.packPrice ?? 1000).toLocaleString("ko-KR")}원)을 열고 바로 답변을 받으시겠어요?`,
                  actionLabel: `${(qaQuota?.packPrice ?? 1000).toLocaleString("ko-KR")}원으로 열기`,
                  onConfirm: () => void sendQaQuestion(pendingPaidQuestion, true),
                  onDismiss: () => setPendingPaidQuestion(null),
                }
              : null
          }
        />
      )}
    </article>
  );
}
