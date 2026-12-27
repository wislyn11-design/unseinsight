"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles, UserPlus } from "lucide-react";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  SAJU_LIST_UPDATED_EVENT,
  createStoredSajuChart,
  loadActiveSajuChart,
  persistActiveSajuChart,
  type SajuChart,
} from "@/app/lib/saju/chart-storage";
import { enrichDaeunSinsal } from "@/app/lib/saju/transit-sinsal-adapter";
import SajuBirthForm, { type SajuBirthEntry } from "@/app/components/saju/SajuBirthForm";
import FortuneMinimalChatBar from "@/app/components/fortune/FortuneMinimalChatBar";
import { fetchFortuneStream } from "@/app/lib/fortune/stream-client";
import styles from "./Children.module.css";

type ChildrenTabHash =
  | "children-nature"
  | "children-direction"
  | "children-timing"
  | "children-relation";

type LifeStageMeta = {
  key: string;
  label: string;
  badge: string;
  suggestedQuestions?: string[];
};

type MyeongriReason = {
  summary: string;
  evidenceLabels: string[];
};

type NatureReport = {
  coreSentence: string;
  archetypeTitle: string;
  archetypeSub: string;
  traits: string[];
  narrative: string[];
  strengthBox: { tag: string; title: string; points: string[]; tip: string };
  cautionBox: { tag: string; title: string; points: string[]; tip: string };
  myeongriReason: MyeongriReason;
};

type DirectionReport = {
  coreSentence: string;
  stageSummary: string;
  spectrumTitle: string;
  spectrums: { label: string; percent: number; level: string; desc: string }[];
  environmentTitle: string;
  environments: string[];
  narrative: string[];
  parentSolutions: { question: string; answer: string }[];
  myeongriReason: MyeongriReason;
};

type TimingPeriod = {
  periodLabel: string;
  subLabel: string;
  score: number;
  tag: string;
  title: string;
  detail: string;
  actionTip: string;
};

type TimingReport = {
  coreSentence: string;
  timingSummary: string;
  favorableFlowNote: string;
  periods: TimingPeriod[];
  yearlyHighlights: {
    year: number;
    signal: string;
    keyword: string;
    summary: string;
    focusTip: string;
  }[];
  narrative: string[];
  myeongriReason: MyeongriReason;
};

type RelationReport = {
  coreSentence: string;
  relationType: string;
  relationSummary: string;
  harmonyNote: string;
  doList: { title: string; detail: string }[];
  avoidList: { title: string; detail: string }[];
  sampleDialogues: { situation: string; avoidSay: string; goodSay: string }[];
  checklist: { title: string; detail: string }[];
  myeongriReason: MyeongriReason;
};

type FollowupMsg = {
  role: "user" | "ai";
  text: string;
  pinnedSection?: string;
  reason?: string;
  followups?: string[];
};

const SUB_TABS: { hash: ChildrenTabHash; mode: "nature" | "direction" | "timing" | "relation"; label: string }[] = [
  { hash: "children-nature", mode: "nature", label: "자녀 인연 · 타고난 기질" },
  { hash: "children-direction", mode: "direction", label: "성장 · 삶의 방향" },
  { hash: "children-timing", mode: "timing", label: "앞으로의 운 · 타이밍" },
  { hash: "children-relation", mode: "relation", label: "부모 관계 · 소통 상담" },
];

const CACHE_PREFIX = "unseinsight:children-v2:";

function readCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: T };
    if (!parsed?.data) return null;
    if (parsed.savedAt && Date.now() - parsed.savedAt > 30 * 60 * 1000) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, data: T) {
  try {
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // 무시
  }
}

function clearCache(key: string) {
  try {
    sessionStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    // 무시
  }
}

function formatBriefPillars(chartData?: Record<string, unknown> | null): string {
  const saju = (chartData?.chart ?? chartData?.saju ?? chartData) as
    | Record<string, { gan?: string; ji?: string }>
    | undefined;
  if (!saju?.day?.gan) return "";
  const list = [saju.year, saju.month, saju.day, saju.hour]
    .filter((p) => p?.gan && p?.ji)
    .map((p) => `${p!.gan}${p!.ji}`);
  return list.join(" · ");
}

export default function ChildrenFortunePage() {
  const [chartId, setChartId] = useState("");
  const [profileName, setProfileName] = useState("");
  const [pillarsLabel, setPillarsLabel] = useState("");
  const [viewMode, setViewMode] = useState<"parent_view" | "child_view">("child_view");
  const [lifeStage, setLifeStage] = useState<LifeStageMeta | null>(null);
  const [parentName, setParentName] = useState("");
  const [starting, setStarting] = useState(true);
  const [needsChart, setNeedsChart] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // + 자녀사주 추가 모달 (만세력 SajuBirthForm 재사용)
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addBusy, setAddBusy] = useState(false);

  // 4개 전 연령 공통 탭
  const [activeTab, setActiveTab] = useState<ChildrenTabHash>("children-nature");

  // 탭별 리포트 & 로딩/오류 상태
  const [natureReport, setNatureReport] = useState<NatureReport | null>(null);
  const [natureLoading, setNatureLoading] = useState(false);
  const [natureError, setNatureError] = useState("");

  const [directionReport, setDirectionReport] = useState<DirectionReport | null>(null);
  const [directionLoading, setDirectionLoading] = useState(false);
  const [directionError, setDirectionError] = useState("");

  const [timingReport, setTimingReport] = useState<TimingReport | null>(null);
  const [timingLoading, setTimingLoading] = useState(false);
  const [timingError, setTimingError] = useState("");
  const [selectedPeriodIdx, setSelectedPeriodIdx] = useState(0);

  const [relationReport, setRelationReport] = useState<RelationReport | null>(null);
  const [relationLoading, setRelationLoading] = useState(false);
  const [relationError, setRelationError] = useState("");
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  // 하단 초미니멀 채팅창 & 이어 묻기
  const [chatInput, setChatInput] = useState("");
  const [pinnedSection, setPinnedSection] = useState<string | null>(null);
  const [followups, setFollowups] = useState<FollowupMsg[]>([]);
  const [followupSending, setFollowupSending] = useState(false);
  const [chatError, setChatError] = useState("");

  const chatInputRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomScrollRef = useRef<HTMLDivElement | null>(null);

  const selectTab = useCallback((nextTab: ChildrenTabHash, syncHash = true) => {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      if (syncHash && window.location.hash !== `#${nextTab}`) {
        window.history.replaceState(window.history.state, "", `/fortune/children#${nextTab}`);
      }
      window.dispatchEvent(new CustomEvent("children:active-section", { detail: { hash: nextTab } }));
    }
  }, []);

  const resetAllReports = useCallback(() => {
    setNatureReport(null);
    setNatureError("");
    setDirectionReport(null);
    setDirectionError("");
    setTimingReport(null);
    setTimingError("");
    setRelationReport(null);
    setRelationError("");
    setCheckedItems({});
    setFollowups([]);
    setPinnedSection(null);
    setChatError("");
  }, []);

  // 현재 활성 사주 로드 (공통 ActiveSajuSwitcher와 100% 연동)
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
        const bp = entry.birthProfile as Record<string, unknown> | undefined;
        const rawName = String(bp?.profileName || "").trim();
        setProfileName(rawName && rawName !== "내 사주" ? rawName : "본인");
        const isPrimary = Boolean(
          bp?.isPrimary || bp?.is_primary || bp?.relationship === "self" || bp?.profileKind === "self",
        );
        setViewMode(isPrimary ? "parent_view" : "child_view");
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

  // 상단 공통 사주 전환 & '+ 자녀사주 추가' 모달 이벤트 수신
  useEffect(() => {
    const onSajuChanged = (event: Event) => {
      const nextChartId = (event as CustomEvent<{ chartId?: string }>).detail?.chartId;
      if (nextChartId && nextChartId !== chartId) {
        resetAllReports();
        setLifeStage(null);
        setReloadTick((v) => v + 1);
      }
    };
    const onOpenAddModal = () => {
      setAddModalOpen(true);
    };
    window.addEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
    window.addEventListener("children:open-add-modal", onOpenAddModal);
    return () => {
      window.removeEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
      window.removeEventListener("children:open-add-modal", onOpenAddModal);
    };
  }, [chartId, resetAllReports]);

  // 사이드바 & URL 해시 연동
  useEffect(() => {
    const parseHash = (raw: string): ChildrenTabHash | null => {
      const h = raw.replace(/^#/, "");
      if (SUB_TABS.some((t) => t.hash === h)) return h as ChildrenTabHash;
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
    window.addEventListener("children:select-section", onSelectSection);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("children:select-section", onSelectSection);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [selectTab]);

  // 메타 동기화 공용 함수
  const applyMeta = useCallback((meta: Record<string, unknown>) => {
    if (typeof meta.pillarsLabel === "string" && meta.pillarsLabel) setPillarsLabel(meta.pillarsLabel);
    if (typeof meta.profileName === "string" && meta.profileName) setProfileName(meta.profileName);
    if (meta.viewMode === "parent_view" || meta.viewMode === "child_view") setViewMode(meta.viewMode);
    if (meta.lifeStage && typeof meta.lifeStage === "object") {
      setLifeStage(meta.lifeStage as LifeStageMeta);
    }
    if (typeof meta.parentName === "string") setParentName(meta.parentName);
  }, []);

  // 탭별 데이터 로드 함수
  const fetchModeReport = useCallback(
    async (mode: "nature" | "direction" | "timing" | "relation", forceRefresh = false) => {
      if (!chartId) return;
      const cacheKey = `${mode}:${chartId}:${viewMode}`;

      if (!forceRefresh) {
        const cached = readCache<{ report: unknown; meta?: Record<string, unknown> }>(cacheKey);
        if (cached?.report) {
          if (cached.meta) applyMeta(cached.meta);
          if (mode === "nature") setNatureReport(cached.report as NatureReport);
          if (mode === "direction") setDirectionReport(cached.report as DirectionReport);
          if (mode === "timing") {
            const rep = cached.report as TimingReport;
            setTimingReport(rep);
            const peakIdx = rep.periods?.reduce(
              (best, cur, idx, arr) => (cur.score > (arr[best]?.score ?? 0) ? idx : best),
              0,
            );
            if (typeof peakIdx === "number") setSelectedPeriodIdx(peakIdx);
          }
          if (mode === "relation") setRelationReport(cached.report as RelationReport);
          return;
        }
      } else {
        clearCache(cacheKey);
      }

      if (mode === "nature") {
        setNatureLoading(true);
        setNatureError("");
      } else if (mode === "direction") {
        setDirectionLoading(true);
        setDirectionError("");
      } else if (mode === "timing") {
        setTimingLoading(true);
        setTimingError("");
      } else {
        setRelationLoading(true);
        setRelationError("");
      }

      try {
        let latestMeta: Record<string, unknown> = {};
        const data = await fetchFortuneStream<Record<string, unknown>>(
          "/api/fortune/children",
          { mode, chartId, viewMode, forceRefresh },
          {
            onMeta: (m) => {
              latestMeta = { ...latestMeta, ...m };
              applyMeta(m);
            },
            onPartial: (partial) => {
              if (!partial?.coreSentence) return;
              if (mode === "nature") setNatureReport(partial as unknown as NatureReport);
              else if (mode === "direction") setDirectionReport(partial as unknown as DirectionReport);
              else if (mode === "timing") setTimingReport(partial as unknown as TimingReport);
              else setRelationReport(partial as unknown as RelationReport);
            },
          },
        );
        latestMeta = { ...latestMeta, ...data };
        applyMeta(latestMeta);
        const rep = data.report;
        writeCache(cacheKey, { report: rep, meta: latestMeta });

        if (mode === "nature") setNatureReport(rep as unknown as NatureReport);
        else if (mode === "direction") setDirectionReport(rep as unknown as DirectionReport);
        else if (mode === "timing") {
          const tRep = rep as unknown as TimingReport;
          setTimingReport(tRep);
          if (tRep.periods?.length) {
            const peakIdx = tRep.periods.reduce(
              (best, cur, idx, arr) => (cur.score > (arr[best]?.score ?? 0) ? idx : best),
              0,
            );
            setSelectedPeriodIdx(peakIdx);
          }
        } else {
          setRelationReport(rep as unknown as RelationReport);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "자녀운 풀이를 불러오지 못했습니다.";
        if (mode === "nature") setNatureError(msg);
        else if (mode === "direction") setDirectionError(msg);
        else if (mode === "timing") setTimingError(msg);
        else setRelationError(msg);
      } finally {
        if (mode === "nature") setNatureLoading(false);
        else if (mode === "direction") setDirectionLoading(false);
        else if (mode === "timing") setTimingLoading(false);
        else setRelationLoading(false);
      }
    },
    [chartId, viewMode, applyMeta],
  );

  // 활성 탭 진입 시 자동 로드
  useEffect(() => {
    if (!chartId || starting) return;
    if (activeTab === "children-nature" && !natureReport && !natureLoading && !natureError) {
      void fetchModeReport("nature");
    } else if (activeTab === "children-direction" && !directionReport && !directionLoading && !directionError) {
      void fetchModeReport("direction");
    } else if (activeTab === "children-timing" && !timingReport && !timingLoading && !timingError) {
      void fetchModeReport("timing");
    } else if (activeTab === "children-relation" && !relationReport && !relationLoading && !relationError) {
      void fetchModeReport("relation");
    }
  }, [
    chartId,
    starting,
    activeTab,
    natureReport,
    natureLoading,
    natureError,
    directionReport,
    directionLoading,
    directionError,
    timingReport,
    timingLoading,
    timingError,
    relationReport,
    relationLoading,
    relationError,
    fetchModeReport,
  ]);

  // 만세력 SajuBirthForm으로 자녀 사주 저장 → 입력창 닫기 → 상단 공통 사주 바 즉시 갱신 & 선택
  const handleSaveNewChild = async (entry: SajuBirthEntry) => {
    const [year, month, day] = entry.birth.date.split("-");
    const hourInput = entry.birth.unknownTime ? "" : entry.birth.time.replace(":", "");
    const hour = entry.birth.unknownTime ? 12 : Number(hourInput.slice(0, 2) || 12);
    const isSelf = entry.relation === "본인";

    const formPayload = {
      profileName: entry.name,
      year,
      month,
      day,
      gender: entry.gender,
      calType: entry.birth.calType,
      isLeap: entry.birth.isLeap,
      isLeapMonth: entry.birth.isLeap,
      yajasi: entry.birth.yajasi,
      hourInput,
      hour,
      unknownTime: entry.birth.unknownTime,
      birthTimeUnknown: entry.birth.unknownTime,
      relationship: isSelf ? "self" : "other",
      isSelf,
      profileKind: entry.relation === "자녀" ? "child" : isSelf ? "self" : "family",
      relationLabel: entry.relation,
    };

    const enriched = enrichDaeunSinsal(entry.rawSaju, entry.gender) as SajuChart;
    const stored = createStoredSajuChart(enriched, formPayload);
    const saved = await persistActiveSajuChart(stored, { makeActive: true });
    if (!saved.saved || !saved.chartId) {
      throw new Error("로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.");
    }

    // 입력 모달 닫고, 상단 공통 사주 선택 바와 현재 화면 즉시 전환
    setAddModalOpen(false);
    resetAllReports();
    setLifeStage(null);
    window.dispatchEvent(new Event(SAJU_LIST_UPDATED_EVENT));
    window.dispatchEvent(
      new CustomEvent(ACTIVE_SAJU_CHANGED_EVENT, { detail: { chartId: saved.chartId } }),
    );
    setChartId(saved.chartId);
    setReloadTick((v) => v + 1);
  };

  // 이 부분 질문하기 → 하단 채팅창 포커스
  const focusAskAbout = (sectionLabel: string) => {
    setPinnedSection(sectionLabel);
    window.requestAnimationFrame(() => {
      chatInputRef.current?.focus();
    });
  };

  // 하단 1:1 자녀 고민 질문 전송
  const sendFollowup = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || !chartId || followupSending) return;

    const pin = pinnedSection || undefined;
    setChatInput("");
    setChatError("");
    setPinnedSection(null);
    setFollowups((prev) => [...prev, { role: "user", text: clean, pinnedSection: pin }]);
    setFollowupSending(true);

    window.setTimeout(() => {
      bottomScrollRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 60);

    try {
      const res = await fetch("/api/fortune/children", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "followup",
          chartId,
          viewMode,
          question: clean,
          pinnedSection: pin || "",
          history: followups.slice(-4).map((m) => ({ role: m.role, text: m.text.slice(0, 220) })),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.report) {
        throw new Error(data?.error || "답변을 불러오지 못했습니다.");
      }
      setFollowups((prev) => [
        ...prev,
        {
          role: "ai",
          text: String(data.report.answer || ""),
          reason: String(data.report.reason || ""),
          followups: Array.isArray(data.report.followups) ? data.report.followups : [],
        },
      ]);
      window.setTimeout(() => {
        bottomScrollRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      }, 80);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "질문 답변 생성 중 오류가 발생했습니다.");
    } finally {
      setFollowupSending(false);
    }
  };

  const isBusyGenerating =
    (activeTab === "children-nature" && natureLoading && !natureReport) ||
    (activeTab === "children-direction" && directionLoading && !directionReport) ||
    (activeTab === "children-timing" && timingLoading && !timingReport) ||
    (activeTab === "children-relation" && relationLoading && !relationReport);

  const displayName = profileName || "선택된 사주";
  const selectedPeriod =
    timingReport?.periods?.[selectedPeriodIdx] || timingReport?.periods?.[0] || null;

  const currentSuggestedQuestions =
    lifeStage?.suggestedQuestions || [
      "앞으로 2~3년 안에 가장 좋은 변화가 들어오는 시기는 언제인가요?",
      "자녀와 부딪히지 않고 마음을 여는 가장 좋은 대화법은 무엇인가요?",
      "이 사주에서 가장 빛나는 강점을 어떻게 키워 주면 좋을까요?",
    ];

  return (
    <article className={styles.page}>
      {/* ===== 히어로 배너 ===== */}
      <div className={styles.heroWrap}>
        <header className={styles.hero}>
          <div className={styles.heroTopRow}>
            <div className={styles.heroBadgeGroup}>
              <span className={styles.heroBadge}>
                <Sparkles size={15} aria-hidden="true" />
                <span>정통 명리 자녀운</span>
              </span>
              <span className={styles.stageBadge}>
                {lifeStage?.badge || (viewMode === "parent_view" ? "부모 사주로 보는 자녀운" : "자녀 사주 맞춤")}
              </span>
            </div>
            {pillarsLabel && <span className={styles.pillarsBadge}>{pillarsLabel}</span>}
          </div>

          <h1 className={styles.heroTitle}>
            {viewMode === "parent_view" ? (
              <>
                {displayName}님의 <span className={styles.heroTitleAccent}>자녀운</span> · 인연과 발복의 흐름
              </>
            ) : (
              <>
                {displayName}의 <span className={styles.heroTitleAccent}>자녀운</span> · 기질과 성장 가이드
              </>
            )}
          </h1>

          <p className={styles.heroDesc}>
            {viewMode === "parent_view"
              ? "부모 사주의 자녀별·자녀궁·오행 조후를 바탕으로 자녀 인연, 타고난 성향, 득자·발복 시기와 따뜻한 소통법을 풀어드립니다."
              : "선택한 자녀의 만세력과 현재 연령대에 맞춰 타고난 기질, 지금 시기의 성장 방향, 앞으로의 타이밍, 부모와의 소통법을 한눈에 안내합니다."}
          </p>

          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.heroAddBtn}
              onClick={() => setAddModalOpen(true)}
            >
              <UserPlus size={16} aria-hidden="true" />
              <span>+ 자녀사주 추가</span>
            </button>
          </div>
        </header>
      </div>

      <div className={styles.container}>
        {/* ===== 4대 전 연령 공통 서브메뉴 탭 ===== */}
        <nav className={styles.subTabBar} aria-label="자녀운 세부 메뉴">
          {SUB_TABS.map((tab) => {
            const active = activeTab === tab.hash;
            return (
              <button
                key={tab.hash}
                type="button"
                onClick={() => selectTab(tab.hash)}
                className={`${styles.subTabBtn} ${active ? styles.subTabBtnActive : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* 초기 로딩 / 사주 없음 / 오류 상태 */}
        {starting && (
          <div className={styles.loadingCard} role="status">
            <span className={styles.loadingRing} aria-hidden="true" />
            <p className={styles.loadingTitle}>저장된 사주 정보를 확인하고 있습니다</p>
            <p className={styles.loadingDesc}>잠시만 기다려 주세요.</p>
          </div>
        )}

        {!starting && needsChart && (
          <div className={styles.statusCard}>
            <span>아직 등록된 사주가 없습니다. 본인 또는 자녀의 사주를 먼저 추가해 주세요.</span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className={styles.statusActionBtn}
                onClick={() => setAddModalOpen(true)}
              >
                + 자녀사주 추가하기
              </button>
              <Link href="/fortune/manseryeok" className={styles.subtleBtn} style={{ textDecoration: "none" }}>
                만세력에서 입력하기
              </Link>
            </div>
          </div>
        )}

        {!starting && loadError && (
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

        {/* ==================== 1번 탭: 자녀 인연 · 타고난 기질 ==================== */}
        {!starting && chartId && activeTab === "children-nature" && (
          <div className={styles.reportStack}>
            <div className={styles.topActionBar}>
              <span className={styles.topActionTitle}>
                자녀 인연 · 타고난 기질
              </span>
              <button
                type="button"
                className={styles.subtleBtn}
                disabled={natureLoading}
                onClick={() => void fetchModeReport("nature", true)}
              >
                {natureLoading ? "분석 중…" : "다시 풀이"}
              </button>
            </div>

            {natureLoading && !natureReport && (
              <div className={styles.loadingCard} role="status">
                <span className={styles.loadingRing} aria-hidden="true" />
                <p className={styles.loadingTitle}>원국과 자녀궁의 기운을 정밀하게 읽고 있어요</p>
                <p className={styles.loadingDesc}>
                  타고난 기질, 강점, 유의할 점과 명리 근거를 차례대로 정리해 드립니다.
                </p>
              </div>
            )}

            {natureError && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                <span>{natureError}</span>
                <button type="button" className={styles.statusActionBtn} onClick={() => void fetchModeReport("nature", true)}>
                  다시 불러오기
                </button>
              </div>
            )}

            {natureReport && (
              <>
                <section className={styles.coreSentenceCard}>
                  <div className={styles.coreTop}>
                    <span className={styles.coreBadge}>
                      {viewMode === "parent_view" ? "내 사주 속 자녀운 핵심 한 문장" : `${displayName}의 핵심 한 문장`}
                    </span>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => focusAskAbout("자녀 인연 · 핵심 기질")}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <p className={styles.coreText}>“{natureReport.coreSentence}”</p>
                </section>

                {natureReport.archetypeTitle && (
                  <section className={styles.archetypeCard}>
                    <span className={styles.coreBadge}>타고난 기질 유형</span>
                    <h2 className={styles.archetypeName}>{natureReport.archetypeTitle}</h2>
                    {natureReport.archetypeSub && (
                      <p className={styles.coreSub}>{natureReport.archetypeSub}</p>
                    )}
                    {Array.isArray(natureReport.traits) && natureReport.traits.length > 0 && (
                      <div className={styles.traitGrid}>
                        {natureReport.traits.map((t, i) => (
                          <div key={i} className={styles.traitItem}>
                            ✦ {t}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {Array.isArray(natureReport.narrative) && natureReport.narrative.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>{viewMode === "parent_view" ? "사주에 담긴 자녀 인연과 성향" : `${displayName}의 깊은 속마음과 기질`}</span>
                      </h2>
                      <button
                        type="button"
                        className={styles.askBtn}
                        onClick={() => focusAskAbout("타고난 기질 상세")}
                      >
                        이 부분 질문하기
                      </button>
                    </div>
                    <div className={styles.narrativeStack}>
                      {natureReport.narrative.map((para, idx) => (
                        <p key={idx} className={styles.bodyPara}>
                          {para}
                        </p>
                      ))}
                    </div>
                  </section>
                )}

                {(natureReport.strengthBox || natureReport.cautionBox) && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>살려 줄 강점 vs 유의할 지점</span>
                      </h2>
                      <button
                        type="button"
                        className={styles.askBtn}
                        onClick={() => focusAskAbout("강점과 유의할 점")}
                      >
                        이 부분 질문하기
                      </button>
                    </div>
                    <div className={styles.compareGrid}>
                      {natureReport.strengthBox && (
                        <div className={`${styles.compareCard} ${styles.compareCardGood}`}>
                          <span className={`${styles.compareTag} ${styles.compareTagGood}`}>
                            ✦ {natureReport.strengthBox.tag || "강점·인연의 빛"}
                          </span>
                          <h3 className={styles.compareTitle}>{natureReport.strengthBox.title}</h3>
                          <ul className={styles.compareList}>
                            {(natureReport.strengthBox.points || []).map((pt, i) => (
                              <li key={i}>{pt}</li>
                            ))}
                          </ul>
                          {natureReport.strengthBox.tip && (
                            <div className={styles.compareTip}>💡 {natureReport.strengthBox.tip}</div>
                          )}
                        </div>
                      )}
                      {natureReport.cautionBox && (
                        <div className={`${styles.compareCard} ${styles.compareCardWarn}`}>
                          <span className={`${styles.compareTag} ${styles.compareTagWarn}`}>
                            △ {natureReport.cautionBox.tag || "유의할 점"}
                          </span>
                          <h3 className={styles.compareTitle}>{natureReport.cautionBox.title}</h3>
                          <ul className={styles.compareList}>
                            {(natureReport.cautionBox.points || []).map((pt, i) => (
                              <li key={i}>{pt}</li>
                            ))}
                          </ul>
                          {natureReport.cautionBox.tip && (
                            <div className={styles.compareTip}>💡 {natureReport.cautionBox.tip}</div>
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {natureReport.myeongriReason?.summary && (
                  <details className={styles.reasonDetails}>
                    <summary>▸ 이렇게 풀이했어요 (정통 명리·한자 근거)</summary>
                    <p className={styles.reasonBody}>{natureReport.myeongriReason.summary}</p>
                    {Array.isArray(natureReport.myeongriReason.evidenceLabels) && (
                      <div className={styles.reasonTags}>
                        {natureReport.myeongriReason.evidenceLabels.map((tag, i) => (
                          <span key={i} className={styles.reasonTag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </details>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== 2번 탭: 성장 · 삶의 방향 (나이대 자동 맞춤) ==================== */}
        {!starting && chartId && activeTab === "children-direction" && (
          <div className={styles.reportStack}>
            <div className={styles.topActionBar}>
              <span className={styles.topActionTitle}>
                성장 · 삶의 방향 {lifeStage?.label ? `(${lifeStage.label})` : ""}
              </span>
              <button
                type="button"
                className={styles.subtleBtn}
                disabled={directionLoading}
                onClick={() => void fetchModeReport("direction", true)}
              >
                {directionLoading ? "분석 중…" : "다시 풀이"}
              </button>
            </div>

            {directionLoading && !directionReport && (
              <div className={styles.loadingCard} role="status">
                <span className={styles.loadingRing} aria-hidden="true" />
                <p className={styles.loadingTitle}>지금 시기에 맞는 성장·삶의 방향을 분석하고 있어요</p>
                <p className={styles.loadingDesc}>연령대에 꼭 맞는 핵심 역량과 부모 고민 해법을 정리 중입니다.</p>
              </div>
            )}

            {directionError && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                <span>{directionError}</span>
                <button type="button" className={styles.statusActionBtn} onClick={() => void fetchModeReport("direction", true)}>
                  다시 불러오기
                </button>
              </div>
            )}

            {directionReport && (
              <>
                <section className={styles.coreSentenceCard}>
                  <div className={styles.coreTop}>
                    <span className={styles.coreBadge}>{lifeStage?.badge || "맞춤 방향 요약"}</span>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => focusAskAbout("성장 · 삶의 방향")}
                    >
                      이 부분 질문하기
                    </button>
                  </div>
                  <p className={styles.coreText}>“{directionReport.coreSentence}”</p>
                  {directionReport.stageSummary && (
                    <p className={styles.coreSub}>{directionReport.stageSummary}</p>
                  )}
                </section>

                {Array.isArray(directionReport.spectrums) && directionReport.spectrums.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>{directionReport.spectrumTitle || "핵심 역량 스펙트럼"}</span>
                      </h2>
                    </div>
                    <div className={styles.spectrumList}>
                      {directionReport.spectrums.map((sp, i) => {
                        const pct = Math.max(20, Math.min(100, Number(sp.percent) || 70));
                        return (
                          <div key={i} className={styles.spectrumItem}>
                            <div className={styles.spectrumTop}>
                              <span className={styles.spectrumLabel}>{sp.label}</span>
                              <span className={styles.spectrumBadge}>
                                {pct}% · {sp.level}
                              </span>
                            </div>
                            <div className={styles.spectrumTrack}>
                              <div className={styles.spectrumFill} style={{ width: `${pct}%` }} />
                            </div>
                            <p className={styles.spectrumDesc}>{sp.desc}</p>
                          </div>
                        );
                      })}
                    </div>

                    {Array.isArray(directionReport.environments) && directionReport.environments.length > 0 && (
                      <div style={{ marginTop: "18px" }}>
                        <div style={{ fontSize: "15.5px", fontWeight: 800, color: "#3d5a53", marginBottom: "10px" }}>
                          {directionReport.environmentTitle || "잘 맞는 환경 · 활동 키워드"}
                        </div>
                        <div className={styles.chipRow}>
                          {directionReport.environments.map((env, i) => (
                            <span key={i} className={styles.envChip}>
                              #{env}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {Array.isArray(directionReport.narrative) && directionReport.narrative.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>지금 시기의 방향성 풀이</span>
                      </h2>
                    </div>
                    <div className={styles.narrativeStack}>
                      {directionReport.narrative.map((para, i) => (
                        <p key={i} className={styles.bodyPara}>
                          {para}
                        </p>
                      ))}
                    </div>
                  </section>
                )}

                {Array.isArray(directionReport.parentSolutions) && directionReport.parentSolutions.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>부모가 가장 궁금한 3가지 해법</span>
                      </h2>
                      <button
                        type="button"
                        className={styles.askBtn}
                        onClick={() => focusAskAbout("부모 핵심 고민 해법")}
                      >
                        추가 질문하기
                      </button>
                    </div>
                    <div className={styles.qaStack}>
                      {directionReport.parentSolutions.map((qa, i) => (
                        <div key={i} className={styles.qaCard}>
                          <h3 className={styles.qaQuestion}>{qa.question}</h3>
                          <p className={styles.qaAnswer}>{qa.answer}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {directionReport.myeongriReason?.summary && (
                  <details className={styles.reasonDetails}>
                    <summary>▸ 이렇게 풀이했어요 (정통 명리·한자 근거)</summary>
                    <p className={styles.reasonBody}>{directionReport.myeongriReason.summary}</p>
                    {Array.isArray(directionReport.myeongriReason.evidenceLabels) && (
                      <div className={styles.reasonTags}>
                        {directionReport.myeongriReason.evidenceLabels.map((tag, i) => (
                          <span key={i} className={styles.reasonTag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </details>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== 3번 탭: 앞으로의 운 · 타이밍 ==================== */}
        {!starting && chartId && activeTab === "children-timing" && (
          <div className={styles.reportStack}>
            <div className={styles.topActionBar}>
              <span className={styles.topActionTitle}>앞으로의 운 · 타이밍</span>
              <button
                type="button"
                className={styles.subtleBtn}
                disabled={timingLoading}
                onClick={() => void fetchModeReport("timing", true)}
              >
                {timingLoading ? "분석 중…" : "다시 풀이"}
              </button>
            </div>

            {timingLoading && !timingReport && (
              <div className={styles.loadingCard} role="status">
                <span className={styles.loadingRing} aria-hidden="true" />
                <p className={styles.loadingTitle}>평생 대운과 2026~2030년 타이밍을 계산하고 있어요</p>
                <p className={styles.loadingDesc}>보완 기운과 자녀별이 살아나는 핵심 시기를 정리 중입니다.</p>
              </div>
            )}

            {timingError && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                <span>{timingError}</span>
                <button type="button" className={styles.statusActionBtn} onClick={() => void fetchModeReport("timing", true)}>
                  다시 불러오기
                </button>
              </div>
            )}

            {timingReport && (
              <>
                <section className={styles.coreSentenceCard}>
                  <div className={styles.coreTop}>
                    <span className={styles.coreBadge}>대운 · 세운 핵심 타이밍</span>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => focusAskAbout("앞으로의 운 · 타이밍")}
                    >
                      이 시기 질문하기
                    </button>
                  </div>
                  <p className={styles.coreText}>“{timingReport.coreSentence}”</p>
                  {timingReport.timingSummary && (
                    <p className={styles.coreSub}>{timingReport.timingSummary}</p>
                  )}
                </section>

                {Array.isArray(timingReport.periods) && timingReport.periods.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>주요 시기별 대운 흐름</span>
                      </h2>
                    </div>

                    <div className={styles.periodChart}>
                      {timingReport.periods.map((p, idx) => {
                        const score = Math.max(25, Math.min(100, Number(p.score) || 70));
                        const isSelected = idx === selectedPeriodIdx;
                        const isPeak = score >= 88;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedPeriodIdx(idx)}
                            className={`${styles.periodCol} ${isSelected ? styles.periodColSelected : ""}`}
                          >
                            <span className={styles.periodScore}>{score}점</span>
                            <div className={styles.periodTrack}>
                              <div
                                className={`${styles.periodFill} ${isPeak ? styles.periodFillPeak : ""}`}
                                style={{ height: `${score}%` }}
                              />
                            </div>
                            <span className={styles.periodLabel}>{p.periodLabel}</span>
                            <span className={styles.periodTag}>{p.tag}</span>
                          </button>
                        );
                      })}
                    </div>

                    {selectedPeriod && (
                      <div className={styles.periodDetailBox} aria-live="polite">
                        <h3 className={styles.periodDetailTitle}>
                          {selectedPeriod.periodLabel}
                          {selectedPeriod.subLabel ? ` (${selectedPeriod.subLabel})` : ""} — {selectedPeriod.title}
                        </h3>
                        <p className={styles.periodDetailText}>{selectedPeriod.detail}</p>
                        {selectedPeriod.actionTip && (
                          <p className={styles.periodActionNote}>💡 {selectedPeriod.actionTip}</p>
                        )}
                      </div>
                    )}
                  </section>
                )}

                {Array.isArray(timingReport.yearlyHighlights) && timingReport.yearlyHighlights.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>2026~2030년 연도별 흐름</span>
                      </h2>
                    </div>
                    {timingReport.favorableFlowNote && (
                      <p className={styles.coreSub} style={{ marginBottom: "14px" }}>
                        {timingReport.favorableFlowNote}
                      </p>
                    )}
                    <div className={styles.yearGrid}>
                      {timingReport.yearlyHighlights.map((y) => {
                        const sigClass =
                          y.signal === "기회"
                            ? styles.signalGood
                            : y.signal === "주의"
                              ? styles.signalWarn
                              : styles.signalSteady;
                        return (
                          <div key={y.year} className={styles.yearCard}>
                            <div className={styles.yearTop}>
                              <span className={styles.yearNum}>{y.year}년</span>
                              <span className={`${styles.yearSignal} ${sigClass}`}>{y.signal}</span>
                            </div>
                            <div className={styles.yearKeyword}>{y.keyword}</div>
                            <p className={styles.yearSummary}>{y.summary}</p>
                            {y.focusTip && (
                              <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#0d4f41", marginTop: "auto" }}>
                                → {y.focusTip}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {timingReport.myeongriReason?.summary && (
                  <details className={styles.reasonDetails}>
                    <summary>▸ 이렇게 풀이했어요 (정통 명리·한자 근거)</summary>
                    <p className={styles.reasonBody}>{timingReport.myeongriReason.summary}</p>
                    {Array.isArray(timingReport.myeongriReason.evidenceLabels) && (
                      <div className={styles.reasonTags}>
                        {timingReport.myeongriReason.evidenceLabels.map((tag, i) => (
                          <span key={i} className={styles.reasonTag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </details>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== 4번 탭: 부모 관계 · 소통 상담 ==================== */}
        {!starting && chartId && activeTab === "children-relation" && (
          <div className={styles.reportStack}>
            <div className={styles.topActionBar}>
              <span className={styles.topActionTitle}>
                부모 관계 · 소통 상담 {parentName ? `(${parentName} × ${displayName})` : ""}
              </span>
              <button
                type="button"
                className={styles.subtleBtn}
                disabled={relationLoading}
                onClick={() => void fetchModeReport("relation", true)}
              >
                {relationLoading ? "분석 중…" : "다시 풀이"}
              </button>
            </div>

            {relationLoading && !relationReport && (
              <div className={styles.loadingCard} role="status">
                <span className={styles.loadingRing} aria-hidden="true" />
                <p className={styles.loadingTitle}>부모와 자녀의 기운 조화와 소통법을 정리하고 있어요</p>
                <p className={styles.loadingDesc}>실제 대화 예시와 실천 체크리스트를 함께 준비 중입니다.</p>
              </div>
            )}

            {relationError && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                <span>{relationError}</span>
                <button type="button" className={styles.statusActionBtn} onClick={() => void fetchModeReport("relation", true)}>
                  다시 불러오기
                </button>
              </div>
            )}

            {relationReport && (
              <>
                <section className={styles.coreSentenceCard}>
                  <div className={styles.coreTop}>
                    <span className={styles.coreBadge}>{relationReport.relationType || "부모·자녀 관계 결"}</span>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => focusAskAbout("부모 관계 · 소통")}
                    >
                      고민 질문하기
                    </button>
                  </div>
                  <p className={styles.coreText}>“{relationReport.coreSentence}”</p>
                  {relationReport.relationSummary && (
                    <p className={styles.coreSub}>{relationReport.relationSummary}</p>
                  )}
                </section>

                {relationReport.harmonyNote && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>서로의 기운이 만나는 방식</span>
                      </h2>
                    </div>
                    <p className={styles.bodyPara}>{relationReport.harmonyNote}</p>
                  </section>
                )}

                {(relationReport.doList?.length || relationReport.avoidList?.length) && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>마음을 여는 행동 vs 역효과 행동</span>
                      </h2>
                    </div>
                    <div className={styles.compareGrid}>
                      <div className={`${styles.compareCard} ${styles.compareCardGood}`}>
                        <span className={`${styles.compareTag} ${styles.compareTagGood}`}>✦ 도움이 되는 태도</span>
                        <ul className={styles.compareList}>
                          {(relationReport.doList || []).map((item, i) => (
                            <li key={i}>
                              <strong>{item.title}:</strong> {item.detail}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className={`${styles.compareCard} ${styles.compareCardWarn}`}>
                        <span className={`${styles.compareTag} ${styles.compareTagWarn}`}>△ 피하면 좋은 태도</span>
                        <ul className={styles.compareList}>
                          {(relationReport.avoidList || []).map((item, i) => (
                            <li key={i}>
                              <strong>{item.title}:</strong> {item.detail}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </section>
                )}

                {Array.isArray(relationReport.sampleDialogues) && relationReport.sampleDialogues.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>바로 써먹는 부모·자녀 대화 처방</span>
                      </h2>
                    </div>
                    <div className={styles.dialogueGrid}>
                      {relationReport.sampleDialogues.map((d, i) => (
                        <div key={i} className={styles.dialogueCard}>
                          <div className={styles.dialogueSit}>상황: {d.situation}</div>
                          <div className={styles.dialogueBad}>✕ 피할 말: “{d.avoidSay}”</div>
                          <div className={styles.dialogueGood}>✓ 통하는 말: “{d.goodSay}”</div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {Array.isArray(relationReport.checklist) && relationReport.checklist.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>이번 주 부모 실천 체크리스트</span>
                      </h2>
                    </div>
                    <div className={styles.checklist}>
                      {relationReport.checklist.map((item, idx) => {
                        const checked = Boolean(checkedItems[idx]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={styles.checkItem}
                            onClick={() =>
                              setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                          >
                            <span className={`${styles.checkBox} ${checked ? styles.checkBoxChecked : ""}`}>
                              {checked ? "✓" : ""}
                            </span>
                            <div>
                              <div className={`${styles.checkTitle} ${checked ? styles.checkTitleDone : ""}`}>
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

                {relationReport.myeongriReason?.summary && (
                  <details className={styles.reasonDetails}>
                    <summary>▸ 이렇게 풀이했어요 (정통 명리·한자 근거)</summary>
                    <p className={styles.reasonBody}>{relationReport.myeongriReason.summary}</p>
                    {Array.isArray(relationReport.myeongriReason.evidenceLabels) && (
                      <div className={styles.reasonTags}>
                        {relationReport.myeongriReason.evidenceLabels.map((tag, i) => (
                          <span key={i} className={styles.reasonTag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </details>
                )}
              </>
            )}
          </div>
        )}

        {/* ===== 추천 질문 & 1:1 자녀 고민 대화 누적 영역 ===== */}
        {!starting && chartId && (
          <section className={styles.followupSection}>
            <div className={styles.cardHeader} style={{ marginBottom: 0 }}>
              <h2 className={styles.cardTitle}>
                <span className={styles.cardAccent} aria-hidden="true" />
                <span>자녀 고민 1:1 이어 묻기</span>
              </h2>
            </div>

            {followups.length === 0 && (
              <div>
                <p className={styles.coreSub} style={{ marginBottom: "10px" }}>
                  아래 추천 질문을 누르거나 화면 아래 질문창에 부모님의 고민을 편하게 적어 보세요.
                </p>
                <div className={styles.inlineFollowupChips}>
                  {currentSuggestedQuestions.map((q, i) => (
                    <button
                      key={i}
                      type="button"
                      className={styles.inlineFollowupChip}
                      disabled={followupSending}
                      onClick={() => void sendFollowup(q)}
                    >
                      ↳ {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {followups.length > 0 && (
              <div className={styles.followupList}>
                {followups.map((msg, idx) =>
                  msg.role === "user" ? (
                    <div key={idx} className={styles.userBubble}>
                      {msg.pinnedSection && (
                        <div style={{ fontSize: "13px", opacity: 0.8, marginBottom: "4px" }}>
                          [{msg.pinnedSection}]
                        </div>
                      )}
                      {msg.text}
                    </div>
                  ) : (
                    <div key={idx} className={styles.aiAnswerBubble}>
                      {msg.text}
                      {msg.reason && (
                        <details style={{ marginTop: "12px", paddingTop: "10px", borderTop: "1px dashed #d8e7e1", fontSize: "14.5px", color: "#3f5c55" }}>
                          <summary style={{ cursor: "pointer", fontWeight: 700, color: "#0d5445" }}>
                            이렇게 풀이했어요 (명리 근거)
                          </summary>
                          <p style={{ margin: "6px 0 0", lineHeight: 1.65 }}>{msg.reason}</p>
                        </details>
                      )}
                      {Array.isArray(msg.followups) && msg.followups.length > 0 && (
                        <div className={styles.inlineFollowupChips}>
                          {msg.followups.map((fup, fi) => (
                            <button
                              key={fi}
                              type="button"
                              className={styles.inlineFollowupChip}
                              disabled={followupSending}
                              onClick={() => void sendFollowup(fup)}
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
                    사주 원국과 대운 흐름을 대조해 답변을 정리하고 있어요…
                  </div>
                )}
                <div ref={bottomScrollRef} />
              </div>
            )}
          </section>
        )}
      </div>

      {/* ===== 만세력 사주 입력 모달 (+ 자녀사주 추가) ===== */}
      {addModalOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="children-add-saju-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !addBusy) setAddModalOpen(false);
          }}
        >
          <div className={styles.modalPanel}>
            <div className={styles.modalHeader}>
              <div>
                <h2 id="children-add-saju-title" className={styles.modalTitle}>
                  자녀 사주 추가
                </h2>
                <p className={styles.modalSub}>
                  만세력 입력과 동일한 방식으로 한 번 등록하면 상단 사주 선택 바에 바로 추가되고, 입력창은 자동으로 닫힙니다.
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                disabled={addBusy}
                onClick={() => setAddModalOpen(false)}
                aria-label="닫기"
              >
                ×
              </button>
            </div>
            <SajuBirthForm
              defaultRelation="자녀"
              busy={addBusy}
              setBusy={setAddBusy}
              onSave={handleSaveNewChild}
              onCancel={() => {
                if (!addBusy) setAddModalOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* ===== 공통 하단 초미니멀 질문창 ===== */}
      {chartId && !isBusyGenerating && (
        <FortuneMinimalChatBar
          value={chatInput}
          onChange={setChatInput}
          onSubmit={(text) => void sendFollowup(text)}
          sending={followupSending}
          minLength={2}
          accent="emerald"
          placeholder={`${displayName}의 자녀운이나 고민을 편하게 물어보세요`}
          pinnedLabel={pinnedSection ?? undefined}
          onClearPin={pinnedSection ? () => setPinnedSection(null) : undefined}
          error={chatError}
          inputRef={chatInputRef}
          ariaLabel="자녀운 고민 질문 입력"
        />
      )}
    </article>
  );
}
