import { GoogleGenAI } from "@google/genai";
import { Lunar, Solar } from "lunar-typescript";
import fs from "fs";
import path from "path";
import { createClient } from "@/app/lib/supabase/server";
import {
  refundServiceCharge,
  unlockOrChargeService,
} from "@/app/lib/billing/coupon-wallet";

import { DAILY_PROMPT_VERSION } from "../../../lib/fortune/daily-content-version.js";

import { getSipseong } from "../../../lib/saju/sipseong.js";
import { get12un } from "../../../lib/saju/un12.js";
import { getTransitSinsal } from "../../../lib/saju/sinsal.js";
import {
  buildDayMasterLockBlock,
  inspectReasonFields,
  repairWrongDayMasterMentions,
} from "../../../lib/fortune/day-master-guard.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || "906229574147";
const LOCATION = process.env.GOOGLE_CLOUD_LOCATION || "asia-northeast1";
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const LOADING_MESSAGE = "오늘의 흐름을 꼼꼼히 살펴 오늘의 운세를 풀이하고 있습니다.";

const SECTION_KEYS = ["overall", "wealth", "workStudy", "love", "health"];
const CHEONGAN = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
const JIJI = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];

const GAN_MAP = {
  甲: "갑", 乙: "을", 丙: "병", 丁: "정", 戊: "무",
  己: "기", 庚: "경", 辛: "신", 壬: "임", 癸: "계",
};

const JI_MAP = {
  子: "자", 丑: "축", 寅: "인", 卯: "묘", 辰: "진", 巳: "사",
  午: "오", 未: "미", 申: "신", 酉: "유", 戌: "술", 亥: "해",
};

function configureGoogleCredentials() {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return;

  const serviceAccountJson = process.env.GCP_SERVICE_ACCOUNT_KEY;
  if (serviceAccountJson) {
    try {
      JSON.parse(serviceAccountJson);
    } catch {
      throw new Error("GCP_SERVICE_ACCOUNT_KEY가 올바른 JSON 형식이 아닙니다.");
    }

    const temporaryKeyPath = path.join("/tmp", "service-account-key.json");
    fs.writeFileSync(temporaryKeyPath, serviceAccountJson, {
      encoding: "utf8",
      mode: 0o600,
    });
    process.env.GOOGLE_APPLICATION_CREDENTIALS = temporaryKeyPath;
    return;
  }

  const localKeyPath = path.join(process.cwd(), "config", "service-account-key.json");
  if (!fs.existsSync(localKeyPath)) {
    throw new Error("Google Cloud 서비스 계정 키 파일을 찾을 수 없습니다.");
  }
  process.env.GOOGLE_APPLICATION_CREDENTIALS = localKeyPath;
}

function getTodayInKorea() {
  const parts = new Intl.DateTimeFormat("en-US", {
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

function parseDate(dateText) {
  if (typeof dateText !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    throw new Error("날짜는 YYYY-MM-DD 형식이어야 합니다.");
  }

  const [year, month, day] = dateText.split("-").map(Number);
  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() + 1 !== month ||
    checkDate.getUTCDate() !== day
  ) {
    throw new Error("존재하지 않는 날짜입니다.");
  }
  return { year, month, day };
}

function getDayPillarDirect(year, month, day) {
  const base = Date.UTC(2000, 0, 1);
  const target = Date.UTC(year, month - 1, day);
  const differenceInDays = Math.round((target - base) / 86400000);
  const index = ((54 + differenceInDays) % 60 + 60) % 60;
  return { gan: CHEONGAN[index % 10], ji: JIJI[index % 12] };
}

function unwrapStoredChart(chartData) {
  if (!chartData || typeof chartData !== "object" || Array.isArray(chartData)) return null;
  return chartData.chart && typeof chartData.chart === "object"
    ? chartData.chart
    : chartData;
}

function validateSaju(saju) {
  if (!saju || typeof saju !== "object" || Array.isArray(saju)) {
    throw new Error("DB에 저장된 만세력 데이터가 없습니다.");
  }

  for (const pillarName of ["year", "month", "day"]) {
    const pillar = saju[pillarName];
    if (!pillar || !CHEONGAN.includes(pillar.gan) || !JIJI.includes(pillar.ji)) {
      throw new Error(`DB 만세력의 ${pillarName} 기둥 정보가 올바르지 않습니다.`);
    }
  }
}

const BRANCH_MAIN_GAN = {
  자: "계", 축: "기", 인: "갑", 묘: "을", 진: "무", 사: "병",
  오: "정", 미: "기", 신: "경", 유: "신", 술: "무", 해: "임",
};

const STEM_HAP_PAIRS = [
  ["갑", "기", "갑기합(토)"], ["을", "경", "을경합(금)"], ["병", "신", "병신합(수)"],
  ["정", "임", "정임합(목)"], ["무", "계", "무계합(화)"],
];
const STEM_CHUNG_PAIRS = [
  ["갑", "경", "갑경충"], ["을", "신", "을신충"], ["병", "임", "병임충"], ["정", "계", "정계충"],
];
const BRANCH_YUKHAP_PAIRS = [
  ["자", "축", "자축합"], ["인", "해", "인해합"], ["묘", "술", "묘술합"],
  ["진", "유", "진유합"], ["사", "신", "사신합"], ["오", "미", "오미합"],
];
const BRANCH_CHUNG_PAIRS = [
  ["자", "오", "자오충"], ["축", "미", "축미충"], ["인", "신", "인신충"],
  ["묘", "유", "묘유충"], ["진", "술", "진술충"], ["사", "해", "사해충"],
];
const BRANCH_HYUNG_PAIRS = [
  ["인", "사", "인사형"], ["사", "신", "사신형"], ["인", "신", "인신형"],
  ["축", "술", "축술형"], ["술", "미", "술미형"], ["축", "미", "축미형"],
  ["자", "묘", "자묘형"],
];
const BRANCH_SELF_HYUNG = new Set(["진", "오", "유", "해"]);
const BRANCH_PA_PAIRS = [
  ["자", "유", "자유파"], ["묘", "오", "묘오파"], ["인", "해", "인해파"],
  ["사", "신", "사신파"], ["진", "축", "진축파"], ["술", "미", "술미파"],
];
const BRANCH_HAE_PAIRS = [
  ["자", "미", "자미해"], ["축", "오", "축오해"], ["인", "사", "인사해"],
  ["묘", "진", "묘진해"], ["신", "해", "신해해"], ["유", "술", "유술해"],
];
const BRANCH_BANHAP_PAIRS = [
  ["인", "오", "인오 반합(화)"], ["오", "술", "오술 반합(화)"],
  ["사", "유", "사유 반합(금)"], ["유", "축", "유축 반합(금)"],
  ["신", "자", "신자 반합(수)"], ["자", "진", "자진 반합(수)"],
  ["해", "묘", "해묘 반합(목)"], ["묘", "미", "묘미 반합(목)"],
];

function matchPair(a, b, pairs) {
  for (const [x, y, label] of pairs) {
    if ((a === x && b === y) || (a === y && b === x)) return label;
  }
  return null;
}

function computeTransitRelations(saju, dayPillar, hasValidBirthHour) {
  const natalPillars = [
    { key: "year", label: "년주", pillar: saju.year },
    { key: "month", label: "월주", pillar: saju.month },
    { key: "day", label: "일주", pillar: saju.day },
    ...(hasValidBirthHour && saju.hour ? [{ key: "hour", label: "시주", pillar: saju.hour }] : []),
  ];

  const stemRelations = [];
  const branchRelations = [];

  for (const item of natalPillars) {
    const gan = item.pillar?.gan;
    const ji = item.pillar?.ji;
    if (gan) {
      const sHap = matchPair(gan, dayPillar.gan, STEM_HAP_PAIRS);
      if (sHap) stemRelations.push({ targetPillar: item.label, type: "천간합", label: `${item.label} 천간 ${sHap}` });
      const sChung = matchPair(gan, dayPillar.gan, STEM_CHUNG_PAIRS);
      if (sChung) stemRelations.push({ targetPillar: item.label, type: "천간충", label: `${item.label} 천간 ${sChung}` });
    }
    if (ji) {
      const yukhap = matchPair(ji, dayPillar.ji, BRANCH_YUKHAP_PAIRS);
      if (yukhap) branchRelations.push({ targetPillar: item.label, type: "육합", label: `${item.label} 지지 ${yukhap}` });
      const banhap = matchPair(ji, dayPillar.ji, BRANCH_BANHAP_PAIRS);
      if (banhap) branchRelations.push({ targetPillar: item.label, type: "반합", label: `${item.label} 지지 ${banhap}` });
      const chung = matchPair(ji, dayPillar.ji, BRANCH_CHUNG_PAIRS);
      if (chung) branchRelations.push({ targetPillar: item.label, type: "충", label: `${item.label} 지지 ${chung}` });
      const hyung = matchPair(ji, dayPillar.ji, BRANCH_HYUNG_PAIRS);
      if (hyung) branchRelations.push({ targetPillar: item.label, type: "형", label: `${item.label} 지지 ${hyung}` });
      if (ji === dayPillar.ji && BRANCH_SELF_HYUNG.has(ji)) {
        branchRelations.push({ targetPillar: item.label, type: "자형", label: `${item.label} 지지 ${ji}${ji} 자형` });
      }
      const pa = matchPair(ji, dayPillar.ji, BRANCH_PA_PAIRS);
      if (pa) branchRelations.push({ targetPillar: item.label, type: "파", label: `${item.label} 지지 ${pa}` });
      const hae = matchPair(ji, dayPillar.ji, BRANCH_HAE_PAIRS);
      if (hae) branchRelations.push({ targetPillar: item.label, type: "해", label: `${item.label} 지지 ${hae}` });
    }
  }

  return {
    dayBranchMainGan: BRANCH_MAIN_GAN[dayPillar.ji] || "",
    dayBranchSipseong: BRANCH_MAIN_GAN[dayPillar.ji]
      ? getSipseong(saju.day.gan, BRANCH_MAIN_GAN[dayPillar.ji])
      : "",
    stemRelations,
    branchRelations,
    hasDayBranchClash: branchRelations.some((r) => r.targetPillar === "일주" && (r.type === "충" || r.type === "형")),
    hasDayBranchHarmony: branchRelations.some((r) => r.targetPillar === "일주" && (r.type === "육합" || r.type === "반합")),
  };
}

function buildTarget(dateText, saju, gender, birthTimeUnknown = false) {
  const { year, month, day } = parseDate(dateText);
  const solar = Solar.fromYmdHms(year, month, day, 12, 0, 0);
  const lunar = Lunar.fromSolar(solar);
  const bazi = lunar.getEightChar();
  const seasonTerm = lunar.getPrevJieQi(true)?.getName?.() || "";

  const yearPillar = {
    gan: GAN_MAP[bazi.getYearGan()] || bazi.getYearGan(),
    ji: JI_MAP[bazi.getYearZhi()] || bazi.getYearZhi(),
  };
  const monthPillar = {
    gan: GAN_MAP[bazi.getMonthGan()] || bazi.getMonthGan(),
    ji: JI_MAP[bazi.getMonthZhi()] || bazi.getMonthZhi(),
  };
  const dayPillar = getDayPillarDirect(year, month, day);

  const hasValidBirthHour =
    !birthTimeUnknown && CHEONGAN.includes(saju.hour?.gan) && JIJI.includes(saju.hour?.ji);

  const transitSinsal = getTransitSinsal(
    {
      yearGan: saju.year.gan,
      yearJi: saju.year.ji,
      monthGan: saju.month.gan,
      monthJi: saju.month.ji,
      dayGan: saju.day.gan,
      dayJi: saju.day.ji,
      hourGan: hasValidBirthHour ? saju.hour.gan : undefined,
      hourJi: hasValidBirthHour ? saju.hour.ji : undefined,
      gender,
    },
    { gan: dayPillar.gan, ji: dayPillar.ji, type: "iljin" },
  );

  const blockingWarnings = (transitSinsal.warnings || []).filter(
    (warning) => !String(warning).includes("성별이 없어"),
  );
  if (blockingWarnings.length > 0) {
    throw new Error(`오늘 신살 계산 입력 검증 실패: ${blockingWarnings.join(" / ")}`);
  }

  const transitRelations = computeTransitRelations(saju, dayPillar, hasValidBirthHour);

  return {
    date: dateText,
    timezone: "Asia/Seoul",
    seasonTerm,
    pillars: { year: yearPillar, month: monthPillar, day: dayPillar },
    daySipseong: getSipseong(saju.day.gan, dayPillar.gan),
    dayBranchMainGan: transitRelations.dayBranchMainGan,
    dayBranchSipseong: transitRelations.dayBranchSipseong,
    dayUn12: get12un(saju.day.gan, dayPillar.ji),
    transitRelations,
    sinsal: transitSinsal.items.map((item) => item.name),
    sinsalDetails: transitSinsal.items,
    sinsalVersion: transitSinsal.version,
    sinsalWarnings: transitSinsal.warnings || [],
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validateSectionShape(section, key) {
  if (!isPlainObject(section)) throw new Error(`Gemini 응답에 ${key} 항목이 없습니다.`);
  if (!Number.isFinite(Number(section.score))) {
    throw new Error(`Gemini 응답의 ${key}.score 형식이 올바르지 않습니다.`);
  }
  if (!isNonEmptyString(section.title) || !isNonEmptyString(section.description)) {
    throw new Error(`Gemini 응답의 ${key} 제목 또는 풀이가 누락되었습니다.`);
  }
  if (!isPlainObject(section.detail)) {
    throw new Error(`Gemini 응답의 ${key}.detail 항목이 누락되었습니다.`);
  }
  if (!isNonEmptyString(section.detail.reason) || !isNonEmptyString(section.detail.flow)) {
    throw new Error(`Gemini 응답의 ${key} 상세 근거 또는 흐름이 누락되었습니다.`);
  }
  if (
    !Array.isArray(section.detail.goodActions) ||
    section.detail.goodActions.length === 0 ||
    section.detail.goodActions.some((item) => !isNonEmptyString(item)) ||
    !Array.isArray(section.detail.avoidActions) ||
    section.detail.avoidActions.length === 0 ||
    section.detail.avoidActions.some((item) => !isNonEmptyString(item))
  ) {
    throw new Error(`Gemini 응답의 ${key} 실천·주의 항목 형식이 올바르지 않습니다.`);
  }
}

function validateFortuneShape(fortune) {
  if (!isPlainObject(fortune)) throw new Error("Gemini 운세 결과가 올바른 객체가 아닙니다.");
  for (const key of SECTION_KEYS) validateSectionShape(fortune[key], key);

  if (!isPlainObject(fortune.dailyInsight)) {
    throw new Error("Gemini 응답에 dailyInsight가 없습니다.");
  }
  for (const key of ["headline", "scene", "reason", "caution", "prescription", "keyword"]) {
    if (!isNonEmptyString(fortune.dailyInsight[key])) {
      throw new Error(`Gemini 응답의 dailyInsight.${key}가 누락되었습니다.`);
    }
  }
  if (
    !Array.isArray(fortune.dailyInsight.doActions) ||
    fortune.dailyInsight.doActions.length === 0 ||
    fortune.dailyInsight.doActions.some((item) => !isNonEmptyString(item))
  ) {
    throw new Error("Gemini 응답의 dailyInsight.doActions 형식이 올바르지 않습니다.");
  }
  if (
    !Array.isArray(fortune.dailyInsight.dontActions) ||
    fortune.dailyInsight.dontActions.length === 0 ||
    fortune.dailyInsight.dontActions.some((item) => !isNonEmptyString(item))
  ) {
    throw new Error("Gemini 응답의 dailyInsight.dontActions 형식이 올바르지 않습니다.");
  }
  if (!Number.isFinite(Number(fortune.dailyInsight.moodScore))) {
    throw new Error("Gemini 응답의 dailyInsight.moodScore 형식이 올바르지 않습니다.");
  }
  validateExtrasShape(fortune);
}

function validateExtrasShape(fortune) {
  if (!isNonEmptyString(fortune.luckyColor)) {
    throw new Error("Gemini 응답에 행운의 색이 없습니다.");
  }
  if (
    !Array.isArray(fortune.luckyNumbers) ||
    fortune.luckyNumbers.length !== 1 ||
    fortune.luckyNumbers.some((number) => !Number.isFinite(Number(number)))
  ) {
    throw new Error("Gemini extras.value.luckyNumbers는 숫자 1개를 담은 배열이어야 합니다. 예: [3]. 0개 또는 여러 개를 반환하지 마세요.");
  }
  if (!isNonEmptyString(fortune.recommendedActivity)) {
    throw new Error("Gemini 응답에 추천 활동이 없습니다.");
  }
}

function buildStreamingPrompt(saju, target) {
  return `당신은 제공된 정통 명리학 데이터를 바탕으로 오늘 하루를 10초 안에 감 잡을 수 있게 짚어주는 현실적인 라이프 내비게이터입니다. 매일 들어와도 "어제와 다르다, 오늘 내 하루를 딱 짚어줬다"는 느낌이 들도록, 아래 입력된 오늘 일진의 십성·지지 본기·원국과의 합충형파해·12운성·신살 차이를 생생하게 반영해 NDJSON 7줄로 응답하세요.

${buildDayMasterLockBlock(saju, { iljinPillar: target.pillars.day })}

[DB에 저장된 사용자 만세력 원국]
${JSON.stringify(saju, null, 2)}

[오늘 일진 및 원국 상호작용 기준]
${JSON.stringify(target, null, 2)}

[계산 결과 사용 원칙]
1. 위 DB 원국과 오늘 흐름 데이터(daySipseong, dayBranchSipseong, dayUn12, transitRelations, sinsal)는 코드가 계산한 입력값입니다. 값을 새로 계산하거나 바꾸지 마세요.
2. 입력에 명시된 관계만 근거로 사용하세요. 입력에 없는 합·충·형·파·해나 용신·희신을 지어내거나 사용자 직업·재산·일정을 단정하지 마세요.
3. 같은 분석으로 본문·조언·근거를 작성하고, "빨리 움직여라"와 "기다려라"처럼 서로 모순되는 지시를 넣지 마세요.

[반복감 제거 & 차별화 핵심 규칙 - 매우 중요]
1. 오늘 날짜의 핵심 변화(천간 십성 + 지지 본기 십성 + 원국과의 합/충/형/파/해 유무)에 따라 하루의 톤과 강약을 분명하게 달리하세요.
   - 일주·월주에 충·형·파·해나 상관·편관 자극이 크면: 말조심, 일정 변수, 충동 소비/확답 경계 등 '신중·방어' 중심으로 짚고 점수도 과감히 차별화(예: 55~70점대)하세요.
   - 육합·반합이나 식신·정재·정관·정인 흐름이 매끄러우면: 먼저 연락·제안·실행·실속 챙기기 등 '추진·기회' 중심으로 짚으세요(예: 78~90점대).
   - 특별한 충돌이나 큰 자극이 없으면: 억지로 사건을 만들지 말고 "무난하게 루틴 챙길 날"처럼 편안한 안정·회복 톤으로 안내하세요(예: 72~78점대).
2. 다음 같은 뻔한 상투어 반복을 피하세요: "차분히 정리하면 도움이 됩니다", "균형을 유지하세요", "무리하지 말고 신중하게 판단하세요", "긍정적인 에너지를 느껴보세요". 대신 메신저 답장, 결제 버튼, 회의 발언, 미뤄둔 연락, 점심 후 산책 같은 구체적인 일상 장면으로 쓰세요.
3. 5개 분야(overall, wealth, workStudy, love, health)가 같은 조언을 말만 바꿔 반복하지 않도록 역할을 철저히 분리하세요:
   - overall: 하루 전체의 분위기와 오늘의 승부수
   - wealth: 지갑·결제·정산·거래·소비 심리
   - workStudy: 업무·집중력·보고·협업·마감 타이밍
   - love: 가족·연인·동료와의 말투·연락·거리감
   - health: 컨디션·긴장 부위·수면·식습관·휴식 리듬
4. 점수(score)는 5개 분야를 모두 70~75점으로 비슷하게 깔지 말고, 오늘 일진에 따라 유독 좋은 분야(80~92)와 조심할 분야(55~68)의 편차를 자연스럽게 주세요.

[어휘 분리 규칙 - 절대 엄수]
1. title, description, advice, detail.flow, detail.goodActions, detail.avoidActions, recommendedActivity와 dailyInsight의 쉬운 본문 필드(keyword, headline, scene, reason, caution, prescription, doActions, dontActions)에는 명리학 전문용어와 한자를 절대 쓰지 마세요.
   - 금지 예시: 일간, 일진, 천간, 지지, 오행, 십성, 비견, 겁재, 식신, 상관, 편재, 정재, 편관, 정관, 편인, 정인, 년주, 월주, 일주, 시주, 원국, 경금, 신금, 임수, 계수, 사신합, 육합, 반합, 충, 형, 파, 해, 12운성, 신살, 한자 일체.
2. 명리학 전문용어와 한자는 오직 아래 두 곳에만 작성하세요:
   - 각 분야 detail.reason (분야별 '이렇게 풀이했어요')
   - dailyInsight.basis ('오늘 좋은 일' 카드 아래 '이렇게 풀이했어요')
3. dailyInsight.reason vs dailyInsight.basis 구분 가이드:
   - dailyInsight.reason(쉬운 본문): 명리 용어 없이 "내 생각과 아이디어가 자연스럽게 빛나는 날이에요. 혼자 끙끙대기보다 주변과 의견을 나눌 때 일이 훨씬 수월하게 풀립니다."처럼 일상어로만 작성하세요.
   - dailyInsight.basis('이렇게 풀이했어요' 명리 근거): 반드시 위 [본인 일간·일주 절대 고정]에 명시된 실제 본인 일간과 오늘 일진의 실제 천간·지지·십성·합충만 사용해 1~2문장으로 작성하세요. 본인 일간을 다른 천간(예: 음양 쌍 혼동)으로 바꾸거나 입력에 없는 합·충을 지어내면 안 됩니다.

[필드별 작성 가이드 (화면 UX 연동)]
1. dailyInsight.keyword (상단 하루 성격 판정 배지 · 14자 이내): 직관적인 한 마디 (예: "오늘은 말조심해야 하는 날", "먼저 움직이면 풀리는 날", "무난하게 루틴 챙길 날", "지갑 닫고 점검할 날").
2. dailyInsight.headline (28자 이내): 오늘 핵심을 찌르는 생생한 한 줄 제목.
3. dailyInsight.scene (2~3문장): 오늘 하루가 체감상 어떤 흐름으로 흘러가는지 쉬운 생활 장면으로 요약.
4. dailyInsight.reason (1~2문장 · 화면 '오늘 좋은 일' 쉬운 본문): 일반인이 한눈에 쏙쏙 이해하도록 오늘 잘 풀리거나 기회가 생기는 상황을 쉬운 일상어로만 작성하세요. (명리 용어·한자 절대 금지!)
5. dailyInsight.basis (1~2문장 · 화면 '오늘 좋은 일' 아래 '이렇게 풀이했어요' 명리 근거): dailyInsight.reason이 나온 명리학적 근거(오늘 일진, 십성, 합·충·형·파·해, 12운성, 신살 등 실제 입력값만 사용)를 쉬운 뜻과 곁들여 작성하세요.
6. dailyInsight.doActions (배열 2개, 각 42자 이내): '하면 좋은 것(Do)' 구체적 행동 2가지.
7. dailyInsight.caution (1~2문장 · 화면 '오늘 조심할 일' 쉬운 본문): 오늘 가장 피해야 할 지뢰나 실수 상황(명리 용어 금지).
8. dailyInsight.dontActions (배열 2개, 각 42자 이내): '피해야 할 것(Don't)' 구체적 행동 2가지.
9. dailyInsight.prescription (1문장): '오늘의 작은 제안' 핵심 문장.
10. 각 섹션 description은 2문단(문단 사이는 \\n\\n), 총 3~4문장으로 생활감 있게 작성하세요. title은 20자 이내, detail.flow는 1문장, goodActions와 avoidActions는 각 1개(45자 이내)로 작성하세요.
11. 행운의 색은 한국어 색상명(예: 깊은 남색, 에메랄드 그린, 따뜻한 베이지 등), luckyNumbers는 1~9 또는 1~45 중 숫자 1개 배열(예: [4]), recommendedActivity는 일상에서 바로 할 수 있는 구체적 행동 1가지로 작성하세요.
12. 미래 사건·질병·손실을 단정하거나 사주만으로 투자·대출·계약 결정을 지시하지 마세요.

[스트리밍 출력 형식 - NDJSON 7줄]
각 줄의 type은 section, dailyInsight, extras만 사용합니다. 마크다운 코드블록(\`\`\`)이나 부가 설명 없이 아래 JSON 객체 7개를 정확히 한 줄에 하나씩 출력하세요.
1. {"type":"section","key":"overall","value":{"score":0,"title":"","description":"","detail":{"reason":"","flow":"","goodActions":[""],"avoidActions":[""]}}}
2. {"type":"section","key":"wealth","value":{"score":0,"title":"","description":"","detail":{"reason":"","flow":"","goodActions":[""],"avoidActions":[""]}}}
3. {"type":"section","key":"workStudy","value":{"score":0,"title":"","description":"","detail":{"reason":"","flow":"","goodActions":[""],"avoidActions":[""]}}}
4. {"type":"section","key":"love","value":{"score":0,"title":"","description":"","detail":{"reason":"","flow":"","goodActions":[""],"avoidActions":[""]}}}
5. {"type":"section","key":"health","value":{"score":0,"title":"","description":"","detail":{"reason":"","flow":"","goodActions":[""],"avoidActions":[""]}}}
6. {"type":"dailyInsight","value":{"headline":"","scene":"","reason":"","basis":"","caution":"","prescription":"","doActions":["",""],"dontActions":["",""],"keyword":"","moodScore":3}}
7. {"type":"extras","value":{"luckyColor":"","luckyNumbers":[0],"recommendedActivity":"","advice":"","caution":"","timeFlow":[],"cautions":[]}}

score는 0~100 정수, moodScore는 1~5 정수로 작성하세요.`;
}

function extractCompleteJsonObjects(input) {
  let source = input.replace(/^\s*```(?:json|ndjson)?\s*/i, "");
  const objects = [];

  while (source.length > 0) {
    const start = source.indexOf("{");
    if (start < 0) return { objects, rest: source };
    source = source.slice(start);

    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;

    for (let index = 0; index < source.length; index += 1) {
      const character = source[index];

      if (inString) {
        if (escaped) escaped = false;
        else if (character === "\\") escaped = true;
        else if (character === '"') inString = false;
        continue;
      }

      if (character === '"') inString = true;
      else if (character === "{") depth += 1;
      else if (character === "}") {
        depth -= 1;
        if (depth === 0) {
          end = index + 1;
          break;
        }
      }
    }

    if (end < 0) return { objects, rest: source };
    objects.push(source.slice(0, end));
    source = source.slice(end);
  }

  return { objects, rest: source };
}

function applyGeminiEvent(fortune, event) {
  if (!isPlainObject(event) || !isNonEmptyString(event.type)) {
    throw new Error("Gemini 스트리밍 응답의 형식이 올바르지 않습니다.");
  }

  if (event.type === "section") {
    if (!SECTION_KEYS.includes(event.key)) {
      throw new Error(`Gemini가 알 수 없는 운세 영역(${event.key})을 반환했습니다.`);
    }
    validateSectionShape(event.value, event.key);
    fortune[event.key] = event.value;
    return { type: "section", key: event.key, value: event.value };
  }

  if (event.type === "dailyInsight") {
    if (!isPlainObject(event.value)) throw new Error("Gemini의 핵심 풀이 형식이 올바르지 않습니다.");
    fortune.dailyInsight = event.value;
    return { type: "dailyInsight", value: event.value };
  }

  if (event.type === "extras") {
    if (!isPlainObject(event.value)) throw new Error("Gemini의 행운 포인트 형식이 올바르지 않습니다.");
    Object.assign(fortune, event.value);
    return { type: "extras", value: event.value };
  }

  throw new Error(`Gemini가 알 수 없는 응답 유형(${event.type})을 반환했습니다.`);
}

const PLAIN_FIELD_JARGON_REGEX =
  /(일간|일진|천간|지지|오행|십성|십신|비견|겁재|식신|상관|편재|정재|편관|정관|편인|정인|년주|월주|일주(?!일)|시주|원국|용신|희신|기신|신살|12운성|십이운성|육합|반합|삼합|방합|자형|천간합|천간충|갑목|을목|병화|정화|무토|기토|경금|신금|임수|계수|갑기합|을경합|병신합|정임합|무계합|갑경충|을신충|병임충|정계충|자축합|인해합|묘술합|진유합|사신합|오미합|자오충|축미충|인신충|묘유충|진술충|사해충|인사형|사신형|인신형|축술형|술미형|축미형|자묘형|자유파|묘오파|인해파|사신파|진축파|술미파|자미해|축오해|인사해|묘진해|신해해|유술해|[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥])/;

function collectTodayDayMasterMismatches(fortune, saju) {
  const entries = [
    { field: "dailyInsight.basis", text: fortune?.dailyInsight?.basis || "" },
    ...SECTION_KEYS.map((key) => ({
      field: `${key}.detail.reason`,
      text: fortune?.[key]?.detail?.reason || "",
    })),
  ];
  return inspectReasonFields(entries, saju?.day?.gan, saju?.day?.ji);
}

function repairTodayFortuneDayMaster(fortune, saju) {
  if (!fortune || !saju?.day?.gan) return fortune;
  if (typeof fortune.dailyInsight?.basis === "string") {
    fortune.dailyInsight.basis = repairWrongDayMasterMentions(
      fortune.dailyInsight.basis,
      saju.day.gan,
      saju.day.ji,
    );
  }
  for (const key of SECTION_KEYS) {
    if (typeof fortune?.[key]?.detail?.reason === "string") {
      fortune[key].detail.reason = repairWrongDayMasterMentions(
        fortune[key].detail.reason,
        saju.day.gan,
        saju.day.ji,
      );
    }
  }
  return fortune;
}

function findJargonInDailyPlainFields(dailyInsight) {
  if (!isPlainObject(dailyInsight)) return null;
  const fields = [
    ["keyword", dailyInsight.keyword],
    ["headline", dailyInsight.headline],
    ["scene", dailyInsight.scene],
    ["reason", dailyInsight.reason],
    ["caution", dailyInsight.caution],
    ["prescription", dailyInsight.prescription],
    ["doActions", Array.isArray(dailyInsight.doActions) ? dailyInsight.doActions.join(" ") : ""],
    ["dontActions", Array.isArray(dailyInsight.dontActions) ? dailyInsight.dontActions.join(" ") : ""],
  ];
  for (const [name, value] of fields) {
    const match = String(value || "").match(PLAIN_FIELD_JARGON_REGEX);
    if (match) return `${name}: "${match[0]}"`;
  }
  return null;
}

async function generateGeminiFortune(ai, saju, target, send, signal) {
  let lastError = null;
  let previousOutput = "";
  const prompt = buildStreamingPrompt(saju, target);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    signal.throwIfAborted();
    if (attempt > 0) {
      send({ type: "reset" });
      send({
        type: "status",
        stage: "retrying",
        message: LOADING_MESSAGE,
      });
    }

    let currentOutput = "";
    try {
      const modelStream = await ai.models.generateContentStream({
        model: MODEL,
        contents: attempt > 0 && previousOutput ? [
          { role: "user", parts: [{ text: prompt }] },
          { role: "model", parts: [{ text: previousOutput }] },
          { role: "user", parts: [{ text: `이전 응답이 검증을 통과하지 못했습니다. 오류: ${lastError?.message}\n위 문제를 바로잡아 NDJSON 7줄 전체를 처음부터 다시 작성하세요. 첫 5줄은 type=section, key는 overall·wealth·workStudy·love·health 순서입니다. 6번째는 dailyInsight, 7번째는 extras입니다. extras.value.luckyNumbers는 직접 선택한 숫자 하나를 담은 배열입니다. 모든 항목의 실제 풀이와 필수 필드를 채우고 일반 본문(dailyInsight.reason 등)은 쉬운 일상어로만 쓰고, 전문 근거는 detail.reason과 dailyInsight.basis에만 작성하세요. 설명이나 코드블록은 추가하지 마세요.` }] },
        ] : prompt,
        config: {
          thinkingConfig: { thinkingBudget: 0 },
          abortSignal: signal,
          temperature: 0.55,
          maxOutputTokens: 12288,
        },
      });
      signal.throwIfAborted();

      const fortune = {};
      let buffer = "";
      let parsedEventCount = 0;
      const receivedEvents = new Set();

      const parseObject = (jsonObject) => {
        signal.throwIfAborted();
        const modelEvent = JSON.parse(jsonObject);
        if (!["section", "dailyInsight", "extras"].includes(modelEvent?.type)) {
          throw new Error(`Gemini 응답의 type은 section, dailyInsight, extras 중 하나여야 합니다. 받은 type=${String(modelEvent?.type)}.${SECTION_KEYS.includes(modelEvent?.type) ? ` 이 항목은 type=section, key=${modelEvent.type}으로 작성하세요.` : ""}`);
        }
        const eventId = modelEvent.type === "section" ? `section:${modelEvent.key}` : modelEvent.type;
        if (receivedEvents.has(eventId)) throw new Error(`Gemini 응답에 ${eventId} 항목이 중복되었습니다. 5개 영역과 dailyInsight, extras를 각각 한 번만 작성하세요.`);
        if (modelEvent.type === "extras") validateExtrasShape(modelEvent.value || {});
        const clientEvent = applyGeminiEvent(fortune, modelEvent);
        receivedEvents.add(eventId);
        parsedEventCount += 1;
        send(clientEvent);
      };

      for await (const chunk of modelStream) {
        signal.throwIfAborted();
        const text = chunk.text || "";
        if (!text) continue;
        currentOutput += text;
        buffer += text;
        const extracted = extractCompleteJsonObjects(buffer);
        buffer = extracted.rest;
        for (const jsonObject of extracted.objects) parseObject(jsonObject);
      }

      signal.throwIfAborted();
      const finalExtracted = extractCompleteJsonObjects(buffer);
      for (const jsonObject of finalExtracted.objects) parseObject(jsonObject);
      const unparsed = finalExtracted.rest.replace(/```\s*$/i, "").trim();
      if (unparsed) {
        throw new Error("Gemini 응답의 JSON 형식을 읽지 못했습니다.");
      }
      if (parsedEventCount !== 7) {
        throw new Error("Gemini 응답 항목이 누락되었습니다.");
      }

      fortune.date = target.date;
      fortune.dayPillar = `${target.pillars.day.gan}${target.pillars.day.ji}`;
      validateFortuneShape(fortune);
      const dayMasterMismatches = collectTodayDayMasterMismatches(fortune, saju);
      if (attempt === 0) {
        if (dayMasterMismatches.length > 0) {
          const detail = dayMasterMismatches
            .slice(0, 3)
            .map((m) => `${m.field}에서 '${m.found}'로 잘못 표기(실제 본인 일간/일주: ${m.expected})`)
            .join(", ");
          throw new Error(`명리 근거('이렇게 풀이했어요')에 본인 일간/일주 오표기가 감지되었습니다: ${detail}. 반드시 저장된 원국의 실제 본인 일간(${saju.day.gan})·일주(${saju.day.gan}${saju.day.ji})로 정확히 바로잡아 다시 작성하세요.`);
        }
        const jargonHit = findJargonInDailyPlainFields(fortune.dailyInsight);
        if (jargonHit) {
          throw new Error(`dailyInsight 쉬운 본문에 명리학 전문용어(${jargonHit})가 포함되었습니다. 전문용어는 dailyInsight.basis에만 옮겨 쓰고, reason·scene·caution·headline·prescription·doActions·dontActions·keyword는 쉬운 일상어로만 다시 작성하세요.`);
        }
        if (!isNonEmptyString(fortune.dailyInsight?.basis)) {
          throw new Error("dailyInsight.basis(오늘 좋은 일의 명리 근거)가 누락되었습니다. dailyInsight.basis에 근거를 1~2문장으로 채워 주세요.");
        }
      } else if (dayMasterMismatches.length > 0) {
        console.warn("오늘의 운세 일간 오표기 자동 보정 적용:", dayMasterMismatches);
        repairTodayFortuneDayMaster(fortune, saju);
      }
      return fortune;
    } catch (error) {
      if (signal.aborted || error?.name === "AbortError" || error?.code === "ERR_INVALID_STATE") {
        throw error;
      }
      if ([400, 401, 403, 404].includes(Number(error?.status))) throw error;
      previousOutput = currentOutput;
      lastError = error;
    }
  }

  throw new Error(
    lastError instanceof Error
      ? `${lastError.message} 다시 시도해 주세요.`
      : "Gemini 운세 생성에 실패했습니다. 다시 시도해 주세요.",
  );
}

function collectContent(fortune) {
  return [
    fortune.dailyInsight?.headline,
    fortune.dailyInsight?.scene,
    fortune.dailyInsight?.reason,
    fortune.overall?.title,
    fortune.overall?.description,
    fortune.wealth?.title,
    fortune.wealth?.description,
    fortune.workStudy?.title,
    fortune.workStudy?.description,
    fortune.love?.title,
    fortune.love?.description,
    fortune.health?.title,
    fortune.health?.description,
    fortune.recommendedActivity,
    fortune.advice,
  ].filter(Boolean).join("\n\n");
}

function createNdjsonResponse(producer, requestSignal) {
  const encoder = new TextEncoder();
  const abortController = new AbortController();
  const signal = abortController.signal;
  let closed = false;
  let streamController;

  const detach = () => requestSignal?.removeEventListener("abort", onRequestAbort);
  const close = () => {
    detach();
    if (closed) return;
    closed = true;
    try {
      streamController.close();
    } catch {
      abortController.abort();
    }
  };
  const onRequestAbort = () => {
    abortController.abort();
    close();
  };
  const stream = new ReadableStream({
    start(controller) {
      streamController = controller;
      requestSignal?.addEventListener("abort", onRequestAbort, { once: true });
      if (requestSignal?.aborted) {
        onRequestAbort();
        return;
      }

      const send = (event) => {
        signal.throwIfAborted();
        if (closed) throw new DOMException("응답 연결이 종료되었습니다.", "AbortError");
        const data = encoder.encode(`${JSON.stringify(event)}\n`);
        try {
          controller.enqueue(data);
        } catch {
          closed = true;
          detach();
          abortController.abort();
          throw new DOMException("응답 연결이 종료되었습니다.", "AbortError");
        }
      };

      void (async () => {
        try {
          await producer(send, signal);
        } catch (error) {
          if (signal.aborted || error?.name === "AbortError") return;
          console.error("오늘의 운세 스트리밍 오류:", error);
          try {
            send({
              type: "error",
              error: error instanceof Error ? error.message : "Gemini 운세 생성에 실패했습니다. 다시 시도해 주세요.",
            });
          } catch {
            // 오류 안내를 보내는 사이에도 클라이언트가 이탈할 수 있습니다.
          }
        } finally {
          close();
        }
      })();
    },
    cancel() {
      closed = true;
      detach();
      abortController.abort();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

function jsonError(error, status) {
  return Response.json({ success: false, error }, { status });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const chartId = String(body?.chartId || "").trim();
    if (!chartId) return jsonError("만세력 ID가 없습니다. 만세력을 다시 계산해 주세요.", 400);

    const targetDate = body?.date || getTodayInKorea();
    parseDate(targetDate);
    if (targetDate > getTodayInKorea()) {
      return jsonError("내일의 운세는 한국 시간 기준 자정부터 확인할 수 있습니다.", 403);
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return jsonError("로그인이 필요합니다.", 401);

    const { data: ownedChart, error: chartError } = await supabase
      .from("saju_charts")
      .select("id, birth_profile_id, engine_version, chart_data")
      .eq("id", chartId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (chartError) throw chartError;
    if (!ownedChart) return jsonError("본인의 만세력 정보를 찾을 수 없습니다.", 403);

    const saju = unwrapStoredChart(ownedChart.chart_data);
    validateSaju(saju);

    const profilePromise = ownedChart.birth_profile_id
      ? supabase
          .from("birth_profiles")
          .select("id, profile_name, gender, birth_date, birth_time, birth_time_unknown")
          .eq("id", ownedChart.birth_profile_id)
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null });

    const existingPromise = supabase
      .from("saju_interpretations")
      .select("id, structured_result, quality_status, generation_status, prompt_version, model_name, input_snapshot, created_at")
      .eq("user_id", user.id)
      .eq("saju_chart_id", ownedChart.id)
      .eq("interpretation_type", "daily")
      .eq("period_key", targetDate)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    const [profileResult, existingResult] = await Promise.all([profilePromise, existingPromise]);
    if (profileResult.error) throw profileResult.error;
    if (existingResult.error) throw existingResult.error;

    const storedEnvelope = ownedChart.chart_data?.birthProfile || {};
    const profile = profileResult.data || storedEnvelope;
    const gender = profile?.gender || saju.gender || "";
    const birthTimeUnknown = Boolean(
      profile?.birth_time_unknown ?? profile?.birthTimeUnknown ?? false,
    );
    const target = buildTarget(targetDate, saju, gender, birthTimeUnknown);
    const existingInterpretation = existingResult.data || null;

    const cachedFortune = existingInterpretation?.structured_result;

    const cacheMatches =
      existingInterpretation?.prompt_version === DAILY_PROMPT_VERSION &&
      existingInterpretation?.model_name === MODEL &&
      existingInterpretation?.generation_status === "completed" &&
      existingInterpretation?.input_snapshot?.target?.sinsalVersion ===
        target.sinsalVersion;

    if (cacheMatches) {
      try {
        validateFortuneShape(cachedFortune);
        if (!isNonEmptyString(cachedFortune?.dailyInsight?.basis)) {
          throw new Error("캐시된 오늘의 운세에 명리 근거(basis)가 누락되어 재생성합니다.");
        }
        const cachedMismatches = collectTodayDayMasterMismatches(cachedFortune, saju);
        if (cachedMismatches.length > 0) {
          console.warn("캐시된 오늘의 운세 일간 불일치 감지 -> 재생성:", cachedMismatches);
          throw new Error("캐시된 오늘의 운세 일간 불일치로 재생성합니다.");
        }
        return createNdjsonResponse(async (send) => {
          send({ type: "status", stage: "cache", message: LOADING_MESSAGE });
          send({
            type: "complete",
            promptVersion: DAILY_PROMPT_VERSION,
            fortune: cachedFortune,
            target,
            interpretationId: existingInterpretation.id,
            reused: true,
          });
        }, request.signal);
      } catch {
        // 형식이 깨진 저장 결과는 표시하지 않고 Gemini에 새로 요청합니다.
      }
    }

    // 새 오늘의 운세 생성 직전 쿠폰 검증/차감 (같은 날·같은 사주는 재열람 무료)
    const billingResult = await unlockOrChargeService(supabase, {
      serviceCode: "today_fortune",
      targetKey: `chart:${ownedChart.id}:${targetDate}`,
      description: `오늘의 운세 열람 (${targetDate})`,
    });
    if (!billingResult.ok) {
      return Response.json(
        {
          success: false,
          code: billingResult.errorCode || "INSUFFICIENT_BALANCE",
          error: `오늘의 운세 열람에 ${billingResult.required.toLocaleString("ko-KR")}원이 필요하지만, 현재 사용 가능한 잔액이 ${billingResult.available.toLocaleString("ko-KR")}원입니다. 충전금·쿠폰 메뉴에서 충전해 주세요.`,
          required: billingResult.required,
          available: billingResult.available,
        },
        { status: 402 },
      );
    }

    const chargedTxId = billingResult.transactionId;
    if (request.signal?.aborted) {
      if (chargedTxId) {
        await refundServiceCharge(supabase, chargedTxId, "요청 취소로 인한 쿠폰 자동 복구");
      }
      return jsonError("요청이 취소되었습니다.", 499);
    }

    return createNdjsonResponse(async (send, signal) => {
      let refunded = false;
      const refundIfNeeded = async (reason) => {
        if (!chargedTxId || refunded) return;
        refunded = true;
        await refundServiceCharge(supabase, chargedTxId, reason);
      };

      try {
        send({
          type: "status",
          stage: "generating",
          message: LOADING_MESSAGE,
        });

        configureGoogleCredentials();
        const ai = new GoogleGenAI({
          vertexai: true,
          project: PROJECT_ID,
          location: LOCATION,
        });

        const fortune = await generateGeminiFortune(ai, saju, target, send, signal);
        signal.throwIfAborted();

        const interpretationPayload = {
          user_id: user.id,
          saju_chart_id: ownedChart.id,
          interpretation_type: "daily",
          period_key: target.date,
          title: fortune.dailyInsight.headline || fortune.overall.title,
          content: collectContent(fortune),
          structured_result: fortune,
          model_name: MODEL,
          prompt_version: DAILY_PROMPT_VERSION,
          engine_version: ownedChart.engine_version || "manseryeok-v1",
          input_snapshot: {
            chartId: ownedChart.id,
            target,
            source: "saju_charts.chart_data",
          },
          generation_status: "completed",
          quality_status: "validated",
          is_training_approved: false,
          user_consent_for_improvement: false,
        };

        const saveQuery = existingInterpretation
          ? supabase
              .from("saju_interpretations")
              .update(interpretationPayload)
              .eq("id", existingInterpretation.id)
              .eq("user_id", user.id)
          : supabase.from("saju_interpretations").insert(interpretationPayload);

        const { data: saved, error: saveError } = await saveQuery.select("id").single();
        if (saveError) throw saveError;

        send({
          type: "complete",
          promptVersion: DAILY_PROMPT_VERSION,
          fortune,
          target,
          interpretationId: saved.id,
          reused: false,
          billing: {
            charged: billingResult.charged,
            alreadyUnlocked: billingResult.alreadyUnlocked,
            wallet: billingResult.wallet,
          },
        });
      } catch (err) {
        await refundIfNeeded(
          signal.aborted || err?.name === "AbortError"
            ? "오늘의 운세 요청 취소로 인한 쿠폰 자동 복구"
            : "오늘의 운세 생성 오류로 인한 쿠폰 자동 복구",
        );
        throw err;
      }
    }, request.signal);
  } catch (error) {
    console.error("오늘의 운세 API 오류:", error);
    return jsonError(
      error instanceof Error ? error.message : "오늘의 운세 분석 중 오류가 발생했습니다.",
      500,
    );
  }
}