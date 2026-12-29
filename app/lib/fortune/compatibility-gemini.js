import "server-only";

import { analyzeCompatibility } from "./compatibility.js";
import { compatibilitySectionIds, getCompatibilityPresentation } from "./compatibility-reading.js";
import { compatibilityPairRelations, compatibilityReasonPrefix } from "./compatibility-history.js";

// 궁합 풀이 문장만 Gemini가 쓴다. 만세력·점수·4기둥 교차 작용·십성 구조는 compatibility.js 계산 결과를 그대로 쓴다.
export const COMPATIBILITY_PROMPT_VERSION = "compatibility-gemini-v4";

const elementLabel = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };
const elementPlain = { 목: "나무", 화: "불", 토: "흙", 금: "쇠", 수: "물" };
const elementKeys = ["목", "화", "토", "금", "수"];
const elementList = keys => keys.map(key => elementLabel[key]).join(", ") || "없음";

// 한글 마지막 글자의 받침 여부(ㄹ 받침 여부 포함)로 조사를 자연스럽게 맞춘다.
function finalConsonant(word) {
  const code = (word || "").charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return 0;
  return code % 28;
}
const hasBatchim = word => finalConsonant(word) !== 0;
const copula = word => (hasBatchim(word) ? "이에요" : "예요");
const particlePairs = [
  ["이에요", "예요"], ["이라서", "라서"], ["은", "는"], ["이", "가"],
  ["을", "를"], ["과", "와"], ["이라", "라"], ["이고", "고"], ["이며", "며"],
];
function fitParticle(word, particle) {
  if (!particle) return particle;
  if (particle === "으로" || particle === "로") return hasBatchim(word) && finalConsonant(word) !== 8 ? "으로" : "로";
  const pair = particlePairs.find(([withB, withoutB]) => particle === withB || particle === withoutB);
  return pair ? (hasBatchim(word) ? pair[0] : pair[1]) : particle;
}

const stemNature = {
  갑: { label: "갑목(甲木)", element: "목", core: "곧게 뻗어 방향을 먼저 세우고 밀고 나가는 주도적 기질" },
  을: { label: "을목(乙木)", element: "목", core: "겉은 유연하고 감각적이지만 상황 속에서 끈질기게 자리를 넓히는 기질" },
  병: { label: "병화(丙火)", element: "화", core: "감정과 생각이 숨겨지지 않고 밝고 빠르게 판을 여는 기질" },
  정: { label: "정화(丁火)", element: "화", core: "겉은 차분해도 속정이 깊고 작은 변화와 디테일을 예리하게 포착하는 기질" },
  무: { label: "무토(戊土)", element: "토", core: "한번 정한 기준을 쉽게 흔들지 않고 묵직하게 버텨내는 기질" },
  기: { label: "기토(己土)", element: "토", core: "실속과 디테일을 챙겨 사람과 일을 현실적으로 굴리는 기질" },
  경: { label: "경금(庚金)", element: "금", core: "옳고 그름의 선이 분명하고 결단과 실행 속도가 빠른 기질" },
  신: { label: "신금(辛金)", element: "금", core: "자기 기준과 완성도가 까다롭고 깔끔한 마감을 중시하는 기질" },
  임: { label: "임수(壬水)", element: "수", core: "큰 판과 여러 가능성을 넓게 품고 흐름을 읽는 기질" },
  계: { label: "계수(癸水)", element: "수", core: "겉으로 요란하지 않아도 속생각이 깊고 상대의 맥락을 조용히 읽는 기질" },
};

// 주체(viewer)가 대상(other)을 어떻게 느끼고 대하는지 능동형 문장으로 고정한다.
// (수동형·명사형 설명을 주면 AI가 A와 B의 역할을 쉽게 뒤집는 문제를 원천 차단)
function describeActiveSipseong(viewer, other, sipseong) {
  const map = {
    비견: `${viewer}님은 ${other}님을 대등한 동료로 보며 나란히 걷지만, 주도권이 겹치면 은근한 자존심 경쟁이 생겨요.`,
    겁재: `${viewer}님은 ${other}님에게 강한 자극과 승부욕을 느끼며, 몫과 기준이 모호하면 경쟁심이 커져요.`,
    식신: `${viewer}님은 ${other}님 곁에서 긴장이 풀리고 자연스럽게 챙겨 주고 싶어지며, ${other}님이 ${viewer}님의 표현력과 실행 물꼬를 터 주는 흐름이에요.`,
    상관: `${viewer}님은 ${other}님에게 솔직한 말과 개선 의견이 자꾸 나오고, 답답한 부분을 직접 짚어 바꾸고 싶어져요.`,
    편재: `${viewer}님은 ${other}님과 함께할 때 활동 반경과 새로운 일의 의욕이 커지고, 시원하게 판을 키우고 싶어져요.`,
    정재: `${viewer}님은 ${other}님을 현실적으로 챙기고 책임지려는 마음이 크며, 안정적인 규칙과 계획 속에서 신뢰가 깊어져요.`,
    편관: `${viewer}님은 ${other}님 앞에서 긴장감과 강한 책임감을 느끼며, 쉽게 흐트러지지 않으려 스스로를 다잡게 돼요.`,
    정관: `${viewer}님은 ${other}님의 기준과 원칙을 신뢰하고 기대려는 마음이 크며, 약속과 틀이 지켜질 때 편안해져요.`,
    편인: `${viewer}님은 ${other}님을 통해 남다른 관점과 깊은 생각할 거리를 얻으며, 혼자 정리하고 해석하는 힘이 자극받아요.`,
    정인: `${viewer}님은 ${other}님에게 심리적 안정과 보살핌을 느끼며, 이해받고 지지받는다는 감각이 클수록 힘이 나요.`,
  };
  return {
    viewer,
    target: other,
    sipseong,
    exactRule: `${viewer}님 입장에서 ${other}님은 ${sipseong}${copula(sipseong)}.`,
    activeFlow: map[sipseong] ?? `${viewer}님 입장에서 ${other}님은 ${sipseong}${copula(sipseong)}.`,
  };
}

const sipseongNames = ["비견", "겁재", "식신", "상관", "편재", "정재", "편관", "정관", "편인", "정인"];

function describeStemFlow(relation, nameA, nameB, a, b) {
  const plainA = elementPlain[stemNature[a.day.gan]?.element] ?? "";
  const plainB = elementPlain[stemNature[b.day.gan]?.element] ?? "";
  if (relation === "같은 오행") return `${nameA}님과 ${nameB}님은 같은 ${plainA} 기운의 본성이라 기본 감각이 닮아 있어요.`;
  if (relation === "상생(A→B)") return `${nameA}님의 ${plainA} 기운이 ${nameB}님의 ${plainB} 기운을 밀어 살려 주는 상생 흐름이에요. (${nameA}님 → ${nameB}님)`;
  if (relation === "상생(B→A)") return `${nameB}님의 ${plainB} 기운이 ${nameA}님의 ${plainA} 기운을 밀어 살려 주는 상생 흐름이에요. (${nameB}님 → ${nameA}님)`;
  if (relation === "상극(A→B)") return `${nameA}님의 ${plainA} 기운이 ${nameB}님의 ${plainB} 기운에 기준을 세우고 다듬는 상극 흐름이에요. (${nameA}님 → ${nameB}님)`;
  if (relation === "상극(B→A)") return `${nameB}님의 ${plainB} 기운이 ${nameA}님의 ${plainA} 기운에 기준을 세우고 다듬는 상극 흐름이에요. (${nameB}님 → ${nameA}님)`;
  return relation;
}

function dominantOf(counts) {
  const max = Math.max(...elementKeys.map(key => counts[key] ?? 0));
  return max > 0 ? elementKeys.filter(key => counts[key] === max) : [];
}

function replaceAB(text, nameA, nameB) {
  return String(text || "")
    .replaceAll("A의 ", `${nameA}님의 `)
    .replaceAll("B의 ", `${nameB}님의 `)
    .replaceAll("A→B", `${nameA}님→${nameB}님`)
    .replaceAll("B→A", `${nameB}님→${nameA}님`);
}

export class CompatibilityValidationError extends Error {
  constructor(field, message, draft) {
    super(message);
    this.name = "CompatibilityValidationError";
    this.field = field;
    this.draft = draft;
  }
}

/** 저장된 두 사람(profile)과 선택한 관계·질문으로 궁합을 계산하고, Gemini에 넘길 심층 근거 목록을 만든다. */
export function buildCompatibilityGeminiInput(anchor, person, options = {}) {
  const names = [anchor.name, person.name];
  const explicitRelation = compatibilityPairRelations.includes(options?.relationType)
    ? options.relationType
    : undefined;
  const resolvedRelation = explicitRelation ?? (anchor.relation === "본인" ? person.relation : undefined);
  const question = typeof options?.question === "string"
    ? options.question.replace(/\s+/g, " ").trim().slice(0, 300)
    : "";

  const analysis = analyzeCompatibility(anchor.chart, person.chart, {
    relationType: resolvedRelation,
    names,
    genders: [anchor.gender, person.gender],
  });
  const { a, b, stem, branch, complement, climate, cross } = analysis.chartFacts;
  const [nameA, nameB] = names;

  const chart = (facts, name, gender) => {
    const core = stemNature[facts.day.gan];
    const dominant = dominantOf(facts.counts);
    const sameAsCore = Boolean(core && dominant.includes(core.element));
    const dyn = facts.dynamics || {};
    return {
      name,
      gender: gender === "여" ? "여성" : "남성",
      pillars: facts.pillars,
      dayStem: {
        stem: core ? core.label : facts.day.gan,
        core: core?.core ?? "",
      },
      dominantElements: {
        elements: elementList(dominant),
        sameAsDayStem: sameAsCore,
        outerVsInner: sameAsCore
          ? "많은 기운과 본성이 같아 속마음이 겉으로도 일관되게 드러나요."
          : `속 본성은 ${core ? elementPlain[core.element] : ""} 기운인데 겉으로 가장 많이 깔린 기운은 ${elementList(dominant)}이라 겉모습과 속마음의 반전이 뚜렷해요.`,
      },
      dayBranch: facts.day.ji,
      monthBranch: facts.monthBranch,
      elementCounts: Object.fromEntries(elementKeys.map(key => [elementLabel[key], facts.counts[key]])),
      sipseongProfile: {
        counts: dyn.groupCounts ?? {},
        excess: (dyn.excessGroups ?? []).map(item => `${item.group}(${item.elementLabel} ${item.count}자)`),
        missing: (dyn.missingGroups ?? []).map(item => `${item.group}(${item.elementLabel} 0자)`),
      },
      internalInteractions: {
        clashes: (dyn.internalClashes ?? []).map(c => `${c.positions} ${c.label}(${c.groups})`),
        harmonies: (dyn.internalHarmonies ?? []).map(h => h.label),
      },
      psychologySignals: dyn.psychologySignals ?? [],
      yang: facts.yang,
      yin: facts.total - facts.yang,
      hourIncluded: facts.hourIncluded,
    };
  };

  const generalRelation = analysis.relationBadge === "두 사람 궁합";

  const crossEventsValue = {
    identicalPillars: (cross?.identicalPillars ?? []).map(item => ({
      pillar: item.pillar,
      detail: replaceAB(item.note, nameA, nameB),
    })),
    skyEarthCombos: (cross?.skyEarthCombos ?? []).map(item => `${item.type}: ${item.detail}`),
    crossClashes: (cross?.crossClashes ?? []).map(item => ({
      label: item.label,
      positions: `${nameA} ${item.posA} ↔ ${nameB} ${item.posB}`,
      isDayToDay: item.isDayToDay,
      meaning: replaceAB(item.meaning, nameA, nameB),
    })),
    crossHarmonies: [
      ...(cross?.crossSixHarmonies ?? []).map(item => `${nameA} ${item.posA} ↔ ${nameB} ${item.posB} ${item.label}`),
      ...(cross?.crossGroupHarmonies ?? []).map(item => `합산 ${item.label}`),
    ],
  };

  const remediesValue = {
    functionalRemedies: (cross?.functionalRemedies ?? []).map(item => ({
      giver: item.direction === "A→B" ? nameA : nameB,
      receiver: item.direction === "A→B" ? nameB : nameA,
      type: item.type,
      detail: item.summary.replaceAll("상대", item.direction === "A→B" ? `${nameB}님` : `${nameA}님`),
    })),
    [`${nameB}님이 ${nameA}님에게 채워 주는 오행`]: elementList(complement.toA),
    [`${nameA}님이 ${nameB}님에게 채워 주는 오행`]: elementList(complement.toB),
    [`${nameA}님에게 적은 오행`]: elementList(complement.aLow),
    [`${nameB}님에게 적은 오행`]: elementList(complement.bLow),
  };

  const factCatalog = [
    { factId: "COMPAT_RELATION", label: "두 사람의 관계", value: generalRelation
      ? { relation: "정해지지 않음", note: `${nameA}님과 ${nameB}님의 관계가 따로 정해지지 않았어요.` }
      : { relation: analysis.relationType, note: `${nameB}님은 ${nameA}님의 ${analysis.relationType}예요.` } },
    { factId: "COMPAT_CHART_A", label: `${nameA}님의 원국과 심리 구조`, value: chart(a, nameA, anchor.gender) },
    { factId: "COMPAT_CHART_B", label: `${nameB}님의 원국과 심리 구조`, value: chart(b, nameB, person.gender) },
    { factId: "COMPAT_DAY_STEMS", label: "두 일간의 관계(주체·대상 절대 고정)", value: {
      rule: "아래 viewer(입장)와 target(대상)은 절대 맞바꾸지 마세요.",
      aViewsB: describeActiveSipseong(nameA, nameB, stem.aToB),
      bViewsA: describeActiveSipseong(nameB, nameA, stem.bToA),
      elementFlow: describeStemFlow(stem.relation, nameA, nameB, a, b),
      stemCombination: stem.combination,
    } },
    { factId: "COMPAT_DAY_BRANCHES", label: "두 일지(속마음 자리)의 관계", value: {
      branches: `${nameA} ${a.day.ji} · ${nameB} ${b.day.ji}`,
      tags: branch.tags.length ? branch.tags : ["확인된 합·충·원진 없음"],
      details: branch.facts,
    } },
    { factId: "COMPAT_CROSS_EVENTS", label: "4기둥 전체 교차 인연(동주 일치·교차 충·교차 합)", value: crossEventsValue },
    { factId: "COMPAT_COMPLEMENT", label: "서로의 결핍·과다를 풀어 주는 결정적 보완 작용", value: remediesValue },
    { factId: "COMPAT_SHARED_LOW", label: "두 분 모두 적은 오행(5번 harmony 항목 전용)",
      value: elementList(complement.aLow.filter(key => complement.bLow.includes(key))) },
    { factId: "COMPAT_CLIMATE", label: "두 원국을 합친 온도와 습도(간이값)", value: {
      ...climate, note: "월지와 오행 비율로 낸 간이값이에요. heat는 -1(차가움)~1(뜨거움), moisture는 -1(건조)~1(습함), balance는 0~1(오행 고르기)입니다.",
    } },
    ...(question ? [{ factId: "COMPAT_USER_QUESTION", label: "궁합에서 궁금한 질문", value: question }] : []),
  ];

  const { titles, subtitles } = getCompatibilityPresentation(analysis.relationType, analysis.score);
  return { analysis, names, generalRelation, question, factCatalog, titles, subtitles };
}

// 항목마다 전담 근거·다룰 주제·금지 범위를 엄격히 분리해 반복을 차단한다.
const sectionGuides = {
  leadership:
    "[전담 근거] COMPAT_CHART_A·COMPAT_CHART_B의 dayStem·dominantElements·psychologySignals·internalInteractions, COMPAT_CROSS_EVENTS의 identicalPillars, COMPAT_DAY_STEMS의 elementFlow. " +
    "[다룰 주제] 두 사람 각자의 '겉모습 vs 속마음(반전 심리)'을 한 문단씩 찌르듯 그려 주세요(예: 겉은 부드러워 보여도 속에는 강한 주관·예민함이 있거나, 겉은 무심해 보여도 속으로는 완벽주의와 압박을 삭이는 구조 등 psychologySignals에 있는 실제 특징을 반드시 살릴 것). 이어서 두 기질이 만났을 때 누가 앞단(기획·방향·물꼬)을 열고 누가 뒷단(구조·마감·안정)을 지킬지 구체적 역할 분담을 제시하세요. 동주 일치(identicalPillars)가 있다면 두 사람 인연의 깊은 연결고리로 짚어 주세요. " +
    "[금지] 돈·재물 이야기, COMPAT_SHARED_LOW(공통 부족 오행)는 꺼내지 마세요.",
  fortune:
    "[전담 근거] COMPAT_COMPLEMENT의 functionalRemedies와 상호 보완 오행, COMPAT_DAY_STEMS의 aViewsB·bViewsA. " +
    "[다룰 주제] 단순 '흙은 안정, 나무는 성장' 같은 교과서 설명을 넘어서, functionalRemedies에 나온 결정적 화학반응(예: 한쪽의 막힌 출구나 과한 압박을 다른 쪽이 뚫어 주고, 다른 쪽의 넘치는 생각을 현실적 돈·결과의 그릇으로 잡아 주는 구조)을 중심에 놓고 일·재물·성과의 흐름을 쓰세요. 각자의 지출·투자·관리 성향 차이와 구체적 분담 기준을 짚어 주세요. 재산 액수·투자 수익을 예측하지 마세요. " +
    "[금지] 1번 항목의 개인 기질 소개를 되풀이하지 마세요. COMPAT_SHARED_LOW는 꺼내지 마세요.",
  conflict:
    "[전담 근거] COMPAT_CROSS_EVENTS의 crossClashes(4기둥 교차 충 포함), COMPAT_DAY_BRANCHES, COMPAT_CHART_A·B의 psychologySignals·internalInteractions. " +
    "[다룰 주제] '차갑고 습해서 표현이 부족해요' 같은 뜬구름 소리 대신, 두 사람이 실제로 부딪힐 때 나타나는 **구체적인 행동 악순환**을 찌르듯 그려 주세요(예: 한쪽은 답답하면 바로 말로 짚고 넘어가야 직성이 풀리고, 다른 한쪽은 지적받으면 기준이 무시당했다고 느껴 입을 닫고 벽을 쳐버리는 패턴 등). 일지끼리는 맞아도 다른 기둥에서 교차 충(crossClashes)이 있다면 바로 그 지점(처리 기준·자존심 충돌)을 핵심 갈등 원인으로 짚어 주세요. 없는 충·원진은 지어내지 마세요. 마지막에 감정이 꼬이기 전 끊어내는 현실적인 행동 규칙 하나를 제안하세요. " +
    "[금지] 보완 오행, 공통 부족 오행, 돈 관리 이야기는 꺼내지 마세요.",
  reconcile:
    "[전담 근거] COMPAT_DAY_STEMS의 aViewsB·bViewsA, COMPAT_CHART_A·B의 psychologySignals·dayBranch. " +
    "[다룰 주제] 다투거나 어긋났을 때 누가 어떤 방식으로 먼저 물꼬를 트는 게 효과적인지, 그리고 **절대 하면 안 되는 역효과 행동**(예: 즉석에서 감정적으로 몰아붙이기, 대답 없이 침묵으로 벽 치기 등)과 **대신 써야 할 현실 행동 + 실제 대화 한마디**를 제안하세요. 따옴표 안의 대사는 두 사람의 실제 관계(남매·동업자·부부·부모자녀·친구)에서 진짜 입에 붙는 자연스러운 말투로 쓰세요('편하게 이야기해 줄 수 있을까요? / 먼저 물어봐 주셔서 고마워요' 같은 어색한 상담원·교과서 말투 절대 금지). " +
    "[금지] 2번 보완 오행, 3번 갈등 장면 반복, 5번 공통 부족 오행은 꺼내지 마세요.",
  harmony:
    "[전담 근거] COMPAT_SHARED_LOW, COMPAT_CHART_A·B의 yang·yin, COMPAT_CLIMATE. " +
    "[다룰 주제] 두 사람 모두에게 부족한 기운(COMPAT_SHARED_LOW)과 합산 에너지 흐름(음양·온도)이 일상이나 일에서 어떤 **공통 맹점**(예: 생각이 많아 완벽할 때까지 뜸을 들이고 시작이 늦어짐, 또는 열정은 큰데 마감이 느슨해짐)으로 나타나는지 짚어 주세요. 마지막 문단에서는 '찜질방/온천 가기', '화분 키우기', '산책하기' 같은 뻔한 오행 미신성 클리셰 대신, 두 사람이 일·생활 속에서 바로 실천할 수 있는 **구체적이고 현대적인 행동 습관(루틴)** 하나를 제안하세요. " +
    "[금지] 2번 항목에서 다룬 서로 채워 주는 오행 설명을 되풀이하지 마세요. COMPAT_SHARED_LOW는 이 항목에서만 다뤄요.",
};

function relationNote(input) {
  const [nameA, nameB] = input.names;
  if (input.generalRelation) return "두 사람의 관계가 정해지지 않았어요. 가족·연인으로 단정하지 말고 서로 가까이 지내는 두 사람의 관계로 쓰세요.";
  return {
    배우자: "부부 사이예요. 일상 생활·가계·육아·감정 소통의 현실을 담아 쓰세요. 마지막 항목은 정서적·신체적 친밀감을 품격 있게 다루고 노골적 묘사는 피하세요.",
    연인: "연인 사이예요. 감정 속도·표현 방식·신뢰의 기준을 현실적으로 쓰세요. 결혼이나 이별을 단정·예언하지 마세요.",
    자녀: `${nameA}님은 부모, ${nameB}님은 자녀예요. 아이의 성격을 단정 짓지 말고, 아이가 속으로 겪는 심리 구조와 부모가 실제로 써먹을 소통·지도법을 중심으로 쓰세요. 성적·지능·진로를 단정하지 마세요.`,
    부모: `${nameB}님은 ${nameA}님의 부모예요. 세대·표현 방식의 차이와 적당한 심리적 거리 두기를 현실적으로 쓰세요.`,
    "형제·자매": "형제·자매 사이예요. 어릴 적부터 굳어진 비교·역할 기대와 성인이 되어 함께 짊어지는 가족 일을 현실적으로 쓰세요.",
    친구: "친구 사이예요. 서로의 영역을 지키는 거리감과 우정이 오래 가는 소통 방식을 중심으로 쓰세요.",
    동업자: "함께 사업을 하거나 협업하는 동업자 사이예요. 기획·영업·실무·시스템·자금 관리 등 역할 분담, 의사결정과 수익 배분 기준, 갈등 시 합의 규칙을 비즈니스 현실에 맞게 구체적으로 쓰세요. 매출액이나 수익을 단정·예측하지 마세요.",
    기타: "일이나 활동을 함께하는 사이로 보고 역할 분담과 현실적인 소통 기준을 중심으로 쓰세요.",
  }[input.analysis.relationType];
}

export function compatibilityResponseSchema(hasQuestion = false) {
  const string = { type: "STRING" };
  const object = properties => ({ type: "OBJECT", properties, required: Object.keys(properties), propertyOrdering: Object.keys(properties) });
  return object({
    headline: string,
    summary: string,
    ...(hasQuestion ? { questionAnswer: string, questionReason: string } : {}),
    sections: { type: "ARRAY", items: object({
      id: string,
      paragraphs: { type: "ARRAY", items: string },
      reason: string,
      evidenceFactIds: { type: "ARRAY", items: string },
    }) },
  });
}

export function buildCompatibilityPrompt(input) {
  const [nameA, nameB] = input.names;
  const hasQuestion = Boolean(input.question);
  const { aToB, bToA } = input.analysis.chartFacts.stem;
  const sectionList = compatibilitySectionIds.map((id, index) =>
    `${index + 1}. id "${id}" — 제목 '${input.titles[index]}', 이 항목이 답할 질문 '${input.subtitles[index]}'. ${sectionGuides[id]}`).join("\n");

  const questionGuide = hasQuestion
    ? `\n[사용자의 구체적 질문]
질문: "${input.question}"
questionAnswer: 위 질문이 묻는 실제 고민에만 정면으로 답하세요. 첫 문장에서 결론(가능성·핵심 조건)을 분명하게 말한 뒤, 3~5문장(240~540자) 안에 ① 이 두 사람만의 결정적 강점(COMPAT_COMPLEMENT의 functionalRemedies나 COMPAT_CROSS_EVENTS의 동주 일치 등)과 ② 가장 조심해야 할 현실 걸림돌(crossClashes나 심리 반전)과 ③ 바로 적용할 기준 하나를 구체적으로 짚어 주세요. 단순 덕담이나 아래 섹션 복붙을 금지합니다. 본문 규칙과 동일하게 명리 용어·한자 없이 자연스러운 해요체로 쓰세요.
questionReason: 화면의 '이렇게 풀이했어요'에 표시돼요. 질문 답변의 핵심이 된 명리 근거(두 분의 실제 일간, 4기둥 교차 사건, 기능적 해소 작용, 정확한 십성 방향)를 해요체 2~3문장으로 명쾌하게 설명하세요. 명리 용어는 반드시 서버 입력에 실제 존재하는 간지·십성·충·합만 첫 등장에 한글과 한자를 함께 쓰세요.\n`
    : "";

  const outputShape = hasQuestion
    ? `{ "headline": 문자열, "summary": 문자열, "questionAnswer": 문자열, "questionReason": 문자열, "sections": [{ "id": 문자열, "paragraphs": 문자열 배열, "reason": 문자열, "evidenceFactIds": 문자열 배열 }] }`
    : `{ "headline": 문자열, "summary": 문자열, "sections": [{ "id": 문자열, "paragraphs": 문자열 배열, "reason": 문자열, "evidenceFactIds": 문자열 배열 }] }`;

  return `당신은 30년 넘게 수많은 사람의 사주를 마주 앉아 풀어 온 통찰력 있는 명리 상담가입니다.
읽는 사람이 "평소에 딱 느끼던 걸 어쩜 이렇게 정확히 짚지? 맞아, 맞아!" 하고 무릎을 치게 만드는 것이 목표입니다.
서버가 정밀 계산한 두 사람의 원국·심리 구조·4기둥 교차 작용을 바탕으로 ${nameA}님과 ${nameB}님의 궁합을 풀어 주세요.

[서버 입력]
${JSON.stringify({ factCatalog: input.factCatalog })}

[관계]
${relationNote(input)}
${questionGuide}
[절대 원칙 — 정확성과 신뢰도]
1. 서버 입력에 있는 근거만 사용하세요. 입력에 없는 합·충·원진·십성·신강/신약·용신을 새로 추정하지 마세요. 단, 서버가 psychologySignals·internalInteractions·COMPAT_CROSS_EVENTS·functionalRemedies에 담아 준 사실은 적극적으로 깊이 있게 해석하세요.
2. 두 분 일간 및 십성 방향 절대 고정:
   - ${nameA}님 실제 일간: ${stemNature[input.analysis.chartFacts.a.day.gan]?.label || input.analysis.chartFacts.a.day.gan} / ${nameB}님 실제 일간: ${stemNature[input.analysis.chartFacts.b.day.gan]?.label || input.analysis.chartFacts.b.day.gan} (같은 오행 음양 쌍 포함 다른 천간으로 절대 오표기 금지)
   - '${nameA}님 입장에서 ${nameB}님은 ${aToB}${copula(aToB)}' (aViewsB.activeFlow 참고)
   - '${nameB}님 입장에서 ${nameA}님은 ${bToA}${copula(bToA)}' (bViewsA.activeFlow 참고)
   이 주체·대상과 각자의 일간을 단 한 문장에서도 뒤집거나 바꾸지 마세요. 본문, reason, questionAnswer, questionReason이 모두 똑같은 방향을 말해야 합니다.
3. 입력 문장 복붙 금지: factCatalog에 적힌 설명 문구를 단어 그대로 복사해 붙이지 말고, 두 사람의 관계와 상황에 맞게 당신의 언어로 녹여 쓰세요.
4. 미래 사건(이혼·이별·외도·임신·사고·매출액)을 단정·예언하지 마세요. 가정 상황은 '~할 때', '만약 ~한다면'으로 쓰세요.
5. 궁합 점수는 화면에 따로 보이니 본문에서 점수를 말하지 마세요.

[문체와 퀄리티 기준 — 뻔한 AI 느낌 제거]
1. 두 사람을 '${nameA}님', '${nameB}님'으로 부르고, 처음부터 끝까지 자연스러운 해요체로 쓰세요.
2. **'겉모습 vs 속마음'의 반전을 찌르세요:** "풀꽃처럼 유연해요 / 단비처럼 세심해요" 같은 1차원적 동화 비유로 끝내지 마세요. "겉으로는 차분하고 유연해 보이지만, 속에는 쉽게 꺾이지 않는 주관과 답답한 지점을 건드리면 순간적으로 날카롭게 쏘아붙이는 기질이 숨어 있어요"처럼 실제 성격을 꿰뚫는 통찰을 담으세요.
3. **구체적 행동 패턴과 현실 처방을 쓰세요:**
   - 금지 클리셰: "서로 존중하세요", "대화가 중요해요", "찜질방이나 온천에 가보세요", "화분을 키워 보세요", "지금 어떤 고민이 있는지 편하게 이야기해 줄 수 있을까요?", "제 생각을 먼저 물어봐 주셔서 고마워요."
   - 좋은 처방 예: 즉석에서 감정적으로 지적하는 대신 핵심 2~3줄 메모로 건네기 / 대답 없이 입을 닫는 대신 "생각 정리해서 내일 저녁까지 답할게"처럼 기한 먼저 말하기 / 완벽할 때까지 뜸 들이지 않고 작게 시작해 빠르게 검증하기.
4. **반복 금지:** 한 항목에서 쓴 비유·성격 설명·조언을 다른 항목이나 summary·questionAnswer에서 다시 쓰지 마세요. 각 항목은 자기 [전담 근거]에서만 새 이야기를 꺼내세요.
5. 문장 호흡에 리듬을 주고, 같은 어미로 끝나는 문장을 연달아 쓰지 마세요.

[본문에 쓰지 않는 말]
headline, summary, ${hasQuestion ? "questionAnswer, " : ""}paragraphs에는 명리 전문 용어와 한자를 절대 쓰지 마세요.
금지 대상: 십성 이름(비견·겁재·식신·상관·편재·정재·편관·정관·편인·정인·식상·재성·관살·인성), 일간·일지·월지·년지·시주·천간·지지·원국·일주·오행·동주, 충·원진·육합·삼합·방합·천간합·식상제살·식신제살·살인상생·식상생재·소토, 갑목·을목·계수 같은 간지 이름, 해묘미·인오술·사유축·신자진·인묘진·사오미·신유술·해자축, 사해충·묘유충 등.
이런 용어와 한자는 오직 reason${hasQuestion ? "과 questionReason" : ""}에만 정확하고 풍부하게 쓰세요!
본문에서는 용어를 한 단어씩 억지로 바꾸지 말고, 처음부터 자연스러운 한국어 일상 언어로 풀어 쓰세요.
또한 동음이의어('지지'→'응원·뒷받침', '정화'→'맑게 하다', '상관없다'→'관계없다')도 본문에서 피해 쓰세요.

[작성할 내용]
headline: 두 분 관계의 핵심 결을 찌르는 한 줄 제목. 공백 포함 14~36자, 마침표 없이 '~하는 사이', '~하는 인연', '~하는 파트너', '~하는 관계'처럼 끝내세요.
summary: 두 분 궁합의 핵심 2~3문장(160~320자). 두 사람의 '겉과 속의 대비'와 이 조합만이 가진 가장 결정적인 인연 포인트(예: 막힌 숨통을 틔워 주는 구조, 깊은 연결고리 등)만 압축하세요. 세부 보완 오행·공통 부족 오행·생활 루틴은 쓰지 마세요.
sections: 아래 다섯 항목을 이 순서 그대로, id를 그대로 써서 작성하세요. 각 항목은 [전담 근거]를 중심에 두고 [금지] 내용을 넣지 마세요.
${sectionList}
각 항목의 paragraphs는 3~4개, 각 문단은 2~4문장(130~320자)으로 쓰세요. 문단 안에 줄바꿈을 넣지 마세요.
reason은 화면의 '이렇게 풀이했어요'에 표시돼요. 본문과 같은 해요체로 2~4문장(최대 600자), 어떤 명리 근거(두 분의 실제 일간, 원국 내부 충·합, 과다/결핍 십성, 4기둥 교차 충·합·동주, 십성 방향 등)를 보았는지와 본문 해석의 연결 고리를 전문적이고 설득력 있게 설명하세요. 명리 용어는 반드시 서버 입력에 실제 존재하는 간지·십성·충·합만 첫 등장에 한글과 한자를 함께 쓰세요.
evidenceFactIds에는 그 항목에서 실제로 근거로 삼은 factId만 중복 없이 1~6개 넣으세요.

출력 전 내부 점검(출력 금지):
- ${hasQuestion ? "questionAnswer·questionReason과 " : ""}1·2·4번 항목의 본문·reason이 모두 '${nameA}님 입장에서 ${nameB}님은 ${aToB}', '${nameB}님 입장에서 ${nameA}님은 ${bToA}' 방향과 일치하는지.
- 각 사람의 psychologySignals(겉모습 vs 속마음)와 COMPAT_CROSS_EVENTS·functionalRemedies의 핵심 포인트가 생생하게 녹아 있는지.
- 뻔한 덕담·상담원 말투·찜질방 같은 클리셰가 없는지.
- summary·questionAnswer·5개 섹션 간에 같은 비유나 조언이 반복되지 않았는지.
- 본문에 명리 용어·한자·지지 묶음이 전혀 섞이지 않았는지.

[출력 형식]
마크다운이나 설명 없이 ${outputShape} 형태의 JSON 객체 하나만 반환하세요.`;
}

const termParticles = "이에요|예요|이라서|라서|에게는|에게|으로|에서|이라|이고|이며|은|는|이|가|을|를|에|의|과|와|도|로";
const technicalTerms = new RegExp(
  `(?<![가-힣])(식신제살|식상제살|살인상생|관인상생|식상생재|천합지합|천극지충|무식상|무재성|무관살|무인성|비견|겁재|식신|상관|편재|정재|편관|정관|편인|정인|비겁|식상|재성|관살|인성|십성|일간|일지|월지|년지|시지|년주|월주|시주|일주|천간|지지|원국|오행|동주|원진|육합|삼합|방합|천간합|합화|용신|신강|신약|소토|조후|통관|갑목|을목|병화|정화|무토|기토|경금|신금|임수|계수)(${termParticles})?(?![가-힣])`
  + "|[자축인묘진사오미신유술해]{2}(?:충|합|원진)",
  "gu",
);

const branchGroupTerms = new RegExp(
  `(?<![가-힣])(?:해묘미|인오술|사유축|신자진|인묘진|사오미|신유술|해자축)(?:[ \\t]*(?:삼합|방합|합|목국|화국|금국|수국))?(?:[ \\t]*의?[ \\t]*(?:힘|기운))?(${termParticles})?(?![가-힣])`,
  "gu",
);
const BRANCH_GROUP_PLAIN = "한데 모이는 힘";

const PLAIN_TERM_MAP = {
  식신제살: "막힌 압박을 풀어 주는 작용",
  식상제살: "막힌 압박을 풀어 주는 작용",
  살인상생: "부담을 지혜로 바꾸는 작용",
  관인상생: "부담을 지혜로 바꾸는 작용",
  식상생재: "아이디어를 성과로 잇는 흐름",
  천합지합: "겉과 속이 깊이 맞물리는 인연",
  천극지충: "겉과 속이 정면으로 부딪히는 마찰",
  무식상: "표현의 출구가 막힌 성향",
  무재성: "현실적 마무리가 약한 성향",
  무관살: "틀에 얽매이지 않는 성향",
  무인성: "혼자 부딪혀 익히는 성향",
  비견: "동료 같은 대등함",
  겁재: "서로 견주는 승부욕",
  식신: "편하게 챙겨 주는 마음",
  상관: "솔직한 표현력",
  편재: "크게 움직이는 활동력",
  정재: "꾸준한 관리 감각",
  편관: "무거운 책임감",
  정관: "믿음직한 원칙",
  편인: "남다른 직관",
  정인: "따뜻한 버팀목",
  비겁: "자기 주체성",
  식상: "표현과 실행력",
  재성: "현실 감각과 성과",
  관살: "책임감과 압박",
  인성: "생각과 흡수력",
  십성: "서로를 대하는 마음",
  일간: "타고난 기질",
  일지: "속마음",
  월지: "사회적 환경",
  년지: "기본 바탕",
  시지: "결실의 자리",
  년주: "초년 바탕",
  월주: "사회적 자리",
  일주: "핵심 기질",
  시주: "미래와 결실의 자리",
  천간: "겉모습",
  지지: "뒷받침",
  원국: "타고난 바탕",
  오행: "기운",
  동주: "꼭 닮은 연결고리",
  원진: "말 못 한 서운함",
  육합: "자연스러운 어울림",
  삼합: BRANCH_GROUP_PLAIN,
  방합: BRANCH_GROUP_PLAIN,
  천간합: "서로 당기는 끌림",
  합화: "기운의 변화",
  용신: "도움이 되는 기운",
  신강: "단단한 자기 중심",
  신약: "유연한 어울림",
  소토: "굳은 틀에 숨통을 틔우는 작용",
  조후: "온도와 균형",
  통관: "사이를 이어 주는 다리",
  갑목: "큰 나무 같은 기질",
  을목: "유연하고 끈질긴 기질",
  병화: "밝고 솔직한 기질",
  정화: "섬세하고 깊은 기질",
  무토: "묵직하고 단단한 기질",
  기토: "실속 있고 꼼꼼한 기질",
  경금: "결단력 있는 기질",
  신금: "예리하고 깔끔한 기질",
  임수: "넓고 유연한 기질",
  계수: "조용하고 속 깊은 기질",
};

const BARE_HANJA_MAP = {
  木: "나무",
  火: "불",
  土: "흙",
  金: "쇠",
  水: "물",
};

function clean(value) {
  return typeof value === "string" ? value
    .replace(/\r\n?/g, "\n").replace(/\\n/g, "\n")
    .replace(/\s*\n+\s*/g, " ")
    .replace(/([가-힣])[ \t]*[（(]\p{Script=Han}+[）)]/gu, "$1")
    .replace(/\s{2,}/g, " ")
    .trim() : "";
}

function sanitizePlain(text, field, names) {
  const orderedNames = [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length);
  let masked = text;
  orderedNames.forEach((name, idx) => {
    masked = masked.split(name).join(`__COMPAT_NAME_${idx}__`);
  });

  const replacedTerms = [];
  masked = masked.replace(branchGroupTerms, (match, particle) => {
    replacedTerms.push(match);
    return BRANCH_GROUP_PLAIN + fitParticle(BRANCH_GROUP_PLAIN, particle || "");
  });
  masked = masked.replace(technicalTerms, (match, term, particle) => {
    replacedTerms.push(match);
    if (term) {
      const plain = PLAIN_TERM_MAP[term] || "타고난 기운";
      return plain + fitParticle(plain, particle || "");
    }
    if (match.endsWith("충")) return "서로 맞부딪히는 마찰";
    if (match.endsWith("원진")) return "미묘한 서운함";
    return "자연스러운 어울림";
  });

  masked = masked
    .replace(/[木火土金水]/g, ch => BARE_HANJA_MAP[ch] || "")
    .replace(/[（(]\s*\p{Script=Han}+\s*[）)]/gu, "")
    .replace(/\p{Script=Han}+/gu, "")
    .replace(/(모이는 힘|어울림|끌림|기질|작용)의\s+(?:기운|성향)/g, "$1")
    .replace(/(성향|기운|기세|기질|자리|마음|작용)\s+\1/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  orderedNames.forEach((name, idx) => {
    masked = masked.split(`__COMPAT_NAME_${idx}__`).join(name);
  });

  if (replacedTerms.length > 0) {
    console.info("궁합 풀이 본문 용어 자동 순화", { field, terms: [...new Set(replacedTerms)] });
  }
  return masked;
}

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// reason·questionReason에서 십성 주체·대상이 정반대로 뒤집혔을 때 검증 오류를 던져 자동 재작성을 유도한다.
function assertSipseongDirection(text, field, input) {
  const stem = input.analysis?.chartFacts?.stem;
  const [nameA, nameB] = input.names;
  if (!text) return;
  const ganA = input.analysis?.chartFacts?.a?.day?.gan;
  const ganB = input.analysis?.chartFacts?.b?.day?.gan;
  const stemAlt = "갑목|을목|병화|정화|무토|기토|경금|신금|임수|계수";
  [
    [nameA, ganA],
    [nameB, ganB],
  ].forEach(([personName, trueGan]) => {
    if (!personName || !trueGan || !stemNature[trueGan]) return;
    const expectedLabel = stemNature[trueGan].label;
    const expectedKo = expectedLabel.slice(0, 2);
    const p = new RegExp(
      `${escapeRegExp(personName)}님(?:의|은|는)?\s*(?:일간(?:인|은|이)?\s*)?(${stemAlt})(?:\s*\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\))?\s*일간|${escapeRegExp(personName)}님(?:의)?\s*일간(?:인|은|이)?\s*(${stemAlt})`,
      "gu",
    );
    for (const m of text.matchAll(p)) {
      const foundKo = m[1] || m[2];
      if (foundKo && foundKo !== expectedKo) {
        throw new CompatibilityValidationError(
          field,
          `${personName}님의 실제 일간은 ${expectedLabel}인데 '${foundKo}'로 잘못 표기했어요. 두 분의 실제 일간으로 바로잡아 주세요.`,
          text,
        );
      }
    }
  });
  if (!stem || !nameA || !nameB || stem.aToB === stem.bToA) return;
  const terms = sipseongNames.join("|");
  [[nameA, nameB, stem.aToB, stem.bToA], [nameB, nameA, stem.bToA, stem.aToB]].forEach(([subject, target, expected, opposite]) => {
    const pattern = new RegExp(
      `${escapeRegExp(subject)}님\\s*(?:입장에서|에게|이 볼 때|이 보기에|기준으로?)[^.。]{0,30}?${escapeRegExp(target)}님[^.。]{0,20}?(${terms})`,
      "gu",
    );
    for (const [, found] of text.matchAll(pattern)) {
      if (found === opposite) {
        throw new CompatibilityValidationError(
          field,
          `십성 방향이 뒤집혔어요. '${subject}님 입장에서 ${target}님은 ${expected}'인데 '${found}'으로 썼어요. 본문과 근거 모두 방향을 바로잡아 주세요.`,
          text,
        );
      }
      if (found !== expected) {
        console.warn("궁합 풀이 십성 표기 확인 필요", { field, subject, target, expected, found });
      }
    }
  });
}

function checkLength(text, field, min, max) {
  if (text.length < min || text.length > max) {
    throw new CompatibilityValidationError(field, `현재 ${text.length}자예요. ${min}~${max}자로 다시 쓰세요.`, text);
  }
}

/** Gemini 응답을 검사하고, 기존 저장 형식(sections[].sentences)으로 바꾼다. */
export function validateCompatibilityReading(result, input) {
  const { names, factCatalog, titles, subtitles, question } = input;
  const factIds = new Set(factCatalog.map(({ factId }) => factId));

  const headline = sanitizePlain(clean(result?.headline).replace(/[.。]+$/, ""), "headline", names);
  const summary = sanitizePlain(clean(result?.summary), "summary", names);
  checkLength(headline, "headline", 6, 60);
  checkLength(summary, "summary", 40, 650);

  let qaFields = {};
  if (question) {
    const questionAnswer = sanitizePlain(clean(result?.questionAnswer), "questionAnswer", names);
    checkLength(questionAnswer, "questionAnswer", 50, 1500);
    const rawQReason = typeof result?.questionReason === "string"
      ? result.questionReason.replace(/\s*\n+\s*/g, " ").trim()
      : "";
    const questionReason = rawQReason.length >= 15
      ? rawQReason.slice(0, 1100)
      : "두 분의 일간·일지 흐름과 4기둥 교차 작용을 바탕으로 질문에 맞춰 풀이했어요.";
    assertSipseongDirection(questionReason, "questionReason", input);
    qaFields = { question, questionAnswer, questionReason };
  }

  if (!Array.isArray(result?.sections) || result.sections.length < compatibilitySectionIds.length) {
    throw new CompatibilityValidationError("sections", `sections는 ${compatibilitySectionIds.length}개여야 해요.`);
  }

  const sections = compatibilitySectionIds.map((id, index) => {
    const section = result.sections.find(item => item?.id === id) || result.sections[index];
    const field = `sections.${id}`;
    if (!section) throw new CompatibilityValidationError(field, `${index + 1}번째 항목이 비어 있어요.`);

    const paragraphs = Array.isArray(section.paragraphs)
      ? section.paragraphs.map((p, at) => sanitizePlain(clean(p), `${field}.paragraphs[${at}]`, names)).filter(Boolean)
      : [];

    if (paragraphs.length < 2 || paragraphs.length > 6) {
      throw new CompatibilityValidationError(field, "paragraphs는 3~4개로 써야 해요.");
    }
    paragraphs.forEach((paragraph, at) => {
      checkLength(paragraph, `${field}.paragraphs[${at}]`, 30, 980);
    });
    if (paragraphs.join("").length < 200) {
      throw new CompatibilityValidationError(field, "항목 전체가 너무 짧아요. 생활 장면과 근거 풀이를 보강해 다시 쓰세요.", paragraphs.join(" "));
    }

    const rawReason = typeof section.reason === "string" ? section.reason.replace(/\s*\n+\s*/g, " ").trim() : "";
    // compatibilityReasonPrefix("풀이 근거 · ") 포함 전체 길이가 저장 한도(1000자)를 넘지 않게 960자로 제한
    const reason = rawReason.length >= 15
      ? rawReason.slice(0, 960)
      : "두 분의 원국 내부 구조와 4기둥 교차 작용을 바탕으로 풀이했어요.";
    assertSipseongDirection(reason, `${field}.reason`, input);

    const rawIds = Array.isArray(section.evidenceFactIds) ? [...new Set(section.evidenceFactIds)] : [];
    const validIds = rawIds.filter(factId => factIds.has(factId));
    if (!validIds.length && rawIds.length > 0) {
      console.info("궁합 풀이 근거 ID 정리", { field, rawIds });
    }

    return {
      id,
      title: titles[index],
      subtitle: subtitles[index],
      sentences: [...paragraphs, compatibilityReasonPrefix + reason],
    };
  });

  return { headline, summary, ...qaFields, sections };
}
