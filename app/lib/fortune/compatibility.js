import { buildCompatibilityReading } from "./compatibility-reading.js";
import { getOhaengCount } from "../saju/ohaeng.js";
import { getSipseong } from "../saju/sipseong.js";

const elements = ["목", "화", "토", "금", "수"];
const names = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };
const stems = "갑을병정무기경신임계";
const branches = "자축인묘진사오미신유술해";
const stemHanja = "甲乙丙丁戊己庚辛壬癸";
const branchHanja = "子丑寅卯辰巳午未申酉戌亥";
const stemPairs = ["갑기", "을경", "병신", "정임", "무계"];
const sixHarmonies = ["자축", "인해", "묘술", "진유", "사신", "오미"];
const clashes = ["자오", "축미", "인신", "묘유", "진술", "사해"];
const grievances = ["자미", "축오", "인유", "묘신", "진해", "사술"];
const tripleGroups = ["신자진", "해묘미", "인오술", "사유축"];
const seasonalGroups = ["인묘진", "사오미", "신유술", "해자축"];
const seasonClimate = {
  인: [-.45, .15], 묘: [-.12, .2], 진: [.2, .5],
  사: [.55, -.15], 오: [1, -.45], 미: [.8, -.65],
  신: [.25, -.25], 유: [-.12, -.65], 술: [-.4, -.75],
  해: [-.7, .75], 자: [-1, .65], 축: [-.78, .35],
};

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));

function normalizeSymbol(value, alphabet, hanja) {
  if (typeof value !== "string" || value.trim().length !== 1) return "";
  const symbol = value.trim();
  if (alphabet.includes(symbol)) return symbol;
  return alphabet[hanja.indexOf(symbol)] || "";
}

function normalizePillar(pillar) {
  const gan = normalizeSymbol(pillar?.gan, stems, stemHanja);
  const ji = normalizeSymbol(pillar?.ji, branches, branchHanja);
  return gan && ji ? { gan, ji } : null;
}

function normalizePerson(input, label) {
  const chart = input?.saju ?? input;
  const source = chart?.pillars ?? chart;
  const year = normalizePillar(source?.year);
  const month = normalizePillar(source?.month);
  const day = normalizePillar(source?.day);
  if (input?.success === false || !year || !month || !day) {
    throw new TypeError(`${label}의 만세력 년주·월주·일주를 확인해 주세요.`);
  }
  const unknown = input?.unknownTime === true || chart?.unknownTime === true || input?.metadata?.unknownTime === true;
  const hour = unknown ? null : normalizePillar(source?.hour);
  const pillars = [year, month, day, ...(hour ? [hour] : [])];
  const supplied = chart?.ohaengCount ?? chart?.elementCounts ?? input?.ohaengCount ?? input?.elementCounts;
  const complete = elements.every(key => Number.isInteger(supplied?.[key]) && supplied[key] >= 0)
    && elements.reduce((sum, key) => sum + supplied[key], 0) === pillars.length * 2;
  // 시주가 빠졌을 때는 포함된 원국 글자만 기존 오행 집계 함수로 다시 센다.
  const counts = hour && complete ? Object.fromEntries(elements.map(key => [key, supplied[key]])) : getOhaengCount(pillars);
  return { year, month, day, hour, pillars, counts };
}

function complement(receiver, giver) {
  const needs = elements.filter(key => receiver.counts[key] <= 1);
  const filled = needs.filter(key => giver.counts[key] >= 2);
  // 이미 균형이 있는 경우도 보완 부족으로 감점하지 않는다.
  return { needs, filled, ratio: needs.length ? filled.length / needs.length : 1 };
}

function pairMatches(list, a, b) {
  return list.includes(a + b) || list.includes(b + a);
}

function branchAnalysis(a, b) {
  const left = a.day.ji;
  const right = b.day.ji;
  const all = new Set([...a.pillars, ...b.pillars].map(pillar => pillar.ji));
  const findGroup = groups => left === right ? null
    : groups.find(group => group.includes(left) && group.includes(right)) ?? null;
  const triple = findGroup(tripleGroups);
  const seasonal = findGroup(seasonalGroups);
  const complete = group => Boolean(group && [...group].every(ji => all.has(ji)));
  const facts = [];
  const tags = [];
  let points = 18;
  if (pairMatches(sixHarmonies, left, right)) {
    tags.push("육합");
    facts.push("육합 · 생활 리듬을 맞추기 쉬운 조합");
    points += 8;
  }
  if (complete(triple)) {
    tags.push("삼합");
    facts.push(`삼합 ${triple} · 두 원국을 함께 볼 때 세 지지가 모임`);
    points += 5;
  } else if (triple) {
    facts.push(`삼합 후보 ${triple} · 세 번째 지지가 모이지 않음`);
  }
  if (complete(seasonal)) {
    tags.push("방합");
    facts.push(`방합 ${seasonal} · 두 원국을 함께 볼 때 세 지지가 모임`);
    points += 4;
  } else if (seasonal) {
    facts.push(`방합 후보 ${seasonal} · 세 번째 지지가 모이지 않음`);
  }
  if (pairMatches(clashes, left, right)) {
    tags.push("충");
    facts.push("충 · 생활 방식과 약속의 차이를 확인하기");
    points -= 8;
  }
  if (pairMatches(grievances, left, right)) {
    tags.push("원진");
    facts.push("원진 · 상대의 의도를 추측하기 전에 직접 확인하기");
    points -= 5;
  }
  if (left === right) {
    tags.push("동일");
    facts.push("같은 일지 · 익숙한 방식과 반복되는 반응에 주목");
    points += 2;
  }
  return { points: clamp(points, 0, 30), facts, tags };
}

function stemAnalysis(a, b) {
  const left = a.day.gan;
  const right = b.day.gan;
  const i = Math.floor(stems.indexOf(left) / 2);
  const j = Math.floor(stems.indexOf(right) / 2);
  const difference = (j - i + 5) % 5;
  const relation = difference === 0 ? "같은 오행"
    : difference === 1 ? "상생(A→B)"
      : difference === 4 ? "상생(B→A)"
        : difference === 2 ? "상극(A→B)" : "상극(B→A)";
  const combination = pairMatches(stemPairs, left, right);
  const points = combination ? 20 : difference === 0 ? 15 : [1, 4].includes(difference) ? 17 : 10;
  return { points, combination, relation, aToB: getSipseong(left, right), bToA: getSipseong(right, left) };
}

function combinedHarmony(a, b) {
  const portion = person => {
    const total = person.pillars.length * 2;
    return elements.map(key => person.counts[key] / total);
  };
  // 시간 미상 한 사람의 비중이 작아지지 않도록 각 원국의 비율을 같은 비중으로 합친다.
  const weightsA = portion(a);
  const weightsB = portion(b);
  const merged = weightsA.map((x, i) => (x + weightsB[i]) / 2);
  const distance = merged.reduce((sum, value) => sum + Math.abs(value - .2), 0);
  const balance = clamp(1 - distance / 1.6);
  function climate(person, weights) {
    const [heat, moisture] = seasonClimate[person.month.ji];
    return [heat * .65 + (weights[1] - weights[4]) * .35,
      moisture * .65 + (weights[4] - (weights[1] + weights[3]) / 2) * .35];
  }
  const [heatA, moistureA] = climate(a, weightsA);
  const [heatB, moistureB] = climate(b, weightsB);
  const heat = (heatA + heatB) / 2;
  const moisture = (moistureA + moistureB) / 2;
  const climateBalance = clamp(1 - (Math.abs(heat) + Math.abs(moisture)) / 2);
  return {
    points: 10 * balance + 5 * climateBalance,
    balance,
    heat,
    moisture,
  };
}

function displayPillars(person) {
  return person.pillars.map(({ gan, ji }) => gan + ji).join(" · ") + (person.hour ? "" : " (시주 제외)");
}

/** 기존 /api/saju 응답 또는 응답의 saju 객체를 받는다. */
export function analyzeCompatibility(personA, personB, { relationType, names: personNames, genders } = {}) {
  const a = normalizePerson(personA, "A");
  const b = normalizePerson(personB, "B");
  const aHelp = complement(a, b);
  const bHelp = complement(b, a);
  const complementaryElements = elements.filter(key => aHelp.filled.includes(key) || bHelp.filled.includes(key)).map(key => names[key]);
  const day = branchAnalysis(a, b);
  const stem = stemAnalysis(a, b);
  const overall = combinedHarmony(a, b);
  const raw = 35 * (aHelp.ratio + bHelp.ratio) / 2 + day.points + stem.points + overall.points;
  // 항목 원점수는 100점 만점, 화면 점수만 요청된 55~98점 척도로 환산한다.
  const score = clamp(Math.round(55 + 43 * raw / 100), 55, 98);
  const reading = buildCompatibilityReading({ score, relationType, names: personNames, genders, a, b, aHelp, bHelp, branch: day, stem });
  const lineStyle = score >= 85 ? "rose-glow" : score >= 70 ? "champagne-gold" : "slate-dotted";
  const branchText = day.facts.join(" / ") || "해당 조합이 없어 일지의 생활 리듬은 중립으로 평가";
  const stemText = `${stem.combination ? "천간합 · " : ""}${stem.relation} · A가 B를 볼 때 ${stem.aToB}, B가 A를 볼 때 ${stem.bToA}`;
  const highlights = [
    complementaryElements.length ? `서로 보완하는 오행은 ${complementaryElements.join(", ")}입니다.` : "상대가 두 개 이상 지닌 부족 오행이 없어, 오행 보완은 각자의 분포를 중심으로 살펴봅니다.",
    `일지 ${a.day.ji}·${b.day.ji}: ${branchText}`,
    `일간 ${a.day.gan}·${b.day.gan}: ${stemText}`,
  ];
  const percent = value => (Math.round(value * 100) / 100).toFixed(2);
  const list = items => items.map(key => names[key]).join(", ") || "없음";
  const detailPromptData = [
    "다음은 두 원국의 명리 관계를 해석하기 위한 자료입니다. 제공된 근거와 일상에서 조율할 방법을 설명하고 미래나 관계 결과를 단정하지 마세요.",
    `A 원국: ${displayPillars(a)} / 오행 ${JSON.stringify(a.counts)}`,
    `B 원국: ${displayPillars(b)} / 오행 ${JSON.stringify(b.counts)}`,
    `보완 방향: B→A ${list(aHelp.filled)}, A→B ${list(bHelp.filled)}`,
    `일지 ${a.day.ji}·${b.day.ji}: ${branchText}`,
    `일간 ${a.day.gan}·${b.day.gan}: ${stemText}. 천간합은 합화 확정을 뜻하지 않습니다.`,
    `전체 조화 추정: 오행 균형 ${percent(overall.balance)}(0~1), 온도 ${percent(overall.heat)}, 습도 ${percent(overall.moisture)}(-1~1). 월지를 참고한 간이값입니다.`,
    `서비스 척도: ${score}점 / ${reading.grade}`,
  ].join("\n");
  // Gemini 풀이에 넘길 계산 결과. 새로 계산하지 않고 위에서 구한 값만 모은다.
  const yang = person => person.pillars.reduce((sum, { gan, ji }) => sum + "갑병무경임".includes(gan) + "자인진오신술".includes(ji), 0);
  const side = person => ({
    pillars: displayPillars(person), day: person.day, monthBranch: person.month.ji,
    counts: person.counts, yang: yang(person), total: person.pillars.length * 2, hourIncluded: Boolean(person.hour),
  });
  const chartFacts = {
    a: side(a), b: side(b),
    stem: { relation: stem.relation, combination: stem.combination, aToB: stem.aToB, bToA: stem.bToA },
    branch: { tags: day.tags, facts: day.facts },
    complement: { toA: aHelp.filled, toB: bHelp.filled, aLow: aHelp.needs, bLow: bHelp.needs },
    climate: { balance: Number(percent(overall.balance)), heat: Number(percent(overall.heat)), moisture: Number(percent(overall.moisture)) },
  };
  return { lineStyle, complementaryElements, highlights, detailPromptData, chartFacts, ...reading };
}
