"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  loadActiveSajuChart,
} from "@/app/lib/saju/chart-storage";
import FortuneMinimalChatBar from "@/app/components/fortune/FortuneMinimalChatBar";
import { fetchFortuneStream } from "@/app/lib/fortune/stream-client";
import styles from "./Wealth.module.css";

type WealthTabHash =
  | "wealth-lifetime"
  | "wealth-block"
  | "wealth-timing"
  | "wealth-consult";

type AnswerPair = {
  question: string;
  answer: string;
};

type DecadeItem = {
  ageRange: string;
  score: number;
  tag: string;
  title: string;
  detail: string;
};

type LifetimeReport = {
  coreSentence: string;
  vesselType: string;
  vesselSubtitle: string;
  vesselTraits: string[];
  narrative: string[];
  earnWay: {
    title: string;
    points: string[];
    tip: string;
  };
  leakHole: {
    title: string;
    points: string[];
    tip: string;
  };
  decades: DecadeItem[];
  myeongriReason: {
    summary: string;
    evidenceLabels: string[];
  };
};

type BlockCauseItem = {
  label: string;
  percent: number;
  level: "높음" | "보통" | "낮음";
  desc: string;
};

type BlockReport = {
  coreSentence: string;
  situationSummary: string;
  blockCauses: BlockCauseItem[];
  mainLeak: {
    title: string;
    detail: string;
  };
  narrative: string[];
  checklist: {
    title: string;
    detail: string;
  }[];
  myeongriReason: {
    summary: string;
    evidenceLabels: string[];
  };
};

type TimingMonthItem = {
  month: number;
  signal: "opportunity" | "steady" | "caution";
  keyword: string;
  incomeTip: string;
  cautionTip: string;
  actionTip: string;
};

type TimingReport = {
  coreSentence: string;
  yearHighlight: string;
  bestMonths: number[];
  cautionMonths: number[];
  months: TimingMonthItem[];
  myeongriReason: {
    summary: string;
    evidenceLabels: string[];
  };
};

type FollowupMsg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  quotedSection?: string;
  reason?: string;
  followUps?: string[];
};

const SUB_TABS: { hash: WealthTabHash; label: string }[] = [
  { hash: "wealth-lifetime", label: "평생 재물사주 & 전성기" },
  { hash: "wealth-block", label: "지금 돈이 막힌 이유" },
  { hash: "wealth-timing", label: "다가오는 돈복 타이밍" },
  { hash: "wealth-consult", label: "내 돈 고민 상담" },
];

const BLOCK_QUESTIONS = [
  {
    question: "현재 주된 수입은 어떤 방식으로 만들고 계신가요?",
    hint: "수입 구조에 따라 돈이 막히는 지점과 물꼬를 트는 전략이 완전히 달라집니다.",
    examples: [
      "직장 월급이 주 수입이고 부수입은 거의 없어요",
      "자영업·프리랜서·사업을 해서 매출 기복이 커요",
      "현재 수입이 끊겼거나 새 수입원을 찾는 중이에요",
    ],
  },
  {
    question: "요즘 돈 문제에서 가장 답답하거나 불안한 부분은 무엇인가요?",
    hint: "가장 크게 느껴지는 현실 고민을 짚어주시면 사주 흐름과 정확히 대조해 진단해 드려요.",
    examples: [
      "열심히 버는데 이상하게 통장에 돈이 안 모여요",
      "예상치 못한 지출이나 가족·인간관계 돈 나갈 일이 계속 생겨요",
      "계약·매출·투자 등 돈 들어올 통로 자체가 막힌 느낌이에요",
    ],
  },
  {
    question: "올해 돈과 관련해 꼭 해결하거나 이루고 싶은 1가지는 무엇인가요?",
    hint: "목표가 선명할수록 당장 막아야 할 누수와 집중할 돌파구가 뚜렷해집니다.",
    examples: [
      "새는 돈을 막고 안정적인 현금 여력을 만들고 싶어요",
      "사업 매출이나 연봉·부수입을 확실히 늘리고 싶어요",
      "대출·빚·부동산·계약 문제를 실수 없이 정리하고 싶어요",
    ],
  },
] as const;

const CONSULT_STARTERS = [
  "올해 큰 계약이나 목돈 지출을 진행해도 괜찮은 시기인가요?",
  "내 사주에서 돈이 가장 잘 모이는 저축·수입 방식은 무엇인가요?",
  "가까운 사람과의 동업이나 금전 거래에서 조심해야 할 점이 궁금해요",
];

const SIGNAL_META = {
  opportunity: { label: "기회", dotClass: styles.dotOpportunity },
  steady: { label: "축적", dotClass: styles.dotSteady },
  caution: { label: "주의", dotClass: styles.dotCaution },
} as const;

const CACHE_PREFIX = "unseinsight:wealth-v2:";

function readCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, value: T) {
  try {
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

function clearCache(key: string) {
  try {
    sessionStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    // ignore storage errors
  }
}

function formatBriefPillars(chartData: Record<string, unknown> | null | undefined): string {
  if (!chartData) return "";
  const natal = (chartData.chart as Record<string, unknown> | undefined) ?? chartData;
  const keys = ["year", "month", "day", "hour"] as const;
  const labels = ["년", "월", "일", "시"] as const;
  const parts: string[] = [];
  keys.forEach((k, idx) => {
    const p = natal[k] as { gan?: string; ji?: string } | undefined;
    if (p?.gan && p?.ji) parts.push(`${labels[idx]} ${p.gan}${p.ji}`);
  });
  return parts.join(" · ");
}

export default function WealthFortunePage() {
  const [chartId, setChartId] = useState("");
  const [profileName, setProfileName] = useState("");
  const [pillarsLabel, setPillarsLabel] = useState("");
  const [starting, setStarting] = useState(true);
  const [needsChart, setNeedsChart] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // 현재 활성 탭
  const [activeTab, setActiveTab] = useState<WealthTabHash>("wealth-lifetime");

  // 1) 평생 재물사주 & 전성기 상태
  const [lifetimeReport, setLifetimeReport] = useState<LifetimeReport | null>(null);
  const [lifetimeLoading, setLifetimeLoading] = useState(false);
  const [lifetimeError, setLifetimeError] = useState("");
  const [selectedDecadeIdx, setSelectedDecadeIdx] = useState(2);

  // 2) 지금 돈이 막힌 이유 (3질문 진단) 상태
  const [blockStage, setBlockStage] = useState<"interview" | "analyzing" | "report">("interview");
  const [blockQIdx, setBlockQIdx] = useState(0);
  const [blockAnswers, setBlockAnswers] = useState<AnswerPair[]>([]);
  const [blockReport, setBlockReport] = useState<BlockReport | null>(null);
  const [blockError, setBlockError] = useState("");
  const [blockStreaming, setBlockStreaming] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  // 3) 다가오는 돈복 타이밍 (2027) 상태
  const [timingReport, setTimingReport] = useState<TimingReport | null>(null);
  const [timingLoading, setTimingLoading] = useState(false);
  const [timingError, setTimingError] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(1);

  // 4) 공통 하단 채팅창 + 인라인 이어 묻기 / 내 돈 고민 상담 상태
  const [chatInput, setChatInput] = useState("");
  const [pinnedSection, setPinnedSection] = useState<string | null>(null);
  const [followups, setFollowups] = useState<FollowupMsg[]>([]);
  const [followupSending, setFollowupSending] = useState(false);
  const [chatError, setChatError] = useState("");

  const chatInputRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomScrollRef = useRef<HTMLDivElement | null>(null);

  const selectTab = useCallback((nextTab: WealthTabHash, syncHash = true) => {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      if (syncHash && window.location.hash !== `#${nextTab}`) {
        window.history.replaceState(window.history.state, "", `/fortune/wealth#${nextTab}`);
      }
      window.dispatchEvent(new CustomEvent("wealth:active-section", { detail: { hash: nextTab } }));
    }
  }, []);

  // 사주 차트 로드
  useEffect(() => {
    const controller = new AbortController();
    async function loadChart() {
      setStarting(true);
      setLoadError("");
      setNeedsChart(false);
      try {
        const entry = await loadActiveSajuChart({
          requirePersisted: true,
          requireAuthenticated: true,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!entry?.chartId) {
          setNeedsChart(true);
          return;
        }
        setChartId(entry.chartId);
        const rawName = entry.birthProfile?.profileName?.trim() || "";
        setProfileName(rawName && rawName !== "내 사주" ? rawName : "");
        setPillarsLabel(
          formatBriefPillars((entry as { chartData?: Record<string, unknown> }).chartData),
        );
      } catch (err) {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : "저장된 만세력을 불러오지 못했습니다.");
      } finally {
        if (!controller.signal.aborted) setStarting(false);
      }
    }
    void loadChart();
    return () => controller.abort();
  }, [reloadTick]);

  // 상단 사주 선택 전환 시 상태 초기화
  useEffect(() => {
    const onSajuChanged = (event: Event) => {
      const nextChartId = (event as CustomEvent<{ chartId?: string }>).detail?.chartId;
      if (nextChartId && nextChartId !== chartId) {
        setLifetimeReport(null);
        setTimingReport(null);
        setBlockReport(null);
        setBlockStage("interview");
        setBlockQIdx(0);
        setBlockAnswers([]);
        setFollowups([]);
        setPinnedSection(null);
        setReloadTick((v) => v + 1);
      }
    };
    window.addEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
    return () => window.removeEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
  }, [chartId]);

  // 사이드바 & URL 해시 연동
  useEffect(() => {
    const parseHash = (raw: string): WealthTabHash | null => {
      const h = raw.replace(/^#/, "");
      if (SUB_TABS.some((t) => t.hash === h)) return h as WealthTabHash;
      return null;
    };

    const initial = parseHash(window.location.hash);
    if (initial) selectTab(initial, false);

    const onSelectSection = (event: Event) => {
      const hash = (event as CustomEvent<{ hash?: string }>).detail?.hash || "";
      const parsed = parseHash(hash);
      if (parsed) selectTab(parsed, false);
    };
    const onHashChange = () => {
      const parsed = parseHash(window.location.hash);
      if (parsed) selectTab(parsed, false);
    };

    window.addEventListener("wealth:select-section", onSelectSection);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("wealth:select-section", onSelectSection);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [selectTab]);

  // 1) 평생 재물사주 API 호출
  const fetchLifetime = useCallback(
    async (forceRefresh = false) => {
      if (!chartId) return;
      const cacheKey = `lifetime:${chartId}`;
      if (!forceRefresh) {
        const cached = readCache<LifetimeReport>(cacheKey);
        if (cached) {
          setLifetimeReport(cached);
          const peakIdx = cached.decades?.reduce(
            (best, cur, idx, arr) => (cur.score > (arr[best]?.score ?? 0) ? idx : best),
            0,
          );
          if (typeof peakIdx === "number") setSelectedDecadeIdx(peakIdx);
          return;
        }
      } else {
        clearCache(cacheKey);
      }

      setLifetimeLoading(true);
      setLifetimeError("");
      try {
        const data = await fetchFortuneStream<LifetimeReport>(
          "/api/fortune/wealth",
          { mode: "lifetime", chartId, forceRefresh },
          {
            onMeta: (meta) => {
              if (typeof meta.pillarsLabel === "string" && meta.pillarsLabel) setPillarsLabel(meta.pillarsLabel);
              if (typeof meta.profileName === "string" && meta.profileName) setProfileName(meta.profileName);
            },
            onPartial: (partial) => {
              if (partial.coreSentence || partial.vesselType) {
                setLifetimeReport(partial as LifetimeReport);
              }
            },
          },
        );
        if (data.pillarsLabel) setPillarsLabel(data.pillarsLabel);
        if (data.profileName) setProfileName(data.profileName);
        const rep = data.report;
        setLifetimeReport(rep);
        writeCache(cacheKey, rep);
        if (rep.decades?.length) {
          const peakIdx = rep.decades.reduce(
            (best, cur, idx, arr) => (cur.score > (arr[best]?.score ?? 0) ? idx : best),
            0,
          );
          setSelectedDecadeIdx(peakIdx);
        }
      } catch (err) {
        setLifetimeError(err instanceof Error ? err.message : "평생 재물사주 생성 중 오류가 발생했습니다.");
      } finally {
        setLifetimeLoading(false);
      }
    },
    [chartId],
  );

  // 3) 다가오는 돈복 타이밍 API 호출
  const fetchTiming = useCallback(
    async (forceRefresh = false) => {
      if (!chartId) return;
      const cacheKey = `timing:${chartId}`;
      if (!forceRefresh) {
        const cached = readCache<TimingReport>(cacheKey);
        if (cached) {
          setTimingReport(cached);
          setSelectedMonth(cached.bestMonths?.[0] ?? 1);
          return;
        }
      } else {
        clearCache(cacheKey);
      }

      setTimingLoading(true);
      setTimingError("");
      try {
        const data = await fetchFortuneStream<TimingReport>(
          "/api/fortune/wealth",
          { mode: "timing", chartId, forceRefresh },
          {
            onMeta: (meta) => {
              if (typeof meta.pillarsLabel === "string" && meta.pillarsLabel) setPillarsLabel(meta.pillarsLabel);
              if (typeof meta.profileName === "string" && meta.profileName) setProfileName(meta.profileName);
            },
            onPartial: (partial) => {
              if (partial.coreSentence || partial.yearHighlight) {
                setTimingReport(partial as TimingReport);
              }
            },
          },
        );
        if (data.pillarsLabel) setPillarsLabel(data.pillarsLabel);
        if (data.profileName) setProfileName(data.profileName);
        const rep = data.report;
        setTimingReport(rep);
        writeCache(cacheKey, rep);
        setSelectedMonth(rep.bestMonths?.[0] ?? 1);
      } catch (err) {
        setTimingError(err instanceof Error ? err.message : "2027년 재물 흐름 생성 중 오류가 발생했습니다.");
      } finally {
        setTimingLoading(false);
      }
    },
    [chartId],
  );

  // 탭 진입 시 자동 로드
  useEffect(() => {
    if (!chartId || starting) return;
    if (activeTab === "wealth-lifetime" && !lifetimeReport && !lifetimeLoading && !lifetimeError) {
      void fetchLifetime(false);
    }
    if (activeTab === "wealth-timing" && !timingReport && !timingLoading && !timingError) {
      void fetchTiming(false);
    }
  }, [
    chartId,
    starting,
    activeTab,
    lifetimeReport,
    lifetimeLoading,
    lifetimeError,
    timingReport,
    timingLoading,
    timingError,
    fetchLifetime,
    fetchTiming,
  ]);

  // 2) 막힌 이유 진단 API 호출
  const runBlockDiagnosis = useCallback(
    async (collectedAnswers: AnswerPair[], skipped: boolean) => {
      if (!chartId) return;
      setBlockStage("analyzing");
      setBlockStreaming(true);
      setBlockError("");
      setCheckedItems({});
      let switchedToReport = false;
      try {
        const data = await fetchFortuneStream<BlockReport>(
          "/api/fortune/wealth",
          {
            mode: "block",
            chartId,
            answers: collectedAnswers,
            skipped,
          },
          {
            onMeta: (meta) => {
              if (typeof meta.pillarsLabel === "string" && meta.pillarsLabel) setPillarsLabel(meta.pillarsLabel);
              if (typeof meta.profileName === "string" && meta.profileName) setProfileName(meta.profileName);
            },
            onPartial: (partial) => {
              if (partial.coreSentence) {
                setBlockReport(partial as BlockReport);
                if (!switchedToReport) {
                  switchedToReport = true;
                  setBlockStage("report");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }
            },
          },
        );
        if (data.pillarsLabel) setPillarsLabel(data.pillarsLabel);
        if (data.profileName) setProfileName(data.profileName);
        setBlockReport(data.report);
        setBlockStage("report");
        if (!switchedToReport) window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        setBlockError(err instanceof Error ? err.message : "진단 중 오류가 발생했습니다.");
        setBlockStage("interview");
      } finally {
        setBlockStreaming(false);
      }
    },
    [chartId],
  );

  const submitBlockAnswer = useCallback(
    (answerText: string) => {
      const cleaned = answerText.trim();
      if (!cleaned) return;
      const currentQ = BLOCK_QUESTIONS[blockQIdx];
      if (!currentQ) return;

      const nextAnswers = [...blockAnswers, { question: currentQ.question, answer: cleaned }];
      setBlockAnswers(nextAnswers);
      setChatInput("");
      setChatError("");

      if (blockQIdx + 1 < BLOCK_QUESTIONS.length) {
        setBlockQIdx((idx) => idx + 1);
        window.setTimeout(() => chatInputRef.current?.focus(), 60);
      } else {
        void runBlockDiagnosis(nextAnswers, false);
      }
    },
    [blockQIdx, blockAnswers, runBlockDiagnosis],
  );

  // 이어 묻기 & 내 돈 고민 상담 API 호출
  const sendFollowupQuestion = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.replace(/\s+/g, " ").trim();
      if (!chartId || question.length < 2 || followupSending) return;

      setChatError("");
      setChatInput("");
      const userMsg: FollowupMsg = {
        id: `wu-${Date.now()}`,
        role: "user",
        content: question,
        quotedSection: pinnedSection || undefined,
      };
      const nextHistory = [...followups, userMsg];
      setFollowups(nextHistory);
      setFollowupSending(true);

      const summaryPieces: string[] = [];
      if (lifetimeReport) {
        summaryPieces.push(
          `[평생 재물사주] ${lifetimeReport.vesselType}: ${lifetimeReport.coreSentence}`,
        );
      }
      if (blockReport) {
        summaryPieces.push(`[막힘 진단] ${blockReport.coreSentence || ""} / 누수: ${blockReport.mainLeak?.title || ""}`);
      }
      if (timingReport) {
        summaryPieces.push(
          `[2027 흐름] ${timingReport.coreSentence || ""} / 좋은 달: ${(timingReport.bestMonths || []).join(",")}월`,
        );
      }

      const activeTabLabel = SUB_TABS.find((t) => t.hash === activeTab)?.label || "내 돈 고민 상담";

      try {
        const res = await fetch("/api/fortune/wealth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "followup",
            chartId,
            activeSection: activeTabLabel,
            answers: blockAnswers,
            reportSummary: summaryPieces.join("\n"),
            history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
            question,
            quotedSection: pinnedSection || "",
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "답변을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
        }
        const aiMsg: FollowupMsg = {
          id: `wa-${Date.now()}`,
          role: "assistant",
          content: data.answer || "",
          reason: data.reason || "",
          followUps: Array.isArray(data.followUps) ? data.followUps : [],
        };
        setFollowups((prev) => [...prev, aiMsg]);
        setPinnedSection(null);
      } catch (err) {
        setChatError(err instanceof Error ? err.message : "네트워크 연결을 확인해 주세요.");
      } finally {
        setFollowupSending(false);
      }
    },
    [
      chartId,
      followupSending,
      pinnedSection,
      followups,
      lifetimeReport,
      blockReport,
      timingReport,
      activeTab,
      blockAnswers,
    ],
  );

  // 대화 새 메시지 시 자연스럽게 스크롤
  useEffect(() => {
    if (followups.length > 0 || followupSending) {
      bottomScrollRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [followups.length, followupSending]);

  const handleMinimalBarSubmit = (text: string) => {
    if (activeTab === "wealth-block" && blockStage === "interview") {
      submitBlockAnswer(text);
      return;
    }
    void sendFollowupQuestion(text);
  };

  const pinSectionToChat = (label: string) => {
    setPinnedSection(label);
    window.setTimeout(() => chatInputRef.current?.focus(), 60);
  };

  const selectedDecade = useMemo(() => {
    if (!lifetimeReport?.decades?.length) return null;
    return lifetimeReport.decades[selectedDecadeIdx] ?? lifetimeReport.decades[0];
  }, [lifetimeReport, selectedDecadeIdx]);

  const selectedMonthData = useMemo(() => {
    if (!timingReport?.months?.length) return null;
    return timingReport.months.find((m) => m.month === selectedMonth) ?? timingReport.months[0];
  }, [timingReport, selectedMonth]);

  const isBusyGenerating =
    (activeTab === "wealth-lifetime" && lifetimeLoading) ||
    (activeTab === "wealth-block" && blockStage === "analyzing") ||
    (activeTab === "wealth-timing" && timingLoading);

  const chatPlaceholder =
    activeTab === "wealth-block" && blockStage === "interview"
      ? "위 질문에 대한 내 상황을 편하게 적고 화살표(↑)를 눌러주세요"
      : activeTab === "wealth-consult"
        ? "수입·지출·계약·사업 등 돈 고민을 자유롭게 적어주세요"
        : "재물운 풀이에서 더 궁금한 점을 편하게 물어보세요";

  const renderInlineFollowups = () => {
    if (followups.length === 0 && !followupSending) return null;
    return (
      <section className={styles.followupSection} aria-label="이어서 나눈 질문과 답변">
        <div className={styles.cardHeader} style={{ marginBottom: 0 }}>
          <h2 className={styles.cardTitle}>
            <Sparkles size={19} color="#0d5445" aria-hidden="true" />
            <span>이어서 나눈 재물 질문과 답변</span>
          </h2>
          {followups.length > 0 && (
            <button
              type="button"
              className={styles.subtleBtn}
              onClick={() => setFollowups([])}
            >
              대화 비우기
            </button>
          )}
        </div>

        <div className={styles.followupList}>
          {followups.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className={styles.userBubble}>
                {msg.quotedSection && (
                  <div style={{ fontSize: "15.5px", opacity: 0.8, marginBottom: "4px" }}>
                    참고 · {msg.quotedSection}
                  </div>
                )}
                {msg.content}
              </div>
            ) : (
              <div key={msg.id} className={styles.aiAnswerBubble}>
                <div>{msg.content}</div>
                {msg.reason && (
                  <details className={styles.inlineReasonDetails}>
                    <summary>명리 풀이 근거 보기</summary>
                    <p style={{ margin: "8px 0 0", lineHeight: 1.65 }}>{msg.reason}</p>
                  </details>
                )}
                {!!msg.followUps?.length && (
                  <div className={styles.inlineFollowupChips}>
                    {msg.followUps.map((fup) => (
                      <button
                        key={fup}
                        type="button"
                        className={styles.inlineFollowupChip}
                        disabled={followupSending}
                        onClick={() => void sendFollowupQuestion(fup)}
                      >
                        ↳ {fup}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ),
          )}
          {followupSending && (
            <div className={styles.aiAnswerBubble}>
              만세력 원국과 재물 흐름을 대조해 답변을 정리하고 있어요…
            </div>
          )}
          <div ref={bottomScrollRef} />
        </div>
      </section>
    );
  };

  return (
    <article className={styles.page}>
      {/* ===== 히어로 배너 ===== */}
      <div className={styles.heroWrap}>
        <header className={styles.hero}>
          <div className={styles.heroTopRow}>
            <span className={styles.heroBadge}>
              <Sparkles size={15} aria-hidden="true" />
              <span>운세인사이트 · 평생·타이밍·진단 재물운</span>
            </span>
            {pillarsLabel && <span className={styles.pillarsBadge}>{pillarsLabel}</span>}
          </div>
          <h1 className={styles.heroTitle}>
            {profileName ? `${profileName}님의 ` : ""}
            <span className={styles.heroTitleAccent}>재물운</span> · 내 돈의 그릇과 타이밍
          </h1>
          <p className={styles.heroDesc}>
            타고난 재물 그릇과 평생 전성기부터 지금 돈이 막힌 현실 원인, 2027년 돈복이 열리는 달까지
            한 흐름으로 풀어드립니다.
          </p>
        </header>
      </div>

      <div className={styles.container}>
        {/* ===== 상단 4개 서브메뉴 탭 바 ===== */}
        <nav aria-label="재물운 세부 메뉴" className={styles.subTabBar}>
          {SUB_TABS.map((tab) => (
            <button
              key={tab.hash}
              type="button"
              className={`${styles.subTabBtn} ${
                activeTab === tab.hash ? styles.subTabBtnActive : ""
              }`}
              onClick={() => selectTab(tab.hash)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* ===== 사주 로드 상태 ===== */}
        {loadError && (
          <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
            <span>{loadError}</span>
            <button
              type="button"
              className={styles.statusActionBtn}
              onClick={() => setReloadTick((v) => v + 1)}
            >
              다시 시도
            </button>
          </div>
        )}

        {needsChart && (
          <div className={styles.statusCard}>
            <span>등록된 만세력 사주가 아직 없어요. 사주 정보를 입력하면 내 원국으로 재물운을 풀이해 드려요.</span>
            <Link href="/saju/input" className={styles.statusActionBtn}>
              사주정보 입력하기
            </Link>
          </div>
        )}

        {starting && !needsChart && (
          <div className={styles.statusCard} role="status">
            <span>저장된 만세력 사주를 불러오고 있어요…</span>
          </div>
        )}

        {/* ============================================================
            TAB 1: 평생 재물사주 & 전성기
        ============================================================ */}
        {chartId && activeTab === "wealth-lifetime" && (
          <div id="wealth-lifetime" className={styles.reportStack}>
            {lifetimeLoading && !lifetimeReport && (
              <section className={styles.loadingCard} role="status" aria-live="polite">
                <div className={styles.loadingRing} aria-hidden="true" />
                <h2 className={styles.loadingTitle}>
                  타고난 재물 그릇과 평생 대운 전성기를 분석하고 있어요
                </h2>
                <p className={styles.loadingDesc}>
                  돈이 붙는 길, 새는 구멍, 20대~70대 재물 흐름을 정리하는 중입니다…
                </p>
              </section>
            )}

            {lifetimeError && !lifetimeLoading && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                <span>{lifetimeError}</span>
                <button
                  type="button"
                  className={styles.statusActionBtn}
                  onClick={() => void fetchLifetime(true)}
                >
                  다시 불러오기
                </button>
              </div>
            )}

            {lifetimeReport && (
              <>
                <div className={styles.topActionBar}>
                  <div className={styles.topActionTitle}>
                    <span>평생 재물사주 &amp; 전성기</span>
                  </div>
                </div>

                {/* 핵심 한 문장 */}
                <section className={styles.coreSentenceCard}>
                  <div className={styles.coreTop}>
                    <span className={styles.coreBadge}>내 평생 재물운 핵심 한 문장</span>
                    <button
                      type="button"
                      className={styles.askBtnLight}
                      onClick={() => pinSectionToChat("평생 재물 핵심 한 문장")}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <p className={styles.coreText}>“{lifetimeReport.coreSentence}”</p>
                </section>

                {/* 나의 재물 그릇 유형 카드 */}
                {lifetimeReport.vesselType && (
                <section className={styles.vesselCard}>
                  <div className={styles.cardHeader} style={{ marginBottom: "10px" }}>
                    <span className={styles.vesselTypeBadge}>나의 재물 그릇 유형</span>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => pinSectionToChat(`재물 그릇 (${lifetimeReport.vesselType})`)}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <h2 className={styles.vesselName}>{lifetimeReport.vesselType}</h2>
                  <p className={styles.vesselSub}>{lifetimeReport.vesselSubtitle}</p>
                  {lifetimeReport.vesselTraits?.length > 0 && (
                    <div className={styles.vesselTraitGrid}>
                      {lifetimeReport.vesselTraits.map((trait, idx) => (
                        <div key={idx} className={styles.vesselTraitItem}>
                          {trait}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                )}

                {/* 돈이 붙는 길 vs 새는 구멍 */}
                {(lifetimeReport.earnWay?.title || lifetimeReport.leakHole?.title) && (
                <section className={styles.card}>
                  <div className={styles.cardHeader}>
                    <h2 className={styles.cardTitle}>
                      <span className={styles.cardAccent} aria-hidden="true" />
                      <span>돈이 붙는 길 vs 새기 쉬운 구멍</span>
                    </h2>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => pinSectionToChat("돈이 붙는 길 vs 새는 구멍")}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <div className={styles.compareGrid}>
                    <div className={`${styles.compareCard} ${styles.compareCardEarn}`}>
                      <span className={`${styles.compareTag} ${styles.compareTagEarn}`}>
                        ✦ 돈이 붙는 길
                      </span>
                      <h3 className={styles.compareTitle}>{lifetimeReport.earnWay?.title}</h3>
                      <ul className={styles.compareList}>
                        {(lifetimeReport.earnWay?.points || []).map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                      <div className={styles.compareTip}>
                        <strong>핵심 팁 · </strong>
                        {lifetimeReport.earnWay?.tip}
                      </div>
                    </div>

                    <div className={`${styles.compareCard} ${styles.compareCardLeak}`}>
                      <span className={`${styles.compareTag} ${styles.compareTagLeak}`}>
                        ◈ 새기 쉬운 구멍
                      </span>
                      <h3 className={styles.compareTitle}>{lifetimeReport.leakHole?.title}</h3>
                      <ul className={styles.compareList}>
                        {(lifetimeReport.leakHole?.points || []).map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                      <div className={styles.compareTip}>
                        <strong>지키는 법 · </strong>
                        {lifetimeReport.leakHole?.tip}
                      </div>
                    </div>
                  </div>
                </section>
                )}

                {/* 20대~70대+ 평생 재물 전성기 그래프 */}
                {lifetimeReport.decades?.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>연령대별 평생 재물 전성기 흐름</span>
                      </h2>
                      <button
                        type="button"
                        className={styles.askBtn}
                        onClick={() =>
                          pinSectionToChat(
                            `${selectedDecade?.ageRange ?? ""} 재물 흐름 (${selectedDecade?.title ?? ""})`,
                          )
                        }
                      >
                        이 시기 질문하기
                      </button>
                    </div>

                    <div className={styles.decadeChart}>
                      {lifetimeReport.decades.map((d, idx) => {
                        const isSelected = idx === selectedDecadeIdx;
                        const clampedScore = Math.max(25, Math.min(100, Number(d.score) || 60));
                        const isPeak = clampedScore >= 85;
                        return (
                          <button
                            key={d.ageRange || idx}
                            type="button"
                            className={`${styles.decadeCol} ${
                              isSelected ? styles.decadeColSelected : ""
                            }`}
                            onClick={() => setSelectedDecadeIdx(idx)}
                            aria-pressed={isSelected}
                          >
                            <span className={styles.decadeScore}>{clampedScore}점</span>
                            <div className={styles.decadeBarTrack}>
                              <div
                                className={`${styles.decadeBarFill} ${
                                  isPeak ? styles.decadeBarFillPeak : ""
                                }`}
                                style={{ height: `${clampedScore}%` }}
                              />
                            </div>
                            <span className={styles.decadeAge}>{d.ageRange}</span>
                            <span className={styles.decadeTag}>{d.tag}</span>
                          </button>
                        );
                      })}
                    </div>

                    {selectedDecade && (
                      <div className={styles.decadeDetailBox} aria-live="polite">
                        <h3 className={styles.decadeDetailTitle}>
                          {selectedDecade.ageRange} · {selectedDecade.title} ({selectedDecade.tag})
                        </h3>
                        <p className={styles.decadeDetailText}>{selectedDecade.detail}</p>
                      </div>
                    )}
                  </section>
                )}

                {/* 상세 풀이 3문단 */}
                {lifetimeReport.narrative?.length > 0 && (
                <section className={styles.card}>
                  <div className={styles.cardHeader}>
                    <h2 className={styles.cardTitle}>
                      <span className={styles.cardAccent} aria-hidden="true" />
                      <span>타고난 재물 구조와 자산 운영 전략</span>
                    </h2>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => pinSectionToChat("자산 운영 전략")}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <div className={styles.narrativeStack}>
                    {lifetimeReport.narrative.map((para, idx) => (
                      <p key={idx} className={styles.bodyPara}>
                        {para}
                      </p>
                    ))}
                  </div>
                </section>
                )}

                {lifetimeLoading && (
                  <div className={styles.statusCard} role="status">
                    <span>나머지 상세 풀이와 전성기 흐름을 실시간으로 채우고 있어요…</span>
                  </div>
                )}

                {/* 접이식 명리 근거 */}
                {lifetimeReport.myeongriReason?.summary && (
                  <details className={styles.reasonDetails}>
                    <summary>
                      <span>▸</span>
                      <span>당신의 사주로 평생 재물사주를 이렇게 풀이했어요 (명리 근거 보기)</span>
                    </summary>
                    <p className={styles.reasonBody}>{lifetimeReport.myeongriReason.summary}</p>
                    {lifetimeReport.myeongriReason.evidenceLabels?.length > 0 && (
                      <div className={styles.reasonTags}>
                        {lifetimeReport.myeongriReason.evidenceLabels.map((tag) => (
                          <span key={tag} className={styles.reasonTag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </details>
                )}

                {renderInlineFollowups()}
              </>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 2: 지금 돈이 막힌 이유 진단 (3질문 대화형)
        ============================================================ */}
        {chartId && activeTab === "wealth-block" && (
          <div id="wealth-block" className={styles.reportStack}>
            {blockStage === "interview" && (
              <>
                <div className={styles.topActionBar}>
                  <div className={styles.topActionTitle}>
                    <span>지금 돈이 막힌 이유 진단</span>
                  </div>
                  <div className={styles.stepPills}>
                    {BLOCK_QUESTIONS.map((_, idx) => (
                      <span
                        key={idx}
                        className={`${styles.stepPill} ${
                          idx === blockQIdx
                            ? styles.stepPillActive
                            : idx < blockQIdx
                              ? styles.stepPillDone
                              : ""
                        }`}
                      >
                        질문 {idx + 1}
                      </span>
                    ))}
                  </div>
                </div>

                {blockError && (
                  <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                    <span>{blockError}</span>
                    <button
                      type="button"
                      className={styles.statusActionBtn}
                      onClick={() => void runBlockDiagnosis(blockAnswers, blockAnswers.length === 0)}
                    >
                      진단 다시 시도
                    </button>
                  </div>
                )}

                {blockAnswers.length > 0 && (
                  <div className={styles.answeredList}>
                    {blockAnswers.map((pair, idx) => (
                      <div key={idx} className={styles.answeredPair}>
                        <div className={styles.aiBubbleSmall}>
                          Q{idx + 1}. {pair.question}
                        </div>
                        <div className={styles.userBubble}>{pair.answer}</div>
                      </div>
                    ))}
                  </div>
                )}

                {BLOCK_QUESTIONS[blockQIdx] && (
                  <div className={styles.questionCard}>
                    <span className={styles.questionMeta}>
                      질문 {blockQIdx + 1} / {BLOCK_QUESTIONS.length}
                    </span>
                    <h2 className={styles.questionHeading}>
                      {BLOCK_QUESTIONS[blockQIdx].question}
                    </h2>
                    <p className={styles.questionHint}>{BLOCK_QUESTIONS[blockQIdx].hint}</p>

                    <div className={styles.exampleChips}>
                      {BLOCK_QUESTIONS[blockQIdx].examples.map((ex) => (
                        <button
                          key={ex}
                          type="button"
                          className={styles.exampleChip}
                          onClick={() => submitBlockAnswer(ex)}
                        >
                          {ex}
                        </button>
                      ))}
                    </div>

                    <div className={styles.skipRow}>
                      <span className={styles.skipHint}>
                        예시를 누르거나 아래 입력창에 직접 적고 <strong>↑</strong> 버튼을 눌러주세요.
                      </span>
                      <button
                        type="button"
                        className={styles.skipBtn}
                        onClick={() =>
                          void runBlockDiagnosis(blockAnswers, blockAnswers.length === 0)
                        }
                      >
                        답변 건너뛰고 사주 기준 바로 진단 보기 →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {blockStage === "analyzing" && (
              <section className={styles.loadingCard} role="status" aria-live="polite">
                <div className={styles.loadingRing} aria-hidden="true" />
                <h2 className={styles.loadingTitle}>
                  사주 흐름과 현재 금전 상황을 함께 진단하고 있어요
                </h2>
                <p className={styles.loadingDesc}>
                  돈이 막힌 핵심 원인과 당장 막아야 할 누수 포인트를 정리하는 중입니다…
                </p>
              </section>
            )}

            {blockStage === "report" && blockReport && (
              <>
                <div className={styles.topActionBar}>
                  <div className={styles.topActionTitle}>
                    <span>지금 돈이 막힌 이유 · 맞춤 진단 결과</span>
                  </div>
                  <button
                    type="button"
                    className={styles.subtleBtn}
                    onClick={() => {
                      setBlockStage("interview");
                      setBlockQIdx(0);
                      setBlockAnswers([]);
                      setBlockReport(null);
                    }}
                  >
                    질문 다시 답하기
                  </button>
                </div>

                {/* 핵심 한 문장 */}
                <section className={styles.coreSentenceCard}>
                  <div className={styles.coreTop}>
                    <span className={styles.coreBadge}>내 사주 × 현재 금전 진단 핵심</span>
                    <button
                      type="button"
                      className={styles.askBtnLight}
                      onClick={() => pinSectionToChat("돈 막힘 핵심 진단")}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <p className={styles.coreText}>“{blockReport.coreSentence}”</p>
                  {blockReport.situationSummary && (
                    <p className={styles.situationLine}>{blockReport.situationSummary}</p>
                  )}
                </section>

                {/* 3대 막힘 원인 게이지 바 */}
                {blockReport.blockCauses?.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>재물 흐름을 막는 3가지 원인 비중</span>
                      </h2>
                      <button
                        type="button"
                        className={styles.askBtn}
                        onClick={() => pinSectionToChat("3가지 막힘 원인")}
                      >
                        이 부분 질문하기
                      </button>
                    </div>
                    <div className={styles.causeList}>
                      {blockReport.blockCauses.map((cause, idx) => {
                        const pct = Math.max(15, Math.min(100, Number(cause.percent) || 50));
                        const badgeCls =
                          cause.level === "높음"
                            ? styles.causeHigh
                            : cause.level === "낮음"
                              ? styles.causeLow
                              : styles.causeMid;
                        return (
                          <div key={idx} className={styles.causeItem}>
                            <div className={styles.causeTop}>
                              <span className={styles.causeLabel}>{cause.label}</span>
                              <span className={`${styles.causeBadge} ${badgeCls}`}>
                                영향도 {cause.level} ({pct}%)
                              </span>
                            </div>
                            <div className={styles.causeBarTrack}>
                              <div className={styles.causeBarFill} style={{ width: `${pct}%` }} />
                            </div>
                            <p className={styles.causeDesc}>{cause.desc}</p>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 당장 막아야 할 가장 큰 누수 1가지 */}
                {blockReport.mainLeak?.title && (
                  <section className={styles.mainLeakBox}>
                    <span className={styles.mainLeakBadge}>당장 막아야 할 누수 1순위</span>
                    <h2 className={styles.mainLeakTitle}>{blockReport.mainLeak.title}</h2>
                    <p className={styles.mainLeakDetail}>{blockReport.mainLeak.detail}</p>
                  </section>
                )}

                {/* 돌파 전략 풀이 */}
                {blockReport.narrative?.length > 0 && (
                <section className={styles.card}>
                  <div className={styles.cardHeader}>
                    <h2 className={styles.cardTitle}>
                      <span className={styles.cardAccent} aria-hidden="true" />
                      <span>돈 흐름을 다시 트는 현실 전략</span>
                    </h2>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => pinSectionToChat("돈 흐름 돌파 전략")}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <div className={styles.narrativeStack}>
                    {blockReport.narrative.map((para, idx) => (
                      <p key={idx} className={styles.bodyPara}>
                        {para}
                      </p>
                    ))}
                  </div>
                </section>
                )}

                {blockStreaming && (
                  <div className={styles.statusCard} role="status">
                    <span>상세 진단과 실천 체크리스트를 실시간으로 이어서 정리하고 있어요…</span>
                  </div>
                )}

                {/* 이번 주 실행 체크리스트 */}
                {blockReport.checklist?.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>이번 주 바로 점검할 재물 체크리스트</span>
                      </h2>
                    </div>
                    <div className={styles.checklist}>
                      {blockReport.checklist.map((item, idx) => {
                        const checked = Boolean(checkedItems[idx]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={styles.checkItem}
                            onClick={() =>
                              setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                            aria-pressed={checked}
                          >
                            <span
                              className={`${styles.checkBox} ${
                                checked ? styles.checkBoxChecked : ""
                              }`}
                              aria-hidden="true"
                            >
                              {checked ? "✓" : ""}
                            </span>
                            <div>
                              <div
                                className={`${styles.checkTitle} ${
                                  checked ? styles.checkTitleDone : ""
                                }`}
                              >
                                {item.title}
                              </div>
                              <p className={styles.checkDetail}>{item.detail}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 접이식 명리 근거 */}
                {blockReport.myeongriReason?.summary && (
                  <details className={styles.reasonDetails}>
                    <summary>
                      <span>▸</span>
                      <span>사주와 현재 상황을 이렇게 연결해 진단했어요 (명리 근거 보기)</span>
                    </summary>
                    <p className={styles.reasonBody}>{blockReport.myeongriReason.summary}</p>
                    {blockReport.myeongriReason.evidenceLabels?.length > 0 && (
                      <div className={styles.reasonTags}>
                        {blockReport.myeongriReason.evidenceLabels.map((tag) => (
                          <span key={tag} className={styles.reasonTag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </details>
                )}

                {renderInlineFollowups()}
              </>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 3: 다가오는 돈복 타이밍 (2027)
        ============================================================ */}
        {chartId && activeTab === "wealth-timing" && (
          <div id="wealth-timing" className={styles.reportStack}>
            {timingLoading && !timingReport && (
              <section className={styles.loadingCard} role="status" aria-live="polite">
                <div className={styles.loadingRing} aria-hidden="true" />
                <h2 className={styles.loadingTitle}>
                  2027년 12개월 돈복 타이밍을 계산하고 있어요
                </h2>
                <p className={styles.loadingDesc}>
                  수입 기회가 열리는 달과 지출·계약 주의 달을 정리하는 중입니다…
                </p>
              </section>
            )}

            {timingError && !timingLoading && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                <span>{timingError}</span>
                <button
                  type="button"
                  className={styles.statusActionBtn}
                  onClick={() => void fetchTiming(true)}
                >
                  다시 불러오기
                </button>
              </div>
            )}

            {timingReport && (
              <>
                <div className={styles.topActionBar}>
                  <div className={styles.topActionTitle}>
                    <span>2027년 다가오는 돈복 타이밍</span>
                  </div>
                </div>

                {/* 핵심 한 문장 */}
                <section className={styles.coreSentenceCard}>
                  <div className={styles.coreTop}>
                    <span className={styles.coreBadge}>2027년 정미년 재물 흐름 요약</span>
                    <button
                      type="button"
                      className={styles.askBtnLight}
                      onClick={() => pinSectionToChat("2027년 재물 흐름 요약")}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <p className={styles.coreText}>“{timingReport.coreSentence}”</p>
                  {timingReport.yearHighlight && (
                    <p className={styles.situationLine}>{timingReport.yearHighlight}</p>
                  )}
                </section>

                {/* 12개월 신호등 타임라인 */}
                {timingReport.months?.length > 0 && (
                <section className={styles.card}>
                  <div className={styles.cardHeader}>
                    <h2 className={styles.cardTitle}>
                      <span className={styles.cardAccent} aria-hidden="true" />
                      <span>2027년 12개월 재물 신호등</span>
                    </h2>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() =>
                        pinSectionToChat(
                          `2027년 ${selectedMonthData?.month ?? selectedMonth}월 재물 흐름`,
                        )
                      }
                    >
                      이 달 질문하기
                    </button>
                  </div>

                  {/* 핵심 달 바로가기 버튼 */}
                  <div className={styles.quickMonthsRow}>
                    {timingReport.bestMonths?.map((m) => (
                      <button
                        key={`best-${m}`}
                        type="button"
                        className={styles.quickMonthBtn}
                        onClick={() => setSelectedMonth(m)}
                      >
                        ✦ 돈복 기회 · {m}월 바로 보기
                      </button>
                    ))}
                    {timingReport.cautionMonths?.map((m) => (
                      <button
                        key={`caution-${m}`}
                        type="button"
                        className={`${styles.quickMonthBtn} ${styles.quickMonthBtnCaution}`}
                        onClick={() => setSelectedMonth(m)}
                      >
                        ◈ 지출 주의 · {m}월 확인
                      </button>
                    ))}
                  </div>

                  <div className={styles.legendRow}>
                    <span className={styles.legendItem}>
                      <span className={`${styles.signalDot} ${styles.dotOpportunity}`} /> 돈복·기회
                    </span>
                    <span className={styles.legendItem}>
                      <span className={`${styles.signalDot} ${styles.dotSteady}`} /> 실속·축적
                    </span>
                    <span className={styles.legendItem}>
                      <span className={`${styles.signalDot} ${styles.dotCaution}`} /> 지출·계약 주의
                    </span>
                  </div>

                  <div className={styles.monthGrid}>
                    {timingReport.months.map((m, idx) => {
                      const selected = m.month === (selectedMonthData?.month ?? selectedMonth);
                      const meta = SIGNAL_META[m.signal] ?? SIGNAL_META.steady;
                      return (
                        <button
                          key={m.month ?? idx}
                          type="button"
                          className={`${styles.monthCell} ${
                            selected ? styles.monthCellSelected : ""
                          }`}
                          onClick={() => setSelectedMonth(m.month)}
                          aria-pressed={selected}
                        >
                          <span
                            className={`${styles.signalDot} ${meta.dotClass}`}
                            aria-hidden="true"
                          />
                          <span className={styles.monthNum}>{m.month}월</span>
                          <span className={styles.monthKeyword}>{m.keyword}</span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedMonthData && (
                    <div className={styles.monthDetailGrid} aria-live="polite">
                      <div className={styles.monthTipCard}>
                        <div className={styles.monthTipLabel}>
                          ✦ {selectedMonthData.month}월 수입 · 기회 포인트
                        </div>
                        <p className={styles.monthTipText}>{selectedMonthData.incomeTip}</p>
                      </div>
                      <div className={`${styles.monthTipCard} ${styles.monthTipCardCaution}`}>
                        <div className={styles.monthTipLabel}>
                          ◈ {selectedMonthData.month}월 지출 · 계약 주의점
                        </div>
                        <p className={styles.monthTipText}>{selectedMonthData.cautionTip}</p>
                      </div>
                      <div className={styles.monthTipCard}>
                        <div className={styles.monthTipLabel}>
                          ✓ {selectedMonthData.month}월 실천 한 가지
                        </div>
                        <p className={styles.monthTipText}>{selectedMonthData.actionTip}</p>
                      </div>
                    </div>
                  )}
                </section>
                )}

                {timingLoading && (
                  <div className={styles.statusCard} role="status">
                    <span>2027년 12개월 돈복 흐름을 실시간으로 채우고 있어요…</span>
                  </div>
                )}

                {/* 접이식 명리 근거 */}
                {timingReport.myeongriReason?.summary && (
                  <details className={styles.reasonDetails}>
                    <summary>
                      <span>▸</span>
                      <span>2027년 월별 돈복 타이밍의 명리 근거 보기</span>
                    </summary>
                    <p className={styles.reasonBody}>{timingReport.myeongriReason.summary}</p>
                    {timingReport.myeongriReason.evidenceLabels?.length > 0 && (
                      <div className={styles.reasonTags}>
                        {timingReport.myeongriReason.evidenceLabels.map((tag) => (
                          <span key={tag} className={styles.reasonTag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </details>
                )}

                {renderInlineFollowups()}
              </>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 4: 내 돈 고민 상담 (직접 대화형)
        ============================================================ */}
        {chartId && activeTab === "wealth-consult" && (
          <section id="wealth-consult" className={styles.followupSection} aria-label="내 돈 고민 상담">
            <div className={styles.cardHeader} style={{ marginBottom: 0 }}>
              <h2 className={styles.cardTitle}>
                <Sparkles size={19} color="#0d5445" aria-hidden="true" />
                <span>내 돈 고민 상담</span>
              </h2>
              {followups.length > 0 && (
                <button
                  type="button"
                  className={styles.subtleBtn}
                  onClick={() => setFollowups([])}
                >
                  대화 비우기
                </button>
              )}
            </div>

            {followups.length === 0 && !followupSending && (
              <div className={styles.questionCard} style={{ boxShadow: "none" }}>
                <h3 className={styles.questionHeading} style={{ marginTop: 0 }}>
                  지금 가장 걸리는 돈·계약·사업·투자 고민을 편하게 물어보세요
                </h3>
                <p className={styles.questionHint}>
                  저장된 만세력 원국과 2027년 흐름을 대조해 현실적인 판단 기준과 조심할 포인트를 정리해 드려요.
                </p>
                <div className={styles.exampleChips}>
                  {CONSULT_STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      className={styles.exampleChip}
                      onClick={() => void sendFollowupQuestion(starter)}
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={styles.followupList}>
              {followups.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className={styles.userBubble}>
                    {msg.quotedSection && (
                      <div style={{ fontSize: "15.5px", opacity: 0.8, marginBottom: "4px" }}>
                        참고 · {msg.quotedSection}
                      </div>
                    )}
                    {msg.content}
                  </div>
                ) : (
                  <div key={msg.id} className={styles.aiAnswerBubble}>
                    <div>{msg.content}</div>
                    {msg.reason && (
                      <details className={styles.inlineReasonDetails}>
                        <summary>명리 풀이 근거 보기</summary>
                        <p style={{ margin: "8px 0 0", lineHeight: 1.65 }}>{msg.reason}</p>
                      </details>
                    )}
                    {!!msg.followUps?.length && (
                      <div className={styles.inlineFollowupChips}>
                        {msg.followUps.map((fup) => (
                          <button
                            key={fup}
                            type="button"
                            className={styles.inlineFollowupChip}
                            disabled={followupSending}
                            onClick={() => void sendFollowupQuestion(fup)}
                          >
                            ↳ {fup}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ),
              )}
              {followupSending && (
                <div className={styles.aiAnswerBubble}>
                  사주 원국과 재물 흐름을 살펴 답변을 정리하고 있어요…
                </div>
              )}
              <div ref={bottomScrollRef} />
            </div>
          </section>
        )}
      </div>

      {/* ===== 토정비결 · 직업운 · 재물운 공통 초미니멀 하단 채팅창 ===== */}
      {chartId && !isBusyGenerating && (
        <FortuneMinimalChatBar
          value={chatInput}
          onChange={setChatInput}
          onSubmit={handleMinimalBarSubmit}
          sending={followupSending}
          minLength={activeTab === "wealth-block" && blockStage === "interview" ? 1 : 2}
          accent="emerald"
          placeholder={chatPlaceholder}
          pinnedLabel={pinnedSection ?? undefined}
          onClearPin={pinnedSection ? () => setPinnedSection(null) : undefined}
          error={chatError}
          inputRef={chatInputRef}
          ariaLabel="재물운 질문 또는 답변 입력"
        />
      )}
    </article>
  );
}
