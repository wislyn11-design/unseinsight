import { recordUnifiedChatTurn } from "@/app/lib/fortune/unified-chat-db.js";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/app/lib/supabase/server";
import { createNdjsonStreamResponse } from "@/app/lib/fortune/gemini-stream";
import {
  buildDayMasterLockBlock,
  buildServerNatalSummary,
  inspectReasonFields,
  normalizeGan,
  normalizeJi,
  repairWrongDayMasterMentions,
} from "@/app/lib/fortune/day-master-guard";

export const runtime = "nodejs";
export const maxDuration = 90;

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const LOCATION = process.env.GOOGLE_CLOUD_LOCATION || "asia-northeast1";
const TARGET_YEAR = 2027;
const WEALTH_PROMPT_VERSION = "wealth-v2";
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30일 자동 갱신 주기

function isWithinCacheTtl(createdAt) {
  if (!createdAt) return false;
  const ts = new Date(createdAt).getTime();
  return Number.isFinite(ts) && Date.now() - ts < CACHE_TTL_MS;
}
const WEALTH_CACHE_KEYS = {
  lifetime: "wealth-lifetime",
  timing: `wealth-timing-${TARGET_YEAR}`,
};

function createGeminiClient() {
  const key = process.env.GCP_SERVICE_ACCOUNT_KEY;
  const localKeyFile = join(process.cwd(), "config", "service-account-key.json");
  const googleAuthOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS
    ? undefined
    : key
      ? { credentials: JSON.parse(key) }
      : existsSync(localKeyFile)
        ? { keyFile: localKeyFile }
        : undefined;
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GOOGLE_CLOUD_PROJECT || "906229574147",
    location: LOCATION,
    googleAuthOptions,
  });
}

function isValidCachedWealthReport(mode, report) {
  if (!report || typeof report !== "object") return false;
  if (mode === "lifetime") {
    return (
      typeof report.coreSentence === "string" &&
      report.coreSentence.trim().length > 0 &&
      typeof report.vesselType === "string" &&
      Array.isArray(report.narrative) &&
      report.narrative.length > 0 &&
      Array.isArray(report.decades) &&
      report.decades.length > 0
    );
  }
  if (mode === "timing") {
    return (
      typeof report.coreSentence === "string" &&
      report.coreSentence.trim().length > 0 &&
      Array.isArray(report.months) &&
      report.months.length === 12
    );
  }
  return false;
}

function collectWealthContent(mode, report) {
  if (!report || typeof report !== "object") return "";
  if (mode === "lifetime") {
    return [
      report.coreSentence,
      report.vesselType,
      report.vesselSubtitle,
      ...(Array.isArray(report.narrative) ? report.narrative : []),
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  if (mode === "timing") {
    return [
      report.coreSentence,
      report.yearHighlight,
      ...(Array.isArray(report.months)
        ? report.months.map((m) => `${m.month}월(${m.keyword}): ${m.incomeTip}`)
        : []),
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  return String(report.coreSentence || "");
}

async function saveWealthCache({
  supabase,
  existingId,
  userId,
  chartId,
  engineVersion,
  mode,
  periodKey,
  pillarsLabel,
  report,
}) {
  const payload = {
    user_id: userId,
    saju_chart_id: chartId,
    interpretation_type: "overall",
    period_key: periodKey,
    title:
      (typeof report?.coreSentence === "string" && report.coreSentence.trim().slice(0, 180)) ||
      (mode === "timing" ? `${TARGET_YEAR}년 재물 타이밍` : "평생 재물사주"),
    content: collectWealthContent(mode, report),
    structured_result: report,
    model_name: MODEL,
    prompt_version: WEALTH_PROMPT_VERSION,
    engine_version: engineVersion || "v1",
    input_snapshot: {
      chartId,
      mode,
      targetYear: TARGET_YEAR,
      pillarsLabel,
      source: "wealth-api",
    },
    generation_status: "completed",
    quality_status: "validated",
    is_training_approved: false,
    user_consent_for_improvement: false,
    created_at: new Date().toISOString(),
  };

  try {
    const query = existingId
      ? supabase
          .from("saju_interpretations")
          .update(payload)
          .eq("id", existingId)
          .eq("user_id", userId)
      : supabase.from("saju_interpretations").insert(payload);

    const { error } = await query;
    if (error) {
      console.error("재물운 DB 캐시 저장 오류", { mode, message: error.message });
    }
  } catch (err) {
    console.error("재물운 DB 캐시 저장 예외", { mode, message: err?.message });
  }
}

function jsonError(error, status = 400) {
  return Response.json({ success: false, error }, { status });
}

function extractProfile(chart) {
  return Array.isArray(chart?.birth_profiles)
    ? chart.birth_profiles[0]
    : chart?.birth_profiles;
}

function getCustomerName(profile) {
  const name = typeof profile?.profile_name === "string" ? profile.profile_name.trim() : "";
  return ["내 사주", "다른 사람"].includes(name) ? "" : name;
}

function formatPillar(p) {
  if (!p) return "미상";
  const gan = p.gan || p.stem || p.heavenlyStem || "";
  const ji = p.ji || p.branch || p.earthlyBranch || "";
  const ganTenGod = p.ganTenGod || p.stemTenGod || p.tenGodGan || "";
  const jiTenGod = p.jiTenGod || p.branchTenGod || p.tenGodJi || "";
  const core = gan || ji ? `${gan}${ji}` : "미상";
  const extras = [ganTenGod, jiTenGod].filter(Boolean).join("/");
  return extras ? `${core}(${extras})` : core;
}

function summarizeChartForWealth(chart) {
  const raw = chart?.chart_data ?? {};
  const natal = raw.chart ?? raw;
  const profile = extractProfile(chart) ?? {};

  const pillars = {
    year: formatPillar(natal.year),
    month: formatPillar(natal.month),
    day: formatPillar(natal.day),
    hour: formatPillar(natal.hour),
  };

  const compactExtras = {};
  const candidateKeys = [
    "dayMaster",
    "ilgan",
    "oheng",
    "fiveElements",
    "elementCounts",
    "tenGods",
    "sipsin",
    "strength",
    "yongshin",
    "heeshin",
    "daeun",
    "currentDaeun",
    "saeun",
    "shinsal",
    "relations",
  ];
  for (const key of candidateKeys) {
    if (natal[key] !== undefined) compactExtras[key] = natal[key];
    else if (raw[key] !== undefined) compactExtras[key] = raw[key];
  }

  let extraJson = "";
  try {
    extraJson = JSON.stringify(compactExtras);
    if (extraJson.length > 3600) extraJson = `${extraJson.slice(0, 3600)}...`;
  } catch {
    extraJson = "{}";
  }

  const dayGan = normalizeGan(natal.day?.gan || natal.day?.stem);
  const dayJi = normalizeJi(natal.day?.ji || natal.day?.branch);
  return {
    name: getCustomerName(profile),
    gender: profile.gender || raw.gender || "",
    birthDate: profile.birth_date || profile.solar_date || raw.birthDate || "",
    dayGan,
    dayJi,
    dayMasterLock: buildDayMasterLockBlock(natal),
    serverNatalSummary: buildServerNatalSummary(natal, TARGET_YEAR),
    pillars,
    pillarsLabel: `년주 ${pillars.year} · 월주 ${pillars.month} · 일주 ${pillars.day} · 시주 ${pillars.hour}`,
    extraJson,
  };
}

const LIFETIME_SCHEMA = {
  type: "object",
  required: [
    "coreSentence",
    "vesselType",
    "vesselSubtitle",
    "vesselTraits",
    "narrative",
    "earnWay",
    "leakHole",
    "decades",
    "myeongriReason",
  ],
  properties: {
    coreSentence: { type: "string" },
    vesselType: { type: "string" },
    vesselSubtitle: { type: "string" },
    vesselTraits: { type: "array", items: { type: "string" } },
    narrative: { type: "array", items: { type: "string" } },
    earnWay: {
      type: "object",
      required: ["title", "points", "tip"],
      properties: {
        title: { type: "string" },
        points: { type: "array", items: { type: "string" } },
        tip: { type: "string" },
      },
    },
    leakHole: {
      type: "object",
      required: ["title", "points", "tip"],
      properties: {
        title: { type: "string" },
        points: { type: "array", items: { type: "string" } },
        tip: { type: "string" },
      },
    },
    decades: {
      type: "array",
      items: {
        type: "object",
        required: ["ageRange", "score", "tag", "title", "detail"],
        properties: {
          ageRange: { type: "string" },
          score: { type: "integer" },
          tag: { type: "string" },
          title: { type: "string" },
          detail: { type: "string" },
        },
      },
    },
    myeongriReason: {
      type: "object",
      required: ["summary", "evidenceLabels"],
      properties: {
        summary: { type: "string" },
        evidenceLabels: { type: "array", items: { type: "string" } },
      },
    },
  },
};

const BLOCK_SCHEMA = {
  type: "object",
  required: [
    "coreSentence",
    "situationSummary",
    "blockCauses",
    "mainLeak",
    "narrative",
    "checklist",
    "myeongriReason",
  ],
  properties: {
    coreSentence: { type: "string" },
    situationSummary: { type: "string" },
    blockCauses: {
      type: "array",
      items: {
        type: "object",
        required: ["label", "percent", "level", "desc"],
        properties: {
          label: { type: "string" },
          percent: { type: "integer" },
          level: { type: "string", enum: ["높음", "보통", "낮음"] },
          desc: { type: "string" },
        },
      },
    },
    mainLeak: {
      type: "object",
      required: ["title", "detail"],
      properties: {
        title: { type: "string" },
        detail: { type: "string" },
      },
    },
    narrative: { type: "array", items: { type: "string" } },
    checklist: {
      type: "array",
      items: {
        type: "object",
        required: ["title", "detail"],
        properties: {
          title: { type: "string" },
          detail: { type: "string" },
        },
      },
    },
    myeongriReason: {
      type: "object",
      required: ["summary", "evidenceLabels"],
      properties: {
        summary: { type: "string" },
        evidenceLabels: { type: "array", items: { type: "string" } },
      },
    },
  },
};

const TIMING_SCHEMA = {
  type: "object",
  required: [
    "coreSentence",
    "yearHighlight",
    "bestMonths",
    "cautionMonths",
    "months",
    "myeongriReason",
  ],
  properties: {
    coreSentence: { type: "string" },
    yearHighlight: { type: "string" },
    bestMonths: { type: "array", items: { type: "integer" } },
    cautionMonths: { type: "array", items: { type: "integer" } },
    months: {
      type: "array",
      items: {
        type: "object",
        required: ["month", "signal", "keyword", "incomeTip", "cautionTip", "actionTip"],
        properties: {
          month: { type: "integer" },
          signal: { type: "string", enum: ["opportunity", "steady", "caution"] },
          keyword: { type: "string" },
          incomeTip: { type: "string" },
          cautionTip: { type: "string" },
          actionTip: { type: "string" },
        },
      },
    },
    myeongriReason: {
      type: "object",
      required: ["summary", "evidenceLabels"],
      properties: {
        summary: { type: "string" },
        evidenceLabels: { type: "array", items: { type: "string" } },
      },
    },
  },
};

const FOLLOWUP_SCHEMA = {
  type: "object",
  required: ["answer", "reason", "followUps"],
  properties: {
    answer: { type: "string" },
    reason: { type: "string" },
    followUps: { type: "array", items: { type: "string" } },
  },
};

function parseGeminiJson(response) {
  const raw = (response.text ?? "").trim();
  const wrapped = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw);
  return JSON.parse(wrapped?.[1] ?? raw);
}

const COMMON_SAFETY_RULES = `[필수 작성 규칙]
1. 제공된 만세력 사주 원국을 절대 임의로 재계산하지 말고, 있는 그대로 해석 근거로 삼으세요.
2. "재물복이 없는 사주입니다" 같은 단정·낙인이나 "무조건 횡재합니다", "주식·코인·복권으로 대박 납니다" 같은 과장 예언은 절대 금지합니다.
   대신 "돈이 가장 잘 붙는 구조", "놓치기 쉬운 누수 습관", "시기별 공격과 방어의 기준"으로 현실적이고 신뢰감 있게 안내하세요.
3. 고객이 읽는 본문(myeongriReason / reason을 제외한 모든 필드)에는 정재·편재·비겁·식상·관성·인성·신강·신약·용신·충·합·官·財 같은 명리 전문 용어나 한자를 절대 쓰지 말고, 누구나 바로 이해하는 생활 언어로 풀어 쓰세요.
4. 모든 명리학적 근거(일간, 십성, 오행 균형, 대운, ${TARGET_YEAR}년 정미년 세운 등)는 오직 myeongriReason(또는 reason) 필드에만 정리하세요.`;

function buildLifetimePrompt(chartSummary) {
  return `당신은 운세인사이트의 사주 기반 평생 재물운 전문 상담가입니다.
아래 만세력 사주 원국을 바탕으로 고객의 '평생 재물사주 & 전성기'를 깊이 있고 현실적으로 풀이하세요.

${COMMON_SAFETY_RULES}

[항목별 작성 가이드]
- coreSentence: 이 사주의 재물 본질을 꿰뚫는 한 문장 (따옴표 제외).
- vesselType: 나의 재물 그릇 유형 이름 (예: "신뢰로 쌓아 올리는 전문 축적형", "기획과 흐름을 타는 확장형" 등 8~18자).
- vesselSubtitle: 재물 그릇 유형을 쉽게 설명하는 1~2문장.
- vesselTraits: 이 그릇의 핵심 특징 3개 (각 1문장).
- narrative: 서로 다른 관점의 3개 문단:
  1) 타고난 재물복의 결(돈이 들어오는 기본 구조)
  2) 돈을 크게 불리는 현실 방식(수입을 키우는 레버리지)
  3) 자산을 오래 지키기 위한 핵심 운영 원칙
- earnWay: 돈이 붙는 길 (title, 구체적 포인트 3개 points, 핵심 팁 tip 1문장).
- leakHole: 돈이 새기 쉬운 구멍 (title, 현실적 누수 포인트 3개 points, 방지 팁 tip 1문장).
- decades: 반드시 "20대", "30대", "40대", "50대", "60대", "70대+" 순서대로 6개 항목 작성.
  - score는 48~96 사이의 정수로 대운 흐름의 기복이 분명히 드러나게 배분 (전성기 1~2구간은 85~96).
  - tag는 "기반", "축적", "확장", "전성기", "결실", "수성", "안정" 중 어울리는 2~3글자.
  - title은 해당 연령대의 재물 테마 (8~16자), detail은 2~3문장의 구체적 전략.
- myeongriReason: summary(명리 근거 3~4문장) + evidenceLabels(3~5개 짧은 태그).

${chartSummary.dayMasterLock ? `${chartSummary.dayMasterLock}

` : ""}${chartSummary.serverNatalSummary ? `${chartSummary.serverNatalSummary}

` : ""}[고객 만세력 원국]
- 이름/호칭: ${chartSummary.name || "고객님"}
- 성별: ${chartSummary.gender || "미상"}
- 생년월일: ${chartSummary.birthDate || "미상"}
- 사주 원국: ${chartSummary.pillarsLabel}
- 저장된 추가 만세력 정보: ${chartSummary.extraJson}

지정된 JSON 스키마로만 응답하세요.`;
}

function buildBlockPrompt(chartSummary, answers, skipped) {
  const answerBlock =
    !skipped && Array.isArray(answers) && answers.length > 0
      ? answers
          .map(
            (item, idx) =>
              `Q${idx + 1}. ${String(item.question || "").slice(0, 120)}\nA${idx + 1}. ${String(item.answer || "").slice(0, 220)}`,
          )
          .join("\n\n")
      : "(고객이 사전 질문을 건너뛰고 만세력 사주 원국 기준으로 돈이 막히기 쉬운 구조와 돌파구를 요청했습니다.)";

  return `당신은 운세인사이트의 사주 기반 재물 흐름 진단 전문가입니다.
아래 만세력 사주 원국과 고객의 현재 금전 상황 답변을 결합해 '지금 돈이 막힌 이유 진단' 리포트를 작성하세요.

${COMMON_SAFETY_RULES}

[항목별 작성 가이드]
- coreSentence: 지금 돈 흐름이 답답하게 느껴지는 진짜 원인과 돌파 방향을 담은 한 문장.
- situationSummary: 고객의 현재 상황과 사주 기질을 연결한 1~2문장 요약.
- blockCauses: 반드시 3개의 원인 진단 항목으로 작성 (예: "수입 구조의 한계", "보이지 않는 지출·관계 누수", "타이밍·실행 정체" 등 고객 상황에 맞춘 3가지):
  - percent는 25~92 사이의 정수 (가장 큰 원인이 분명히 드러나도록 차등 배분).
  - level은 percent에 맞춰 "높음"(70 이상), "보통"(45~69), "낮음"(44 이하) 중 선택.
  - desc는 1~2문장의 구체적 진단.
- mainLeak: 지금 당장 막아야 할 가장 큰 누수 1가지 (title + 구체적 대처 detail 2~3문장).
- narrative: 3개 문단 (현재 막힘의 핵심 구조 / 지금 시기에 절대 피해야 할 돈 실수 / 앞으로 3개월 안에 물꼬를 트는 전략).
- checklist: 이번 주 안에 바로 실행할 수 있는 현실 점검 체크리스트 3개 (title + detail).
- myeongriReason: summary(명리 근거) + evidenceLabels(3~5개 태그).

${chartSummary.dayMasterLock ? `${chartSummary.dayMasterLock}

` : ""}${chartSummary.serverNatalSummary ? `${chartSummary.serverNatalSummary}

` : ""}[고객 만세력 원국]
- 이름/호칭: ${chartSummary.name || "고객님"}
- 성별: ${chartSummary.gender || "미상"}
- 생년월일: ${chartSummary.birthDate || "미상"}
- 사주 원국: ${chartSummary.pillarsLabel}
- 저장된 추가 만세력 정보: ${chartSummary.extraJson}

[고객과의 사전 질문 대화]
${answerBlock}

지정된 JSON 스키마로만 응답하세요.`;
}

function buildTimingPrompt(chartSummary) {
  return `당신은 운세인사이트의 사주 기반 연간 재물 타이밍 전문가입니다.
아래 만세력 사주 원국을 바탕으로 '${TARGET_YEAR}년 다가오는 돈복 타이밍' 12개월 흐름을 작성하세요.

${COMMON_SAFETY_RULES}

[항목별 작성 가이드]
- coreSentence: ${TARGET_YEAR}년 한 해 재물 흐름의 큰 방향을 요약한 한 문장.
- yearHighlight: 상반기·하반기 돈복의 흐름과 공격/방어 포인트를 정리한 2~3문장.
- bestMonths: ${TARGET_YEAR}년 중 돈복·기회가 가장 크게 열리는 핵심 달 2~3개 (정수 배열, 예: [4, 9, 11]).
- cautionMonths: 지출·계약·투자에 특히 신중해야 할 주의 달 2~3개 (정수 배열, 예: [2, 7]).
- months: 반드시 1월부터 12월까지 12개 모두 순서대로 작성.
  - signal: bestMonths는 반드시 "opportunity", cautionMonths는 반드시 "caution", 나머지는 흐름에 따라 "opportunity" | "steady" | "caution" 배분.
  - keyword: 2~6글자 짧은 핵심어 (예: "수입 물꼬", "실속 축적", "지출 점검", "계약 기회").
  - incomeTip: 이 달에 돈·기회가 열리는 지점 (1~2문장).
  - cautionTip: 이 달에 조심해야 할 지출·계약·금전 함정 (1~2문장).
  - actionTip: 이 달에 바로 해보면 좋은 실천 한 가지 (1문장).
- myeongriReason: summary(${TARGET_YEAR}년 정미년 세운 및 절기월 흐름 근거) + evidenceLabels(3~5개 태그).

${chartSummary.dayMasterLock ? `${chartSummary.dayMasterLock}

` : ""}${chartSummary.serverNatalSummary ? `${chartSummary.serverNatalSummary}

` : ""}[고객 만세력 원국]
- 이름/호칭: ${chartSummary.name || "고객님"}
- 성별: ${chartSummary.gender || "미상"}
- 생년월일: ${chartSummary.birthDate || "미상"}
- 사주 원국: ${chartSummary.pillarsLabel}
- 저장된 추가 만세력 정보: ${chartSummary.extraJson}

지정된 JSON 스키마로만 응답하세요.`;
}

function buildFollowupPrompt(chartSummary, activeSection, answers, reportSummary, history, question, quotedSection) {
  const answerBlock =
    Array.isArray(answers) && answers.length > 0
      ? answers
          .map((item, idx) => `Q${idx + 1}: ${item.question} → A${idx + 1}: ${item.answer}`)
          .join("\n")
      : "없음";

  const historyBlock =
    Array.isArray(history) && history.length > 0
      ? history
          .slice(-6)
          .map((m) => `${m.role === "user" ? "고객" : "상담가"}: ${String(m.content || "").slice(0, 260)}`)
          .join("\n")
      : "없음";

  return `당신은 운세인사이트의 사주 기반 재물운 상담가입니다.
고객이 재물운 화면에서 돈·수입·지출·계약·투자 성향 등에 대해 질문했습니다.

${COMMON_SAFETY_RULES}
5. 특정 종목·코인·부동산 매수/매도 지시나 확정 수익 보장은 절대 금지하며, 사주 기질과 시기 흐름에 기반한 판단 기준·리스크 점검·실천 조언을 2~3개의 읽기 편한 문단으로 정리하세요.
6. followUps에는 이어서 물어보기 좋은 짧은 후속 질문 2개를 제안하세요.

${chartSummary.dayMasterLock ? `${chartSummary.dayMasterLock}

` : ""}${chartSummary.serverNatalSummary ? `${chartSummary.serverNatalSummary}

` : ""}[사주 원국]
- 호칭: ${chartSummary.name || "고객님"}
- 원국: ${chartSummary.pillarsLabel}
- 추가 데이터: ${chartSummary.extraJson}

[현재 보고 있는 재물운 메뉴] ${activeSection || "내 돈 고민 상담"}
[사전 진단 답변]
${answerBlock}

[방금 본 풀이 요약]
${String(reportSummary || "없음").slice(0, 950)}

[고객이 짚은 구역]
${quotedSection || "전체 재물운"}

[최근 대화 기록]
${historyBlock}

[고객의 새 질문]
${question}

지정된 JSON 스키마로만 응답하세요.`;
}

export async function POST(request) {
  const startedAt = performance.now();
  try {
    const body = await request.json().catch(() => null);
    const chartId = typeof body?.chartId === "string" ? body.chartId.trim() : "";
    const mode = ["lifetime", "block", "timing", "followup"].includes(body?.mode)
      ? body.mode
      : "lifetime";

    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(chartId)) {
      return jsonError("저장된 만세력을 먼저 선택해 주세요.", 400);
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return jsonError("로그인이 필요합니다.", 401);
    }

    const cachePeriodKey = WEALTH_CACHE_KEYS[mode] || null;
    const dbStart = performance.now();

    const chartPromise = supabase
      .from("saju_charts")
      .select("id, chart_data, engine_version, birth_profiles(*)")
      .eq("id", chartId)
      .eq("user_id", user.id)
      .maybeSingle();

    const cachePromise = cachePeriodKey
      ? supabase
          .from("saju_interpretations")
          .select(
            "id, structured_result, generation_status, prompt_version, model_name, engine_version, created_at",
          )
          .eq("user_id", user.id)
          .eq("saju_chart_id", chartId)
          .eq("interpretation_type", "overall")
          .eq("period_key", cachePeriodKey)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null });

    const [chartRes, cacheRes] = await Promise.all([chartPromise, cachePromise]);
    const dbMs = Math.round(performance.now() - dbStart);

    if (chartRes.error) throw chartRes.error;
    const chart = chartRes.data;
    if (!chart) {
      return jsonError("본인의 저장된 만세력을 찾을 수 없습니다.", 404);
    }

    const chartSummary = summarizeChartForWealth(chart);
    const existingCache = cacheRes?.error ? null : cacheRes?.data;

    // DB 캐시 히트 (30일 이내) 시 Gemini 호출 없이 즉시 반환 (약 0.2~0.3초)
    if (
      cachePeriodKey &&
      existingCache &&
      existingCache.generation_status === "completed" &&
      existingCache.prompt_version === WEALTH_PROMPT_VERSION &&
      existingCache.model_name === MODEL &&
      isWithinCacheTtl(existingCache.created_at) &&
      (!chart.engine_version ||
        !existingCache.engine_version ||
        existingCache.engine_version === chart.engine_version) &&
      isValidCachedWealthReport(mode, existingCache.structured_result) &&
      inspectReasonFields(
        [
          { field: "myeongriReason.summary", text: existingCache.structured_result?.myeongriReason?.summary || "" },
          ...(Array.isArray(existingCache.structured_result?.myeongriReason?.evidenceLabels)
            ? existingCache.structured_result.myeongriReason.evidenceLabels.map((t, i) => ({
                field: `myeongriReason.evidenceLabels[${i}]`,
                text: String(t || ""),
              }))
            : []),
        ],
        chartSummary.dayGan,
        chartSummary.dayJi,
      ).length === 0
    ) {
      const totalMs = Math.round(performance.now() - startedAt);
      return Response.json(
        {
          success: true,
          mode,
          cached: true,
          pillarsLabel: chartSummary.pillarsLabel,
          profileName: chartSummary.name,
          report: existingCache.structured_result,
        },
        {
          headers: {
            "Cache-Control": "private, no-store",
            "Server-Timing": `db;dur=${dbMs}, total;dur=${totalMs}`,
          },
        },
      );
    }

    const ai = createGeminiClient();

    const wantsStream = Boolean(body?.stream);

    const repairWealthReason = (report) => {
      if (chartSummary.dayGan && report?.myeongriReason) {
        if (typeof report.myeongriReason.summary === "string") {
          report.myeongriReason.summary = repairWrongDayMasterMentions(
            report.myeongriReason.summary,
            chartSummary.dayGan,
            chartSummary.dayJi,
          );
        }
        if (Array.isArray(report.myeongriReason.evidenceLabels)) {
          report.myeongriReason.evidenceLabels = report.myeongriReason.evidenceLabels.map((lbl) =>
            repairWrongDayMasterMentions(String(lbl || ""), chartSummary.dayGan, chartSummary.dayJi),
          );
        }
      }
      return report;
    };

    if (mode === "lifetime") {
      const contents = buildLifetimePrompt(chartSummary);
      const config = {
        responseMimeType: "application/json",
        responseSchema: LIFETIME_SCHEMA,
        temperature: 0.65,
        maxOutputTokens: 4096,
        httpOptions: { timeout: 60_000, retryOptions: { attempts: 1 } },
        ...(MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      };
      const meta = {
        mode: "lifetime",
        pillarsLabel: chartSummary.pillarsLabel,
        profileName: chartSummary.name,
      };
      const persist = async (report) => {
        await saveWealthCache({
          supabase,
          existingId: existingCache?.id || null,
          userId: user.id,
          chartId: chart.id,
          engineVersion: chart.engine_version,
          mode: "lifetime",
          periodKey: WEALTH_CACHE_KEYS.lifetime,
          pillarsLabel: chartSummary.pillarsLabel,
          report,
        });
      };

      if (wantsStream) {
        return createNdjsonStreamResponse({
          ai,
          model: MODEL,
          contents,
          config,
          meta,
          startedAt,
          dbMs,
          transformReport: repairWealthReason,
          onComplete: persist,
          errorMessage: "평생 재물사주 풀이를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        });
      }

      const aiStart = performance.now();
      const response = await ai.models.generateContent({ model: MODEL, contents, config });
      const aiMs = Math.round(performance.now() - aiStart);
      const report = repairWealthReason(parseGeminiJson(response));
      await persist(report);

      const totalMs = Math.round(performance.now() - startedAt);
      return Response.json(
        { success: true, cached: false, ...meta, report },
        {
          headers: {
            "Cache-Control": "private, no-store",
            "Server-Timing": `db;dur=${dbMs}, ai;dur=${aiMs}, total;dur=${totalMs}`,
          },
        },
      );
    }

    if (mode === "block") {
      const answers = Array.isArray(body?.answers) ? body.answers.slice(0, 5) : [];
      const skipped = Boolean(body?.skipped);
      const contents = buildBlockPrompt(chartSummary, answers, skipped);
      const config = {
        responseMimeType: "application/json",
        responseSchema: BLOCK_SCHEMA,
        temperature: 0.65,
        maxOutputTokens: 4096,
        httpOptions: { timeout: 60_000, retryOptions: { attempts: 1 } },
        ...(MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      };
      const meta = {
        mode: "block",
        pillarsLabel: chartSummary.pillarsLabel,
        profileName: chartSummary.name,
      };

      if (wantsStream) {
        return createNdjsonStreamResponse({
          ai,
          model: MODEL,
          contents,
          config,
          meta,
          startedAt,
          dbMs,
          transformReport: repairWealthReason,
          errorMessage: "재물 막힘 진단을 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        });
      }

      const aiStart = performance.now();
      const response = await ai.models.generateContent({ model: MODEL, contents, config });
      const aiMs = Math.round(performance.now() - aiStart);
      const report = repairWealthReason(parseGeminiJson(response));
      const totalMs = Math.round(performance.now() - startedAt);
      return Response.json(
        { success: true, cached: false, ...meta, report },
        {
          headers: {
            "Cache-Control": "private, no-store",
            "Server-Timing": `db;dur=${dbMs}, ai;dur=${aiMs}, total;dur=${totalMs}`,
          },
        },
      );
    }

    if (mode === "timing") {
      const contents = buildTimingPrompt(chartSummary);
      const config = {
        responseMimeType: "application/json",
        responseSchema: TIMING_SCHEMA,
        temperature: 0.65,
        maxOutputTokens: 4096,
        httpOptions: { timeout: 60_000, retryOptions: { attempts: 1 } },
        ...(MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      };
      const meta = {
        mode: "timing",
        pillarsLabel: chartSummary.pillarsLabel,
        profileName: chartSummary.name,
      };
      const transformReport = (report) => {
        if (Array.isArray(report?.months)) {
          report.months.sort((a, b) => Number(a.month) - Number(b.month));
        }
        return repairWealthReason(report);
      };
      const persist = async (report) => {
        await saveWealthCache({
          supabase,
          existingId: existingCache?.id || null,
          userId: user.id,
          chartId: chart.id,
          engineVersion: chart.engine_version,
          mode: "timing",
          periodKey: WEALTH_CACHE_KEYS.timing,
          pillarsLabel: chartSummary.pillarsLabel,
          report,
        });
      };

      if (wantsStream) {
        return createNdjsonStreamResponse({
          ai,
          model: MODEL,
          contents,
          config,
          meta,
          startedAt,
          dbMs,
          transformReport,
          onComplete: persist,
          errorMessage: "2027년 돈복 타이밍을 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        });
      }

      const aiStart = performance.now();
      const response = await ai.models.generateContent({ model: MODEL, contents, config });
      const aiMs = Math.round(performance.now() - aiStart);
      const report = transformReport(parseGeminiJson(response));
      await persist(report);

      const totalMs = Math.round(performance.now() - startedAt);
      return Response.json(
        { success: true, cached: false, ...meta, report },
        {
          headers: {
            "Cache-Control": "private, no-store",
            "Server-Timing": `db;dur=${dbMs}, ai;dur=${aiMs}, total;dur=${totalMs}`,
          },
        },
      );
    }

    // mode === "followup"
    const question = typeof body?.question === "string" ? body.question.trim().slice(0, 320) : "";
    if (question.length < 2) {
      return jsonError("질문을 2글자 이상 입력해 주세요.", 400);
    }

    const activeSection = typeof body?.activeSection === "string" ? body.activeSection.slice(0, 80) : "";
    const answers = Array.isArray(body?.answers) ? body.answers.slice(0, 5) : [];
    const reportSummary = typeof body?.reportSummary === "string" ? body.reportSummary : "";
    const history = Array.isArray(body?.history) ? body.history.slice(-8) : [];
    const quotedSection = typeof body?.quotedSection === "string" ? body.quotedSection.slice(0, 140) : "";

    const aiStart = performance.now();
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: buildFollowupPrompt(
        chartSummary,
        activeSection,
        answers,
        reportSummary,
        history,
        question,
        quotedSection,
      ),
      config: {
        responseMimeType: "application/json",
        responseSchema: FOLLOWUP_SCHEMA,
        temperature: 0.65,
        maxOutputTokens: 2048,
        httpOptions: { timeout: 45_000, retryOptions: { attempts: 1 } },
        ...(MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    });
    const aiMs = Math.round(performance.now() - aiStart);

    const parsed = parseGeminiJson(response);
    await recordUnifiedChatTurn({
      supabase,
      userId: user.id,
      chartId: chart.id,
      serviceKey: "wealth",
      question,
      headline: activeSection ? `재물운 상담 · ${activeSection}` : "재물운 상담",
      answer: parsed.answer || "",
      reason: parsed.reason || "",
      followups: Array.isArray(parsed.followUps) ? parsed.followUps.slice(0, 2) : [],
      chartData: chart.chart_data,
      profile: extractProfile(chart),
    });
    const totalMs = Math.round(performance.now() - startedAt);
    return Response.json(
      {
        success: true,
        mode: "followup",
        answer: parsed.answer || "",
        reason: chartSummary.dayGan
          ? repairWrongDayMasterMentions(parsed.reason || "", chartSummary.dayGan, chartSummary.dayJi)
          : parsed.reason || "",
        followUps: Array.isArray(parsed.followUps) ? parsed.followUps.slice(0, 2) : [],
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
          "Server-Timing": `db;dur=${dbMs}, ai;dur=${aiMs}, total;dur=${totalMs}`,
        },
      },
    );
  } catch (error) {
    console.error("재물운 API 오류", {
      name: error?.name,
      status: error?.status,
      message: error?.message,
    });
    if (Number(error?.status) === 429) {
      return jsonError("풀이 요청이 잠시 몰렸습니다. 몇 초 뒤 다시 시도해 주세요.", 429);
    }
    return jsonError("재물운 풀이를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
}
