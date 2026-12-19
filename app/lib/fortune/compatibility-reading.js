import { withParticle as p } from "./korean-particle.js";

// 궁합 풀이 문장 생성 전용 모듈. 만세력·점수는 compatibility.js와 /api/saju 결과를 그대로 받아 해석만 한다.

const elements = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };
const elementKeys = ["목", "화", "토", "금", "수"];
const mother = { 목: "수", 화: "목", 토: "화", 금: "토", 수: "금" };
const generates = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const controls = { 목: "토", 화: "금", 토: "수", 금: "목", 수: "화" };
const stemElement = { 갑: "목", 을: "목", 병: "화", 정: "화", 무: "토", 기: "토", 경: "금", 신: "금", 임: "수", 계: "수" };
const yangStems = "갑병무경임";
const yangBranches = "자인진오신술";
const branchHanja = { 자: "子", 축: "丑", 인: "寅", 묘: "卯", 진: "辰", 사: "巳", 오: "午", 미: "未", 신: "申", 유: "酉", 술: "戌", 해: "亥" };
const branchLabel = ji => `${ji}(${branchHanja[ji]})`;

const temperaments = {
  갑: ["갑목", "방향을 먼저 세우는 힘"],
  을: ["을목", "상대와 상황에 맞춰 풀어가는 힘"],
  병: ["병화", "분위기를 밝히고 먼저 움직이는 힘"],
  정: ["정화", "작은 변화에 관심을 기울이는 힘"],
  무: ["무토", "기준을 지키며 꾸준히 받쳐주는 힘"],
  기: ["기토", "세부를 챙겨 일상을 돌보는 힘"],
  경: ["경금", "우선순위를 가르고 실행하는 힘"],
  신: ["신금", "작은 차이를 알아보고 기준을 다듬는 힘"],
  임: ["임수", "여러 가능성을 열어두고 길을 찾는 힘"],
  계: ["계수", "드러나지 않은 맥락이나 감정을 읽는 힘"],
};

const natures = {
  갑: "큰 나무처럼 곧게 뻗어 나가려는 기질", 을: "덩굴처럼 유연하게 상황을 타고 넘는 기질",
  병: "태양처럼 앞에 나서 분위기를 밝히는 기질", 정: "촛불처럼 가까운 사람을 세심하게 비추는 기질",
  무: "큰 산처럼 묵직하게 자리를 지키는 기질", 기: "기름진 땅처럼 사람과 일을 품어 길러 내는 기질",
  경: "단단한 쇠처럼 결단이 빠르고 밀고 나가는 기질", 신: "다듬은 보석처럼 섬세하고 자기 기준이 분명한 기질",
  임: "큰 강처럼 넓게 품고 흐름을 읽는 기질", 계: "이슬비처럼 조용히 스며들어 마음을 읽는 기질",
};

export const compatibilitySectionIds = ["leadership", "fortune", "conflict", "reconcile", "harmony"];

const harmonyTitle = ["기운 보완", "서로의 부족한 기운을 채우는 방법"];
const familyPresentation = {
  grades: ["깊은 유대", "편안한 버팀목", "거리가 필요한 사이"],
  sections: [
    ["관계의 무게중심", "누가 기대고 누가 받쳐주는 사이일까?"],
    ["가족의 복", "함께할 때 어떤 복이 쌓일까?"],
    ["가족 갈등", "왜 꼭 이 지점에서 부딪힐까?"],
    ["화해방법", "서운함을 풀고 가까워지는 가족처방"],
    harmonyTitle,
  ],
};
const partnershipPresentation = {
  grades: ["최고의 파트너", "든든한 지기", "신중한 협력"],
  sections: [
    ["역할 분담", "누가 이끌고 누가 맞추는 사이일까?"],
    ["협업의 복", "함께하면 성과와 재물이 커질까?"],
    ["충돌 지점", "왜 꼭 이 지점에서 부딪힐까?"],
    ["관계 회복", "어긋났을 때 다시 맞추는 방법"],
    harmonyTitle,
  ],
};

const presentations = {
  배우자: {
    grades: ["천생의 반려", "단단한 신뢰", "맞춰가는 부부"],
    sections: [
      ["주도권", "누가 이끌고 누가 맞추는 사이일까?"],
      ["부부 재물복", "같이 살면 돈이 모일까?"],
      ["부부싸움", "왜 꼭 이 지점에서 부딪힐까?"],
      ["화해방법", "오래 갈수록 단단해지는 부부처방"],
      ["속궁합", "서로의 부족한 기운을 채우는 방법"],
    ],
  },
  연인: {
    grades: ["천생연분", "설레는 인연", "알아가는 사이"],
    sections: [
      ["연애 주도권", "누가 다가가고 누가 받아주는 사이일까?"],
      ["현실 궁합", "함께 미래를 그리면 기반이 단단해질까?"],
      ["연인 다툼", "왜 꼭 이 지점에서 서운해질까?"],
      ["화해방법", "다툰 뒤 더 가까워지는 연인처방"],
      ["끌림과 교감", "서로의 부족한 기운을 채우는 방법"],
    ],
  },
  자녀: {
    grades: ["빛나는 시너지", "믿고 크는 사이", "이해가 필요한 사이"],
    sections: [
      ["양육 주도권", "부모가 이끌 때와 아이에게 맡길 때는?"],
      ["아이의 복", "부모와 함께 어떤 재능과 복이 자랄까?"],
      ["부모자식 갈등", "왜 꼭 이 지점에서 부딪힐까?"],
      ["마음 여는 법", "아이와 다시 가까워지는 부모처방"],
      harmonyTitle,
    ],
  },
  부모: familyPresentation,
  "형제·자매": {
    grades: familyPresentation.grades,
    sections: [
      ["역할", "누가 앞장서고 누가 챙기는 사이일까?"],
      ["가족의 복", "함께할 때 어떤 복이 쌓일까?"],
      ["형제 갈등", "왜 꼭 이 지점에서 부딪힐까?"],
      ["화해방법", "비교와 서운함을 내려놓는 형제처방"],
      harmonyTitle,
    ],
  },
  친구: {
    grades: partnershipPresentation.grades,
    sections: [
      ["우정의 호흡", "누가 이끌고 누가 맞추는 사이일까?"],
      ["함께하는 복", "같이 하면 어떤 기회가 열릴까?"],
      ["친구 다툼", "왜 꼭 이 지점에서 어긋날까?"],
      ["화해방법", "오래 가는 우정처방"],
      harmonyTitle,
    ],
  },
  동업자: {
    grades: ["최고의 사업 파트너", "든든한 동업자", "신중한 동업"],
    sections: [
      ["사업 주도권", "누가 방향을 이끌고 누가 실무를 받쳐줄까?"],
      ["동업 재물복", "함께 사업하면 매출과 수익이 커질까?"],
      ["동업 갈등", "왜 꼭 이 지점에서 의견이 부딪힐까?"],
      ["조율방법", "오래 가는 동업을 위한 파트너십 처방"],
      harmonyTitle,
    ],
  },
  기타: partnershipPresentation,
};

export function getCompatibilityPresentation(relation, score) {
  const { grades, sections } = Object.hasOwn(presentations, relation) ? presentations[relation] : partnershipPresentation;
  return {
    grade: grades[score >= 85 ? 0 : score >= 75 ? 1 : 2],
    titles: sections.map(([title]) => title),
    subtitles: sections.map(([, subtitle]) => subtitle),
  };
}

const strengthKeywords = {
  갑: "방향 설정", 을: "상황 조율", 병: "빠른 실행", 정: "작은 변화 포착",
  무: "꾸준한 지원", 기: "세부 돌봄", 경: "우선순위 정리", 신: "기준 다듬기",
  임: "대안 찾기", 계: "감정과 맥락 파악",
};

export function compatibilityStrengthSummary(strengths) {
  const keywords = new Set(strengths.map(strength =>
    Object.keys(temperaments).find(gan => temperaments[gan][1] === strength)
  ).filter(Boolean).map(gan => strengthKeywords[gan]));
  return [...keywords].join(" · ");
}

const profiles = {
  배우자: {
    headline: "일상의 리듬과 결정 기준을 함께 세워가는 관계",
    adjust: "결정 속도와 역할 분담", action: "주말 리듬 루틴",
    summary: "두 분의 편안함은 일상의 리듬과 역할, 결정의 기준을 어떻게 나누느냐에서 나와요. 함께 정할 일과 한 사람에게 맡길 일을 먼저 구분하면 각자의 강점이 경쟁하지 않고 맞물려요.",
  },
  연인: {
    headline: "마음의 표현 속도를 맞춰가는 관계",
    adjust: "연락과 애정 표현", action: "편한 연락 시간 나누기",
    summary: "연락 횟수보다 어떤 표현에서 마음이 전해지는지 먼저 나눠보세요.",
  },
  자녀: {
    headline: "아이의 방식을 알아갈 때 자라는 신뢰",
    adjust: "지시와 응답의 속도", action: "과정을 짚어 칭찬하기",
    summary: "결과를 묻기 전에 아이가 고른 방법을 들어보고, 해낸 과정 하나를 구체적으로 칭찬해 보세요.",
  },
  부모: {
    headline: "표현 차이를 이해하며 가까워지는 관계",
    adjust: "조언과 결정의 경계", action: "부담 없는 안부 시간 정하기",
    summary: "조언 속에 담긴 걱정을 먼저 확인한 뒤, 이번에 어떤 결정은 직접 내리고 싶은지 짧게 전해보세요.",
  },
  "형제·자매": {
    headline: "차이를 인정할수록 편해지는 관계",
    adjust: "비교와 부탁의 경계", action: "가족 일 나눠 맡기",
    summary: "가족 일을 함께 맡을 때는 예전 역할을 당연하게 여기지 말고, 지금 가능한 몫을 각각 이야기해 보세요.",
  },
  친구: {
    headline: "서로의 여유를 지켜주는 편안한 우정",
    adjust: "약속과 참여의 경계", action: "부담 없는 취미 약속",
    summary: "짧은 산책이나 전시처럼 부담이 작은 약속부터 잡고, 일정이 바뀔 때는 대안을 가볍게 제안해 보세요.",
  },
  동업자: {
    headline: "역할과 수익 기준이 분명할수록 커지는 사업 파트너",
    adjust: "의사결정 권한과 수익 배분", action: "주간 정산·업무 점검 미팅",
    summary: "두 분의 동업 시너지는 각자의 강점을 영업·기획·관리 영역으로 깔끔하게 나누고, 자금과 수익 배분 기준을 처음부터 문서로 정해 둘 때 가장 크게 살아나요.",
  },
  기타: {
    headline: "역할과 기준을 나누면 편해지는 관계",
    adjust: "기대치와 마감 기준", action: "짧은 진행 상황 공유",
    summary: "함께할 일이 있다면 각자 맡을 범위와 답을 주고받을 시간을 시작 전에 합의해 보세요.",
  },
};

const voices = {
  배우자: { noun: "부부", bond: "부부", palace: "배우자궁", intimate: true },
  연인: { noun: "커플", bond: "연인", palace: "배우자궁", intimate: true },
  자녀: { noun: "부모 자녀 사이", bond: "부모와 자녀", palace: "마음의 자리" },
  부모: { noun: "부모 자녀 사이", bond: "가족", palace: "마음의 자리" },
  "형제·자매": { noun: "형제·자매 사이", bond: "형제·자매", palace: "마음의 자리" },
  친구: { noun: "친구 사이", bond: "친구", palace: "마음의 자리" },
  동업자: { noun: "동업 파트너", bond: "사업 파트너", palace: "신뢰의 자리" },
  기타: { noun: "파트너", bond: "파트너", palace: "마음의 자리" },
};

// ── 공통 해석 표현 ────────────────────────────────────────────────

const levelText = {
  strong: "자기 주관과 힘이 단단한 편",
  balanced: "힘이 한쪽으로 치우치지 않고 고른 편",
  weak: "자기 고집보다 주변 흐름에 맞추는 힘이 큰 편",
};

const traits = {
  목: ["앞으로 뻗어 나가려는 힘이 강하고", "막히면 답답함을 못 참고 먼저 움직이는 편"],
  화: ["반응이 빠르고 표현이 뜨겁고", "서운하면 그 자리에서 바로 말로 꺼내는 편"],
  토: ["한번 정한 기준을 쉽게 바꾸지 않고", "서운해도 버티다 한꺼번에 굳어 버리는 편"],
  금: ["옳고 그름의 기준이 분명하고", "납득되지 않으면 짧고 단호하게 선을 긋는 편"],
  수: ["생각이 깊고 속을 잘 드러내지 않고", "불편하면 말을 줄이고 혼자 정리할 시간을 찾는 편"],
};
const pushes = {
  목: "답답함에 일단 밀어붙이는", 화: "서운함을 그 자리에서 쏟아내는", 토: "자기 방식대로 정리하려 드는",
  금: "옳고 그름을 따져 결론부터 내리려는", 수: "말없이 혼자 판단해 버리는",
};
const responses = {
  목: "더 세게 맞서고", 화: "감정이 더 달아오르고", 토: "마음의 문을 닫고 굳어 버리고",
  금: "차갑게 선을 긋고", 수: "입을 닫고 한 걸음 물러나 버리고",
};
const hurts = {
  목: "가로막혔다고 느껴 더 세게 밀어붙이게 돼요", 화: "무시당했다고 느껴 목소리가 더 커지게 돼요",
  토: "노력을 부정당했다고 느껴 더 고집스러워져요", 금: "원칙을 무시당했다고 느껴 더 날카롭게 따지게 돼요",
  수: "이해받지 못했다고 느껴 더 깊이 숨어 버려요",
};
const palaceNeeds = {
  자: "속 깊은 대화와 둘만의 조용한 시간", 축: "말보다 꾸준한 행동과 성실함", 인: "자기 뜻을 존중받는 느낌과 새로운 활력",
  묘: "부드러운 말투와 섬세한 배려", 진: "든든하게 믿어 주는 태도와 넉넉한 포용", 사: "솔직한 표현과 따뜻한 관심",
  오: "열정적인 표현과 즉각적인 반응", 미: "세심한 보살핌과 편안한 일상", 신: "깔끔한 해결과 실질적인 도움",
  유: "정확한 사과와 약속을 지키는 모습", 술: "의리와 신뢰를 확인시켜 주는 행동", 해: "조용히 곁을 지켜 주는 따뜻함과 이해",
};
const keyWords = {
  목: "“네 생각대로 해 보자, 나도 옆에서 도울게.”", 화: "“아까 많이 서운했지? 내가 먼저 미안해.”",
  토: "“늘 챙겨 줘서 고마워, 내가 너무 몰아붙였어.”", 금: "“내가 무엇을 잘못했는지 알아. 다음엔 이렇게 할게.”",
  수: "“천천히 생각하고 말해 줘도 돼, 기다릴게.”",
};
const keyActions = {
  목: "함께 밖으로 나가 걷기", 화: "손을 잡거나 따뜻하게 안아 주기", 토: "좋아하는 음식을 차려 함께 먹기",
  금: "약속한 것을 바로 실행해 보여 주기", 수: "짧은 메모나 메시지를 먼저 건네기",
};
const triggers = [
  ["충", "일정이 갑자기 바뀌거나 급하게 결정해야 하는 상황"],
  ["원진", "말투나 표정만 보고 상대의 속뜻을 짐작하게 되는 상황"],
  ["동일", "같은 고집이 같은 순간에 정면으로 만나는 상황"],
  ["육합", "서로 믿고 미뤄 둔 일이 한꺼번에 몰리는 상황"],
  ["삼합", "서로 믿고 미뤄 둔 일이 한꺼번에 몰리는 상황"],
  ["방합", "서로 믿고 미뤄 둔 일이 한꺼번에 몰리는 상황"],
];
const spending = {
  목: "배움이나 새 일에 투자하는 데는 아낌이 없는 편", 화: "기분과 분위기에 따라 지출이 커지는 편",
  토: "꼭 필요한 곳에만 쓰고 모아 두는 편", 금: "계획한 예산 안에서 깔끔하게 쓰는 편",
  수: "정보를 비교하고 따져 보다가 한 번에 크게 결정하는 편",
};
const talents = {
  목: "배우고 성장하며 새 길을 여는 재능", 화: "사람을 밝히고 마음을 표현하는 재능", 토: "신뢰를 쌓고 꾸준히 지켜 내는 재능",
  금: "판단하고 결실을 맺는 재능", 수: "생각을 깊게 하고 지혜를 모으는 재능",
};
const nurtures = {
  목: "새로운 경험을 마음껏 해 보게 해 줄", 화: "표현을 칭찬하고 무대를 만들어 줄", 토: "꾸준히 해낸 과정을 인정해 줄",
  금: "스스로 정한 기준을 지키도록 믿어 줄", 수: "질문에 충분히 답하고 생각할 시간을 줄",
};
const gifts = {
  목: "새로 시작하는 추진력", 화: "따뜻한 표현과 활력", 토: "생활을 받쳐 주는 안정감",
  금: "기준과 마무리하는 힘", 수: "유연한 여유와 지혜",
};
const intimateGifts = {
  목: "새로운 설렘과 생기", 화: "따뜻한 온기와 다정한 표현", 토: "포근한 안정감",
  금: "믿음직한 단단함", 수: "편안한 휴식과 깊은 교감",
};
const weekendRoutines = {
  목: "주말 아침 공원이나 숲길을 함께 걷고, 화분이나 작은 텃밭처럼 둘이 같이 키우는 것을 하나 정해 돌보는 루틴",
  화: "주말에 햇볕 좋은 곳에서 함께 시간을 보내며 한 주 동안 고마웠던 일을 말로 나누는 루틴",
  토: "주말마다 같은 시간에 가까운 산이나 흙길을 함께 걸으며 생활 리듬을 고정하는 루틴",
  금: "주말에 한 주를 돌아보며 필요 없는 물건이나 일정을 하나씩 함께 덜어 내는 루틴",
  수: "주말에 물가를 걷거나 조용히 책을 읽으며 말없이 쉬는 시간도 함께 두는 루틴",
};

function copula(word) {
  return p(word, "이/가").slice(String(word).length) === "이" ? `${word}이에요` : `${word}예요`;
}

function list(keys, separator = ", ") {
  return keys.map(key => elements[key]).join(separator);
}

function joinNouns(words) {
  return words.length > 1 ? `${words.slice(0, -1).join(", ")}, ${words.at(-1)}` : words[0];
}

/** 이미 계산된 원국 글자와 오행 개수만으로 풀이에 쓸 특징을 정리한다. */
function describe(person, name) {
  const gan = person.day.gan;
  const elem = stemElement[gan];
  const counts = person.counts;
  const total = person.pillars.length * 2;
  const support = counts[elem] + counts[mother[elem]];
  const ratio = support / total;
  const max = Math.max(...elementKeys.map(key => counts[key]));
  const tops = max >= 3 ? elementKeys.filter(key => counts[key] === max) : [];
  return {
    name, gan, elem, total, counts, support, tops, max,
    ji: person.day.ji,
    stemName: temperaments[gan][0],
    strength: temperaments[gan][1],
    level: ratio >= .55 ? "strong" : ratio <= .4 ? "weak" : "balanced",
    power: ratio + (yangStems.includes(gan) ? .1 : 0),
    lead: tops[0] ?? elem,
    yang: person.pillars.reduce((sum, pillar) => sum + yangStems.includes(pillar.gan) + yangBranches.includes(pillar.ji), 0),
    heat: counts.화 - counts.수,
    keep: counts.토 + counts.금,
    wealth: controls[elem],
  };
}

function leadPhrase(person) {
  if (person.tops.length > 1) return `${list(person.tops, "·")} 기운이 각각 ${person.max}자로 많아`;
  if (person.tops.length) return `${elements[person.tops[0]]} 기운이 ${person.max}자로 가장 많아`;
  return `${person.stemName} 일간의 ${elements[person.elem]} 기운이 중심이라`;
}

function traitPhrase(person) {
  const [first, second] = person.tops.length ? person.tops : [person.elem];
  return second
    ? `${traits[first][0]} ${traits[second][0]}, ${traits[first][1]}`
    : `${traits[first][0]}, ${traits[first][1]}`;
}

// ── 1. 주도권 ────────────────────────────────────────────────

function leadershipSection(A, B, voice, stem) {
  const gap = A.power - B.power;
  const [leader, follower] = gap >= 0 ? [A, B] : [B, A];
  const type = Math.abs(gap) >= .1 ? "complement" : A.level === "weak" && B.level === "weak" ? "yield" : "equal";
  const glyphs = A.total === 8 ? "여덟" : "여섯";
  const verdict = {
    complement: `그래서 두 분은 ${p(leader.name, "이/가")} 큰 방향과 결정을 이끌고, ${p(follower.name, "이/가")} 세부 조율과 균형을 맞추는 ‘보완형’ ${copula(voice.noun)}.`,
    equal: `그래서 두 분은 어느 한쪽이 일방적으로 끌고 가기보다, 둘 다 자기 주관이 뚜렷해 나란히 걷는 ‘대등형’ ${copula(voice.noun)}.`,
    yield: `그래서 두 분은 서로에게 맞춰 주는 힘이 커서, 양보하다 결정이 늦어지기 쉬운 ‘조율형’ ${copula(voice.noun)}.`,
  }[type];
  const roles = {
    complement: `${leader.name}의 ‘${leader.strength}’이 방향을 정하고, ${follower.name}의 ‘${follower.strength}’이 빈틈을 메울 때 두 사람의 일이 가장 효율적으로 굴러가요.`,
    equal: `${A.name}의 ‘${A.strength}’과 ${B.name}의 ‘${B.strength}’이 둘 다 살아 있어, 같은 일을 두고 각자 정답을 들고 오기 쉬워요.`,
    yield: `${A.name}의 ‘${A.strength}’과 ${B.name}의 ‘${B.strength}’이 부드럽게 맞물리지만, 서로 ‘네가 정해’ 하고 미루다 기회를 놓치기 쉬워요.`,
  }[type];
  const advice = {
    complement: `다만 ${follower.name}의 조율을 당연하게 여기면 소리 없이 지치니, 중요한 결정 전에는 ${follower.name}에게 마지막 확인을 맡겨 주도권이 한쪽으로만 쏠리지 않게 하세요.`,
    equal: "‘이 일은 누구 담당’이라는 영역 지도를 한 번 정해 두고 각자 그 영역의 최종 결정권을 존중하면, 힘겨루기가 든든한 팀워크로 바뀌어요.",
    yield: `큰일은 ‘이번엔 ${A.name}, 다음엔 ${B.name}’처럼 결정 순번을 정해 두면 미루다 놓치는 일이 줄어요.`,
  }[type];
  const sameElement = stem.relation === "같은 오행"
    ? ` 두 분 모두 ${elements[A.elem]} 일간이라 자기 기준이 분명한 점은 꼭 닮았어요.` : "";
  return [
    `${p(A.name, "은/는")} ${A.stemName} 일간으로 ${natures[A.gan]}이고, ${p(B.name, "은/는")} ${B.stemName} 일간으로 ${natures[B.gan]}이에요.${sameElement}`,
    `사주 ${glyphs} 글자 중 자기 편이 되는 기운(같은 오행과 생해 주는 오행)이 ${A.name} ${A.support}자, ${B.name} ${B.support}자로, ${p(A.name, "은/는")} ${levelText[A.level]}이고 ${p(B.name, "은/는")} ${levelText[B.level]}이에요.`,
    verdict,
    roles,
    advice,
  ];
}

// ── 2. 재물·복 ────────────────────────────────────────────────

function wealthType(A, B, genders, relationType) {
  const wA = A.counts[A.wealth];
  const wB = B.counts[B.wealth];
  const spouse = relationType === "배우자" && genders;
  const keeper = A.keep === B.keep ? (A.power >= B.power ? A : B) : A.keep > B.keep ? A : B;
  const fillsA = B.counts[A.wealth] >= 2;
  const fillsB = A.counts[B.wealth] >= 2;
  if (wA >= 2 && wB >= 2) {
    return { key: "expand", holder: keeper, name: "둘 다 버는 힘이 살아 있는 맞벌이 확장형",
      reason: "두 분 모두 재물 기운이 살아 있어, 각자의 수입원이 따로 굴러가면서 함께 불어나는 구조예요." };
  }
  if (fillsA || fillsB) {
    const giver = fillsB && (!fillsA || A.counts[B.wealth] >= B.counts[A.wealth]) ? A : B;
    const receiver = giver === A ? B : A;
    const name = spouse && giver.gender === "여" ? "아내가 남편의 재물 기운을 살려 키우는 내조·상생형"
      : spouse && giver.gender === "남" ? "남편이 아내의 재물 기운을 살려 주는 외조·상생형"
        : `${p(giver.name, "이/가")} ${receiver.name}의 재물 기운을 살려 주는 상생형`;
    return { key: "support", holder: giver, giver, receiver, name,
      reason: `${giver.name}에게 많은 ${elements[receiver.wealth]} 기운이 ${receiver.name}에게는 곧 재물 기운이라, 함께할수록 ${receiver.name}의 재물운이 살아나는 구조예요.` };
  }
  if (wA >= 2 || wB >= 2) {
    const strong = wA >= 2 ? A : B;
    const name = spouse && strong.gender === "여" ? "아내가 경제적 주도권을 쥐고 이끄는 역할 전환형"
      : spouse && strong.gender === "남" ? "남편이 재물 흐름을 이끌고 아내가 지켜 주는 전통형"
        : `${p(strong.name, "이/가")} 경제적 주도권을 쥐는 주도형`;
    return { key: "lead", holder: strong, strong, name,
      reason: `${strong.name}의 재물 기운이 더 뚜렷해, 돈의 흐름을 읽고 기회를 잡는 감각이 앞서요.` };
  }
  const earner = [A, B].find(person => person.counts[generates[person.elem]] >= 3);
  return { key: "together", holder: keeper, name: "각자 벌어 공동 목표에 모아야 크게 불어나는 합심형",
    reason: `두 분 모두 타고난 재물 기운이 적은 대신, 수입을 한곳에 모아 목표를 정하는 순간 재물이 덩어리로 커지는 구조예요.${earner
      ? ` 특히 ${earner.name}에게는 재물을 만들어 내는 ${elements[generates[earner.elem]]} 기운이 ${earner.counts[generates[earner.elem]]}자나 있어 버는 힘은 충분하니, 들어온 돈을 붙잡아 두는 장치가 관건이에요.` : ""}` };
}

function wealthCounts(A, B) {
  const count = person => `${elements[person.wealth]} ${person.counts[person.wealth]}자`;
  return `재물을 뜻하는 기운(일간이 다스리는 오행)은 ${A.name} 사주에 ${count(A)}, ${B.name} 사주에 ${count(B)}예요.`;
}

function savingAdvice(type) {
  return {
    together: "저축은 각자 통장에 흩어 두지 말고 ‘공동 목표 통장’ 하나를 만들어, 월급날 두 사람 수입의 일정 비율(예: 각자 30%)을 자동이체로 먼저 모으는 방식이 가장 잘 맞아요.",
    support: `저축 목표는 재물 기운을 살려 주는 ${p(type.giver?.name, "이/가")} 세우고, ${p(type.receiver?.name, "은/는")} 수입을 늘리는 데 집중하는 분담이 효과적이에요.`,
    lead: `저축 목표와 투자 판단은 재물 감각이 살아 있는 ${p(type.strong?.name, "이/가")} 세우고, 다른 한 사람은 매달 정해진 금액을 빠짐없이 보태는 역할이 맞아요.`,
    expand: "두 분 모두 돈을 불리는 감각이 있으니 생활 자금과 투자 자금을 처음부터 나누고, 투자 쪽은 한도를 정해 각자 굴리는 방식이 좋아요.",
  }[type.key];
}

function fortuneSection(A, B, relationType, genders, aHelp, bHelp) {
  const type = wealthType(A, B, genders, relationType);
  const other = type.holder === A ? B : A;
  const spendingLine = `돈을 쓰는 방식은 ${p(A.name, "이/가")} ${spending[A.lead]}이고, ${p(B.name, "은/는")} ${spending[B.lead]}이에요.`;
  if (relationType === "배우자") {
    return [
      `두 분의 재물 궁합은 한마디로 ‘${type.name}’이에요.`,
      `${wealthCounts(A, B)} ${type.reason}`,
      `지출 성향은 ${p(A.name, "이/가")} ${spending[A.lead]}이고, ${p(B.name, "은/는")} ${spending[B.lead]}이에요.`,
      savingAdvice(type),
      `생활비는 토(土)·금(金)처럼 지키고 정리하는 기운이 더 많은 ${p(type.holder.name, "이/가")} 맡아 한 달 예산을 정하고 주 단위로 점검하면 새는 돈이 줄어요.`,
      `공동 통장과 경제권은 ${type.holder.name} 명의로 두고 ${p(type.holder.name, "이/가")} 관리하되, 큰돈이 나갈 때는 ${other.name}의 동의를 받는 규칙을 두면 한쪽이 독단한다는 불만 없이 돈이 모여요.`,
    ];
  }
  if (relationType === "연인") {
    return [
      `두 분이 함께 미래를 그릴 때의 재물 궁합은 ‘${type.name}’이에요.`,
      `${wealthCounts(A, B)} ${type.reason}`,
      spendingLine,
      `데이트 비용은 ${p(type.holder.name, "이/가")} 한 달 예산을 정하고 공동 데이트 통장에 같은 금액씩 넣어 쓰면, 돈 문제로 서운할 일이 줄어요.`,
      `결혼처럼 미래 이야기가 나올 때는 각자의 저축 목표부터 솔직하게 나눠 보세요. ${savingAdvice(type)}`,
    ];
  }
  if (relationType === "동업자") {
    return [
      `두 분의 동업 재물 궁합은 한마디로 ‘${type.name}’이에요.`,
      `${wealthCounts(A, B)} ${type.reason}`,
      spendingLine,
      `사업 자금과 회계 관리는 지키고 정리하는 기운이 더 단단한 ${p(type.holder.name, "이/가")} 맡고, 매출과 대외 확장은 ${p(other.name, "이/가")} 힘을 보태는 구조가 안정적이에요.`,
      "동업은 수익이 나기 시작할 때 갈등이 커지기 쉬우니 지분·수익 배분·비용 처리와 철수 기준까지 시작 전에 동업계약서로 남겨 두세요.",
      `역할은 ${p(A.name, "은/는")} ‘${A.strength}’, ${p(B.name, "은/는")} ‘${B.strength}’이 빛나는 분야로 나누어 서로의 결정 영역이 겹치지 않게 하는 것이 사업복을 키우는 핵심이에요.`,
    ];
  }
  if (relationType === "기타") {
    return [
      `함께 일할 때의 재물 궁합은 ‘${type.name}’이에요.`,
      `${wealthCounts(A, B)} ${type.reason}`,
      spendingLine,
      `수익 배분과 비용 처리는 시작 전에 비율을 정해 문서로 남기고, 자금 관리는 ${p(type.holder.name, "이/가")} 맡는 편이 안정적이에요.`,
      `성과를 키우려면 ${p(A.name, "은/는")} ‘${A.strength}’, ${p(B.name, "은/는")} ‘${B.strength}’이 드러나는 일을 맡아 서로의 몫이 겹치지 않게 하세요.`,
    ];
  }
  const giftLine = [
    bHelp.filled.length && `${A.name}의 ${list(bHelp.filled, "·")} 기운은 ${B.name}에게 ${p(joinNouns(bHelp.filled.map(key => gifts[key])), "을/를")} 보태고`,
    aHelp.filled.length && `${B.name}의 ${list(aHelp.filled, "·")} 기운은 ${A.name}에게 ${p(joinNouns(aHelp.filled.map(key => gifts[key])), "을/를")} 보태`,
  ].filter(Boolean).join(", ");
  const closing = {
    자녀: [
      `특히 아이인 ${B.name}의 ${elements[B.lead]} 기운은 부모가 ${nurtures[B.lead]} 때 가장 크게 자라요.`,
      `아이 이름으로 작은 통장을 만들어 용돈 일부를 함께 모으고 쓰임을 같이 정해 보면, 아이의 재물 감각과 부모에 대한 신뢰가 함께 자라요.`,
    ],
    부모: [
      `${B.name}의 경험에서 나오는 조언은 ${A.name}에게 든든한 기반이 되고, ${A.name}의 새로운 시각은 ${B.name}의 일상에 활력이 돼요.`,
      "집안의 큰일이나 재산 문제는 미리 가족회의를 열어 기록으로 남기면, 서로 돕는 복이 다툼 없이 이어져요.",
    ],
    "형제·자매": [
      "두 분은 부모님 일이나 집안 대소사를 나눠 맡을 때 가장 큰 힘이 나는 사이예요.",
      "함께 드는 비용은 미리 비율을 정하고 한 사람이 장부를 맡으면, 돈 때문에 의가 상하는 일을 막을 수 있어요.",
    ],
    친구: [
      "서로 다른 기운 덕분에 혼자라면 몰랐을 정보와 사람, 기회가 두 분 사이를 오가요.",
      "다만 돈거래나 공동 투자는 우정의 복을 깎기 쉬우니, 함께할 일은 경험과 배움 위주로 고르는 편이 오래 가요.",
    ],
  }[relationType];
  return [
    `${A.name}의 사주에서 두드러진 기운은 ${p(elements[A.lead], "으로/로")}, ${p(talents[A.lead], "이/가")} 타고난 복이고, ${p(B.name, "은/는")} ${elements[B.lead]} 기운이 두드러져 ${p(talents[B.lead], "을/를")} 지녔어요.`,
    giftLine ? `${giftLine.replace(/보태고$/, "보태")} 줘요.` : "두 분은 서로의 부족한 오행을 직접 채우기보다 각자의 균형을 지키는 사이라, 함께 쌓는 시간 자체가 복이 돼요.",
    ...closing,
  ];
}

// ── 3. 갈등 ────────────────────────────────────────────────

function conflictSection(A, B, branch, filled) {
  const [pusher, other] = A.heat === B.heat ? (A.power >= B.power ? [A, B] : [B, A]) : A.heat > B.heat ? [A, B] : [B, A];
  const trigger = triggers.find(([tag]) => branch.tags.includes(tag))?.[1] ?? "피곤이 쌓인 저녁이나 중요한 결정을 앞둔 상황";
  const scene = pusher.lead === other.lead
    ? `평소에는 말하지 않아도 통할 만큼 닮았지만, 바로 그 닮은 점 때문에 둘 다 ${traits[pusher.lead][1]}이라 한 발도 물러서지 않는 순간이 싸움의 시작이에요.`
    : `${filled ? "평소에는 서로에게 없는 기운을 채워 주며 둘도 없이 잘 맞다가도" : "평소에는 서로의 방식을 존중하며 잘 지내다가도"}, ${p(pusher.name, "이/가")} ${pushes[pusher.lead]} 순간 ${p(other.name, "은/는")} ${responses[other.lead]}, ${p(pusher.name, "은/는")} 그 모습에 ${hurts[pusher.lead]}.`;
  const cope = ["수", "토"].includes(other.lead) && pusher.lead !== other.lead
    ? `부딪혔을 때는 ${p(pusher.name, "이/가")} ‘지금 결론 내지 말고 30분 뒤에 다시 이야기하자’고 먼저 시간을 정하고, ${p(other.name, "은/는")} 그 시간이 되면 꼭 돌아와 자기 생각을 한 문장이라도 꺼내는 것이 두 분의 규칙이에요.`
    : "부딪혔을 때는 목소리가 높아지기 전에 누구든 먼저 ‘잠깐 멈춤’을 외치고, 10분 뒤 ‘나는 이게 서운했어’ 한 문장씩만 주고받는 규칙을 정해 두세요.";
  return [
    `${A.name}의 사주에는 ${leadPhrase(A)}, ${traitPhrase(A)}이에요.`,
    `${B.name}의 사주에는 ${leadPhrase(B)}, ${traitPhrase(B)}이에요.`,
    scene,
    `특히 ${trigger}에서 이 장면이 반복되기 쉬워요.`,
    cope,
    "싸움의 목표를 ‘누가 옳은가’가 아니라 ‘다음엔 어떻게 할까’ 하나로 좁히면, 같은 지점에서 다시 터지는 일이 눈에 띄게 줄어요.",
  ];
}

// ── 4. 화해 ────────────────────────────────────────────────

function reconcileSection(A, B, relationType, voice, branch, stem) {
  let opening;
  let first;
  let second;
  if (relationType === "자녀") {
    [first, second] = [A, B];
    opening = [
      `화해의 손은 언제나 부모인 ${p(A.name, "이/가")} 먼저 내밀어 주세요.`,
      "아이는 먼저 다가가는 방법을 부모에게서 배우기 때문에, 부모가 먼저 손을 내민 경험이 쌓일수록 아이도 스스로 마음을 여는 법을 익혀요.",
    ];
  } else if (A.heat !== B.heat) {
    [first, second] = A.heat > B.heat ? [A, B] : [B, A];
    opening = [
      `화해의 손은 감정이 빨리 올라오는 만큼 빨리 가라앉는 ${p(first.name, "이/가")} 먼저 내미는 것이 효과적이에요.`,
      `${p(second.name, "은/는")} 마음을 정리하는 데 시간이 더 걸려, 먼저 다가가고 싶어도 첫마디를 꺼내기 어려운 기질이거든요.`,
    ];
  } else {
    [first, second] = A.power >= B.power ? [A, B] : [B, A];
    opening = [
      `두 분은 감정의 온도가 비슷해 서로 먼저 사과하길 기다리기 쉬우니, 주도권을 쥔 ${p(first.name, "이/가")} 먼저 손을 내미는 편이 빨라요.`,
      `${p(second.name, "은/는")} 상대가 먼저 다가와 주면 생각보다 금방 마음을 푸는 편이에요.`,
    ];
  }
  const prefix = stem.combination
    ? "일간끼리 합을 이루는 두 분은 시간이 갈수록 서로를 붙드는 힘이 강해지니, "
    : branch.tags.includes("원진") ? "일지에 원진이 있으면 풀지 못한 오해가 오래 남기 쉬우니, " : "";
  return [
    ...opening,
    `${second.name}의 일지(${voice.palace}) ${branchLabel(second.ji)}에는 ${p(palaceNeeds[second.ji], "을/를")} 바라는 마음이 담겨 있어, ${keyWords[second.lead]}라는 한마디와 함께 ${p(keyActions[second.lead], "이/가")} 마음을 여는 열쇠예요.`,
    `${second.name}도 마음이 풀리면 ${first.name}의 일지 ${p(branchLabel(first.ji), "이/가")} 바라는 ${p(palaceNeeds[first.ji], "으로/로")} 화답해 주세요.`,
    `${prefix}화해한 뒤에는 ‘이번에 서로 배운 점’을 한 가지씩 말로 남겨 보세요. 이 작은 약속이 쌓일수록 같은 문제로 다투지 않는 단단한 ${p(voice.bond, "이/가")} 돼요.`,
  ];
}

// ── 5. 속궁합·기운 보완 ────────────────────────────────────────────────

function harmonySection(A, B, voice, branch, aHelp, bHelp, shared) {
  const balanced = person => Math.abs(person.yang - person.total / 2) <= 1;
  const yangHeavy = person => person.yang > person.total / 2 + 1;
  const yinYang = balanced(A) && balanced(B)
    ? "두 분 모두 음양이 고르게 섞여 있어, 다가가고 받아 주는 리듬이 어느 한쪽으로 치우치지 않는 조화로운 조합이에요."
    : yangHeavy(A) !== yangHeavy(B) && !(balanced(A) || balanced(B))
      ? `양이 많은 ${p((yangHeavy(A) ? A : B).name, "이/가")} 다가가고 음이 많은 ${p((yangHeavy(A) ? B : A).name, "이/가")} 받아 주는 자연스러운 흐름이 있어요.`
      : [A, B].every(person => yangHeavy(person) || balanced(person))
        ? "둘 다 적극적인 양의 기운이 살아 있어 열정은 크지만, 속도를 맞추는 배려가 필요해요."
        : "음의 기운이 깊은 쪽이 있어 표현은 느리지만, 한번 마음이 열리면 깊이 스며드는 사이예요.";
  const warm = [A, B].filter(person => person.heat > 0);
  const cool = [A, B].filter(person => person.heat < 0);
  const touch = voice.intimate ? "따뜻한 말과 스킨십" : "따뜻한 말과 관심";
  const temperature = warm.length === 1 && cool.length === 1
    ? `${warm[0].name}의 따뜻한 기운이 ${cool[0].name}의 차가운 기운을 데워 주고, ${cool[0].name}의 차분함이 ${warm[0].name}의 열기를 식혀 주는 온도 보완형이에요.`
    : warm.length === 2
      ? "둘 다 뜨거운 쪽이라 열정은 크지만 쉽게 달아오르고 지치기 쉬워, 차분히 쉬어 가는 시간이 필요해요."
      : cool.length === 2
        ? `둘 다 차분한 쪽이라 마음은 깊지만 표현이 늦어, ${p(touch, "을/를")} 일부러 챙길 때 온기가 살아나요.`
        : "온도가 크게 다르지 않아 서로의 컨디션을 애써 맞추지 않아도 편안해요.";
  const distance = voice.intimate ? "몸과 마음의 거리" : "마음의 거리";
  const tags = branch.tags;
  const palace = tags.includes("육합")
    ? `일지가 육합을 이루어 ${distance}가 자연스럽게 가까워지는 인연이에요.`
    : tags.includes("충")
      ? "일지가 충이라 끌림이 강한 만큼 리듬이 엇갈리기도 하니, 서로의 컨디션을 먼저 묻는 배려가 친밀감을 지켜 줘요."
      : tags.includes("원진")
        ? `일지에 원진이 있어 가까울수록 사소한 서운함이 거리감으로 번지기 쉬우니, ${voice.intimate ? "가까이 다가가기 전에" : "함께 시간을 보내기 전에"} 마음을 먼저 풀어 주는 대화가 중요해요.`
        : tags.some(tag => ["삼합", "방합"].includes(tag))
          ? "일지가 합의 기운으로 이어져 함께 있을수록 편안함이 깊어지는 사이예요."
          : tags.includes("동일")
            ? "같은 일지를 가져 서로의 리듬을 말하지 않아도 알아채는 사이예요."
            : "일지에 두드러진 합·충이 없어, 친밀감은 타고난 끌림보다 함께 쌓는 시간과 습관으로 자라는 사이예요.";
  const giftMap = voice.intimate ? intimateGifts : gifts;
  const fills = [
    aHelp.filled.length && `${B.name}의 ${list(aHelp.filled, "·")} 기운은 ${A.name}에게 ${p(joinNouns(aHelp.filled.map(key => giftMap[key])), "을/를")} 채워 주고`,
    bHelp.filled.length && `${A.name}의 ${list(bHelp.filled, "·")} 기운은 ${B.name}에게 ${p(joinNouns(bHelp.filled.map(key => giftMap[key])), "을/를")} 채워 줘요`,
  ].filter(Boolean);
  const fillSentence = fills.length
    ? `${voice.intimate ? "정서적·신체적으로 보면, " : ""}${fills.join(", ").replace(/채워 주고$/, "채워 줘요")}.`
    : "두 분은 서로의 부족한 오행을 직접 채우기보다 각자 균형을 지키는 조합이라, 함께 정한 일상 루틴이 친밀감을 키우는 통로가 돼요.";
  const routine = shared.length
    ? `두 분 모두 ${list(shared)} 기운이 비어 있으니, ${p(weekendRoutines[shared[0]], "으로/로")} 함께 채우면 ${voice.intimate ? "정서적 친밀감과 일상의 활력" : "마음의 여유와 일상의 활력"}이 함께 살아나요.`
    : "두 분이 함께 부족한 오행은 없으니, 주말마다 각자 채우고 싶은 기운의 활동을 번갈아 골라 함께해 보세요.";
  return [
    `${A.name}의 사주는 양(陽) ${A.yang}자·음(陰) ${A.total - A.yang}자, ${B.name}의 사주는 양(陽) ${B.yang}자·음(陰) ${B.total - B.yang}자로, ${yinYang}`,
    `온도로 보면 ${p(A.name, "은/는")} 화(火) ${A.counts.화}자·수(水) ${A.counts.수}자, ${p(B.name, "은/는")} 화(火) ${B.counts.화}자·수(水) ${B.counts.수}자라 ${temperature}`,
    palace,
    fillSentence,
    routine,
  ];
}

export function buildCompatibilityReading({ score, relationType, names, genders, a, b, aHelp, bHelp, branch, stem }) {
  const preferred = Object.hasOwn(profiles, relationType);
  const relation = preferred ? relationType : "기타";
  const profile = profiles[relation];
  const voice = voices[relation];
  const nameA = String(names?.[0] ?? "").trim() || "첫 번째 사람";
  const nameB = String(names?.[1] ?? "").trim() || "두 번째 사람";
  const validGenders = Array.isArray(genders) && genders.every(gender => ["여", "남"].includes(gender)) && genders[0] !== genders[1];
  const A = { ...describe(a, nameA), gender: validGenders ? genders[0] : undefined };
  const B = { ...describe(b, nameB), gender: validGenders ? genders[1] : undefined };
  const shared = aHelp.needs.filter(key => bHelp.needs.includes(key));
  const filled = aHelp.filled.length > 0 || bHelp.filled.length > 0;
  const { grade, titles, subtitles } = getCompatibilityPresentation(relation, score);
  const elementList = keys => list(keys) || "없음";
  const bodies = [
    leadershipSection(A, B, voice, stem),
    fortuneSection(A, B, relation, validGenders, aHelp, bHelp),
    conflictSection(A, B, branch, filled),
    reconcileSection(A, B, relation, voice, branch, stem),
    harmonySection(A, B, voice, branch, aHelp, bHelp, shared),
  ];

  return {
    score,
    grade,
    relationType: relation,
    relationBadge: preferred ? `${relationType} 궁합` : "두 사람 궁합",
    headline: branch.tags.includes("충") ? `${profile.adjust}에 기준이 필요한 관계` : profile.headline,
    summary: profile.summary,
    goodPoint: compatibilityStrengthSummary([A.strength, B.strength]),
    basis: {
      dayStrengths: [{ stem: A.stemName, strength: A.strength }, { stem: B.stemName, strength: B.strength }],
      dayBranches: `${a.day.ji}·${b.day.ji} · ${branch.tags.join(", ") || "확인된 합·충 없음"}`,
      complementary: `${nameB} → ${nameA} ${elementList(aHelp.filled)} / ${nameA} → ${nameB} ${elementList(bHelp.filled)}`,
      sharedLow: elementList(shared),
    },
    adjustPoint: profile.adjust,
    togetherAction: profile.action,
    sections: compatibilitySectionIds.map((id, index) => ({
      id, title: titles[index], subtitle: subtitles[index], sentences: bodies[index],
    })),
  };
}
