import "server-only";

import { analyzeCompatibility } from "./compatibility.js";
import { compatibilitySectionIds, getCompatibilityPresentation } from "./compatibility-reading.js";
import { compatibilityReasonPrefix } from "./compatibility-history.js";

// 궁합 풀이 문장만 Gemini가 쓴다. 점수·일간·일지·오행 등 계산은 compatibility.js 결과를 그대로 쓴다.
export const COMPATIBILITY_PROMPT_VERSION = "compatibility-gemini-v1";

const elementLabel = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };
const elementKeys = ["목", "화", "토", "금", "수"];
const elementList = keys => keys.map(key => elementLabel[key]).join(", ") || "없음";

export class CompatibilityValidationError extends Error {
  constructor(field, message, draft) {
    super(message);
    this.name = "CompatibilityValidationError";
    this.field = field;
    this.draft = draft;
  }
}

/** 저장된 두 사람(profile)으로 궁합을 다시 계산하고, Gemini에 넘길 근거 목록을 만든다. */
export function buildCompatibilityGeminiInput(anchor, person) {
  const names = [anchor.name, person.name];
  const analysis = analyzeCompatibility(anchor.chart, person.chart, {
    relationType: anchor.relation === "본인" ? person.relation : undefined,
    names,
    genders: [anchor.gender, person.gender],
  });
  const { a, b, stem, branch, complement, climate } = analysis.chartFacts;
  const [nameA, nameB] = names;
  const chart = (facts, name, gender) => ({
    name, gender: gender === "여" ? "여성" : "남성",
    pillars: facts.pillars, dayStem: facts.day.gan, dayBranch: facts.day.ji, monthBranch: facts.monthBranch,
    elementCounts: Object.fromEntries(elementKeys.map(key => [elementLabel[key], facts.counts[key]])),
    yang: facts.yang, yin: facts.total - facts.yang, hourIncluded: facts.hourIncluded,
  });
  const generalRelation = analysis.relationBadge === "두 사람 궁합";
  const factCatalog = [
    { factId: "COMPAT_RELATION", label: "두 사람의 관계", value: generalRelation
      ? { relation: "정해지지 않음", note: `${nameA}님과 ${nameB}님의 관계가 따로 정해지지 않았어요.` }
      : { relation: analysis.relationType, note: `${nameB}님은 ${nameA}님의 ${analysis.relationType}예요.` } },
    { factId: "COMPAT_CHART_A", label: `${nameA}님의 원국`, value: chart(a, nameA, anchor.gender) },
    { factId: "COMPAT_CHART_B", label: `${nameB}님의 원국`, value: chart(b, nameB, person.gender) },
    { factId: "COMPAT_DAY_STEMS", label: "두 일간의 관계", value: {
      relation: stem.relation.replace("A→B", `${nameA}→${nameB}`).replace("B→A", `${nameB}→${nameA}`),
      stemCombination: stem.combination,
      [`${nameA}님이 ${nameB}님을 볼 때의 십성`]: stem.aToB,
      [`${nameB}님이 ${nameA}님을 볼 때의 십성`]: stem.bToA,
    } },
    { factId: "COMPAT_DAY_BRANCHES", label: "두 일지의 관계", value: {
      branches: `${nameA} ${a.day.ji} · ${nameB} ${b.day.ji}`,
      tags: branch.tags.length ? branch.tags : ["확인된 합·충·원진 없음"],
      details: branch.facts,
    } },
    { factId: "COMPAT_COMPLEMENT", label: "서로 채워 주는 오행", value: {
      [`${nameB}님이 ${nameA}님에게 채워 주는 오행`]: elementList(complement.toA),
      [`${nameA}님이 ${nameB}님에게 채워 주는 오행`]: elementList(complement.toB),
      [`${nameA}님에게 적은 오행`]: elementList(complement.aLow),
      [`${nameB}님에게 적은 오행`]: elementList(complement.bLow),
    } },
    { factId: "COMPAT_SHARED_LOW", label: "두 분 모두 적은 오행",
      value: elementList(complement.aLow.filter(key => complement.bLow.includes(key))) },
    { factId: "COMPAT_CLIMATE", label: "두 원국을 합친 온도와 습도(간이값)", value: {
      ...climate, note: "월지와 오행 비율로 낸 간이값이에요. heat는 -1(차가움)~1(뜨거움), moisture는 -1(건조)~1(습함), balance는 0~1(오행 고르기)입니다.",
    } },
  ];
  const { titles, subtitles } = getCompatibilityPresentation(analysis.relationType, analysis.score);
  return { analysis, names, generalRelation, factCatalog, titles, subtitles };
}

const sectionGuides = {
  leadership: "두 분 각자의 타고난 기질을 한 사람씩 먼저 그려 주고, 두 기질이 만났을 때 누가 방향을 잡고 누가 조율하는지, 그 균형이 한쪽으로 기울 때 생기는 부담과 균형을 지키는 방법까지 이어 주세요. COMPAT_CHART_A, COMPAT_CHART_B, COMPAT_DAY_STEMS를 중심 근거로 쓰세요.",
  fortune: "함께할 때 돈과 복이 어떻게 움직이는지 쓰세요. 배우자·연인·함께 일하는 사이는 돈을 벌고 쓰고 모으는 방식의 차이와 관리 분담을, 가족·친구 사이는 함께할 때 쌓이는 복과 서로에게 보태 주는 힘을 중심으로 쓰세요. COMPAT_DAY_STEMS의 십성과 COMPAT_COMPLEMENT를 근거로 삼으세요. 재산 규모·투자·수익을 예측하지 마세요.",
  conflict: "두 분이 부딪히기 쉬운 지점을 '만약 ~한다면'처럼 가정한 생활 장면 하나로 보여 주세요. 왜 하필 그 지점인지 기질 차이와 COMPAT_DAY_BRANCHES, COMPAT_CLIMATE로 풀어 주고, 부딪혔을 때 두 분이 쓸 수 있는 규칙 하나를 제안하세요. 일지에 충이나 원진이 없으면 있는 것처럼 쓰지 마세요.",
  reconcile: "다툰 뒤 누가 먼저 손을 내밀면 좋은지와 그 이유를 쓰고, 상대의 마음을 여는 실제 말 한마디(따옴표 안의 대화 예시 하나)와 행동 하나를 제안하세요. 각자의 일지와 기질을 근거로 삼고, 한 사람이 먼저 다가가면 다른 사람이 어떻게 화답하면 좋은지까지 이어 주세요.",
  harmony: "서로의 부족한 기운을 어떻게 채워 주는지 음양의 비율, 온도(불과 물 기운의 비율), COMPAT_COMPLEMENT, COMPAT_SHARED_LOW로 풀어 주세요. 마지막 문단에는 두 분이 함께 해 볼 구체적인 생활 루틴 하나를 제안하세요.",
};

function relationNote(input) {
  const [nameA, nameB] = input.names;
  if (input.generalRelation) return "두 사람의 관계가 정해지지 않았어요. 가족·연인으로 단정하지 말고 서로 가까이 지내는 두 사람의 관계로 쓰세요.";
  return {
    배우자: "부부 사이예요. 마지막 항목(속궁합)은 정서적·신체적 친밀감과 교감을 은유로 부드럽게 쓰고, 성적인 묘사는 하지 마세요.",
    연인: "연인 사이예요. 마지막 항목(끌림과 교감)은 정서적·신체적 친밀감을 은유로 부드럽게 쓰고, 성적인 묘사는 하지 마세요. 결혼이나 이별을 예측하지 마세요.",
    자녀: `${nameA}님은 부모, ${nameB}님은 자녀예요. 아이의 성격을 낙인처럼 정하지 말고 부모가 아이를 이해하고 도울 방법을 중심으로 쓰세요. 성적·지능·진로를 예측하지 마세요.`,
    부모: `${nameB}님은 ${nameA}님의 부모예요. 존중과 적당한 거리, 표현 방식의 차이를 중심으로 쓰세요.`,
    "형제·자매": "형제·자매 사이예요. 비교와 역할, 함께 맡는 집안일을 중심으로 쓰세요.",
    친구: "친구 사이예요. 우정의 호흡과 서로에게 주는 자극을 중심으로 쓰고, 돈거래를 권하지 마세요.",
    기타: "일이나 활동을 함께하는 사이로 보고 역할 분담과 소통을 중심으로 쓰세요.",
  }[input.analysis.relationType];
}

export function compatibilityResponseSchema() {
  const string = { type: "STRING" };
  const object = properties => ({ type: "OBJECT", properties, required: Object.keys(properties), propertyOrdering: Object.keys(properties) });
  return object({
    headline: string,
    summary: string,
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
  const sectionList = compatibilitySectionIds.map((id, index) =>
    `${index + 1}. id "${id}" — 제목 '${input.titles[index]}', 이 항목이 답할 질문 '${input.subtitles[index]}'. ${sectionGuides[id]}`).join("\n");
  return `당신은 수십 년 동안 사람들의 사주를 읽어 온 노련한 역술가입니다. 서버가 검증한 두 사람의 만세력 근거를 앞에 펼쳐 두고, 찾아온 ${nameA}님과 ${nameB}님을 마주 앉혀 두 분의 궁합을 차분히 들려주듯 쓰세요.

[서버 입력]
${JSON.stringify({ factCatalog: input.factCatalog })}

[관계]
${relationNote(input)}

[공통 원칙]
입력에 있는 근거만 사용하세요. 사주를 다시 계산하거나 입력에 없는 합·충·형·파·해, 신강·신약, 용신·기신, 합화를 추정하지 마세요.
두 사람의 직업, 실제 사건, 가족 구성, 지난 경험을 지어내지 마세요. 장면은 '만약 ~한다면', '~할 때'처럼 가정형으로 쓰세요.
이혼·이별·외도·재혼·임신·건강·사고처럼 특정 사건이 일어난다고 단정하지 마세요. 관계의 결말을 예언하지 마세요.
겁을 주지도, 듣기 좋은 말만 하지도 마세요. 잘 맞는 점은 어떻게 살릴지, 부딪히는 점은 무엇을 미리 살필지 함께 말해 주세요.
궁합 점수는 화면에 따로 보이니 본문에서 점수를 말하지 마세요.

[화자와 말투]
두 사람을 '${nameA}님', '${nameB}님'으로 부르고, 함께 말할 때는 '두 분'이라고 부르세요. 처음부터 끝까지 해요체(~해요, ~예요, ~보세요)로 쓰고 합쇼체와 섞지 마세요.
역술가는 사주에서 읽은 것을 먼저 말하고 그 뜻을 풀어 줍니다. '두 분 사이에는 ~이 보여요'처럼 관찰을 말한 뒤, 그것이 생활에서 어떻게 드러나는지, 어떻게 맞춰 가면 좋은지를 이어서 들려주세요.
계절·날씨·길·물·불·나무·쇠·흙처럼 사주에 어울리는 자연의 이미지를 쓰되, 한 항목에서는 이미지 하나를 골라 끝까지 이어 가세요. 이미지를 쓴 다음 문장에서는 그것이 현실에서 무엇을 뜻하는지 바로 풀어 주세요.
짧은 문장으로 핵심을 말하고 이어지는 문장에서 이유와 조건을 풀어 문장 길이에 변화를 주세요.
좋은 예: "두 분 사이에는 단단한 쇠와 그 쇠를 다듬는 손길이 함께 보여요. 한 분이 큰 방향을 정하면, 다른 한 분은 그 안의 작은 어긋남부터 알아차려요. 그래서 둘이 같은 일을 맡으면 속도는 조금 늦어도 마무리가 깔끔해지는 형국이에요."
나쁜 예: "두 분은 서로를 존중하면 좋은 관계를 유지할 수 있습니다." (근거도 장면도 없고 누구에게나 맞는 말입니다.)
'서로 노력하세요', '대화가 중요해요' 같은 상투어로 끝내지 마세요. '~할 수 있어요', '~하는 것이 중요해요', '~하는 것이 좋아요'는 한 항목에서 각각 한 번을 넘기지 말고, 같은 어미로 끝나는 문장을 두 번 연달아 쓰지 마세요.
어미는 관찰('~이 보여요'), 운의 판단('~하는 형국이에요', '~하는 인연이에요'), 예고('~하게 될 거예요', '~면 길이 트여요'), 당부('~해 두세요', '서두르지 마세요')를 섞어 변주하세요.

[근거를 읽는 법]
십성은 서버가 준 값만 아래 뜻으로 읽으세요. 'A가 B를 볼 때의 십성'은 A에게 B가 어떤 의미로 다가오는지를 뜻해요. 비견: 나란히 선 동료, 대등한 경쟁. 겁재: 경쟁, 함께 쓰는 돈과 몫 나누기. 식신: 편안하게 챙겨 주고 싶은 마음, 생활의 여유. 상관: 표현과 말, 상대를 바꾸려는 마음. 편재: 크게 움직이는 돈과 활동, 자유로운 끌림. 정재: 꾸준한 살림, 계획적인 관리, 책임지고 싶은 마음. 편관: 무거운 책임, 긴장과 자극. 정관: 믿음과 규칙, 기대고 싶은 기준. 편인: 직관, 혼자 생각하는 시간, 독특한 이해. 정인: 보살핌과 배움, 감싸 주는 마음.
일지 관계: 육합은 생활 리듬이 자연스럽게 맞물리는 조합, 삼합·방합은 함께 있을수록 힘이 모이는 조합, 충은 끌림과 자극이 큰 만큼 생활 방식이 엇갈리기 쉬운 조합, 원진은 말하지 않은 서운함이 쌓이기 쉬운 조합, 같은 일지는 익숙한 반응이 겹치는 조합이에요. 천간합(stemCombination true)은 서로를 붙드는 끌림이지 합화 확정이 아니에요.
오행 개수는 많고 적음만으로 좋고 나쁨을 정하지 말고, 서로 채워 주는 방향(COMPAT_COMPLEMENT)과 함께 읽으세요.

[본문에 쓰지 않는 말]
headline, summary, paragraphs에는 명리 용어와 한자를 쓰지 마세요. 십성 이름, 일간·일지·월지·천간·지지·원국·일주·오행, 충·원진·육합·삼합·방합·천간합, 갑목·경금 같은 간지·오행 이름은 reason에만 쓰세요. 본문에서는 '단단한 쇠 같은 기질', '불 기운', '물 기운'처럼 생활 언어로 바꿔 쓰세요.
같은 글자의 일상어도 용어로 걸리니 본문에서 바꿔 쓰세요. '지지'는 '응원·뒷받침'으로, '정화'는 '맑게 하다'로, '상관없다'는 '관계없다'로 쓰세요.

[작성할 내용]
headline: 두 분의 관계를 한 줄로 그린 제목이에요. 공백 포함 14~36자, 명리 용어와 마침표 없이 '~하는 사이', '~하는 인연', '~하는 관계'처럼 끝내세요.
summary: 두 분 궁합의 핵심을 2~3문장, 150~320자로 들려주세요. 한 분씩의 기질과 둘이 만났을 때의 흐름이 함께 드러나게 쓰세요.
sections: 아래 다섯 항목을 이 순서 그대로, id를 그대로 써서 작성하세요.
${sectionList}
각 항목의 paragraphs는 3~4개이고, 각 문단은 2~4문장 120~320자예요. 문단 안에 줄바꿈을 넣지 마세요. 항목끼리 같은 조언을 반복하지 마세요.
reason은 화면의 '이렇게 풀이했어요'에 표시돼요. 본문과 같은 해요체로 2~4문장, 어떤 근거를 봤는지, 그 용어가 무슨 뜻인지, 본문의 해석과 어떻게 이어지는지 설명하세요. 명리 용어는 첫 등장에 한글과 한자를 함께 쓰세요(예: 경금(庚金)).
evidenceFactIds에는 그 항목에서 실제로 근거로 삼은 factId만 중복 없이 1~6개 넣으세요.

출력 전에 본문과 reason이 같은 해석을 말하는지, 해요체와 호칭이 끝까지 이어지는지, 본문에 명리 용어나 한자가 섞이지 않았는지, 근거 밖의 사건을 지어내지 않았는지 확인하세요. 점검 내용은 출력하지 마세요.

[출력 형식]
마크다운이나 설명 없이 { "headline": 문자열, "summary": 문자열, "sections": [{ "id": 문자열, "paragraphs": 문자열 배열, "reason": 문자열, "evidenceFactIds": 문자열 배열 }] } 형태의 JSON 객체 하나만 반환하세요.`;
}

const technicalTerms = /(?<![가-힣])(?:비견|겁재|식신|상관|편재|정재|편관|정관|편인|정인|십성|일간|일지|월지|천간|지지|원국|일주|오행|원진|육합|삼합|방합|천간합|합화|용신|신강|신약|갑목|을목|병화|정화|무토|기토|경금|신금|임수|계수)(?=(?:에게는|에게|으로|에서|이라|이고|이며|은|는|이|가|을|를|에|의|과|와|도|로)?(?![가-힣]))|[자축인묘진사오미신유술해]{2}(?:충|합)/gu;

// 본문에 명리 용어가 실수로 섞여 들어왔을 때 받침(조사)을 유지하며 자연스러운 생활 언어로 순화한다.
const PLAIN_TERM_MAP = {
  비견: "대등한 동반 성향",
  겁재: "경쟁과 자극의 기세",
  식신: "편안한 돌봄 성향",
  상관: "솔직한 표현 성향",
  편재: "활동적인 재물 기세",
  정재: "꾸준한 살림의 지혜",
  편관: "무거운 책임감",
  정관: "단단한 원칙과 믿음",
  편인: "깊은 직관적 시선",
  정인: "따뜻한 보살핌",
  십성: "타고난 관계 성향",
  일간: "타고난 본성",
  일지: "가까운 관계의 자리",
  월지: "계절 기운의 자리",
  천간: "겉으로 드러난 성향",
  지지: "마음의 토대",
  원국: "타고난 바탕",
  일주: "핵심 성향의 뿌리",
  오행: "다섯 기운",
  원진: "미묘한 서운함",
  육합: "자연스러운 어울림",
  삼합: "힘이 모이는 어울림",
  방합: "같은 방향의 어울림",
  천간합: "서로를 당기는 끌림",
  합화: "기운의 변화",
  용신: "도움이 되는 기운",
  신강: "자기 중심이 단단한 성향",
  신약: "유연하게 어우러지는 성향",
  갑목: "큰 나무의 성향",
  을목: "유연한 풀꽃의 성향",
  병화: "밝은 태양의 열기",
  정화: "은은한 촛불의 온기",
  무토: "듬직한 큰 산의 무게",
  기토: "부드러운 들판의 온기",
  경금: "단단한 쇠의 성향",
  신금: "섬세한 보석의 성향",
  임수: "넓은 바다의 기세",
  계수: "촉촉한 단비의 기세",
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
  // 이름(예: '정인')이 용어 치환에 걸리지 않도록 임시 토큰으로 보호한다.
  const orderedNames = [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length);
  let masked = text;
  orderedNames.forEach((name, idx) => {
    masked = masked.split(name).join(`__COMPAT_NAME_${idx}__`);
  });

  const replacedTerms = [];
  masked = masked.replace(technicalTerms, match => {
    replacedTerms.push(match);
    if (PLAIN_TERM_MAP[match]) return PLAIN_TERM_MAP[match];
    if (match.endsWith("충")) return "생활 방식의 부딪힘";
    if (match.endsWith("합")) return "자연스러운 어울림";
    return "타고난 기운";
  });

  // 괄호 밖 단독 오행 한자는 한글로 바꾸고, 남은 한자는 정리한다.
  masked = masked
    .replace(/[木火土金水]/g, ch => BARE_HANJA_MAP[ch] || "")
    .replace(/[（(]\s*\p{Script=Han}+\s*[）)]/gu, "")
    .replace(/\p{Script=Han}+/gu, "")
    .replace(/(성향|기운|기세|자리)\s+\1/g, "$1")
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

function checkLength(text, field, min, max) {
  if (text.length < min || text.length > max) {
    throw new CompatibilityValidationError(field, `현재 ${text.length}자예요. ${min}~${max}자로 다시 쓰세요.`, text);
  }
}

/** Gemini 응답을 검사하고, 기존 저장 형식(sections[].sentences)으로 바꾼다. */
export function validateCompatibilityReading(result, input) {
  const { names, factCatalog, titles, subtitles } = input;
  const factIds = new Set(factCatalog.map(({ factId }) => factId));

  const headline = sanitizePlain(clean(result?.headline).replace(/[.。]+$/, ""), "headline", names);
  const summary = sanitizePlain(clean(result?.summary), "summary", names);
  checkLength(headline, "headline", 6, 60);
  checkLength(summary, "summary", 40, 650);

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
      checkLength(paragraph, `${field}.paragraphs[${at}]`, 30, 1000);
    });
    if (paragraphs.join("").length < 200) {
      throw new CompatibilityValidationError(field, "항목 전체가 너무 짧아요. 생활 장면과 근거 풀이를 보강해 다시 쓰세요.", paragraphs.join(" "));
    }

    const rawReason = typeof section.reason === "string" ? section.reason.replace(/\s*\n+\s*/g, " ").trim() : "";
    const reason = rawReason.length >= 15
      ? rawReason.slice(0, 1200)
      : "두 분의 일간·일지 관계와 서로 채워 주는 오행 흐름을 바탕으로 풀이했어요.";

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

  return { headline, summary, sections };
}