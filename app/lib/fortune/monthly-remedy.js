/**
 * 서버에서 호출하는 월별 개운 카드 생성기.
 * 전달받은 일곱 기둥의 겉글자만 각각 1표로 집계한다.
 * 달력·간지 계산, 지장간·계절 가중치, 용신 판정은 호출 범위 밖이다.
 */

const ELEMENTS = ["목", "화", "토", "금", "수"];
const STEMS = ["갑을甲乙", "병정丙丁", "무기戊己", "경신庚辛", "임계壬癸"];
const BRANCHES = ["인묘寅卯", "사오巳午", "축진미술丑辰未戌", "신유申酉", "해자亥子"];
const GENERATES = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const CONTROLS = { 목: "토", 화: "금", 토: "수", 금: "목", 수: "화" };

const PALETTES = {
  목: { bg: "#0F2922", accent: "#34D399", text: "#F8FAFC" },
  화: { bg: "#381917", accent: "#FB923C", text: "#FFF7ED" },
  토: { bg: "#332614", accent: "#FBBF24", text: "#FFFBEB" },
  금: { bg: "#202A36", accent: "#CBD5E1", text: "#F8FAFC" },
  수: { bg: "#102542", accent: "#7DD3FC", text: "#F0F9FF" },
};

const SEASON_BY_MONTH = {
  1: "winter", 2: "spring", 3: "spring", 4: "spring",
  5: "summer", 6: "summer", 7: "summer",
  8: "autumn", 9: "autumn", 10: "autumn",
  11: "winter", 12: "winter",
};

const SEASON_FLOW = {
  spring: "새싹이 돋고 움직임이 시작되는 봄",
  summer: "빛과 열기가 강해지고 활동이 넓어지는 여름",
  autumn: "자라난 것을 거두고 정돈하는 가을",
  winter: "속도를 늦추고 안으로 힘을 모으는 겨울",
};

// 오행별 [봄, 여름, 가을, 겨울, 추가 1~4] 순서.
// 각 행은 [한자, 음훈, 처방 의미, 개운 문구]다.
const ELEMENT_CARDS = {
  목: [
    ["生", "날 생", "작은 시작에서 새 흐름을 틔움", "작은 씨앗에 오늘의 첫걸음을 심는다"],
    ["根", "뿌리 근", "흔들림 없이 중심과 기반을 단단히 붙듦", "가지가 뻗을수록 뿌리를 살핀다"],
    ["和", "화할 화", "날 선 기운을 부드럽게 감싸 조화를 이룸", "다른 마음을 살피고 서로의 결을 맞춘다"],
    ["松", "소나무 송", "추위 속에서도 푸름을 잃지 않고 꿋꿋이 버팀", "찬바람 속에서도 내 푸름을 지킨다"],
    ["芽", "싹 아", "막 돋아난 여린 기운을 조심스레 보호함", "작은 싹에게 자랄 시간을 준다"],
    ["林", "수풀 림", "혼자 버티지 않고 주변과 어우러져 숲을 이룸", "혼자 선 나무들이 모여 숲을 이룬다"],
    ["茂", "무성할 무", "기운이 밖으로 흩어지지 않고 실속 있게 자람", "서두르지 않고 한 잎씩 무성해진다"],
    ["榮", "영화 영", "공들인 노력이 빛을 보고 결실로 이어짐", "공들인 나날이 마침내 빛을 낸다"],
  ],
  화: [
    ["明", "밝을 명", "앞길을 환하게 비추고 시야를 틔움", "작은 불빛으로 첫걸음을 비춘다"],
    ["光", "빛 광", "나의 존재감과 긍정적인 기운을 바르게 드러냄", "내가 가진 빛을 필요한 곳에 비춘다"],
    ["溫", "따뜻할 온", "차가워지는 흐름에 온기를 불어넣어 마음을 녹임", "서늘한 하루에 온기를 한 줌 더한다"],
    ["陽", "볕 양", "얼어붙은 기운을 녹이고 다시 일어설 힘을 줌", "짧은 볕을 모아 긴 밤을 건넌다"],
    ["昇", "오를 승", "가라앉은 기운을 끌어올려 활력을 되찾음", "작은 계단 하나부터 다시 오른다"],
    ["照", "비출 조", "흐린 판단을 걷어내고 핵심을 또렷이 비춤", "흐린 곳을 비추어 중요한 것을 본다"],
    ["煥", "빛날 환", "막혀 있던 흐름을 환하게 뚫어 전환점을 만듦", "한 줄기 빛으로 막힌 곳에 길을 낸다"],
    ["暖", "따뜻할 난", "사람과의 관계에 포근한 여유와 신뢰를 더함", "따뜻한 한마디로 여유를 건넨다"],
  ],
  토: [
    ["基", "터 기", "새로운 계획의 터전을 흔들림 없이 다짐", "새 일을 올리기 전에 바탕부터 다진다"],
    ["安", "편안할 안", "불필요한 불안을 잠재우고 일상의 평안을 지킴", "분주한 하루에 쉬어 갈 자리를 만든다"],
    ["厚", "두터울 후", "결실을 넉넉히 담아내고 사람과의 신뢰를 쌓음", "작은 믿음을 차곡차곡 쌓는다"],
    ["巖", "바위 암", "거센 바람에도 밀리지 않는 묵직한 중심을 잡음", "바위처럼 지킬 한 자리를 정한다"],
    ["穩", "평온할 온", "들뜬 마음을 가라앉히고 차분한 균형을 지킴", "한결 느린 호흡으로 균형을 찾는다"],
    ["堅", "굳을 견", "외부 변수에도 흔들리지 않는 단단한 중심을 세움", "흔들릴수록 지킬 기준을 단단히 세운다"],
    ["豊", "풍년 풍", "흩어지는 복을 모아 넉넉하고 안정된 흐름을 만듦", "작은 결실을 모아 넉넉한 자리를 만든다"],
    ["實", "열매 실", "겉치레를 덜어내고 알찬 실속과 결과를 챙김", "겉을 덜어 내고 알찬 열매를 남긴다"],
  ],
  금: [
    ["正", "바를 정", "흩어진 기준을 바로 세우고 흔들림을 막음", "첫걸음부터 나의 기준을 바르게 세운다"],
    ["淸", "맑을 청", "복잡한 잡음을 걷어내고 맑고 냉정하게 바라봄", "복잡한 소리를 덜고 중요한 것을 본다"],
    ["成", "이룰 성", "공들인 일을 깔끔히 매듭짓고 결실을 거둠", "마무리할 한 가지를 끝까지 해낸다"],
    ["守", "지킬 수", "불필요한 소모를 막고 내 몫을 단단히 지킴", "줄일 것은 줄이고 소중한 몫을 지킨다"],
    ["決", "결단할 결", "망설임을 줄이고 필요한 순간에 명쾌하게 판단함", "기준을 살핀 뒤 한 가지를 결정한다"],
    ["剛", "굳셀 강", "외부 압박에 휘둘리지 않는 단단한 기준을 지킴", "거센 말에도 내가 세운 선을 지킨다"],
    ["節", "마디 절", "무리한 지출과 과욕을 조절해 적정선을 지킴", "욕심에 마디를 두고 필요한 몫을 남긴다"],
    ["固", "굳을 고", "세워둔 원칙과 자산을 빈틈없이 굳건히 잠금", "이미 세운 원칙과 소중한 몫을 다진다"],
  ],
  수: [
    ["潤", "윤택할 윤", "메마른 흐름을 적시고 막힌 일을 부드럽게 풂", "마른 흙을 적시듯 새 시작에 여유를 준다"],
    ["靜", "고요할 정", "조급함과 열기를 식히고 평정심을 지킴", "한 호흡 멈추어 달아오른 마음을 식힌다"],
    ["慧", "지혜 혜", "감정에 휩쓸리지 않고 현명한 선택을 도움", "지난 경험을 돌아보고 다음 걸음을 살핀다"],
    ["深", "깊을 심", "내면의 힘을 고요히 축적해 다음 도약을 준비함", "고요한 물처럼 깊은 곳에 힘을 모은다"],
    ["流", "흐를 류", "고여 있는 기운을 자연스럽게 흘려보내 막힘을 풂", "머무른 마음에 작은 물길을 낸다"],
    ["澄", "맑을 징", "혼란스러운 감정을 가라앉혀 맑은 시야를 회복함", "물결이 잦아든 뒤 다시 바라본다"],
    ["涵", "젖을 함", "급하게 서두르지 않고 깊은 여유로 상황을 품음", "서두르지 않고 마음에 여유를 담는다"],
    ["淵", "못 연", "겉의 파도에 흔들리지 않는 깊은 안정감을 지킴", "겉물이 흔들려도 깊은 마음을 지킨다"],
  ],
};

// 계절 첫 달에는 기존 글자를 넣고, 나머지 두 달에 서로 다른 추가 글자를 배정한다.
// 추가 4자는 반년 간격으로 재사용해 같은 계절과 인접한 달의 중복을 막는다.
const SEASON_CARD_INDEXES = {
  spring: [0, 4, 5],
  summer: [1, 6, 7],
  autumn: [2, 4, 5],
  winter: [3, 6, 7],
};

const SPECIAL_CARDS = [
  {
    kinds: ["loss", "move"],
    card: ["定", "정할 정", "흔들리고 새는 기운을 멈추고 중심을 고정함", "길을 나서기 전 지킬 기준을 먼저 정한다"],
  },
  {
    kinds: ["speech", "change"],
    card: ["鎭", "진압할 진", "거칠고 시끄러운 파동을 잠재움", "말과 상황이 요동칠수록 한 박자 멈춘다"],
  },
  {
    kinds: ["loss", "speech"],
    card: ["護", "지킬 호", "재물과 인간관계의 경계를 두루 보호함", "내 몫을 살피고 서로의 경계를 지킨다"],
  },
];

const DEFAULT_SPECIAL_CARD = [
  "泰", "편안할 태", "여러 변동이 몰릴 때 큰 흐름을 평안히 넘김", "겹친 일을 하나씩 풀고 마음의 평안을 지킨다",
];

const GENERAL_MISSIONS = {
  목: "미뤄 둔 일 하나를 골라 오늘 10분만 시작해 보세요.",
  화: "오늘 가장 중요한 일 하나를 적고, 그 일을 시작할 시간을 정해 보세요.",
  토: "자주 쓰는 물건 하나의 자리를 정하고 사용한 뒤 그곳에 돌려놓아 보세요.",
  금: "이번 주 일정에서 중요도가 낮은 일 하나를 골라 정리해 보세요.",
  수: "바쁜 시간 사이에 5분을 비워 두고, 잠시 화면에서 눈을 떼어 보세요.",
};

// 월운 v10의 코드(COST, SPEECH, CHANGE, MOVE)와 호출자가 사용하는 별칭을 지원한다.
const CAUTIONS = [
  {
    kind: "loss",
    codes: ["COST", "LOSS", "FINANCIAL_LOSS"],
    labels: ["손재수"],
    mission: "큰 지출이나 공동 결제 전에는 총액과 각자 부담할 금액을 적어 보세요. 급하지 않으면 하루 뒤 다시 결정하세요.",
  },
  {
    kind: "speech",
    codes: ["SPEECH", "GOSSIP"],
    labels: ["구설수"],
    mission: "민감한 메시지는 보내기 전에 한 번 소리 내 읽어 보세요. 상대에게 확인할 내용을 질문 한 문장으로 바꿔 보세요.",
  },
  {
    kind: "change",
    codes: ["CHANGE", "LEGAL", "DISPUTE"],
    labels: ["변동주의", "관재주의", "관재수", "관재·변동주의"],
    mission: "중요한 약속이나 일정이 바뀌면 변경된 조건과 날짜를 글로 정리하세요. 상대와 같은 내용을 확인한 뒤 다음 일을 정하세요.",
  },
  {
    kind: "move",
    codes: ["MOVE", "TRAVEL"],
    labels: ["이동수", "이동주의"],
    mission: "이동이 있는 날에는 출발 전 경로와 도착 시간을 확인하세요. 일정 앞뒤에 작은 여유 시간을 남겨 두세요.",
  },
];

const OTHER_MISSION = "이번 달 신경 쓰이는 일 하나를 적고, 결정하기 전에 확인할 조건을 한 가지 정하세요.";

function elementOf(value, groups, field) {
  const character = typeof value === "string" ? value.trim().normalize("NFKC") : "";
  const index = character.length === 1 ? groups.findIndex(group => group.includes(character)) : -1;
  if (index === -1) throw new TypeError(`${field}에 올바른 간지 한 글자가 필요합니다.`);
  return ELEMENTS[index];
}

function countElements(chart, daeun, saeun, monthItem) {
  const counts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  const hour = chart?.hour;
  const pillars = [
    ["chart.year", chart?.year],
    ["chart.month", chart?.month],
    ["chart.day", chart?.day],
    ["daeun", daeun],
    ["saeun", saeun],
    ["monthItem", monthItem],
  ];
  if (hour?.gan && hour?.ji) {
    pillars.push(["chart.hour", hour]);
  }
  for (const [field, pillar] of pillars) {
    counts[elementOf(pillar?.gan, STEMS, `${field}.gan`)]++;
    counts[elementOf(pillar?.ji, BRANCHES, `${field}.ji`)]++;
  }
  return { counts, characterCount: pillars.length * 2 };
}

function selectElements(counts) {
  const values = Object.values(counts);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const excessElement = ELEMENTS.find(element => counts[element] === max);
  const minimumElements = ELEMENTS.filter(element => counts[element] === min);
  const drain = GENERATES[excessElement];
  const control = minimumElements.find(element => CONTROLS[element] === excessElement);
  // 동률 순서: 설기, 제어, 목·화·토·금·수. 과다 동률에도 같은 오행 순서를 사용한다.
  const lackingElement = minimumElements.includes(drain) ? drain : (control ?? minimumElements[0]);
  const usedTieRule = minimumElements.length > 1 && (lackingElement === drain || lackingElement === control);
  return { excessElement, lackingElement, usedTieRule };
}

function collectCautions(signals = [], cautionSignals = []) {
  if (!Array.isArray(signals)) throw new TypeError("monthItem.signals는 배열이어야 합니다.");
  if (!Array.isArray(cautionSignals)) throw new TypeError("monthItem.cautionSignals는 배열이어야 합니다.");
  const entries = [
    ...signals.filter(signal => signal?.tone === "caution"),
    ...cautionSignals.filter(signal => typeof signal === "string" || signal?.tone == null || signal.tone === "caution"),
  ];
  const selected = new Map();
  const usedCodes = new Set();
  const usedLabels = new Set();

  for (const signal of entries) {
    const code = typeof signal?.code === "string" ? signal.code.trim() : "";
    const label = typeof signal === "string" ? signal.trim()
      : typeof signal?.label === "string" ? signal.label.trim() : "";
    if (!code && !label) continue;

    const normalizedCode = code.toUpperCase();
    const normalizedLabel = label.replace(/\s+/gu, "");
    const rule = CAUTIONS.find(item => item.codes.includes(normalizedCode))
      ?? CAUTIONS.find(item => item.labels.includes(normalizedLabel));
    const key = rule?.kind ?? normalizedCode + ":" + normalizedLabel;
    if (selected.has(key) || (code && usedCodes.has(normalizedCode)) || (label && usedLabels.has(normalizedLabel))) continue;

    selected.set(key, {
      code: code || rule?.codes[0] || label,
      label: label || rule?.labels[0] || code,
      rule,
    });
    if (code) usedCodes.add(normalizedCode);
    if (label) usedLabels.add(normalizedLabel);
  }

  const priority = entry => entry.rule ? CAUTIONS.indexOf(entry.rule) : CAUTIONS.length;
  return [...selected.values()].sort((a, b) => priority(a) - priority(b));
}

function selectSpecialCard(cautions) {
  if (cautions.length < 2) return null;
  const match = SPECIAL_CARDS.find(({ kinds }) =>
    kinds.every(kind => cautions.some(({ rule }) => rule?.kind === kind)));
  return match?.card ?? DEFAULT_SPECIAL_CARD;
}

/**
 * @param {object} input 원국(시주 선택), 대운, 세운, 선택한 월운.
 * @returns {object} JSON으로 직렬화할 수 있는 오행 집계와 개운 카드.
 * @throws {TypeError} 월 ID가 맞지 않거나 집계 대상 간지가 유효하지 않을 때.
 */
export function buildMonthlyRemedy({ chart, daeun, saeun, monthItem } = {}) {
  const { monthId, month, signals, cautionSignals } = monthItem ?? {};
  const validId = typeof monthId === "string" && /^\d{4}-(0[1-9]|1[0-2])$/u.test(monthId);
  if (!validId || month !== Number(monthId.slice(-2))) {
    throw new TypeError("monthItem.monthId는 YYYY-MM 형식이고 month와 일치해야 합니다.");
  }

  const { counts: elementCounts, characterCount } = countElements(chart, daeun, saeun, monthItem);
  const { lackingElement, excessElement, usedTieRule } = selectElements(elementCounts);
  const cautions = collectCautions(signals, cautionSignals);
  const caution = cautions[0];
  const season = SEASON_BY_MONTH[month];
  const monthInSeason = month === 1 ? 2 : (month - 2) % 3;
  const cardIndex = SEASON_CARD_INDEXES[season][monthInSeason];
  const specialCard = selectSpecialCard(cautions);
  const [hanja, reading, meaning, phrase] = specialCard ?? ELEMENT_CARDS[lackingElement][cardIndex];
  const isSpecialCombo = specialCard !== null;

  const elementBasis = usedTieRule
    ? `입력된 간지 ${characterCount}글자에서 ${excessElement}(${elementCounts[excessElement]}개)와의 균형을 고려해 최소 개수인 ${lackingElement}(${elementCounts[lackingElement]}개)을 골랐습니다.`
    : `입력된 간지 ${characterCount}글자에서 ${lackingElement}은 ${elementCounts[lackingElement]}개로 가장 적고 ${excessElement}은 ${elementCounts[excessElement]}개로 가장 많습니다.`;
  const characterBasis = isSpecialCombo
    ? `이달은 ${cautions.map(({ label }) => label).join("·")} 흐름이 함께 겹쳐 기운이 흔들리기 쉽습니다. 여러 흐름을 함께 잠재우는 뜻을 담아 특별 수호 한자 ${hanja}(${reading})를 처방했습니다. ‘${meaning}’을 이달의 마음가짐으로 새겨 보세요.`
    : `${SEASON_FLOW[season]}의 ${month}월에는 보완이 필요한 ${lackingElement} 기운의 상징으로 ${hanja}(${reading})를 골랐습니다. ‘${meaning}’의 뜻을 담은 글자입니다.`;

  return {
    monthId,
    elementCounts,
    lackingElement,
    excessElement,
    primaryCaution: caution ? { code: caution.code, label: caution.label } : null,
    remedy: {
      element: lackingElement,
      hanja,
      reading,
      meaning,
      phrase,
      isSpecialCombo,
      hanjaReading: reading,
      hanjaMeaning: meaning,
      palette: { ...PALETTES[lackingElement] },
      freeMission: caution ? (caution.rule?.mission ?? OTHER_MISSION) : GENERAL_MISSIONS[lackingElement],
      paidTalismanCopy: phrase,
      basisSummary: `${elementBasis} ${characterBasis}`,
    },
  };
}


// 검증 예시: 아래 코드를 Node.js ESM에서 실행하면 합성 입력으로 1~12월을 확인할 수 있다.
/*
import assert from "node:assert/strict";
import { buildMonthlyRemedy } from "./app/lib/fortune/monthly-remedy.js";

const fire = { gan: "丙", ji: "午" };
const earth = { gan: "戊", ji: "辰" };
const metal = { gan: "庚", ji: "申" };
const water = { gan: "壬", ji: "子" };
const chart = { year: fire, month: earth, day: metal };
const byMonth = Array.from({ length: 12 }, (_, index) => {
  const month = index + 1;
  const monthId = `2027-${String(month).padStart(2, "0")}`;
  const monthItem = { ...water, month, monthId };
  return buildMonthlyRemedy({ chart, daeun: earth, saeun: metal, monthItem }).remedy.hanja;
});
for (const season of [[2, 3, 4], [5, 6, 7], [8, 9, 10], [11, 12, 1]]) {
  assert.equal(new Set(season.map(month => byMonth[month - 1])).size, 3);
}
assert(byMonth.every((hanja, index) => hanja !== byMonth[(index + 1) % 12]));
assert.equal(new Set(byMonth).size, 8);
console.log(byMonth);
*/
