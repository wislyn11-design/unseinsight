"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Database, MessageCircle, RefreshCw, Trash2, UserPlus, Users } from "lucide-react";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  SAJU_LIST_UPDATED_EVENT,
  createStoredSajuChart,
  loadActiveSajuChart,
  loadChildSajuCharts,
  loadSajuChartById,
  loadSajuChartList,
  persistActiveSajuChart,
  type SajuChart,
  type SavedSajuSummary,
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
  | "children-compat"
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

type FamilyCompatReport = {
  selectionSummary: string;
  overallScore: number;
  overallGrade: string;
  coreSentence: string;
  overallNarrative: string[];
  pairCards: {
    pairLabel: string;
    score: number;
    badge: string;
    roleTitle: string;
    story?: string;
    childVoice?: string;
    goodSummary?: string;
    hardTruthSummary?: string;
    oneLineTip: string;
  }[];
  storyChapters?: {
    tag: string;
    title: string;
    body: string[];
    keyAdvice: string;
  }[];
  roleSplit: { personLabel: string; recommendedRole: string; avoidRole: string }[];
  multiChildInsight: {
    enabled: boolean;
    biasWarning: string;
    siblingChemistry: string;
    childCompareTable: {
      childName: string;
      praiseStyle: string;
      avoidStyle: string;
      keyNeed: string;
    }[];
  };
  familyBalance: {
    summary: string;
    dominantElementNote: string;
    lackingElementNote: string;
    homeAtmosphereTip: string;
  };
  familyTimingNotes?: {
    yearLabel: string;
    headline: string;
    detail: string;
    actionTip: string;
  }[];
  myeongriReason: MyeongriReason;
};

type SavedCompatHistoryItem = {
  id: string;
  periodKey: string;
  selectedChartIds: string[];
  selectionSummary: string;
  overallScore: number;
  overallGrade: string;
  createdAt: string;
  report: FamilyCompatReport;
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

type FamilyMemberOption = {
  chartId: string;
  birthProfileId: string;
  profileName: string;
  roleLabel: string;
  displayLabel: string;
  isParent: boolean;
  isChild: boolean;
  gender: "male" | "female";
  birthDate: string;
  sortOrder: number;
};

type DeletableChildItem = {
  birthProfileId: string;
  chartId?: string;
  profileName: string;
  birthDate: string;
  calendarLabel: string;
  isCurrent: boolean;
};

type FollowupMsg = {
  role: "user" | "ai";
  text: string;
  pinnedSection?: string;
  reason?: string;
  followups?: string[];
};

const SUB_TABS: {
  hash: ChildrenTabHash;
  mode: "nature" | "direction" | "timing" | "family_compat" | "relation";
  label: string;
}[] = [
  { hash: "children-nature", mode: "nature", label: "자녀 인연 · 타고난 기질" },
  { hash: "children-direction", mode: "direction", label: "성장 · 삶의 방향" },
  { hash: "children-timing", mode: "timing", label: "앞으로의 운 · 타이밍" },
  { hash: "children-compat", mode: "family_compat", label: "부모·자식 궁합" },
  { hash: "children-relation", mode: "relation", label: "자녀운 상담" },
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

function buildFamilyMemberOptions(items: SavedSajuSummary[]): FamilyMemberOption[] {
  const validItems = items.filter((item) => Boolean(item.chartId));
  const primaryItem = validItems.find(
    (it) => it.isPrimary || it.isSelf || String(it.relationLabel || "").trim() === "본인",
  );
  const primaryBirthYear = Number(String(primaryItem?.birthDate || "").slice(0, 4)) || null;

  const mapped = validItems.map((item) => {
    const rel = String(item.relationLabel || "").trim();
    const isSelf = Boolean(item.isPrimary || item.isSelf || rel === "본인");
    const birthYear = Number(String(item.birthDate || "").slice(0, 4)) || null;
    const isExplicitSpouse = ["배우자", "연인", "남편", "아내", "아빠", "엄마", "부", "모"].includes(rel);
    const isExplicitChild = item.profileKind === "child" || ["자녀", "아들", "딸"].includes(rel);

    let isParent = isSelf || isExplicitSpouse;
    let isChild = !isParent && isExplicitChild;
    if (!isParent && !isChild && primaryBirthYear && birthYear) {
      if (birthYear - primaryBirthYear >= 15) isChild = true;
      else if (Math.abs(birthYear - primaryBirthYear) <= 15) isParent = true;
    }

    const isMale = item.gender === "male";
    let roleLabel = rel || "가족";
    let sortOrder = 30;

    if (isParent) {
      roleLabel = isMale ? "아빠" : "엄마";
      sortOrder = isMale ? 1 : 2;
    } else if (isChild) {
      roleLabel = "자녀";
      sortOrder = 10;
    }

    const cleanName = String(item.profileName || "").trim();
    const showName =
      cleanName && cleanName !== "내 사주" && cleanName !== "다른 사람" ? cleanName : roleLabel;

    const displayLabel = isParent
      ? showName !== roleLabel
        ? `${roleLabel}(${showName})`
        : roleLabel
      : showName;

    return {
      chartId: item.chartId,
      birthProfileId: item.birthProfileId,
      profileName: showName,
      roleLabel: isSelf ? `${roleLabel}·본인` : roleLabel,
      displayLabel,
      isParent,
      isChild,
      gender: item.gender,
      birthDate: item.birthDate || "",
      sortOrder,
    };
  });

  // 아빠 -> 엄마 -> 자녀(생년월일 오래된 순: 첫째, 둘째...) -> 기타 가족
  return mapped.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return (a.birthDate || "9999").localeCompare(b.birthDate || "9999");
  });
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

  // + 자녀/가족 사주 추가 모달 (만세력 SajuBirthForm 재사용)
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalRelation, setAddModalRelation] = useState<"자녀" | "배우자">("자녀");
  const [addModalFromCompat, setAddModalFromCompat] = useState(false);
  const [addBusy, setAddBusy] = useState(false);

  // 자녀사주 삭제 모달 상태
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletableChildren, setDeletableChildren] = useState<DeletableChildItem[]>([]);
  const [deleteListLoading, setDeleteListLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deletingProfileId, setDeletingProfileId] = useState("");

  // 5개 서브탭
  const [activeTab, setActiveTab] = useState<ChildrenTabHash>("children-nature");

  // 1·2·3·5번 탭 리포트 상태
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

  // 4번 탭: 부모·자식 자유 선택 궁합 상태
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberOption[]>([]);
  const [familyListLoading, setFamilyListLoading] = useState(false);
  const [selectedCompatIds, setSelectedCompatIds] = useState<string[]>([]);
  const [compatReport, setCompatReport] = useState<FamilyCompatReport | null>(null);
  const [compatLoading, setCompatLoading] = useState(false);
  const [compatError, setCompatError] = useState("");
  const [lastCompatKey, setLastCompatKey] = useState("");
  const [savedCompatHistory, setSavedCompatHistory] = useState<SavedCompatHistoryItem[]>([]);
  const [compatHistoryLoaded, setCompatHistoryLoaded] = useState(false);
  const [compatFromDb, setCompatFromDb] = useState(false);

  // 하단 초미니멀 채팅창 & 이어 묻기
  const [chatInput, setChatInput] = useState("");
  const [pinnedSection, setPinnedSection] = useState<string | null>(null);
  const [pinnedExtraContext, setPinnedExtraContext] = useState("");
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

  const openAddFamilyModal = (relation: "자녀" | "배우자" = "자녀", fromCompat = false) => {
    setAddModalRelation(relation);
    setAddModalFromCompat(fromCompat);
    setAddModalOpen(true);
  };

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
    setPinnedExtraContext("");
    setChatError("");
  }, []);

  // 전체 가족 사주 목록 로드 (4번 탭 부모·자식 궁합 선택용)
  const refreshFamilyMembers = useCallback(
    async (signal?: AbortSignal) => {
      setFamilyListLoading(true);
      try {
        const { items } = await loadSajuChartList(signal);
        if (signal?.aborted) return;
        const options = buildFamilyMemberOptions(items);
        setFamilyMembers(options);
        setSelectedCompatIds((prev) => {
          const validPrev = prev.filter((id) => options.some((m) => m.chartId === id));
          if (validPrev.length >= 2) return validPrev;
          if (options.length >= 2) {
            const firstParent = options.find((m) => m.isParent);
            const firstChild = options.find((m) => m.isChild);
            if (firstParent && firstChild) return [firstParent.chartId, firstChild.chartId];
            return options.slice(0, 2).map((m) => m.chartId);
          }
          return options.map((m) => m.chartId);
        });
      } catch {
        // 무시
      } finally {
        if (!signal?.aborted) setFamilyListLoading(false);
      }
    },
    [],
  );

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
        void refreshFamilyMembers(controller.signal);
      } catch (err) {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : "저장된 만세력을 불러오지 못했습니다.");
      } finally {
        if (!controller.signal.aborted) setStarting(false);
      }
    }
    void loadChart();
    return () => controller.abort();
  }, [reloadTick, refreshFamilyMembers]);

  // 상단 공통 사주 전환 & 추가/삭제 모달 이벤트 수신
  useEffect(() => {
    const onSajuChanged = (event: Event) => {
      const nextChartId = (event as CustomEvent<{ chartId?: string }>).detail?.chartId;
      if (nextChartId && nextChartId !== chartId) {
        resetAllReports();
        setLifeStage(null);
        setReloadTick((v) => v + 1);
      }
    };
    const onListUpdated = () => {
      void refreshFamilyMembers();
    };
    const onOpenAddModal = () => {
      openAddFamilyModal("자녀", false);
    };
    const onOpenDeleteModal = () => {
      setDeleteModalOpen(true);
    };
    window.addEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
    window.addEventListener(SAJU_LIST_UPDATED_EVENT, onListUpdated);
    window.addEventListener("children:open-add-modal", onOpenAddModal);
    window.addEventListener("children:open-delete-modal", onOpenDeleteModal);
    return () => {
      window.removeEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
      window.removeEventListener(SAJU_LIST_UPDATED_EVENT, onListUpdated);
      window.removeEventListener("children:open-add-modal", onOpenAddModal);
      window.removeEventListener("children:open-delete-modal", onOpenDeleteModal);
    };
  }, [chartId, resetAllReports, refreshFamilyMembers]);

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

  // 1·2·3·5번 탭 데이터 로드 함수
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

  // 4번 탭: DB에 저장된 가족 궁합 기록 불러오기
  const fetchCompatHistory = useCallback(async (autoOpenLatest = false) => {
    try {
      const res = await fetch("/api/fortune/children", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "family_compat_history" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !Array.isArray(data.items)) return;
      const list = data.items as SavedCompatHistoryItem[];
      setSavedCompatHistory(list);
      setCompatHistoryLoaded(true);

      if (autoOpenLatest && list.length > 0) {
        const latest = list[0];
        const sortedKey = [...(latest.selectedChartIds || [])].sort().join("_");
        setCompatReport((cur) => cur ?? latest.report);
        setLastCompatKey((cur) => cur || sortedKey);
        setCompatFromDb(true);
        if (latest.selectedChartIds?.length >= 2) {
          setSelectedCompatIds(latest.selectedChartIds);
        }
      }
    } catch {
      // 기록 조회 실패 시에도 신규 풀이 정상 진행
    }
  }, []);

  // 4번 탭: 부모·자식 궁합 실행 함수 (DB 30일 자동 저장 + 즉시 불러오기)
  const runFamilyCompatibility = useCallback(
    async (idsToRun: string[], forceRefresh = false) => {
      const cleanIds = Array.from(new Set(idsToRun.filter(Boolean)));
      if (cleanIds.length < 2) {
        setCompatError("궁합을 확인할 가족을 2명 이상 선택해 주세요.");
        return;
      }

      const sortedKey = [...cleanIds].sort().join("_");
      const cacheKey = `family_compat_v4:${sortedKey}`;

      if (!forceRefresh) {
        const fromDbList = savedCompatHistory.find(
          (item) => [...(item.selectedChartIds || [])].sort().join("_") === sortedKey,
        );
        if (fromDbList?.report) {
          setCompatReport(fromDbList.report);
          setLastCompatKey(sortedKey);
          setCompatFromDb(true);
          setCompatError("");
          return;
        }
        const cached = readCache<FamilyCompatReport>(cacheKey);
        if (cached) {
          setCompatReport(cached);
          setLastCompatKey(sortedKey);
          setCompatFromDb(true);
          setCompatError("");
          return;
        }
      } else {
        clearCache(cacheKey);
      }

      const memberRoles: Record<
        string,
        { roleLabel: string; displayLabel: string; isParent: boolean; isChild: boolean }
      > = {};
      for (const id of cleanIds) {
        const found = familyMembers.find((m) => m.chartId === id);
        if (found) {
          memberRoles[id] = {
            roleLabel: found.roleLabel.replace("·본인", ""),
            displayLabel: found.displayLabel,
            isParent: found.isParent,
            isChild: found.isChild,
          };
        }
      }

      setCompatLoading(true);
      setCompatError("");
      setCompatReport(null);
      setCompatFromDb(false);

      try {
        const data = await fetchFortuneStream<Record<string, unknown>>(
          "/api/fortune/children",
          {
            mode: "family_compat",
            selectedChartIds: cleanIds,
            memberRoles,
            forceRefresh,
          },
          {
            onPartial: (partial) => {
              if (!partial?.coreSentence) return;
              setCompatReport(partial as unknown as FamilyCompatReport);
            },
          },
        );
        const rep = data.report as unknown as FamilyCompatReport;
        writeCache(cacheKey, rep);
        setCompatReport(rep);
        setLastCompatKey(sortedKey);
        setCompatFromDb(true);
        void fetchCompatHistory(false);
      } catch (err) {
        setCompatError(
          err instanceof Error ? err.message : "부모·자식 궁합 풀이를 불러오지 못했습니다.",
        );
      } finally {
        setCompatLoading(false);
      }
    },
    [familyMembers, savedCompatHistory, fetchCompatHistory],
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
    } else if (activeTab === "children-compat" && !compatHistoryLoaded) {
      void fetchCompatHistory(!compatReport);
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
    compatHistoryLoaded,
    compatReport,
    fetchCompatHistory,
    fetchModeReport,
  ]);

  // 삭제 모달 열릴 때 등록된 자녀(타인) 사주 목록 불러오기
  const fetchDeletableChildren = useCallback(
    async (signal?: AbortSignal) => {
      setDeleteListLoading(true);
      setDeleteError("");
      try {
        const [childRes, profilesRes] = await Promise.allSettled([
          loadChildSajuCharts(signal),
          fetch("/api/saju-charts?view=profiles", { cache: "no-store", signal }).then((r) =>
            r.json().catch(() => null),
          ),
        ]);
        if (signal?.aborted) return;

        const map = new Map<string, DeletableChildItem>();
        if (childRes.status === "fulfilled" && Array.isArray(childRes.value?.entries)) {
          for (const entry of childRes.value.entries) {
            const bpId = String(entry.birthProfileId || "").trim();
            if (!bpId) continue;
            const cal = ["lunar", "음력"].includes(String(entry.birthProfile?.calendarType || ""))
              ? `음력${entry.birthProfile?.isLeapMonth ? " 윤달" : ""}`
              : "양력";
            map.set(bpId, {
              birthProfileId: bpId,
              chartId: entry.chartId,
              profileName: entry.birthProfile?.profileName || "자녀",
              birthDate: entry.birthProfile?.birthDate || "",
              calendarLabel: cal,
              isCurrent: Boolean(entry.chartId && entry.chartId === chartId),
            });
          }
        }

        if (
          profilesRes.status === "fulfilled" &&
          profilesRes.value?.success &&
          Array.isArray(profilesRes.value.profiles)
        ) {
          for (const p of profilesRes.value.profiles as Array<{
            id?: string;
            profileName?: string;
            birthDate?: string;
            isPrimary?: boolean;
          }>) {
            const bpId = String(p?.id || "").trim();
            if (!bpId || p?.isPrimary || map.has(bpId)) continue;
            map.set(bpId, {
              birthProfileId: bpId,
              profileName: p.profileName || "가족·자녀",
              birthDate: p.birthDate || "",
              calendarLabel: "등록 사주",
              isCurrent: false,
            });
          }
        }

        setDeletableChildren(Array.from(map.values()));
      } catch (err) {
        if (!signal?.aborted) {
          setDeleteError(err instanceof Error ? err.message : "자녀 목록을 불러오지 못했습니다.");
        }
      } finally {
        if (!signal?.aborted) setDeleteListLoading(false);
      }
    },
    [chartId],
  );

  useEffect(() => {
    if (!deleteModalOpen) return;
    const controller = new AbortController();
    void fetchDeletableChildren(controller.signal);
    return () => controller.abort();
  }, [deleteModalOpen, fetchDeletableChildren]);

  // 자녀 사주 삭제 실행
  const handleDeleteChild = async (target: DeletableChildItem) => {
    if (!target.birthProfileId || deletingProfileId) return;
    const ok = window.confirm(
      `${target.profileName}님의 사주를 삭제할까요?\n연결된 만세력과 저장된 풀이도 함께 삭제되며 복구할 수 없습니다.`,
    );
    if (!ok) return;

    setDeletingProfileId(target.birthProfileId);
    setDeleteError("");
    try {
      const response = await fetch("/api/saju-charts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ birthProfileId: target.birthProfileId }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success !== true) {
        throw new Error(data?.error || "자녀 사주를 삭제하지 못했습니다.");
      }

      const remaining = deletableChildren.filter(
        (item) => item.birthProfileId !== target.birthProfileId,
      );
      setDeletableChildren(remaining);
      window.dispatchEvent(new Event(SAJU_LIST_UPDATED_EVENT));
      void refreshFamilyMembers();

      const deletedActive = Boolean(target.chartId && target.chartId === chartId);
      if (deletedActive) {
        resetAllReports();
        setLifeStage(null);
        try {
          const { items } = await loadSajuChartList();
          const fallback = items.find((it) => it.relationLabel === "본인") || items[0] || null;
          if (fallback?.chartId) {
            await loadSajuChartById(fallback.chartId, { makeActive: true });
            window.dispatchEvent(
              new CustomEvent(ACTIVE_SAJU_CHANGED_EVENT, {
                detail: { chartId: fallback.chartId },
              }),
            );
            setChartId(fallback.chartId);
          } else {
            setChartId("");
            setNeedsChart(true);
          }
        } catch {
          // reloadTick으로 복구
        }
        setReloadTick((v) => v + 1);
      }

      if (remaining.length === 0) {
        setDeleteModalOpen(false);
      }
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "자녀 사주 삭제 중 오류가 발생했습니다.");
    } finally {
      setDeletingProfileId("");
    }
  };

  // 만세력 SajuBirthForm으로 자녀/가족 사주 저장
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

    // 4번 부모·자식 궁합 탭에서 추가한 경우 현재 보던 화면을 바꾸지 않고 선택 목록에만 바로 체크!
    const saved = await persistActiveSajuChart(stored, {
      makeActive: !addModalFromCompat,
    });
    if (!saved.saved || !saved.chartId) {
      throw new Error("로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.");
    }

    setAddModalOpen(false);
    window.dispatchEvent(new Event(SAJU_LIST_UPDATED_EVENT));

    if (addModalFromCompat) {
      await refreshFamilyMembers();
      setSelectedCompatIds((prev) =>
        prev.includes(saved.chartId) ? prev : [...prev, saved.chartId],
      );
      return;
    }

    resetAllReports();
    setLifeStage(null);
    window.dispatchEvent(
      new CustomEvent(ACTIVE_SAJU_CHANGED_EVENT, { detail: { chartId: saved.chartId } }),
    );
    setChartId(saved.chartId);
    setReloadTick((v) => v + 1);
  };

  // 이 부분 질문하기 → 하단 채팅창 포커스 (궁합 결과에서는 자녀운 상담 탭으로 이동)
  const focusAskAbout = (sectionLabel: string, extraContext = "", moveToCounselTab = false) => {
    setPinnedSection(sectionLabel);
    setPinnedExtraContext(extraContext);
    if (moveToCounselTab) {
      selectTab("children-relation");
    }
    window.requestAnimationFrame(() => {
      chatInputRef.current?.focus();
    });
  };

  // 하단 1:1 자녀 고민 질문 전송
  const sendFollowup = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || !chartId || followupSending) return;

    const pin = pinnedSection || undefined;
    const ctxNote = pinnedExtraContext || "";
    setChatInput("");
    setChatError("");
    setPinnedSection(null);
    setPinnedExtraContext("");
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
          extraContext: ctxNote,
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

  const toggleCompatMember = (memberChartId: string) => {
    setCompatError("");
    setSelectedCompatIds((prev) =>
      prev.includes(memberChartId)
        ? prev.filter((id) => id !== memberChartId)
        : [...prev, memberChartId],
    );
  };

  const selectedMemberObjects = useMemo(
    () =>
      selectedCompatIds
        .map((id) => familyMembers.find((m) => m.chartId === id))
        .filter((m): m is FamilyMemberOption => Boolean(m)),
    [selectedCompatIds, familyMembers],
  );

  const hasFatherRegistered = useMemo(
    () => familyMembers.some((m) => m.isParent && m.gender === "male"),
    [familyMembers],
  );
  const hasMotherRegistered = useMemo(
    () => familyMembers.some((m) => m.isParent && m.gender === "female"),
    [familyMembers],
  );

  const currentSelectionKey = useMemo(
    () => [...selectedCompatIds].sort().join("_"),
    [selectedCompatIds],
  );
  const selectionChangedAfterReport = Boolean(
    compatReport && lastCompatKey && currentSelectionKey !== lastCompatKey,
  );

  const isBusyGenerating =
    (activeTab === "children-nature" && natureLoading && !natureReport) ||
    (activeTab === "children-direction" && directionLoading && !directionReport) ||
    (activeTab === "children-timing" && timingLoading && !timingReport) ||
    (activeTab === "children-compat" && compatLoading && !compatReport) ||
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
              ? "부모 사주의 자녀별·자녀궁 분석부터 부모·자식 궁합, 시기별 타이밍과 자녀 고민 상담까지 한 흐름으로 풀어드립니다."
              : "선택한 자녀의 만세력과 연령대에 맞춰 타고난 기질, 성장 방향, 앞으로의 타이밍, 부모·자식 궁합과 소통 상담까지 안내합니다."}
          </p>

          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.heroAddBtn}
              onClick={() => openAddFamilyModal("자녀", false)}
            >
              <UserPlus size={17} aria-hidden="true" />
              <span>+ 자녀사주 추가</span>
            </button>
            <button
              type="button"
              className={styles.heroGhostBtn}
              onClick={() => setDeleteModalOpen(true)}
            >
              <Trash2 size={16} aria-hidden="true" />
              <span>자녀사주 삭제</span>
            </button>
          </div>
        </header>
      </div>

      <div className={styles.container}>
        {/* ===== 5대 서브메뉴 탭 ===== */}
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
                onClick={() => openAddFamilyModal("자녀", false)}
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
              <span className={styles.topActionTitle}>자녀 인연 · 타고난 기질</span>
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
                        <p key={idx} className={`${styles.bodyPara} fortune-reading-body`}>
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

        {/* ==================== 2번 탭: 성장 · 삶의 방향 ==================== */}
        {!starting && chartId && activeTab === "children-direction" && (
          <div className={styles.reportStack}>
            <div className={styles.topActionBar}>
              <span className={styles.topActionTitle}>
                성장 · 삶의 방향 {lifeStage?.label ? `(${lifeStage.label})` : ""}
              </span>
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
                        <div className={styles.envTitle}>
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
                        <p key={i} className={`${styles.bodyPara} fortune-reading-body`}>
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
                              <div className={styles.yearFocusTip}>→ {y.focusTip}</div>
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

        {/* ==================== 4번 탭: 부모·자식 궁합 (자유 가족 선택 · 가감 없는 직설 풀이) ==================== */}
        {!starting && chartId && activeTab === "children-compat" && (
          <div className={styles.reportStack}>
            <div className={styles.topActionBar}>
              <span className={styles.topActionTitle}>
                <Users size={22} aria-hidden="true" />
                <span>부모·자식 궁합 (가족 조합 선택)</span>
              </span>
            </div>

            {/* 가족 구성원 자유 선택 카드 */}
            <section className={styles.compatSelectorCard} aria-label="궁합을 확인할 가족 선택">
              <div className={styles.compatSelectorHeader}>
                <div>
                  <h2 className={styles.compatSelectorTitle}>궁합을 볼 가족을 선택하세요</h2>
                  <p className={styles.compatSelectorSub}>
                    아빠 · 엄마 · 첫째 · 둘째 등 원하는 가족을 2명 이상 고르고{" "}
                    <strong>궁합 보기</strong>를 누르면 만세력을 바탕으로 자식과 가족의 입장에서 깊이 있게 풀이해 드립니다.
                  </p>
                </div>
                {familyMembers.length >= 2 && (
                  <div className={styles.compatQuickActions}>
                    <button
                      type="button"
                      className={styles.compatQuickBtn}
                      onClick={() => {
                        setCompatError("");
                        setSelectedCompatIds(familyMembers.map((m) => m.chartId));
                      }}
                    >
                      전체 가족 선택 ({familyMembers.length}명)
                    </button>
                    <button
                      type="button"
                      className={styles.compatQuickBtn}
                      onClick={() => {
                        setCompatError("");
                        setSelectedCompatIds([]);
                      }}
                    >
                      선택 해제
                    </button>
                  </div>
                )}
              </div>

              {familyListLoading && familyMembers.length === 0 ? (
                <p className={styles.coreSub}>등록된 가족 사주를 불러오고 있습니다…</p>
              ) : (
                <div className={styles.familyChipGrid}>
                  {familyMembers.map((member) => {
                    const selected = selectedCompatIds.includes(member.chartId);
                    return (
                      <button
                        key={member.chartId}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleCompatMember(member.chartId)}
                        className={`${styles.familyChip} ${selected ? styles.familyChipSelected : ""}`}
                      >
                        <span className={styles.familyChipCheck} aria-hidden="true">
                          {selected && <Check size={15} strokeWidth={3} />}
                        </span>
                        <span>{member.profileName}</span>
                        <span className={styles.familyChipRole}>{member.roleLabel}</span>
                      </button>
                    );
                  })}

                  {!hasFatherRegistered && (
                    <button
                      type="button"
                      className={styles.familyAddChip}
                      onClick={() => openAddFamilyModal("배우자", true)}
                    >
                      <UserPlus size={18} aria-hidden="true" />
                      <span>+ 아빠 사주 추가</span>
                    </button>
                  )}

                  {!hasMotherRegistered && (
                    <button
                      type="button"
                      className={styles.familyAddChip}
                      onClick={() => openAddFamilyModal("배우자", true)}
                    >
                      <UserPlus size={18} aria-hidden="true" />
                      <span>+ 엄마 사주 추가</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className={styles.familyAddChip}
                    onClick={() => openAddFamilyModal("자녀", true)}
                  >
                    <UserPlus size={18} aria-hidden="true" />
                    <span>+ 가족·자녀 추가</span>
                  </button>
                </div>
              )}

              <div className={styles.compatActionBar}>
                <div className={styles.compatSelectionInfo}>
                  {selectedMemberObjects.length >= 2 ? (
                    <>
                      선택된 가족 ({selectedMemberObjects.length}명):{" "}
                      <strong>{selectedMemberObjects.map((m) => m.displayLabel).join(" × ")}</strong>
                      {selectionChangedAfterReport && (
                        <span> · 선택이 바뀌었습니다. 버튼을 눌러 새 조합을 확인하세요.</span>
                      )}
                    </>
                  ) : (
                    <span>궁합을 확인할 가족을 2명 이상 선택해 주세요.</span>
                  )}
                </div>

                <button
                  type="button"
                  className={styles.compatSubmitBtn}
                  disabled={compatLoading || selectedCompatIds.length < 2}
                  onClick={() => void runFamilyCompatibility(selectedCompatIds)}
                >
                  <span>{compatLoading ? "궁합을 정밀 분석 중…" : "궁합 보기"}</span>
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              </div>

              {savedCompatHistory.length > 0 && (
                <div className={styles.savedHistoryBar}>
                  <span className={styles.savedHistoryLabel}>
                    <Database size={16} aria-hidden="true" />
                    <span>저장된 가족 궁합 기록 (클릭하면 바로 열립니다)</span>
                  </span>
                  <div className={styles.savedHistoryChips}>
                    {savedCompatHistory.map((item) => {
                      const itemKey = [...(item.selectedChartIds || [])].sort().join("_");
                      const isCurrent = Boolean(compatReport && lastCompatKey === itemKey);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (item.selectedChartIds?.length >= 2) {
                              setSelectedCompatIds(item.selectedChartIds);
                            }
                            setCompatReport(item.report);
                            setLastCompatKey(itemKey);
                            setCompatFromDb(true);
                            setCompatError("");
                          }}
                          className={`${styles.savedHistoryChip} ${isCurrent ? styles.savedHistoryChipActive : ""}`}
                        >
                          <span>{item.selectionSummary}</span>
                          <span>({item.overallScore}점)</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {compatError && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                <span>{compatError}</span>
                {selectedCompatIds.length >= 2 && (
                  <button
                    type="button"
                    className={styles.statusActionBtn}
                    onClick={() => void runFamilyCompatibility(selectedCompatIds, true)}
                  >
                    다시 시도
                  </button>
                )}
              </div>
            )}

            {compatLoading && !compatReport && (
              <div className={styles.loadingCard} role="status">
                <span className={styles.loadingRing} aria-hidden="true" />
                <p className={styles.loadingTitle}>선택한 가족의 사주 원국을 교차 분석하고 있어요</p>
                <p className={styles.loadingDesc}>
                  좋은 시너지, 솔직히 부딪히는 지점, 현실 역할 분담까지 가감 없이 정리해 드립니다.
                </p>
              </div>
            )}

            {compatReport && (
              <>
                {/* 1. 핵심 한 문장 & 종합 궁합 점수 */}
                <section className={styles.coreSentenceCard}>
                  <div className={styles.coreTop}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span className={styles.coreBadge}>
                        {compatReport.selectionSummary || "부모·자식 궁합 종합"}
                      </span>
                      {compatFromDb && (
                        <span className={styles.dbSavedPill}>
                          <Database size={14} aria-hidden="true" />
                          <span>DB 저장됨</span>
                        </span>
                      )}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className={styles.subtleBtn}
                        disabled={compatLoading || selectedCompatIds.length < 2}
                        onClick={() => void runFamilyCompatibility(selectedCompatIds, true)}
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                      >
                        <RefreshCw size={15} aria-hidden="true" />
                        <span>다시 풀이</span>
                      </button>
                      <button
                        type="button"
                        className={styles.askBtn}
                        onClick={() =>
                          focusAskAbout(
                            `부모·자식 궁합 (${compatReport.selectionSummary})`,
                            `${compatReport.selectionSummary} / ${compatReport.overallScore}점(${compatReport.overallGrade}) / 핵심: ${compatReport.coreSentence}`,
                            true,
                          )
                        }
                      >
                        이 결과로 자녀운 상담하기
                      </button>
                    </div>
                  </div>
                  <div className={styles.compatScoreRow}>
                    <span className={styles.compatScoreNum}>
                      {Math.round(Number(compatReport.overallScore || 75))}점
                    </span>
                    {compatReport.overallGrade && (
                      <span className={styles.compatGradeTag}>{compatReport.overallGrade}</span>
                    )}
                  </div>
                  <p className={styles.coreText}>“{compatReport.coreSentence}”</p>
                </section>

                {/* 2. 우리 가족 만세력 종합 이야기 */}
                {Array.isArray(compatReport.overallNarrative) && compatReport.overallNarrative.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={`${styles.cardTitle} fortune-reading-subtitle`}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>우리 가족의 만세력이 만나는 모습</span>
                      </h2>
                    </div>
                    <div className={styles.narrativeStack}>
                      {compatReport.overallNarrative.map((para, i) => (
                        <p key={i} className={`${styles.bodyPara} fortune-reading-body`}>
                          {para}
                        </p>
                      ))}
                    </div>
                  </section>
                )}

                {/* 3. 가족 조합별 만세력 궁합 풀이 (장단점 분리 없이 자연스러운 이야기 호흡) */}
                {Array.isArray(compatReport.pairCards) && compatReport.pairCards.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={`${styles.cardTitle} fortune-reading-subtitle`}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>가족 조합별 궁합 이야기</span>
                      </h2>
                    </div>
                    <div className={styles.pairCardGrid}>
                      {compatReport.pairCards.map((pc, idx) => (
                        <div key={idx} className={styles.pairCard}>
                          <div className={styles.pairCardTop}>
                            <span className={styles.pairCardLabel}>{pc.pairLabel}</span>
                            <span className={styles.pairScorePill}>
                              {Math.round(Number(pc.score || 72))}점 · {pc.badge}
                            </span>
                          </div>
                          {pc.roleTitle && <p className={styles.pairRoleTitle}>{pc.roleTitle}</p>}
                          <p className={`${styles.pairStoryBody} fortune-reading-body`}>
                            {pc.story ||
                              [pc.goodSummary, pc.hardTruthSummary].filter(Boolean).join(" ")}
                          </p>
                          {pc.childVoice && (
                            <div className={styles.pairChildVoice}>
                              <span className={styles.pairChildVoiceLabel}>마음속 이야기</span>
                              “{pc.childVoice}”
                            </div>
                          )}
                          {pc.oneLineTip && (
                            <p className={styles.pairTipBox}>💡 {pc.oneLineTip}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* 4. 자식과 가족의 입장에서 본 심층 궁합 이야기 (3개 챕터) */}
                {Array.isArray(compatReport.storyChapters) && compatReport.storyChapters.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={`${styles.cardTitle} fortune-reading-subtitle`}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>자식과 가족의 입장에서 본 심층 궁합</span>
                      </h2>
                    </div>
                    <div className={styles.storyChapterStack}>
                      {compatReport.storyChapters.map((ch, idx) => (
                        <div key={idx} className={styles.storyChapterCard}>
                          {ch.tag && <span className={styles.storyChapterTag}>{ch.tag}</span>}
                          <h3 className={styles.storyChapterTitle}>{ch.title}</h3>
                          <div className={styles.narrativeStack}>
                            {(ch.body || []).map((para, pi) => (
                              <p key={pi} className={`${styles.bodyPara} fortune-reading-body`}>
                                {para}
                              </p>
                            ))}
                          </div>
                          {ch.keyAdvice && (
                            <p className={styles.storyChapterAdvice}>💡 {ch.keyAdvice}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* 5. 부모·가족 현실 양육 역할 분담 */}
                {Array.isArray(compatReport.roleSplit) && compatReport.roleSplit.length > 0 && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>갈등을 줄이는 현실 역할 분담</span>
                      </h2>
                    </div>
                    <div className={styles.roleSplitGrid}>
                      {compatReport.roleSplit.map((r, i) => (
                        <div key={i} className={styles.roleSplitCard}>
                          <div className={styles.roleSplitPerson}>{r.personLabel}</div>
                          <p className={styles.roleSplitGood}>
                            <strong>✓ 맡으면 잘 통하는 역할:</strong> {r.recommendedRole}
                          </p>
                          <p className={styles.roleSplitAvoid}>
                            <strong>✕ 맡으면 부딪히는 역할:</strong> {r.avoidRole}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* 6. 다자녀(2명 이상) 가족 역학 리포트 */}
                {compatReport.multiChildInsight?.enabled && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>우리 집 다자녀 가족 역학 리포트</span>
                      </h2>
                    </div>
                    <div className={styles.multiChildBox}>
                      {compatReport.multiChildInsight.biasWarning && (
                        <div className={styles.multiChildCallout}>
                          <strong>부모 에너지 쏠림 · 서운함 주의보</strong>
                          {compatReport.multiChildInsight.biasWarning}
                        </div>
                      )}
                      {compatReport.multiChildInsight.siblingChemistry && (
                        <div className={styles.multiChildCallout}>
                          <strong>자녀 간 케미 & 다툴 때 부모 중재 기준</strong>
                          {compatReport.multiChildInsight.siblingChemistry}
                        </div>
                      )}
                      {Array.isArray(compatReport.multiChildInsight.childCompareTable) &&
                        compatReport.multiChildInsight.childCompareTable.length > 0 && (
                          <div className={styles.compareTableWrap}>
                            <table className={styles.compareTable}>
                              <thead>
                                <tr>
                                  <th>자녀</th>
                                  <th>먹히는 칭찬 · 동기부여</th>
                                  <th>절대 피할 훈육 방식</th>
                                  <th>부모에게 가장 바라는 점</th>
                                </tr>
                              </thead>
                              <tbody>
                                {compatReport.multiChildInsight.childCompareTable.map((row, idx) => (
                                  <tr key={idx}>
                                    <td>
                                      <strong>{row.childName}</strong>
                                    </td>
                                    <td>{row.praiseStyle}</td>
                                    <td>{row.avoidStyle}</td>
                                    <td>{row.keyNeed}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                    </div>
                  </section>
                )}

                {/* 7. 우리 집 오행 분위기 진단 */}
                {compatReport.familyBalance?.summary && (
                  <section className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h2 className={styles.cardTitle}>
                        <span className={styles.cardAccent} aria-hidden="true" />
                        <span>우리 집 기운 밸런스와 분위기 처방</span>
                      </h2>
                    </div>
                    <p className={`${styles.bodyPara} fortune-reading-body`}>{compatReport.familyBalance.summary}</p>
                    <div className={styles.balanceGrid}>
                      {compatReport.familyBalance.dominantElementNote && (
                        <div className={styles.balanceBox}>
                          <strong>집안에 강한 기운 (과열 주의)</strong>
                          {compatReport.familyBalance.dominantElementNote}
                        </div>
                      )}
                      {compatReport.familyBalance.lackingElementNote && (
                        <div className={styles.balanceBox}>
                          <strong>채워 주면 좋은 기운 (보완 포인트)</strong>
                          {compatReport.familyBalance.lackingElementNote}
                        </div>
                      )}
                    </div>
                    {compatReport.familyBalance.homeAtmosphereTip && (
                      <p className={styles.periodActionNote}>
                        💡 {compatReport.familyBalance.homeAtmosphereTip}
                      </p>
                    )}
                  </section>
                )}

                {/* 7-2. 2026~2028년 우리 가족 연도별 시기 포인트 */}
                {Array.isArray(compatReport.familyTimingNotes) &&
                  compatReport.familyTimingNotes.length > 0 && (
                    <section className={styles.card}>
                      <div className={styles.cardHeader}>
                        <h2 className={styles.cardTitle}>
                          <span className={styles.cardAccent} aria-hidden="true" />
                          <span>2026~2028년 우리 가족이 챙길 시기 포인트</span>
                        </h2>
                      </div>
                      <div className={styles.timingNotesStack}>
                        {compatReport.familyTimingNotes.map((tn, idx) => (
                          <div key={idx} className={styles.timingNoteCard}>
                            <div className={styles.timingNoteTop}>
                              <span className={styles.timingNoteYear}>{tn.yearLabel}</span>
                              {tn.headline && (
                                <span className={styles.timingNoteHead}>{tn.headline}</span>
                              )}
                            </div>
                            <p className={styles.timingNoteDetail}>{tn.detail}</p>
                            {tn.actionTip && (
                              <p className={styles.timingNoteTip}>💡 {tn.actionTip}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                {/* 8. 정통 명리·한자 근거 */}
                {compatReport.myeongriReason?.summary && (
                  <details className={styles.reasonDetails}>
                    <summary>▸ 이렇게 풀이했어요 (정통 명리·한자 근거)</summary>
                    <p className={styles.reasonBody}>{compatReport.myeongriReason.summary}</p>
                    {Array.isArray(compatReport.myeongriReason.evidenceLabels) && (
                      <div className={styles.reasonTags}>
                        {compatReport.myeongriReason.evidenceLabels.map((tag, i) => (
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

        {/* ==================== 5번 탭: 자녀운 상담 (소통 가이드 + 1:1 이어 묻기) ==================== */}
        {!starting && chartId && activeTab === "children-relation" && (
          <div className={styles.reportStack}>
            <div className={styles.topActionBar}>
              <span className={styles.topActionTitle}>
                <MessageCircle size={22} aria-hidden="true" />
                <span>자녀운 상담 {parentName ? `(${parentName} × ${displayName})` : ""}</span>
              </span>
            </div>

            {relationLoading && !relationReport && (
              <div className={styles.loadingCard} role="status">
                <span className={styles.loadingRing} aria-hidden="true" />
                <p className={styles.loadingTitle}>부모와 자녀의 기운 조화와 소통 상담을 정리하고 있어요</p>
                <p className={styles.loadingDesc}>실제 대화 처방과 이번 주 실천 체크리스트를 함께 준비 중입니다.</p>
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
                    <span className={styles.coreBadge}>{relationReport.relationType || "부모·자녀 소통 결"}</span>
                    <button
                      type="button"
                      className={styles.askBtn}
                      onClick={() => focusAskAbout("자녀운 소통 상담")}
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
                    <p className={`${styles.bodyPara} fortune-reading-body`}>{relationReport.harmonyNote}</p>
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
                        <details className={styles.inlineReasonDetails}>
                          <summary>이렇게 풀이했어요 (명리 근거)</summary>
                          <p>{msg.reason}</p>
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

      {/* ===== 만세력 사주 입력 모달 (+ 자녀/가족 사주 추가) ===== */}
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
                  {addModalRelation === "배우자" ? "배우자(부모) 사주 추가" : "자녀 · 가족 사주 추가"}
                </h2>
                <p className={styles.modalSub}>
                  {addModalFromCompat
                    ? "한 번 등록하면 부모·자식 궁합 선택 목록에 바로 추가되고 자동 선택됩니다."
                    : "만세력 입력과 동일한 방식으로 한 번 등록하면 상단 사주 선택 바에 바로 추가됩니다."}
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
              defaultRelation={addModalRelation}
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

      {/* ===== 자녀 사주 삭제 모달 ===== */}
      {deleteModalOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="children-delete-saju-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingProfileId) setDeleteModalOpen(false);
          }}
        >
          <div className={styles.modalPanel}>
            <div className={styles.modalHeader}>
              <div>
                <h2 id="children-delete-saju-title" className={styles.modalTitle}>
                  자녀 사주 삭제
                </h2>
                <p className={styles.modalSub}>
                  삭제할 자녀를 선택해 주세요. 본인 대표 사주는 보호되며, 삭제 즉시 상단 사주 선택 바에서 제거됩니다.
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                disabled={Boolean(deletingProfileId)}
                onClick={() => setDeleteModalOpen(false)}
                aria-label="닫기"
              >
                ×
              </button>
            </div>

            {deleteError && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert" style={{ marginBottom: "14px" }}>
                <span>{deleteError}</span>
              </div>
            )}

            {deleteListLoading ? (
              <p className={styles.coreSub} role="status" style={{ padding: "18px 0" }}>
                등록된 자녀 사주 목록을 불러오고 있습니다…
              </p>
            ) : deletableChildren.length === 0 ? (
              <div style={{ padding: "18px 0" }}>
                <p className={styles.coreSub}>현재 삭제할 수 있는 등록된 자녀 사주가 없습니다.</p>
              </div>
            ) : (
              <div className={styles.deleteList}>
                {deletableChildren.map((child) => {
                  const isBusy = deletingProfileId === child.birthProfileId;
                  return (
                    <div
                      key={child.birthProfileId}
                      className={`${styles.deleteRow} ${child.isCurrent ? styles.deleteRowActive : ""}`}
                    >
                      <div className={styles.deleteInfo}>
                        <div className={styles.deleteNameRow}>
                          <span className={styles.deleteName}>{child.profileName}</span>
                          {child.isCurrent && <span className={styles.deleteTag}>현재 보는 중</span>}
                        </div>
                        <div className={styles.deleteMeta}>
                          {child.birthDate || "생년월일 등록됨"} · {child.calendarLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={styles.deleteActionBtn}
                        disabled={Boolean(deletingProfileId)}
                        onClick={() => void handleDeleteChild(child)}
                      >
                        {isBusy ? "삭제 중…" : "삭제"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <p className={styles.deleteNotice}>
              ※ 자녀 사주를 삭제하면 해당 자녀의 저장된 만세력과 풀이 기록이 함께 삭제되며 복구할 수 없습니다.
            </p>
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
          accent="coral"
          placeholder={`${displayName}의 자녀운이나 가족 궁합 고민을 편하게 물어보세요`}
          pinnedLabel={pinnedSection ?? undefined}
          onClearPin={
            pinnedSection
              ? () => {
                  setPinnedSection(null);
                  setPinnedExtraContext("");
                }
              : undefined
          }
          error={chatError}
          inputRef={chatInputRef}
          ariaLabel="자녀운 고민 질문 입력"
        />
      )}
    </article>
  );
}
