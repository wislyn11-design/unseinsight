import "server-only";

import { getDayMasterIdentity } from "../saju/display-profile.js";
import { buildSajuFeatureSnapshot } from "../saju/feature-snapshot.js";
import { getJijanggan } from "../saju/jijanggan.js";
import { getTransitSinsalNames } from "../saju/transit-sinsal-adapter.js";
import { getSeun } from "../saju/seun.js";
import { getSipseong } from "../saju/sipseong.js";
import solarTerms from "../saju/solarTermsKASI.json";
import { getWolun } from "../saju/wolun.js";

export const TOJEONG_YEAR = 2027;
export const TOJEONG_PROMPT_VERSION = "tojeong-2027-v5";
const terms = ["소한", "입춘", "경칩", "청명", "입하", "망종", "소서", "입추", "백로", "한로", "입동", "대설"];
const yearlyKeys = ["coreSentence", "bigFlow", "firstHalf", "secondHalf"];
const categoryKeys = ["wealth", "work", "love", "home"];

export class TojeongInputError extends Error {}

function normalizeTransitChart(savedChart) {
  const chart = { ...savedChart };
  for (const key of ["year", "month", "day", "hour"]) {
    const pillar = chart[key];
    if (pillar) chart[key] = { ...pillar, gan: readings[pillar.gan] ?? pillar.gan, ji: readings[pillar.ji] ?? pillar.ji };
  }
  return chart;
}

const branchClashes = { 자: "오", 오: "자", 축: "미", 미: "축", 인: "신", 신: "인", 묘: "유", 유: "묘", 진: "술", 술: "진", 사: "해", 해: "사" };
const stemClashes = { 갑: "경", 경: "갑", 을: "신", 신: "을", 병: "임", 임: "병", 정: "계", 계: "정" };

function extractTransitSignals(chart, transit, dayStem, type) {
  const { gan, ji } = transit;
  const pillars = [chart.year, chart.month, chart.day, chart.hour].filter(Boolean);
  const names = getTransitSinsalNames(chart, { ...transit, type });
  const stemRole = getSipseong(dayStem, gan);
  const branchRole = getSipseong(dayStem, getJijanggan(ji).at(-1));
  const signals = [];
  function add(code, label, tone, basis, guidance) {
    if (basis) signals.push({ code, label, tone, basis, guidance });
  }
  add("NOBLE", "귀인운", "positive", names.filter(name => ["천을귀인", "천덕귀인", "월덕귀인"].includes(name)).join("·"), "혼자 막혔던 일은 경험 있는 사람에게 구체적으로 물어보세요.");
  const moving = names.filter(name => ["역마살", "지살"].includes(name));
  if ([chart.day?.ji, chart.month?.ji].includes(branchClashes[ji])) moving.push("일지 또는 월지와 지지 충");
  add("MOVE", "이동수", "neutral", moving.join("·"), "자리나 일정이 바뀐다면 이동 시간과 새 환경의 조건을 먼저 비교해 보세요.");
  const documents = [stemRole, branchRole].filter(role => ["정인", "편인"].includes(role));
  add("DOCUMENT", "문서운", "positive", [...new Set(documents)].join("·"), "신청이나 계약을 앞두고 있다면 필요한 서류와 마감일을 미리 확인하세요.");
  add("CAREER", "관운", "positive", stemRole === "정관" && stemRole, "새 역할을 제안받으면 맡을 범위와 결정 권한을 함께 확인하세요.");
  add("WEALTH", "재물운", "positive", ["정재", "편재"].includes(stemRole) && stemRole, "들어올 돈과 남는 돈을 구분해 비용까지 적어 보세요.");
  const speech = pillars.some(pillar => pillar.gan === stemClashes[gan]) ? "천간 충"
    : stemRole === "상관" && pillars.some(pillar => getSipseong(dayStem, pillar.gan) === "정관") ? "상관과 원국 정관" : "";
  add("SPEECH", "구설수", "caution", speech, "의견이 갈릴 때는 전달하기 전에 상대가 이해한 내용을 한 번 확인하세요.");
  const branches = new Set(pillars.map(pillar => pillar.ji));
  const tension = ["축술미", "인사신", "자묘"].find(group =>
    group.includes(ji) && [...group].every(branch => branch === ji || branches.has(branch)));
  add("CHANGE", "변동 주의", "caution", tension && (tension.length === 3 ? tension + " 삼형" : tension + "형"), "여러 일정이 겹칠 때는 한꺼번에 바꾸기보다 변경 순서를 정하세요.");
  add("COST", "손재수", "caution", stemRole === "겁재" && stemRole, "공동 지출을 앞두고 있다면 각자 부담할 금액을 먼저 정하세요.");
  const caution = signals.find(signal => signal.tone === "caution");
  const opportunity = signals.find(signal => signal.tone !== "caution");
  if (type === "wolun") return [opportunity, caution].filter(Boolean);
  return [...signals.filter(signal => signal.tone !== "caution").slice(0, caution ? 3 : 4), ...(caution ? [caution] : [])];
}

function annualSignalFacts(chart, current) {
  // This service reads the 2027 정미 transit against the saved natal pillars.
  const pillars = [chart.year, chart.month, chart.day, chart.hour].filter(Boolean);
  const branches = pillars.map(pillar => pillar.ji);
  const conflicts = [];
  if (current.ji === "미" && branches.includes("축")) {
    conflicts.push("축미충");
    if (branches.includes("술")) conflicts.push("축술미 삼형");
  }
  if (current.gan === "정" && pillars.some(pillar => pillar.gan === "계")) conflicts.push("정계충");

  const facts = [];
  if (conflicts.length) facts.push({
    factId: "TOJEONG_SAEUN_2027_CONFLICTS", label: "세운과 원국 사이의 충·형", value: conflicts, scope: "year",
  });
  const blessings = getTransitSinsalNames(chart, { ...current, type: "seun" }).filter(name => name === "천을귀인");
  if (blessings.length) facts.push({
    factId: "TOJEONG_SAEUN_2027_BLESSINGS", label: "세운에서 확인된 천을귀인", value: blessings, scope: "year",
  });
  return facts;
}

export function buildTojeongInput(chartData, engineVersion) {
  const chart = chartData?.chart ?? chartData;
  if (!chart?.day?.gan) throw new TojeongInputError("저장된 일간 정보가 없습니다. 사주 정보를 확인해 주세요.");
  const snapshot = buildSajuFeatureSnapshot(chartData, engineVersion);
  const displayIdentity = getDayMasterIdentity(chart);
  if (snapshot.validationStatus !== "validated" || !displayIdentity) {
    throw new TojeongInputError("저장된 만세력의 원국과 대운 데이터를 확인할 수 없습니다.");
  }

  const birthYear = Number(/^([0-9]{4})-\d{2}-\d{2}$/.exec(chart.solarDate || "")?.[1]);
  const age = TOJEONG_YEAR - birthYear + 1;
  const periods = snapshot.daeunFeatures.sequence;
  const applicable = periods.filter((period, index) => {
    const { startAge } = period;
    const nextStart = periods[index + 1]?.startAge;
    const endAge = period.endAge ?? (Number.isInteger(nextStart) ? nextStart - 1 : startAge + 9);
    return Number.isInteger(startAge) && startAge <= age && age <= endAge;
  });
  if (!Number.isInteger(birthYear) || applicable.length !== 1) {
    throw new TojeongInputError("저장된 양력 생년과 대운표에서 2027년 해당 대운을 확인할 수 없습니다.");
  }

  const withSipseong = ({ gan, ji }) => {
    const sipseong = getSipseong(displayIdentity.stem, gan);
    if (!sipseong || typeof ji !== "string" || !ji) throw new TojeongInputError("2027년 운세의 간지 근거를 확인할 수 없습니다.");
    return { gan, ji, sipseong };
  };
  const daeun2027 = { ...withSipseong(applicable[0]), startAge: applicable[0].startAge };
  const [previous, current] = getSeun(TOJEONG_YEAR - 1, 2);
  const branchMainStem = getJijanggan(current.ji).at(-1);
  const jiSipseong = getSipseong(displayIdentity.stem, branchMainStem);
  if (!jiSipseong) throw new TojeongInputError("세운 지지 본기의 십성을 확인할 수 없습니다.");
  const transitChart = normalizeTransitChart(chart);
  const saeun2027 = { year: TOJEONG_YEAR, ...withSipseong(current), branchMainStem, jiSipseong,
    signals: extractTransitSignals(transitChart, current, displayIdentity.stem, "seun"),
  };
  const monthly2027 = getWolun(TOJEONG_YEAR, current.gan, current.ji).map((item, index) => {
    const term = terms[index];
    const start = solarTerms[TOJEONG_YEAR]?.[term];
    if (item.month !== index + 1 || start?.month !== item.month) {
      throw new TojeongInputError("2027년 월운과 절기 시작 정보를 맞출 수 없습니다.");
    }
    const monthId = `${TOJEONG_YEAR}-${String(item.month).padStart(2, "0")}`;
    return { monthId, month: item.month, start: { term, ...start }, ...withSipseong(item), signals: extractTransitSignals(transitChart, item, displayIdentity.stem, "wolun") };
  });
  if (monthly2027.length !== 12) throw new TojeongInputError("2027년 열두 달의 월운 데이터가 필요합니다.");

  const factCatalog = snapshot.factCatalog.filter(({ factId }) => factId.startsWith("ORIGINAL_"))
    .map(({ factId, label, value }) => ({ factId, label, value, scope: "original" }));
  factCatalog.push(
    { factId: "TOJEONG_DAEUN_2027", label: "2027년 해당 대운", value: daeun2027, scope: "decade" },
    { factId: "TOJEONG_SAEUN_2027", label: "2027년 세운", value: saeun2027, scope: "year" },
    ...annualSignalFacts(transitChart, current),
    { factId: "TOJEONG_SAEUN_BEFORE_IPCHUN", label: "입춘 전 축월에 적용한 전년도 연운", value: { year: previous.year, ...withSipseong(previous) }, scope: monthly2027[0].monthId },
    ...monthly2027.map(({ monthId, ...value }) => ({ factId: `TOJEONG_MONTH_${monthId}`, label: `${value.month}월 월운`, value, scope: monthId })),
  );

  return {
    displayIdentity, originalFeatures: snapshot.originalFeatures, daeun2027, saeun2027, monthly2027, factCatalog,
    monthBasis: "절기월 (한국 시간 기준)",
    firstHalfMonths: monthly2027.slice(0, 6).map(({ monthId }) => monthId),
    secondHalfMonths: monthly2027.slice(6).map(({ monthId }) => monthId),
  };
}

export const TOJEONG_SECTIONS = ["yearlyOverview", "months", "categories"];

const monthIds = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}`);
export const chapterGroups = Object.fromEntries([
  ...yearlyKeys.map(key => [key, "yearlyOverview"]),
  ...categoryKeys.map(key => [key, "categories"]),
  ...monthIds.map(key => [key, "months"]),
]);
export const requestSections = [...TOJEONG_SECTIONS, ...Object.keys(chapterGroups)];

const outputInstructions = {
  yearlyOverview: "yearlyOverview는 coreSentence, bigFlow, firstHalf, secondHalf를 포함하며 각각은 { text: 문자열, reason: 문자열, evidenceFactIds: 문자열 배열 }입니다.",
  categories: "categories는 wealth, work, love, home을 포함하며 각각은 opportunity, caution을 갖습니다. 두 항목은 각각 { text: 문자열, reason: 문자열, evidenceFactIds: 문자열 배열 }입니다.",
  months: "months는 { monthId: 문자열, body: 문자열, reason: 문자열, evidenceFactIds: 문자열 배열 }의 배열입니다. 서버의 monthId와 순서를 그대로 사용하세요.",
};

const yearlyInstructions = {
  coreSentence: [
    "text에는 공백을 포함해 18~32자의 한 줄 제목을 쓰세요. 연도·따옴표·마침표 없이, 띄어쓰기 한 칸 뒤 '해'로 끝내세요(예: '~을 여는 해', '~을 세우는 해').",
    "토정비결 특유의 힘 있고 직관적인 서사로 쓰세요. 제목은 [변화·시련의 은유] → [귀인·전환점] → [구체적인 결실이나 새 터전]의 세 마디가 한 호흡으로 이어지는 구조입니다. '고요한 연못에 파문이 일어', '잔잔한 물결', '은은한 빛'처럼 정적이고 추상적인 정경 묘사는 쓰지 마세요. 움직임이 큰 은유와 '찾아와', '열어', '세우는', '거두는'처럼 힘 있는 동사를 쓰세요.",
    "명사 뒤에 필요한 조사(을/를, 이/가, 와/과)를 생략하지 말고, 소리 내어 읽었을 때 자연스럽게 흐르는 완전한 한국어 문장으로 쓰세요. 연결어미(~고, ~아/어, ~뒤에)도 살려 전보처럼 끊기지 않게 하세요. 나쁜 예: '거친 물살 헤쳐 귀인 만나 새 물길 여는 해'(조사가 빠져 부자연스러워요). 좋은 예: '거친 물살을 헤쳐 귀인과 새 물길을 여는 해', '비바람 뒤에 귀인이 찾아와 새 터전을 여는 해'. 32자를 넘기면 조사가 아니라 수식어를 덜어 내고, 세 마디가 한 호흡으로 매끄럽게 이어지게 하세요.",
    "한 문장 안의 비유는 한 공간으로 통일하세요. 땅의 공간이면 바람·비바람·눈보라 → 길·문·새 터전, 물의 공간이면 파도·물살 → 새 물길·나루·항구로 이으세요. 바다와 땅의 이미지를 섞지 마세요. 나쁜 예: '거친 파도 넘어 귀인 만나 단단한 터를 다지는 해'(조사를 빼서 딱딱하고, 파도와 터가 섞였어요).",
    "서버 입력의 headlineEvidence는 factCatalog를 읽는 순서입니다. 세 마디는 모두 실제 근거에서 채우세요. 첫 마디: 연간 충·형(CONFLICTS)이 있으면 흔들림·시련의 은유로, 없으면 세운 sipseong·jiSipseong이 가리키는 압박이나 변화로 쓰세요. 둘째 마디: 천을귀인(BLESSINGS)이 있으면 귀인이 찾아오는 장면으로, 없으면 근거에 있는 다른 전환점(인성이면 문서·배움, 정관이면 새 역할, 재성이면 돈의 흐름 등)으로 쓰고 '귀인'이라는 말은 쓰지 마세요. 셋째 마디: 근거가 가리키는 결실을 새 터전·문서·곳간·자리처럼 손에 잡히는 사물로 쓰세요. 근거에 없는 요소는 지어내지 마세요.",
    "CONFLICTS와 BLESSINGS가 모두 제공되면 두 근거 ID를 모두 인용하세요. 원국의 형·충·합이나 신살을 2027년 세운에 새로 생긴 관계나 신살로 해석하지 마세요. 결실은 은유로 그리고 확정된 사건처럼 쓰지 마세요.",
    "목표 톤은 ‘비바람 뒤에 귀인이 찾아와 새 터전을 여는 해’입니다. 이 리듬은 따르되 예문의 단어를 그대로 옮기지 말고, 이 사주의 근거에서 새로운 사물과 동작을 고르세요.",
    "reason에서 제목의 이미지가 어떤 근거와 연결되는지 설명하고, 그 근거의 ID를 evidenceFactIds에 넣으세요. 제목 자체에는 명리 전문어를 넣지 마세요.",
  ].join(" "),
  bigFlow: [
    "3문단 9~12문장, 480~720자로 쓰세요. 각 문단 사이는 반드시 빈 줄(\\n\\n)로 구분하세요. 세운 근거와 원국 또는 대운 근거를 함께 인용하되, 근거의 전문 명칭과 해석 과정은 reason에 쓰세요.",
    "첫 문단은 '올해의 핵심 한 문장'이 왜 이 사주의 올해 핵심인지 풀어 주는 자리예요. 서버 입력에 headline이 있으면 그 제목의 이미지를 이어받고, 없으면 headlineEvidence로 같은 구조의 흐름을 잡으세요. 제목 문장을 그대로 되풀이하지 마세요. 역술가가 사주를 펼쳐 보고 '올해 당신 앞에는 ~이 보여요'처럼 말을 꺼낸 뒤, 무엇이 먼저 흔들리거나 바뀌는지, 무엇이 전환점(도와주는 사람, 문서, 새 역할 등 근거에 있는 것)이 되는지, 그것이 어떤 결실이나 새 자리로 이어질 수 있는지를 차례로 들려주세요. 독자의 직업·직급·계약·자격증·가족 상황을 지어내지 말고 '만약 ~한다면'처럼 누구나 겪을 수 있는 조건으로 쓰세요.",
    "둘째 문단은 당신이 원래 타고난 기질이나 지금 지나는 긴 흐름(원국·대운 근거)이 올해의 흐름을 만나 어떤 힘이 되는지, 어떤 조건에서 부담으로 바뀌는지 들려주세요. 첫 문단을 다른 말로 반복하거나 새 사건을 나열하지 마세요.",
    "셋째 문단은 올해를 건너는 당신에게 건네는 당부 하나로 맺으세요. 결정을 내리기 전에 확인할 구체적인 기준 하나를 제안하고, '성실하게 노력하세요', '내실을 다지세요', '인정받을 거예요' 같은 일반론으로 끝내지 마세요.",
  ].join(" "),
  firstHalf: [
    "상반기를 2~3문단 7~10문장, 360~580자로 쓰세요. 각 문단 사이는 반드시 빈 줄(\\n\\n)로 구분하세요.",
    "첫 문단은 '봄기운이 오르는 상반기에는 ~'처럼 계절의 풍경으로 열고, 이 시기에 벌어질 법한 구체적인 상황 하나와 그때 당신이 느낄 마음(설렘·망설임·조바심·안도 등)을 장면으로 보여 주세요. 둘째 문단에서는 그 마음이 어떻게 움직이고 그 시점이 왜 갈림길이 되는지 들려주세요. 상반기 월 근거를 2~6개 인용하세요. 시그널 카드의 행동 지침을 다른 말로 되풀이하지 마세요.",
    "월 근거에서 기운이 뚜렷하게 바뀌는 달이 있으면 '입하 무렵부터는'처럼 그 달의 절기와 함께 짚고, 그 전후의 선택이 왜 달라지는지 설명하세요. 근거가 없는 달은 짚지 마세요. 입춘 전 1월에는 올해 세운을 적용하지 마세요.",
  ].join(" "),
  secondHalf: [
    "하반기를 2~3문단 7~10문장, 360~580자로 쓰세요. 각 문단 사이는 반드시 빈 줄(\\n\\n)로 구분하세요.",
    "첫 문단은 '여름 볕이 기울고 가을로 접어드는 하반기에는 ~'처럼 계절의 풍경으로 열고, 상반기에 벌여 둔 일이 어떤 모습으로 돌아오는지, 그 앞에서 당신이 느낄 마음(아쉬움·뿌듯함·초조함·홀가분함 등)을 장면으로 보여 주세요. 하반기 월 근거를 2~6개 인용하고, 이어 갈 일과 매듭지을 일이 근거에 따라 어떤 상황으로 드러나는지 그려 주세요.",
    "달을 가리킬 때는 서버 입력의 month와 start.term을 써서 '7월', '8월 입추 무렵'처럼 일상어로만 쓰세요. 정미·무신·기유 같은 간지 이름은 본문에 쓰지 말고 reason에만 쓰세요.",
    "기운이 바뀌는 달은 그 달의 절기와 함께 짚되, 변화의 근거가 희박하면 시기를 억지로 특정하지 마세요. 마지막 당부는 시그널 카드의 행동 지침(도움 청하기, 서류·마감 확인, 상대가 이해한 내용 확인, 변경 순서 정하기 등)과 다른 표현과 관점으로, 한 해를 마무리하는 마음가짐에 초점을 두세요.",
  ].join(" "),
};

const monthlyInstruction = [
  "각 달을 2문단 7~9문장으로 풀이하고 문단 사이를 빈 줄(\\n\\n)로 구분하세요. 해당 월의 TOJEONG_MONTH 근거를 인용하세요. 1월에는 입춘 전의 전년도 연운 근거를 참고하세요.",
  "첫 문단은 그 달이 시작되는 절기(start.term)의 계절 풍경으로 열고, 역술가가 짚어 주듯 그 달 월운에서 읽히는 기운을 일상어로 풀어 주세요. 절기 이름은 본문에 써도 됩니다.",
  "그 달에 signals가 있으면 그 신호를 이 달의 중심 장면으로 삼으세요. 도와줄 사람이 나타나는 장면, 자리나 일정이 옮겨지는 장면, 서류를 챙기는 장면, 말이 엇갈리는 장면, 돈이 나가는 장면처럼 보여 주고, 배지 이름(귀인운·이동수·문서운·구설수 등)을 나열하지 마세요. 행동 지침은 화면의 시그널 카드에 따로 표시되므로 본문은 그 달의 상황과 마음의 움직임을 중심으로 쓰세요.",
  "둘째 문단은 그 장면에서 당신이 해 볼 행동 하나와 미리 살필 점 하나를 들려주세요. 다른 달에도 그대로 쓸 수 있는 조언 말고 이 달의 근거에서 나온 조언을 고르세요.",
  "흐름이 평이한 달은 '숨을 고르며 정리하는 달'처럼 담담하게 말하고 억지로 길흉을 만들지 마세요.",
].join(" ");

const sectionInstructions = {
  yearlyOverview: Object.entries(yearlyInstructions).map(([key, instruction]) => `${key} — ${instruction}`).join("\n"),
  categories: [
    "분야는 wealth(돈과 재물), work(일과 직업), love(연애와 인연), home(가정과 집안)입니다. 요청된 분야마다 opportunity와 caution을 각각 2문단 4~6문장으로 쓰고 문단 사이를 빈 줄(\\n\\n)로 구분하세요. 두 항목은 같은 생활 장면을 중심으로 이어지게 쓰고 각 항목이 맡은 내용을 반복하지 마세요.",
    "opportunity 첫 문단은 '이 분야에서 올해 당신에게 보이는 것은 ~'처럼 역술가가 읽어 준 기회와 그것이 드러날 장면 하나를, 둘째 문단은 그 장면에서 기회를 붙잡는 선택을 담으세요.",
    "caution 첫 문단은 같은 장면에서 함께 생길 수 있는 부담 하나와 부담이 커지는 조건을, 둘째 문단은 결정 전에 확인할 판단 기준 하나를 담으세요. 겁을 주지 말고, 이미 벌어진 일처럼 쓰지 마세요.",
    "분야마다 해당 근거에서 설명할 수 있는 장면을 고르세요. 부담을 뒷받침할 근거가 약하면 사건을 지어내지 말고 그 장면에서 미리 확인할 조건으로 설명 범위를 좁히세요.",
  ].join(" "),
  months: monthlyInstruction,
};

function objectSchema(properties) {
  return { type: "OBJECT", properties, required: Object.keys(properties) };
}

export function tojeongResponseSchema(request) {
  const section = chapterGroups[request] ?? request;
  const string = { type: "STRING" };
  const evidenceFactIds = { type: "ARRAY", items: string };
  const text = objectSchema({ text: string, reason: string, evidenceFactIds });
  const headline = objectSchema({
    text: { ...string, description: "공백 포함 18~32자의 문학적인 한 줄 총운 제목. 명리 전문어와 끝 마침표 없이 해로 끝냅니다." },
    reason: string,
    evidenceFactIds,
  });
  const category = objectSchema({ opportunity: text, caution: text });
  const sections = {
    yearlyOverview: objectSchema(Object.fromEntries(yearlyKeys.map((key) => [key, key === "coreSentence" ? headline : text]))),
    categories: objectSchema(Object.fromEntries(categoryKeys.map((key) => [key, category]))),
    months: { type: "ARRAY", items: objectSchema({ monthId: string, body: string, reason: string, evidenceFactIds }) },
  };
  if (yearlyKeys.includes(request)) return objectSchema({ yearlyOverview: objectSchema({ [request]: request === "coreSentence" ? headline : text }) });
  if (categoryKeys.includes(request)) return objectSchema({ categories: objectSchema({ [request]: category }) });
  return objectSchema({ [section]: sections[section] });
}

// The signal cards already show each guidance line; the model sees only the signal itself so the body cannot copy it.
function withoutSignalGuidance(fact) {
  const signals = fact.value?.signals;
  if (!Array.isArray(signals)) return fact;
  return { ...fact, value: { ...fact.value, signals: signals.map(({ guidance: _guidance, ...signal }) => signal) } };
}

export function buildTojeongPrompt(input, request, context = {}) {
  const section = chapterGroups[request] ?? request;
  const { displayIdentity, monthBasis, firstHalfMonths, secondHalfMonths } = input;
  const scopes = new Set(["original", "decade", "year"]);
  if (request === monthIds[0]) scopes.delete("year");
  if (request === "firstHalf") firstHalfMonths.forEach(id => scopes.add(id));
  if (request === "secondHalf") secondHalfMonths.forEach(id => scopes.add(id));
  if (monthIds.includes(request)) scopes.add(request);
  const factCatalog = (chapterGroups[request] || section === "categories"
    ? input.factCatalog.filter(fact => scopes.has(fact.scope)) : input.factCatalog).map(withoutSignalGuidance);
  const data = { displayIdentity, monthBasis, factCatalog };
  if (request === "bigFlow" && typeof context.headline === "string" && context.headline) data.headline = context.headline;
  if (section === "yearlyOverview" && ["coreSentence", "bigFlow", section].includes(request)) {
    // Reference the verified catalog without inferring new transit relationships.
    const factIds = (scope) => factCatalog.filter((fact) => fact.scope === scope).map((fact) => fact.factId);
    data.headlineEvidence = {
      annualFlow: factIds("year"),
      decadeContext: factIds("decade"),
      natalContext: factIds("original"),
    };
  }
  const instruction = yearlyInstructions[request] ?? (monthIds.includes(request)
    ? `${request}만 작성하고 TOJEONG_MONTH_${request}를 인용하세요. ${monthlyInstruction}`
    : sectionInstructions[section]);
  const output = chapterGroups[request]
    ? `응답 스키마에 따라 ${section}에서 ${request} 한 항목만 반환하세요.`
    : outputInstructions[section];
  return `당신은 수십 년 동안 사람들의 사주를 읽어 온 노련한 역술가입니다. 서버가 검증한 만세력 근거를 앞에 펼쳐 두고, 찾아온 손님과 마주 앉아 2027년 한 해의 운을 차분히 들려주듯 토정비결 풀이를 쓰세요.

[서버 입력]
${JSON.stringify(data)}

[공통 원칙]
입력에 있는 원국·대운·세운·월운의 근거만 사용하세요. 사주를 다시 계산하거나 제공하지 않은 합·충·형·파·해, 신강·신약, 용신·기신을 추정하지 마세요.
본문은 생활에서 드러날 수 있는 경향과 실천 방법을 들려주세요. 사고·합격·이별·횡재 등 특정 사건이 일어난다고 단정하지 마세요.
각 evidenceFactIds에는 실제로 핵심 근거로 삼은 ID만 중복 없이 1~8개 골라 넣으세요. 월 근거는 해당 월 또는 그 달이 속한 반기에만 사용하세요. 입력에 월 근거가 없으면 특정 달이나 절기 무렵의 사건·변화를 제시하지 마세요. 1월을 설명할 때는 전년도 연운 근거를 사용하세요. 월의 순서와 범위는 서버가 제공한 절기 기준을 따르세요.

[화자와 말투]
독자를 '당신'이라고 부르고 처음부터 끝까지 해요체(~해요, ~예요, ~보세요)로 쓰세요. 합쇼체(~합니다)와 섞지 마세요. 단, coreSentence의 text는 문장이 아니라 '~ 해'로 끝나는 제목이므로 해요체를 쓰지 않아요.
역술가는 사주에서 읽은 것을 먼저 말하고 그 뜻을 풀어 줍니다. '올해 당신 앞에는 ~이 보여요'처럼 관찰을 말한 뒤, 그것이 생활에서 어떻게 드러나는지, 어떻게 맞이하면 좋은지를 이어서 들려주세요.
겁을 주지도, 듣기 좋은 말만 하지도 마세요. 좋은 흐름은 어떻게 붙잡을지, 조심할 흐름은 무엇을 미리 살필지를 함께 말해 주세요.
계절·날씨·길·물·불·나무·문·등불처럼 토정비결에 어울리는 자연의 이미지를 쓰되, 한 항목에서는 이미지 하나를 골라 끝까지 이어 가세요. 이미지를 쓴 다음 문장에서는 그것이 현실에서 무엇을 뜻하는지 바로 풀어 주세요.
짧은 문장으로 핵심을 말하고, 이어지는 문장에서 이유와 조건을 풀어 문장 길이에 변화를 주세요.
좋은 예: "올해는 오래 닫혀 있던 문 하나가 바람에 열리는 모습이에요. 늘 하던 방식이 어느 날 갑자기 몸에 맞지 않게 느껴질 수 있어요. 그럴 때 서둘러 문을 닫기보다, 문밖에 무엇이 있는지 한 번 내다보세요."
나쁜 예: "올해는 변화가 많은 해입니다. 역량을 최대한 발휘하는 것이 중요합니다." (풍경도 근거도 없고, 누구에게나 맞는 말입니다.)
‘역량을 최대한 발휘하세요’ 같은 상투어를 쓰지 마세요. ‘~할 수 있어요’, ‘~하는 것이 중요해요’, ‘~하는 것이 좋아요’는 한 항목에서 각각 한 번을 넘기지 말고, 같은 어미로 끝나는 문장을 두 번 연달아 쓰지 마세요.
어미는 관찰(‘~이 보여요’, ‘~이 들어와요’), 운의 판단(‘~할 운이에요’, ‘~하는 형국이에요’, ‘~이 따르는 때예요’), 예고(‘~하게 될 거예요’, ‘~면 길이 트여요’), 당부(‘~해 두세요’, ‘~부터 챙기세요’, ‘서두르지 마세요’)를 섞어 변주하세요. 무릎을 맞대고 운을 짚어 주는 역술가처럼 생생하고 힘 있는 어조로 쓰세요. 예문의 표현을 그대로 옮기지 마세요.

[올해의 주제 정하기]
모든 항목은 같은 사람의 같은 해를 이야기합니다. 항목이 따로 작성되어도 서로 어긋나지 않도록, 입력에 있는 근거만으로 다음 순서에 따라 올해의 주제를 정하세요.
1. 연간 충·형 근거(TOJEONG_SAEUN_2027_CONFLICTS)가 있으면 '흔들림과 재정비', 천을귀인 근거(TOJEONG_SAEUN_2027_BLESSINGS)가 있으면 '도움과 연결'을 주제의 축으로 삼으세요.
2. 세운의 sipseong과 jiSipseong이 가리키는 생활 영역을 올해의 무대로 삼으세요.
3. 대운의 sipseong은 올해가 놓인 10년의 배경으로, 원국 근거는 당신이 타고난 기질로만 쓰세요.
반기·월별·분야별 본문은 이 주제를 되풀이하지 말고, 그 기간과 분야에서 주제가 어떤 모습으로 드러나는지 풀어 주세요. 근거가 제한적이면 설명 범위를 좁히세요.
십성은 서버가 준 값만 아래 뜻으로 읽으세요. 비견: 나의 주관, 나란히 선 동료와 경쟁자. 겁재: 경쟁, 함께 쓰는 돈과 몫 나누기. 식신: 꾸준히 만들어 내는 일, 재능, 생활의 여유. 상관: 표현과 말, 기존 틀을 바꾸려는 마음. 편재: 크게 움직이는 돈, 넓어지는 활동 범위. 정재: 꾸준한 수입과 살림, 계획적인 관리. 편관: 무거운 책임, 압박과 도전. 정관: 역할과 직책, 규칙과 평판. 편인: 직관, 새로운 공부, 혼자 생각하는 시간. 정인: 배움과 문서, 도와주는 어른이나 기관.

[본문에 쓰지 않는 말]
본문(text, body)에는 명리 용어와 한자를 쓰지 마세요. 십성 이름(비견·겁재·식신·상관·편재·정재·편관·정관·편인·정인), 충·형·삼형, 천을귀인·천덕귀인·월덕귀인 등 신살 이름, 세운·대운·월운·원국·일주·일간·천간·지지, 간지와 오행 이름(갑목·정화·미토 등)은 reason에만 쓰세요.
같은 글자의 일상어도 검사에서 명리 용어로 걸리니 본문에서는 바꿔 쓰세요. '지지/지지를'은 '응원·뒷받침'으로, '상관이 없다'는 '관계없다'로, '정화'는 '맑게 하다'로, '일간'은 '며칠 사이'로 쓰세요.
천을귀인·천덕귀인·월덕귀인 근거가 있을 때만 본문에 일상어 '귀인'을 쓸 수 있어요. signals가 있으면 해당 기간의 근거를 생활 장면으로 풀어 쓰고, 배지 이름은 본문에 그대로 나열하지 마세요.
signals의 한 줄 행동 지침은 화면의 '올해 밀고 나가야 할 운'과 '올해 피해 가야 할 운' 카드에 따로 표시돼요. 본문에서는 그 지침을 다시 쓰지 말고, 그 시기에 벌어질 법한 구체적인 상황과 그때의 마음 흐름을 그려 주세요.
장면은 가정형으로 쓰고 독자의 직장, 가족 상황, 실제 경험을 지어내지 마세요. 긴 풀이는 문단 사이를 빈 줄(\\n\\n) 하나로 구분하세요.

[명리 근거 설명]
reason은 '당신의 사주로 토정비결을 이렇게 풀이했어요'에 표시됩니다. 본문과 같은 해요체로, 어떤 근거를 봤는지, 그 용어가 무슨 뜻인지, 그 근거가 본문의 해석과 어떻게 이어지는지 2~4문장으로 설명하세요. 명리 용어는 첫 등장에 한글과 확인 가능한 한자를 함께 쓰세요. reason에서 언급한 근거는 해당 항목의 evidenceFactIds에도 포함하세요.
대운·세운·월운의 sipseong은 천간에 붙은 값입니다. 세운의 jiSipseong은 서버가 지지 본기(branchMainStem)로 계산한 값입니다. 이 필드가 있는 경우에만 그 세운 지지의 십성을 설명하세요. 십성은 서버가 제공한 값만 사용하세요. 지지의 십성, 지장간, 오행의 강약을 새로 계산하거나 지지나 절기 시점만으로 다른 해석을 만들어내지 마세요.

[작성 지시]
${instruction}

출력 전에 본문과 reason이 같은 해석을 설명하는지, 해요체와 '당신'이라는 호칭이 끝까지 이어지는지, 본문에 명리 용어나 위의 헷갈리는 일상어가 섞이지 않았는지, 근거 범위를 벗어나거나 같은 조언이 반복되지는 않는지 확인하세요. 점검 내용은 출력하지 마세요.

[출력 형식]
마크다운이나 설명 없이 최상위 키가 "${section}" 하나인 JSON 객체만 반환하세요.
${output}`;
}

export class TojeongValidationError extends Error {
  constructor(field, reason, message) {
    super(message);
    this.name = "TojeongValidationError";
    this.field = field;
    this.reason = reason;
  }
}

const readings = {
  "日干": "일간",
  "甲木": "갑목",
  "乙木": "을목",
  "丙火": "병화",
  "丁火": "정화",
  "戊土": "무토",
  "己土": "기토",
  "庚金": "경금",
  "辛金": "신금",
  "壬水": "임수",
  "癸水": "계수",
  "比肩": "비견",
  "劫財": "겁재",
  "食神": "식신",
  "傷官": "상관",
  "偏財": "편재",
  "正財": "정재",
  "偏官": "편관",
  "正官": "정관",
  "偏印": "편인",
  "正印": "정인",
  "大運": "대운",
  "歲運": "세운",
  "月運": "월운",
  "甲": "갑",
  "乙": "을",
  "丙": "병",
  "丁": "정",
  "戊": "무",
  "己": "기",
  "庚": "경",
  "辛": "신",
  "壬": "임",
  "癸": "계",
  "子": "자",
  "丑": "축",
  "寅": "인",
  "卯": "묘",
  "辰": "진",
  "巳": "사",
  "午": "오",
  "未": "미",
  "申": "신",
  "酉": "유",
  "戌": "술",
  "亥": "해",
  "木": "목",
  "火": "화",
  "土": "토",
  "金": "금",
  "水": "수"
};
function normalizeReadingText(text) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/([가-힣]+)[ \t]*[（(]\p{Script=Han}+[）)]/gu, "$1")
    .replace(/\p{Script=Han}+/gu, word => readings[word] ??
      ([...word].every(ch => readings[ch]) ? [...word].map(ch => readings[ch]).join("") : word))
    .trim();
}

export function validateTojeongReading(result, input, request) {
  const section = chapterGroups[request] ?? request;
  const { yearlyOverview, categories, months } = result ?? {};
  const shared = input.factCatalog.filter(({ scope }) => scope === "original" || scope === "decade");
  const annual = input.factCatalog.filter(({ scope }) => scope === "year");
  const standard = [...shared, ...annual];

  function check(entry, textKey, field, allowed, required = []) {
    const raw = entry?.[textKey];
    const text = typeof raw === "string" ? normalizeReadingText(raw)
      .replace(/[（(]\s*[）)]/gu, "")
      .replace(/[（(]\p{Script=Han}+[）)]/gu, "")
      .replace(/\p{Script=Han}+/gu, "")
      .trim() : "";
    if (!text) throw new TojeongValidationError(field, "missing_text", "해당 풀이 본문이 누락되었습니다.");
    if (!/[가-힣]/u.test(text)) {
      throw new TojeongValidationError(field, "unpaired_hanja", "본문에 한글로 풀이되지 않은 한자가 남아 있습니다.");
    }
    const isHeadline = field === "yearlyOverview.coreSentence";
    const technicalTerms = text.match(/삼형|형충파해|천을귀인|천덕귀인|관인상생|식신생재|상관견관|용신|기신|십[성신]|지장간|신살|정관|편관|(?<![가-힣])(?:비견|겁재|편인|정인|식신|상관|정재|편재|일간|세운|대운)(?=(?:에게는|에게|으로|에서|은|는|이|가|을|를|에|의|과|와|도)?(?![가-힣]))|(?:[갑을병정무기경신임계][자축인묘진사오미신유술해]|[자축인묘진사오미신유술해]{2})충|(?<![가-힣])(?:갑목|을목|병화|정화|무토|기토|경금|신금|임수|계수|미토|축토|진토|술토|원국|일주|천간|지지)(?=(?:에게는|에게|으로|에서|은|는|이|가|을|를|에|의|과|와|도)?(?![가-힣]))/gu);
    if (!isHeadline && field.startsWith("yearlyOverview.") && technicalTerms) {
      const error = new TojeongValidationError(field, "technical_terms_in_body",
        `본문의 명리 전문어(${[...new Set(technicalTerms)].join(", ")})는 reason에서 설명하고 본문에서는 생활 장면과 쉬운 표현으로 다시 쓰세요.`);
      error.draft = text.slice(0, 1500);
      throw error;
    }
    if (field === "yearlyOverview.secondHalf") {
      // Only this reading's own ganji, as a standalone word, so everyday words such as '무신경' pass.
      const ganji = [input.saeun2027, input.daeun2027, ...input.monthly2027.filter(({ monthId }) => input.secondHalfMonths.includes(monthId))]
        .map(({ gan, ji }) => (readings[gan] ?? gan) + (readings[ji] ?? ji));
      const ganjiNames = text.match(new RegExp(`(?<![가-힣])(?:${[...new Set(ganji)].join("|")})(?=(?:년|월|일|운)?(?:에게는|에게|에는|으로|에서|부터|까지|은|는|이|가|을|를|에|의|과|와|도)?(?![가-힣]))`, "gu"));
      if (ganjiNames) {
        const error = new TojeongValidationError(field, "ganji_in_body",
          `본문의 간지 이름(${[...new Set(ganjiNames)].join(", ")})은 reason에만 쓰고, 본문에서는 '7월', '8월 입추 무렵'처럼 달과 절기로 다시 쓰세요.`);
        error.draft = text.slice(0, 1500);
        throw error;
      }
    }
    if (isHeadline) {
      if (text.length < 18 || text.length > 32 || text.includes("\n") ||
          /[\r\n"'“”‘’]|\d{4}년|\p{Script=Han}/u.test(raw) ||
          !/ 해$/u.test(text) || technicalTerms) {
        throw new TojeongValidationError(field, "headline_style",
          "명리 전문어·연도·따옴표 없이, 공백 포함 18~32자에 '해'로 끝나는 한 줄 제목을 다시 쓰세요.");
      }
    }
    const minLength = {
      "yearlyOverview.bigFlow": 240,
      "yearlyOverview.firstHalf": 180,
      "yearlyOverview.secondHalf": 180,
    }[field];
    if (minLength && text.length < minLength) {
      const error = new TojeongValidationError(field, "short_body",
        `현재 ${text.length}자입니다. 최소 ${minLength}자 이상이 되도록 생활 장면과 판단 기준을 보강하세요. 전문용어는 reason에만 쓰세요.`);
      error.draft = text;
      throw error;
    }
    const ids = Array.isArray(entry.evidenceFactIds) ? [...new Set(entry.evidenceFactIds)] : [];
    const maxEvidence = field === "yearlyOverview.firstHalf" || field === "yearlyOverview.secondHalf" ? 12 : 10;
    if (!ids.length || ids.length > maxEvidence) {
      throw new TojeongValidationError(field, "evidence_count", `실제로 사용한 핵심 근거 ID를 1~${maxEvidence}개 작성해야 합니다.`);
    }
    if (ids.some((id) => !allowed.some(({ factId }) => factId === id))) {
      throw new TojeongValidationError(field, "evidence_scope", "입력에 없거나 이 기간에 사용할 수 없는 근거 ID가 있습니다.");
    }
    if (required.length && !required.some(({ factId }) => ids.includes(factId))) {
      throw new TojeongValidationError(field, "missing_period_evidence", "이 기간에 해당하는 월 근거 ID가 누락되었습니다.");
    }

    if (isHeadline) {
      const signalIds = allowed.filter(fact =>
        ["TOJEONG_SAEUN_2027_CONFLICTS", "TOJEONG_SAEUN_2027_BLESSINGS"].includes(fact.factId)
      ).map(fact => fact.factId);
      if (signalIds.length === 2 && signalIds.some(id => !ids.includes(id))) {
        throw new TojeongValidationError(field, "missing_headline_signals", "변화와 조력의 연간 근거를 모두 제목에 반영하고 두 ID를 인용하세요.");
      }
    }
    if (field === "yearlyOverview.bigFlow") {
      const cited = allowed.filter(({ factId }) => ids.includes(factId));
      if (!cited.some(({ scope }) => scope === "year") ||
          !cited.some(({ scope }) => scope === "original" || scope === "decade")) {
        throw new TojeongValidationError(field, "missing_annual_context",
          "올해 세운과 원국 또는 대운 근거를 함께 인용해 주세요.");
      }
    }

    const reason = typeof entry.reason === "string" ? entry.reason.trim() : "";
    const evidenceLabels = allowed.filter(({ factId }) => ids.includes(factId)).map(({ label }) => label);
    return {
      ...entry,
      [textKey]: text,
      reason,
      evidenceLabels,
      evidenceFactIds: ids,
    };
  }
  if (section === "yearlyOverview") {
    const normalized = {};
    for (const key of yearlyKeys.includes(request) ? [request] : yearlyKeys) {
      const scope = key === "firstHalf" ? input.firstHalfMonths : key === "secondHalf" ? input.secondHalfMonths : [];
      const periodFacts = input.factCatalog.filter(({ scope: factScope }) => scope.includes(factScope));
      const monthlyFacts = periodFacts.filter(({ factId }) => factId.startsWith("TOJEONG_MONTH_"));
      normalized[key] = check(yearlyOverview?.[key], "text", `yearlyOverview.${key}`, [...standard, ...periodFacts], monthlyFacts);
    }
    return { yearlyOverview: normalized };
  }
  if (section === "categories") {
    const keys = categoryKeys.includes(request) ? [request] : categoryKeys;
    if (!categories || (keys === categoryKeys && Object.keys(categories).length !== keys.length)) {
      throw new TojeongValidationError("categories", "category_count", "재물, 일, 관계, 가정의 네 분야가 필요합니다.");
    }
    return { categories: Object.fromEntries(keys.map((key) => [
      key,
      {
        opportunity: check(categories[key]?.opportunity, "text", `categories.${key}.opportunity`, standard),
        caution: check(categories[key]?.caution, "text", `categories.${key}.caution`, standard),
      },
    ])) };
  }
  if (section === "months") {
    const expected = monthIds.includes(request) ? input.monthly2027.filter(m => m.monthId === request) : input.monthly2027;
    if (!Array.isArray(months) || months.length !== expected.length) {
      throw new TojeongValidationError("months", "month_count", "서버 입력의 모든 달을 반환해야 합니다.");
    }
    const bodies = new Set();
    return { months: months.map((entry, index) => {
      const { monthId } = expected[index];
      const field = `months.${monthId}`;
      if (entry?.monthId !== monthId) throw new TojeongValidationError(field, "month_order", "서버 입력의 달과 순서를 그대로 사용해야 합니다.");
      const monthFacts = input.factCatalog.filter(({ scope }) => scope === monthId);
      const required = monthFacts.filter(({ factId }) => factId === `TOJEONG_MONTH_${monthId}`);
      const normalized = check(entry, "body", field, [...(monthId === input.monthly2027[0].monthId ? shared : standard), ...monthFacts], required);
      const body = normalized.body.replace(/\s+/g, " ").trim();
      if (bodies.has(body)) throw new TojeongValidationError(field, "duplicate_month", "같은 월별 풀이를 반복할 수 없습니다.");
      bodies.add(body);
      return normalized;
    }) };
  }
  throw new TojeongValidationError("section", "unknown_section", "토정비결 항목을 확인해 주세요.");
}
