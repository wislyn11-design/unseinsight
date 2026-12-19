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
import styles from "./Career.module.css";

type SidebarSectionHash =
  | "career-lifetime"
  | "career-timing"
  | "career-growth"
  | "career-relation"
  | "career-consult";

type QuestionSpec = {
  question: string;
  hint: string;
  examples: string[];
};

type CareerTopic = {
  id: string;
  sidebarHash: SidebarSectionHash;
  icon: string;
  title: string;
  shortDesc: string;
  questions: QuestionSpec[];
};

type AnswerPair = {
  question: string;
  answer: string;
};

type DilemmaOption = {
  label: string;
  tag: string;
  pros: string[];
  caution: string;
};

type MonthFlowItem = {
  month: number;
  signal: "opportunity" | "steady" | "caution";
  keyword: string;
  advice: string;
};

type ChecklistItem = {
  title: string;
  detail: string;
};

type CareerReport = {
  coreSentence: string;
  situationSummary: string;
  narrative: string[];
  dilemmaTitle: string;
  optionA: DilemmaOption;
  optionB: DilemmaOption;
  months: MonthFlowItem[];
  checklist: ChecklistItem[];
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

const SUB_TABS: { hash: SidebarSectionHash; label: string }[] = [
  { hash: "career-lifetime", label: "평생 직업사주" },
  { hash: "career-timing", label: "이직·도전 타이밍" },
  { hash: "career-growth", label: "취업·시험·승진운" },
  { hash: "career-relation", label: "직장 인간관계" },
  { hash: "career-consult", label: "내 일 고민 상담" },
];

const CAREER_TOPICS: CareerTopic[] = [
  {
    id: "transfer",
    sidebarHash: "career-timing",
    icon: "🧭",
    title: "이직·퇴사 타이밍",
    shortDesc: "지금 옮겨도 될지, 조금 더 버티며 조건을 키워야 할지 흐름을 짚어드려요.",
    questions: [
      {
        question: "지금 회사를 떠나고 싶게 만드는 가장 큰 이유는 무엇인가요?",
        hint: "가장 마음에 걸리는 현실 이유를 솔직하게 알려주시면 사주 흐름과 정확히 맞물려 풀이해요.",
        examples: [
          "연봉과 보상이 노력에 비해 너무 적어요",
          "상사·조직 분위기 때문에 지쳤어요",
          "여기서 더 배울 게 없어 성장이 멈춘 느낌이에요",
        ],
      },
      {
        question: "현재 이직이나 다음 계획은 어느 정도 준비되어 있나요?",
        hint: "준비 단계에 따라 움직이기 좋은 달과 먼저 챙겨야 할 조건이 달라집니다.",
        examples: [
          "아직 마음만 있고 이력서는 못 썼어요",
          "서류 지원·면접을 보며 제안을 기다리는 중이에요",
          "이미 이직 제안이나 구체적인 대안이 있어요",
        ],
      },
      {
        question: "다음 자리에서 절대 포기할 수 없는 조건 1가지는 무엇인가요?",
        hint: "기준이 뚜렷할수록 올해 이동 흐름에서 실속 있는 선택지를 가려낼 수 있어요.",
        examples: [
          "확실한 연봉 인상과 성과 보상",
          "워라밸과 마음이 편한 조직 문화",
          "커리어 도약이 되는 역할과 권한",
        ],
      },
    ],
  },
  {
    id: "vocation",
    sidebarHash: "career-lifetime",
    icon: "✨",
    title: "천직·적성 찾기",
    shortDesc: "조직형인지 독립형인지, 내가 지치지 않고 오래 빛나는 일의 방식을 찾아요.",
    questions: [
      {
        question: "지금 하고 있는 일(또는 전공)과 일할 때 느끼는 감정은 어떤가요?",
        hint: "현재 맡은 일의 성격을 알려주시면 타고난 기질과 어디가 맞고 어긋나는지 짚어드려요.",
        examples: [
          "사무·관리 일을 하는데 반복 업무가 답답해요",
          "사람을 응대·영업하는데 에너지가 빨리 소진돼요",
          "기획·개발·창작 쪽인데 내 방향이 맞는지 헷갈려요",
        ],
      },
      {
        question: "일할 때 가장 보람을 느끼는 순간은 언제인가요?",
        hint: "사주의 강점이 현실에서 살아나는 지점을 찾는 핵심 질문입니다.",
        examples: [
          "내 아이디어로 새 판을 짜고 문제를 풀 때",
          "체계적으로 정리해 안정적인 결과를 낼 때",
          "사람들을 설득·코칭하며 함께 성과를 만들 때",
        ],
      },
      {
        question: "앞으로 3~5년 뒤 어떤 형태로 일하고 싶으신가요?",
        hint: "장기 방향에 맞춰 조직 내 성장과 독립·전문직 중 유리한 길을 비교해 드려요.",
        examples: [
          "안정적인 큰 조직에서 전문가·관리자로 성장",
          "내 이름 걸고 프리랜서·1인 사업·창업",
          "본업을 유지하면서 N잡·부수입 파이프라인 구축",
        ],
      },
    ],
  },
  {
    id: "job_exam",
    sidebarHash: "career-growth",
    icon: "🎯",
    title: "취업·시험·면접",
    shortDesc: "올해 취업·자격증·면접에서 기회가 열리는 시기와 집중 전략을 살펴봐요.",
    questions: [
      {
        question: "현재 준비 중인 취업 분야나 시험은 무엇인가요?",
        hint: "목표의 성격에 따라 올해 집중해야 할 에너지와 보완 포인트가 달라집니다.",
        examples: [
          "대기업·중견기업 신입/경력 취업 준비 중이에요",
          "공무원·전문자격증·임용 등 시험을 준비 중이에요",
          "직무 전환(부트캠프·포트폴리오)을 준비하고 있어요",
        ],
      },
      {
        question: "지금 준비 과정에서 가장 막히거나 불안한 부분은 어디인가요?",
        hint: "막히는 지점을 알면 사주 흐름상 돌파구가 열리는 시기와 방법을 짚어드려요.",
        examples: [
          "서류는 붙는데 면접에서 자꾸 아쉽게 떨어져요",
          "공부 집중력이 흔들리고 체력·멘탈이 지쳐요",
          "지원할 직무와 방향을 아직 하나로 못 정했어요",
        ],
      },
      {
        question: "목표로 삼고 있는 합격·취업 시점은 언제쯤인가요?",
        hint: "목표 시점과 2027년 월별 흐름을 대조해 승부수를 띄울 달을 알려드려요.",
        examples: [
          "상반기 안에 꼭 결과를 내고 싶어요",
          "하반기 채용·시험을 목표로 차근차근 준비 중이에요",
          "올해 안에만 방향이 잡히면 좋겠어요",
        ],
      },
    ],
  },
  {
    id: "promotion",
    sidebarHash: "career-growth",
    icon: "📈",
    title: "승진·연봉·인정",
    shortDesc: "열심히 일한 만큼 평가와 보상을 끌어올리는 타이밍과 협상 포인트를 짚어요.",
    questions: [
      {
        question: "현재 조직에서 맡고 있는 위치와 가장 큰 고민은 무엇인가요?",
        hint: "직급과 역할에 따라 성과를 드러내는 방식이 달라집니다.",
        examples: [
          "실무는 다 하는데 평가·승진에서 밀리는 느낌이에요",
          "팀장·중간관리자로서 위아래 조율이 너무 버거워요",
          "올해 연봉 협상을 앞두고 어느 선까지 요구할지 고민이에요",
        ],
      },
      {
        question: "최근 1년간 본인이 만든 성과 중 가장 자신 있는 부분은 무엇인가요?",
        hint: "사주상 인정을 끌어당기는 방식과 연결해 어필 전략을 정리해 드려요.",
        examples: [
          "매출·프로젝트 마감을 책임지고 끝까지 해냈어요",
          "팀의 복잡한 업무 프로세스를 정리·개선했어요",
          "묵묵히 일했는데 눈에 띄게 어필을 잘 못 했어요",
        ],
      },
      {
        question: "올해 꼭 얻고 싶은 현실적인 결과 1가지는 무엇인가요?",
        hint: "구체적인 목표가 있을수록 시기별 행동 전략이 선명해집니다.",
        examples: [
          "승진 또는 핵심 프로젝트 리드 역할 맡기",
          "납득할 만한 연봉 인상과 보상 확보",
          "내 전문성을 인정받아 발언권과 자율성 넓히기",
        ],
      },
    ],
  },
  {
    id: "relation",
    sidebarHash: "career-relation",
    icon: "🤝",
    title: "직장 인간관계",
    shortDesc: "상사·동료·동업자와의 마찰 원인을 풀고 나를 지키는 소통법을 찾아드려요.",
    questions: [
      {
        question: "지금 일터에서 가장 신경 쓰이고 힘든 상대는 누구인가요?",
        hint: "상대의 위치에 따라 사주 기질상 부딪히는 패턴이 다릅니다.",
        examples: [
          "기준이 까다롭거나 말이 바뀌는 상사·대표",
          "협업이 안 맞고 책임을 떠넘기는 동료",
          "방향이 어긋나기 시작한 동업자·거래처",
        ],
      },
      {
        question: "갈등이 생길 때 주로 어떤 상황에서 감정이 가장 상하나요?",
        hint: "스트레스 트리거를 알면 에너지를 덜 소모하는 거리 두기 방법을 제시해 드려요.",
        examples: [
          "내 의도와 다르게 오해받거나 말꼬리가 잡힐 때",
          "거절을 못 해서 남의 일까지 떠안게 될 때",
          "회의나 보고 자리에서 내 의견이 무시당할 때",
        ],
      },
      {
        question: "이 관계를 어떻게 풀어가고 싶으신가요?",
        hint: "원하시는 방향에 맞춰 대화 톤과 현실적인 선 긋기 전략을 정리해 드려요.",
        examples: [
          "감정 상하지 않게 적당한 선을 긋고 편하게 일하고 싶어요",
          "오해를 풀고 좋은 협업 관계로 회복하고 싶어요",
          "이 사람 때문에 팀 이동·이직까지 고민 중이에요",
        ],
      },
    ],
  },
  {
    id: "business",
    sidebarHash: "career-timing",
    icon: "🚀",
    title: "창업·N잡·독립",
    shortDesc: "내 일을 시작하거나 N잡을 병행할 때 무리 없는 시기와 수익화 구조를 봐드려요.",
    questions: [
      {
        question: "생각 중인 사업·프리랜서 또는 N잡 아이템은 어떤 분야인가요?",
        hint: "아이템의 성격과 내 사주의 돈이 도는 방식이 맞는지 함께 살펴봅니다.",
        examples: [
          "콘텐츠·온라인 서비스·스마트스토어 등 디지털 기반",
          "내 전문 경력을 살린 컨설팅·강의·프리랜서",
          "매장·유통·제조 등 오프라인 기반 사업",
        ],
      },
      {
        question: "현재 준비 방식은 본업 병행인가요, 전업 도전인가요?",
        hint: "리스크 감당 여력에 따라 올해 확장 속도를 조절하는 기준이 달라집니다.",
        examples: [
          "직장을 다니며 작게 N잡으로 테스트해 보려 해요",
          "퇴사 후 본격적으로 내 사업을 시작하려 해요",
          "이미 사업 중인데 매출 돌파구와 확장 시기가 고민이에요",
        ],
      },
      {
        question: "독립·사업에서 지금 가장 걱정되는 지점은 무엇인가요?",
        hint: "사주상 보완해야 할 실무 약점과 든든한 안전장치를 짚어드려요.",
        examples: [
          "초기 자금과 고정 수입이 끊기는 불안감",
          "혼자서 영업·마케팅까지 다 해낼 수 있을지 걱정",
          "동업할지 혼자 갈지, 시기를 언제로 잡을지 망설여져요",
        ],
      },
    ],
  },
];

const CONSULT_STARTERS = [
  "올해 안에 이직 운이 열려 있는지 궁금해요",
  "지금 직장을 계속 다니는 게 나을지, 내 일을 준비할지 고민이에요",
  "내 사주에서 가장 돈과 연결이 잘 되는 일의 방식은 무엇인가요?",
];

const SIGNAL_META = {
  opportunity: { label: "기회", dotClass: styles.dotOpportunity },
  steady: { label: "안정", dotClass: styles.dotSteady },
  caution: { label: "점검", dotClass: styles.dotCaution },
} as const;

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

export default function CareerFortunePage() {
  const [chartId, setChartId] = useState("");
  const [profileName, setProfileName] = useState("");
  const [pillarsLabel, setPillarsLabel] = useState("");
  const [starting, setStarting] = useState(true);
  const [needsChart, setNeedsChart] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // 진행 단계: "select" | "interview" | "analyzing" | "report" | "consult"
  const [stage, setStage] = useState<"select" | "interview" | "analyzing" | "report" | "consult">(
    "select",
  );
  const [activeSubTab, setActiveSubTab] = useState<SidebarSectionHash>("career-lifetime");
  const [selectedTopic, setSelectedTopic] = useState<CareerTopic | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [answers, setAnswers] = useState<AnswerPair[]>([]);

  // 리포트 & 월 선택 & 체크리스트 상태
  const [report, setReport] = useState<CareerReport | null>(null);
  const [analyzeError, setAnalyzeError] = useState("");
  const [reportStreaming, setReportStreaming] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(1);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  // 하단 공통 미니멀 채팅 상태 (질문 답변 입력 + 리포트 이어 묻기 + 1:1 상담 공용)
  const [chatInput, setChatInput] = useState("");
  const [pinnedSection, setPinnedSection] = useState<string | null>(null);
  const [followups, setFollowups] = useState<FollowupMsg[]>([]);
  const [followupSending, setFollowupSending] = useState(false);
  const [chatError, setChatError] = useState("");

  const chatInputRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomScrollRef = useRef<HTMLDivElement | null>(null);

  const notifySidebarSection = useCallback((hash: SidebarSectionHash) => {
    setActiveSubTab(hash);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("career:active-section", { detail: { hash } }));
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

  // 상단 사주 변경 이벤트 대응
  useEffect(() => {
    const onSajuChanged = (event: Event) => {
      const nextChartId = (event as CustomEvent<{ chartId?: string }>).detail?.chartId;
      if (nextChartId && nextChartId !== chartId) {
        setStage("select");
        setSelectedTopic(null);
        setAnswers([]);
        setReport(null);
        setFollowups([]);
        setPinnedSection(null);
        setReloadTick((v) => v + 1);
      }
    };
    window.addEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
    return () => window.removeEventListener(ACTIVE_SAJU_CHANGED_EVENT, onSajuChanged);
  }, [chartId]);

  const startTopicInterview = useCallback(
    (topic: CareerTopic) => {
      setSelectedTopic(topic);
      setQuestionIdx(0);
      setAnswers([]);
      setReport(null);
      setAnalyzeError("");
      setFollowups([]);
      setPinnedSection(null);
      setChatError("");
      setStage("interview");
      notifySidebarSection(topic.sidebarHash);
      window.setTimeout(() => chatInputRef.current?.focus(), 60);
    },
    [notifySidebarSection],
  );

  const openSectionByHash = useCallback(
    (hash: string) => {
      if (hash === "career-home") {
        setStage("select");
        setSelectedTopic(null);
        setAnalyzeError("");
        return;
      }
      if (hash === "career-consult") {
        setStage("consult");
        notifySidebarSection("career-consult");
        window.setTimeout(() => chatInputRef.current?.focus(), 60);
        return;
      }
      const mapHashToTopicId: Record<string, string> = {
        "career-lifetime": "vocation",
        "career-timing": "transfer",
        "career-growth": "job_exam",
        "career-relation": "relation",
      };
      const topicId = mapHashToTopicId[hash];
      const matched = CAREER_TOPICS.find((t) => t.id === topicId);
      if (matched) {
        startTopicInterview(matched);
      }
    },
    [notifySidebarSection, startTopicInterview],
  );

  // 왼쪽 사이드바 서브메뉴 & URL 해시 연동
  useEffect(() => {
    const initialHash = window.location.hash.replace("#", "");
    if (initialHash) openSectionByHash(initialHash);

    const onSelectSection = (event: Event) => {
      const hash = (event as CustomEvent<{ hash?: string }>).detail?.hash || "";
      if (hash) openSectionByHash(hash);
    };
    const onHashChange = () => {
      const hash = window.location.hash.replace("#", "");
      if (hash) openSectionByHash(hash);
    };
    window.addEventListener("career:select-section", onSelectSection);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("career:select-section", onSelectSection);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [openSectionByHash]);

  // 대화 새 메시지 시 자연스럽게 스크롤
  useEffect(() => {
    if (followups.length > 0 || followupSending) {
      bottomScrollRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [followups.length, followupSending]);

  // Step 3 API 호출: 맞춤형 직업운 생성
  const runCareerAnalysis = useCallback(
    async (topic: CareerTopic, collectedAnswers: AnswerPair[], skipped: boolean) => {
      if (!chartId) {
        setAnalyzeError("저장된 만세력을 먼저 입력해 주세요.");
        return;
      }
      setStage("analyzing");
      setReportStreaming(true);
      setAnalyzeError("");
      setCheckedItems({});
      let switchedToReport = false;
      try {
        const data = await fetchFortuneStream<CareerReport>(
          "/api/fortune/career",
          {
            mode: "analyze",
            chartId,
            topicId: topic.id,
            topicTitle: topic.title,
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
                setReport(partial as CareerReport);
                if (!switchedToReport) {
                  switchedToReport = true;
                  setStage("report");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }
            },
          },
        );
        if (data.pillarsLabel) setPillarsLabel(data.pillarsLabel);
        if (data.profileName) setProfileName(data.profileName);
        setReport(data.report);

        const firstOpportunity = data.report.months?.find(
          (m) => m.signal === "opportunity",
        );
        setSelectedMonth(firstOpportunity?.month ?? 1);
        setStage("report");
        if (!switchedToReport) window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        setAnalyzeError(err instanceof Error ? err.message : "직업운 풀이 중 오류가 발생했습니다.");
        setStage("interview");
      } finally {
        setReportStreaming(false);
      }
    },
    [chartId],
  );

  // 질문 단계에서 답변 제출 (예시 칩 클릭 또는 하단 채팅창 ↑ 전송)
  const submitInterviewAnswer = useCallback(
    (answerText: string) => {
      if (!selectedTopic) return;
      const cleaned = answerText.trim();
      if (!cleaned) return;

      const currentQ = selectedTopic.questions[questionIdx];
      if (!currentQ) return;

      const nextAnswers = [...answers, { question: currentQ.question, answer: cleaned }];
      setAnswers(nextAnswers);
      setChatInput("");
      setChatError("");

      if (questionIdx + 1 < selectedTopic.questions.length) {
        setQuestionIdx((idx) => idx + 1);
        window.setTimeout(() => chatInputRef.current?.focus(), 60);
      } else {
        void runCareerAnalysis(selectedTopic, nextAnswers, false);
      }
    },
    [selectedTopic, questionIdx, answers, runCareerAnalysis],
  );

  // 리포트 이후 이어 묻기 & 1:1 내 일 고민 상담 전송
  const sendFollowupQuestion = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.replace(/\s+/g, " ").trim();
      if (!chartId || question.length < 2 || followupSending) return;

      setChatError("");
      setChatInput("");
      const userMsg: FollowupMsg = {
        id: `u-${Date.now()}`,
        role: "user",
        content: question,
        quotedSection: pinnedSection || undefined,
      };
      const nextHistory = [...followups, userMsg];
      setFollowups(nextHistory);
      setFollowupSending(true);

      const reportSummary = report
        ? [
            report.coreSentence ? `핵심 한 문장: ${report.coreSentence}` : "",
            ...(Array.isArray(report.narrative) ? report.narrative : []),
            report.optionA?.label && report.optionB?.label
              ? `갈림길: ${report.optionA.label} vs ${report.optionB.label}`
              : "",
          ]
            .filter(Boolean)
            .join("\n")
        : "";

      try {
        const res = await fetch("/api/fortune/career", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "followup",
            chartId,
            topicTitle: selectedTopic?.title || "내 일 고민 상담",
            answers,
            reportSummary,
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
          id: `a-${Date.now()}`,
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
    [chartId, followupSending, pinnedSection, followups, report, selectedTopic, answers],
  );

  // 하단 공통 채팅창 전송 핸들러 (단계에 따라 자동 동작)
  const handleMinimalBarSubmit = (text: string) => {
    if (stage === "interview") {
      submitInterviewAnswer(text);
      return;
    }
    if (stage === "select") {
      setStage("consult");
      notifySidebarSection("career-consult");
      void sendFollowupQuestion(text);
      return;
    }
    if (stage === "report" || stage === "consult") {
      void sendFollowupQuestion(text);
    }
  };

  const pinSectionToChat = (label: string) => {
    setPinnedSection(label);
    window.setTimeout(() => chatInputRef.current?.focus(), 60);
  };

  const selectedMonthData = useMemo(() => {
    if (!report?.months?.length) return null;
    return report.months.find((m) => m.month === selectedMonth) || report.months[0];
  }, [report, selectedMonth]);

  const chatPlaceholder =
    stage === "interview"
      ? "위 질문에 대한 내 상황을 편하게 적고 화살표(↑)를 눌러주세요"
      : stage === "report"
        ? "풀이에서 더 궁금한 점을 편하게 물어보세요"
        : "지금 고민 중인 일·이직·취업 이야기를 자유롭게 적어주세요";

  return (
    <article className={styles.page}>
      {/* ===== 히어로 배너 ===== */}
      <div className={styles.heroWrap}>
        <header className={styles.hero}>
          <div className={styles.heroTopRow}>
            <span className={styles.heroBadge}>
              <Sparkles size={14} aria-hidden="true" />
              <span>운세인사이트 · 대화형 커리어 사주</span>
            </span>
            {pillarsLabel && <span className={styles.pillarsBadge}>{pillarsLabel}</span>}
          </div>
          <h1 className={styles.heroTitle}>
            {profileName ? `${profileName}님의 ` : ""}
            <span className={styles.heroTitleAccent}>직업운</span> · 내 상황에 맞춘 커리어 풀이
          </h1>
          <p className={styles.heroDesc}>
            만세력만으로는 알 수 없는 지금의 일과 고민을 3가지 질문으로 먼저 여쭙고, 2027년 사주
            흐름과 결합해 현실적인 선택 기준을 정리해 드려요.
          </p>
        </header>
      </div>

      <div className={styles.container}>
        {/* ===== 상단 5개 서브메뉴 가로 칩 바 ===== */}
        <nav aria-label="직업운 세부 메뉴" className={styles.subTabBar}>
          {SUB_TABS.map((tab) => {
            const isActive = activeSubTab === tab.hash && stage !== "select";
            return (
              <button
                key={tab.hash}
                type="button"
                className={`${styles.subTabBtn} ${isActive ? styles.subTabBtnActive : ""}`}
                onClick={() => openSectionByHash(tab.hash)}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* ===== 사주 로딩 / 미등록 / 에러 상태 ===== */}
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
            <span>등록된 만세력 사주가 아직 없어요. 사주 정보를 입력하면 내 원국으로 직업운을 풀이해 드려요.</span>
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

        {/* ===== STEP 1: 고민 선택 화면 ===== */}
        {chartId && stage === "select" && (
          <section aria-labelledby="career-select-heading">
            <div className={styles.sectionHeader}>
              <div>
                <h2 id="career-select-heading" className={styles.sectionTitle}>
                  지금 가장 궁금한 일 고민을 골라주세요
                </h2>
                <p className={styles.sectionSub}>
                  고민을 고르면 꼭 필요한 질문 3가지를 여쭙고, 답변을 건너뛰어도 사주 기준 풀이를 바로 보실 수 있어요.
                </p>
              </div>
            </div>

            <div className={styles.topicGrid} style={{ marginTop: "18px" }}>
              {CAREER_TOPICS.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  className={styles.topicCard}
                  onClick={() => startTopicInterview(topic)}
                >
                  <span className={styles.topicIcon} aria-hidden="true">
                    {topic.icon}
                  </span>
                  <h3 className={styles.topicTitle}>{topic.title}</h3>
                  <p className={styles.topicDesc}>{topic.shortDesc}</p>
                  <span className={styles.topicArrow}>질문 3개로 맞춤 풀이 받기 →</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ===== STEP 2: 예리한 질문 3개 대화 ===== */}
        {chartId && stage === "interview" && selectedTopic && (
          <section className={styles.interviewWrap} aria-label="직업운 맞춤 질문">
            <div className={styles.interviewTopBar}>
              <div className={styles.interviewTopicBadge}>
                <span aria-hidden="true">{selectedTopic.icon}</span>
                <span>{selectedTopic.title}</span>
              </div>
              <div className={styles.interviewStepPills}>
                {selectedTopic.questions.map((_, idx) => (
                  <span
                    key={idx}
                    className={`${styles.stepPill} ${
                      idx === questionIdx
                        ? styles.stepPillActive
                        : idx < questionIdx
                          ? styles.stepPillDone
                          : ""
                    }`}
                  >
                    질문 {idx + 1}
                  </span>
                ))}
                <button
                  type="button"
                  className={styles.backLinkBtn}
                  onClick={() => {
                    setStage("select");
                    setSelectedTopic(null);
                  }}
                >
                  다른 고민 고르기
                </button>
              </div>
            </div>

            {analyzeError && (
              <div className={`${styles.statusCard} ${styles.statusCardAlert}`} role="alert">
                <span>{analyzeError}</span>
                <button
                  type="button"
                  className={styles.statusActionBtn}
                  onClick={() => void runCareerAnalysis(selectedTopic, answers, answers.length === 0)}
                >
                  풀이 다시 요청하기
                </button>
              </div>
            )}

            {/* 이미 답한 질문-답변 말풍선 */}
            {answers.length > 0 && (
              <div className={styles.answeredList}>
                {answers.map((pair, idx) => (
                  <div key={idx} className={styles.answeredPair}>
                    <div className={styles.aiBubbleSmall}>
                      Q{idx + 1}. {pair.question}
                    </div>
                    <div className={styles.userBubble}>{pair.answer}</div>
                  </div>
                ))}
              </div>
            )}

            {/* 현재 질문 카드 */}
            {selectedTopic.questions[questionIdx] && (
              <div className={styles.questionCard}>
                <span className={styles.questionMeta}>
                  질문 {questionIdx + 1} / {selectedTopic.questions.length}
                </span>
                <h2 className={styles.questionHeading}>
                  {selectedTopic.questions[questionIdx].question}
                </h2>
                <p className={styles.questionHint}>
                  {selectedTopic.questions[questionIdx].hint}
                </p>

                <div className={styles.exampleChips}>
                  {selectedTopic.questions[questionIdx].examples.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      className={styles.exampleChip}
                      onClick={() => submitInterviewAnswer(ex)}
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
                      void runCareerAnalysis(selectedTopic, answers, answers.length === 0)
                    }
                  >
                    답변 건너뛰고 사주 기준 바로 풀이 보기 →
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ===== 분석 중 로딩 ===== */}
        {chartId && stage === "analyzing" && (
          <section className={styles.loadingCard} role="status" aria-live="polite">
            <div className={styles.loadingRing} aria-hidden="true" />
            <h2 className={styles.loadingTitle}>
              만세력 원국과 말씀해 주신 상황을 함께 읽고 있어요
            </h2>
            <p className={styles.loadingDesc}>
              {selectedTopic?.title}에 맞춘 갈림길 비교와 2027년 12개월 흐름을 정리하는 중입니다…
            </p>
          </section>
        )}

        {/* ===== STEP 3: 맞춤형 직업운 리포트 ===== */}
        {chartId && stage === "report" && report && selectedTopic && (
          <div className={styles.reportStack}>
            <div className={styles.interviewTopBar}>
              <div className={styles.interviewTopicBadge}>
                <span aria-hidden="true">{selectedTopic.icon}</span>
                <span>{selectedTopic.title} · 맞춤 직업운 풀이</span>
              </div>
              <div className={styles.footerActions}>
                <button
                  type="button"
                  className={styles.backLinkBtn}
                  onClick={() => startTopicInterview(selectedTopic)}
                >
                  질문 다시 답하기
                </button>
                <button
                  type="button"
                  className={styles.backLinkBtn}
                  onClick={() => {
                    setStage("select");
                    setSelectedTopic(null);
                  }}
                >
                  다른 고민 보기
                </button>
              </div>
            </div>

            {/* 1) 핵심 한 문장 시그니처 카드 */}
            <section className={styles.coreSentenceCard}>
              <div className={styles.coreTop}>
                <span className={styles.coreBadge}>내 사주 × 현재 상황 핵심 한 문장</span>
                <button
                  type="button"
                  className={styles.askBtnLight}
                  onClick={() => pinSectionToChat("핵심 한 문장")}
                >
                  이 부분 질문하기
                </button>
              </div>
              <p className={styles.coreText}>“{report.coreSentence}”</p>
              {report.situationSummary && (
                <p className={styles.situationLine}>{report.situationSummary}</p>
              )}
            </section>

            {/* 2) 사주 × 현재 상황 상세 풀이 */}
            {report.narrative?.length > 0 && (
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>
                  <span className={styles.cardAccent} aria-hidden="true" />
                  <span>사주와 현실을 잇는 핵심 풀이</span>
                </h2>
                <button
                  type="button"
                  className={styles.askBtn}
                  onClick={() => pinSectionToChat("핵심 풀이")}
                >
                  이 부분 질문하기
                </button>
              </div>
              <div className={styles.narrativeStack}>
                {report.narrative.map((para, idx) => (
                  <p key={idx} className={styles.bodyPara}>
                    {para}
                  </p>
                ))}
              </div>
            </section>
            )}

            {/* 3) 갈림길 비교 카드 (A vs B) */}
            {(report.optionA?.label || report.optionB?.label) && (
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>
                  <span className={styles.cardAccent} aria-hidden="true" />
                  <span>{report.dilemmaTitle || "선택 갈림길 비교"}</span>
                </h2>
                <button
                  type="button"
                  className={styles.askBtn}
                  onClick={() => pinSectionToChat("선택 갈림길 비교")}
                >
                  이 부분 질문하기
                </button>
              </div>
              <div className={styles.dilemmaGrid}>
                <div className={`${styles.optionCard} ${styles.optionCardA}`}>
                  <span className={`${styles.optionTag} ${styles.optionTagA}`}>
                    선택 A · {report.optionA?.tag}
                  </span>
                  <h3 className={styles.optionTitle}>{report.optionA?.label}</h3>
                  <ul className={styles.optionPros}>
                    {(report.optionA?.pros || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                  <div className={styles.optionCaution}>
                    <strong>살펴볼 점 · </strong>
                    {report.optionA?.caution}
                  </div>
                </div>

                <div className={`${styles.optionCard} ${styles.optionCardB}`}>
                  <span className={`${styles.optionTag} ${styles.optionTagB}`}>
                    선택 B · {report.optionB?.tag}
                  </span>
                  <h3 className={styles.optionTitle}>{report.optionB?.label}</h3>
                  <ul className={styles.optionPros}>
                    {(report.optionB?.pros || []).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                  <div className={styles.optionCaution}>
                    <strong>살펴볼 점 · </strong>
                    {report.optionB?.caution}
                  </div>
                </div>
              </div>
            </section>
            )}

            {/* 4) 2027년 12개월 커리어 타임라인 */}
            {report.months?.length > 0 && (
              <section className={styles.card}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    <span className={styles.cardAccent} aria-hidden="true" />
                    <span>2027년 12개월 커리어 흐름</span>
                  </h2>
                  <button
                    type="button"
                    className={styles.askBtn}
                    onClick={() =>
                      pinSectionToChat(
                        `2027년 ${selectedMonthData?.month ?? selectedMonth}월 커리어 흐름`,
                      )
                    }
                  >
                    이 달 질문하기
                  </button>
                </div>

                <div className={styles.legendRow}>
                  <span className={styles.legendItem}>
                    <span className={`${styles.signalDot} ${styles.dotOpportunity}`} /> 기회
                  </span>
                  <span className={styles.legendItem}>
                    <span className={`${styles.signalDot} ${styles.dotSteady}`} /> 안정
                  </span>
                  <span className={styles.legendItem}>
                    <span className={`${styles.signalDot} ${styles.dotCaution}`} /> 점검
                  </span>
                </div>

                <div className={styles.monthGrid}>
                  {report.months.map((m, idx) => {
                    const selected = m.month === (selectedMonthData?.month ?? selectedMonth);
                    const meta = SIGNAL_META[m.signal] ?? SIGNAL_META.steady;
                    return (
                      <button
                        key={m.month ?? idx}
                        type="button"
                        className={`${styles.monthCell} ${selected ? styles.monthCellSelected : ""}`}
                        onClick={() => setSelectedMonth(m.month)}
                        aria-pressed={selected}
                      >
                        <span className={`${styles.signalDot} ${meta.dotClass}`} aria-hidden="true" />
                        <span className={styles.monthNum}>{m.month}월</span>
                        <span className={styles.monthKeyword}>{m.keyword}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedMonthData && (
                  <div className={styles.monthDetailBox} aria-live="polite">
                    <div className={styles.monthDetailTop}>
                      <span>
                        2027년 {selectedMonthData.month}월 · {selectedMonthData.keyword}
                      </span>
                    </div>
                    <p className={styles.monthDetailText}>{selectedMonthData.advice}</p>
                  </div>
                )}
              </section>
            )}

            {/* 5) 현실 점검 체크리스트 3가지 */}
            {report.checklist?.length > 0 && (
              <section className={styles.card}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    <span className={styles.cardAccent} aria-hidden="true" />
                    <span>지금 바로 점검할 현실 체크리스트</span>
                  </h2>
                </div>
                <div className={styles.checklist}>
                  {report.checklist.map((item, idx) => {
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
                          className={`${styles.checkBox} ${checked ? styles.checkBoxChecked : ""}`}
                          aria-hidden="true"
                        >
                          {checked ? "✓" : ""}
                        </span>
                        <div>
                          <div
                            className={`${styles.checkTitle} ${checked ? styles.checkTitleDone : ""}`}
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

            {reportStreaming && (
              <div className={styles.statusCard} role="status">
                <span>갈림길 비교와 2027년 12개월 흐름을 실시간으로 채우고 있어요…</span>
              </div>
            )}

            {/* 6) 만세력 명리 근거 (접이식 분리) */}
            {report.myeongriReason?.summary && (
              <details className={styles.reasonDetails}>
                <summary>
                  <span>▸</span>
                  <span>당신의 사주로 직업운을 이렇게 풀이했어요 (명리 근거 보기)</span>
                </summary>
                <p className={styles.reasonBody}>{report.myeongriReason.summary}</p>
                {report.myeongriReason.evidenceLabels?.length > 0 && (
                  <div className={styles.reasonTags}>
                    {report.myeongriReason.evidenceLabels.map((tag) => (
                      <span key={tag} className={styles.reasonTag}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </details>
            )}

            {/* 7) 리포트 아래 바로 이어지는 질문과 답변 */}
            {(followups.length > 0 || followupSending) && (
              <section className={styles.followupSection} aria-label="이어서 나눈 질문과 답변">
                <h2 className={styles.cardTitle}>
                  <Sparkles size={18} color="#2158dc" aria-hidden="true" />
                  <span>이어서 나눈 질문과 맞춤 답변</span>
                </h2>
                <div className={styles.followupList}>
                  {followups.map((msg) =>
                    msg.role === "user" ? (
                      <div key={msg.id} className={styles.userBubble}>
                        {msg.quotedSection && (
                          <div style={{ fontSize: "15.5px", opacity: 0.78, marginBottom: "4px" }}>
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
                      사주 원국과 방금 보신 직업운 흐름을 대조해 답변을 정리하고 있어요…
                    </div>
                  )}
                  <div ref={bottomScrollRef} />
                </div>
              </section>
            )}
          </div>
        )}

        {/* ===== 5번 서브메뉴: 내 일 고민 상담 (바로 대화형) ===== */}
        {chartId && stage === "consult" && (
          <section className={styles.followupSection} aria-label="내 일 고민 상담">
            <div className={styles.cardHeader} style={{ marginBottom: 0 }}>
              <h2 className={styles.cardTitle}>
                <Sparkles size={18} color="#2158dc" aria-hidden="true" />
                <span>내 일 고민 상담</span>
              </h2>
              <button
                type="button"
                className={styles.backLinkBtn}
                onClick={() => setStage("select")}
              >
                고민 주제별 풀이 보기
              </button>
            </div>

            {followups.length === 0 && !followupSending && (
              <div className={styles.questionCard} style={{ boxShadow: "none" }}>
                <h3 className={styles.questionHeading} style={{ marginTop: 0 }}>
                  지금 가장 걸리는 일·직장·사업 고민을 편하게 꺼내어 보세요
                </h3>
                <p className={styles.questionHint}>
                  저장된 만세력 원국을 바탕으로 현실적인 판단 기준과 타이밍을 짚어드립니다.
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
                  사주 원국과 커리어 흐름을 살펴 답변을 정리하고 있어요…
                </div>
              )}
              <div ref={bottomScrollRef} />
            </div>
          </section>
        )}
      </div>

      {/* ===== 토정비결 · 직업운 공통 초미니멀 하단 채팅창 ===== */}
      {chartId && stage !== "analyzing" && (
        <FortuneMinimalChatBar
          value={chatInput}
          onChange={setChatInput}
          onSubmit={handleMinimalBarSubmit}
          sending={followupSending}
          minLength={stage === "interview" ? 1 : 2}
          accent="navy"
          placeholder={chatPlaceholder}
          pinnedLabel={pinnedSection ?? undefined}
          onClearPin={pinnedSection ? () => setPinnedSection(null) : undefined}
          error={chatError}
          inputRef={chatInputRef}
          ariaLabel="직업운 질문 또는 답변 입력"
        />
      )}
    </article>
  );
}
