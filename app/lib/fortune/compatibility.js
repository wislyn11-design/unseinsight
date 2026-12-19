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
const stemElement = { 갑: "목", 을: "목", 병: "화", 정: "화", 무: "토", 기: "토", 경: "금", 신: "금", 임: "수", 계: "수" };
const branchElement = { 자: "수", 축: "토", 인: "목", 묘: "목", 진: "토", 사: "화", 오: "화", 미: "토", 신: "금", 유: "금", 술: "토", 해: "수" };
const generates = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const controls = { 목: "토", 화: "금", 토: "수", 금: "목", 수: "화" };
const mother = { 목: "수", 화: "목", 토: "화", 금: "토", 수: "금" };
const controlledBy = { 목: "금", 화: "수", 토: "목", 금: "화", 수: "토" };
const tripleElement = { 신자진: "수", 해묘미: "목", 인오술: "화", 사유축: "금" };
const seasonalElement = { 인묘진: "목", 사오미: "화", 신유술: "금", 해자축: "수" };
const pillarMeaning = {
  년주: "초년·배경·기본 성향",
  월주: "사회성·일 처리 기준·환경",
  일주: "본성·속마음·자아",
  시주: "미래·결실·결과물",
};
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

function labeledPillars(person) {
  return [
    { pos: "년주", jiPos: "년지", ...person.year },
    { pos: "월주", jiPos: "월지", ...person.month },
    { pos: "일주", jiPos: "일지", ...person.day },
    ...(person.hour ? [{ pos: "시주", jiPos: "시지", ...person.hour }] : []),
  ];
}

function sipseongGroup(dayElem, targetElem) {
  if (targetElem === dayElem) return "비겁";
  if (targetElem === generates[dayElem]) return "식상";
  if (targetElem === controls[dayElem]) return "재성";
  if (targetElem === controlledBy[dayElem]) return "관살";
  return "인성";
}

function formatPillarWithHanja(pillar) {
  const gIdx = stems.indexOf(pillar.gan);
  const bIdx = branches.indexOf(pillar.ji);
  return `${pillar.gan}${pillar.ji}(${stemHanja[gIdx] || ""}${branchHanja[bIdx] || ""})`;
}

function formatBranchWithHanja(ji) {
  const idx = branches.indexOf(ji);
  return `${ji}(${branchHanja[idx] || ""})`;
}

/** 개인 원국 내부의 십성 편중·결핍, 자체 합·충, 겉과 속의 심리 구조를 추출한다. */
function extractIndividualDynamics(person) {
  const dayElem = stemElement[person.day.gan];
  const groupElements = {
    비겁: dayElem,
    식상: generates[dayElem],
    재성: controls[dayElem],
    관살: controlledBy[dayElem],
    인성: mother[dayElem],
  };
  const groupCounts = Object.fromEntries(
    Object.entries(groupElements).map(([group, elem]) => [group, person.counts[elem] ?? 0]),
  );
  const excessGroups = Object.entries(groupCounts)
    .filter(([, count]) => count >= 3)
    .map(([group, count]) => ({ group, element: groupElements[group], elementLabel: names[groupElements[group]], count }));
  const missingGroups = Object.entries(groupCounts)
    .filter(([, count]) => count === 0)
    .map(([group]) => ({ group, element: groupElements[group], elementLabel: names[groupElements[group]] }));

  const list = labeledPillars(person);
  const branchSet = new Set(list.map(item => item.ji));
  const internalClashes = [];
  const internalGrievances = [];
  const internalHarmonies = [];

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const p1 = list[i];
      const p2 = list[j];
      const g1 = sipseongGroup(dayElem, branchElement[p1.ji]);
      const g2 = sipseongGroup(dayElem, branchElement[p2.ji]);
      if (pairMatches(clashes, p1.ji, p2.ji)) {
        const isMonthDay = p1.jiPos === "월지" && p2.jiPos === "일지";
        internalClashes.push({
          pair: p1.ji + p2.ji,
          label: `${formatBranchWithHanja(p1.ji)}·${formatBranchWithHanja(p2.ji)} 충`,
          positions: `${p1.jiPos}-${p2.jiPos}`,
          groups: `${g1}-${g2}`,
          isMonthDay,
          note: isMonthDay
            ? `${p1.jiPos}(${g1})와 ${p2.jiPos}(${g2})가 정면으로 부딪히는 내면 충이라 평소엔 생각이 깊다가도 답답하거나 억울한 지점을 건드리면 순간적으로 예민해지고 직설적으로 반응하기 쉬워요.`
            : `${p1.jiPos}(${g1})와 ${p2.jiPos}(${g2}) 사이에 내부 충이 있어 환경 변화나 압박이 클 때 마음의 기복이 생길 수 있어요.`,
        });
      }
      if (pairMatches(grievances, p1.ji, p2.ji)) {
        internalGrievances.push({
          pair: p1.ji + p2.ji,
          label: `${formatBranchWithHanja(p1.ji)}·${formatBranchWithHanja(p2.ji)} 원진`,
          positions: `${p1.jiPos}-${p2.jiPos}`,
        });
      }
      if (pairMatches(sixHarmonies, p1.ji, p2.ji)) {
        internalHarmonies.push({
          type: "육합",
          label: `${formatBranchWithHanja(p1.ji)}·${formatBranchWithHanja(p2.ji)} 육합`,
          positions: `${p1.jiPos}-${p2.jiPos}`,
        });
      }
    }
  }

  const ownedGroupElements = new Set();
  for (const group of tripleGroups) {
    if ([...group].every(ji => branchSet.has(ji))) {
      const elem = tripleElement[group];
      ownedGroupElements.add(elem);
      internalHarmonies.push({
        type: "자체 삼합",
        group,
        element: elem,
        label: `원국 자체 ${group} 삼합(${names[elem]} 국)`,
        note: `원국 안에 ${group} 삼합이 완성되어 ${names[elem]} 기운이 크게 뭉쳐 있어요. 겉모습보다 속에는 자기 주관과 일을 판으로 키우는 힘이 단단하게 숨어 있어요.`,
      });
    }
  }
  for (const group of seasonalGroups) {
    if ([...group].every(ji => branchSet.has(ji))) {
      const elem = seasonalElement[group];
      ownedGroupElements.add(elem);
      internalHarmonies.push({
        type: "자체 방합",
        group,
        element: elem,
        label: `원국 자체 ${group} 방합(${names[elem]} 국)`,
        note: `원국 안에 ${group} 방합이 완성되어 ${names[elem]} 기운의 결속력과 고집이 매우 뚜렷해요.`,
      });
    }
  }

  // 심리·행동 특성 신호 요약 (오직 계산된 과다·결핍·내부 충/합에서만 도출)
  const psychologySignals = [];
  for (const item of excessGroups) {
    const desc = {
      관살: `관살(${item.elementLabel})이 ${item.count}자로 과다해 겉으로는 묵직하고 무심해 보여도, 속으로는 책임감·완벽주의·자존심 때문에 압박을 많이 삭이는 구조예요.`,
      인성: `인성(${item.elementLabel})이 ${item.count}자로 많아 눈치와 흡수력이 빠르고 생각이 깊은 대신, 머릿속 고민이 많아져 실행이 늦어지거나 예민해질 수 있어요.`,
      비겁: `비겁(${item.elementLabel})이 ${item.count}자로 강해 자기 주체성과 자존심이 뚜렷하고, 남에게 지거나 통제받는 상황을 특히 싫어해요.`,
      식상: `식상(${item.elementLabel})이 ${item.count}자로 활발해 아이디어와 표현 욕구가 넘치고, 답답한 틀에 갇히면 바로 말이나 행동으로 돌파하려 해요.`,
      재성: `재성(${item.elementLabel})이 ${item.count}자로 강해 현실 감각과 목표 의식이 뚜렷하고 결과에 민감한 대신, 챙길 일이 많아 스스로를 몰아붙이기 쉬워요.`,
    }[item.group];
    if (desc) psychologySignals.push(desc);
  }
  for (const item of missingGroups) {
    const desc = {
      식상: `식상(${item.elementLabel})이 0자라 머릿속에 기준과 구상은 많아도, 감정이나 생각을 가볍게 표현하거나 바깥으로 풀어내는 출구가 막혀 속으로 쌓아두기 쉬워요.`,
      재성: `재성(${item.elementLabel})이 0자라 돈이나 현실적 마무리를 챙기는 감각이 약해지기 쉬워, 구체적 기준과 관리 틀이 필요해요.`,
      관살: `관살(${item.elementLabel})이 0자라 외부 규칙이나 눈치보다 자기 리듬대로 움직이려는 성향이 강해, 약속된 기한과 선을 의식적으로 지켜야 해요.`,
      인성: `인성(${item.elementLabel})이 0자라 남의 조언을 기다리기보다 직접 부딪혀 익히는 편이며, 혼자 쉬며 마음을 달래는 여유가 부족해지기 쉬워요.`,
      비겁: `비겁(${item.elementLabel})이 0자라 주변 상황과 타인의 기대에 맞추느라 자기 몫이나 속마음을 뒤로 미루기 쉬워요.`,
    }[item.group];
    if (desc) psychologySignals.push(desc);
  }
  internalClashes.forEach(c => psychologySignals.push(c.note));
  internalHarmonies.filter(h => h.note).forEach(h => psychologySignals.push(h.note));

  return {
    dayElement: dayElem,
    groupElements,
    groupCounts,
    excessGroups,
    missingGroups,
    internalClashes,
    internalGrievances,
    internalHarmonies,
    ownedGroupElements: [...ownedGroupElements],
    psychologySignals,
  };
}

/** 두 사람의 4기둥 전체 교차 사건(동주 일치, 교차 충·합, 천합지합, 기능적 해소 작용)을 추출한다. */
function extractCrossDynamics(a, b, indivA, indivB) {
  const pillarsA = labeledPillars(a);
  const pillarsB = labeledPillars(b);

  const identicalPillars = [];
  const skyEarthCombos = [];
  const crossClashes = [];
  const crossGrievances = [];
  const crossSixHarmonies = [];

  for (const pA of pillarsA) {
    for (const pB of pillarsB) {
      const isDayToDay = pA.pos === "일주" && pB.pos === "일주";
      if (pA.gan === pB.gan && pA.ji === pB.ji) {
        identicalPillars.push({
          pillar: formatPillarWithHanja(pA),
          posA: pA.pos,
          posB: pB.pos,
          meaningA: pillarMeaning[pA.pos],
          meaningB: pillarMeaning[pB.pos],
          note: `A의 ${pA.pos}(${pillarMeaning[pA.pos]})와 B의 ${pB.pos}(${pillarMeaning[pB.pos]})가 ${formatPillarWithHanja(pA)}로 완전히 일치하는 동주 인연이에요.`,
        });
      }
      const stemCombo = pairMatches(stemPairs, pA.gan, pB.gan);
      const branchSix = pairMatches(sixHarmonies, pA.ji, pB.ji);
      const branchClash = pairMatches(clashes, pA.ji, pB.ji);
      const branchGrieve = pairMatches(grievances, pA.ji, pB.ji);

      if (stemCombo && branchSix) {
        skyEarthCombos.push({
          type: "천합지합",
          posA: pA.pos,
          posB: pB.pos,
          detail: `${pA.pos} ${formatPillarWithHanja(pA)} ↔ ${pB.pos} ${formatPillarWithHanja(pB)}`,
        });
      }
      if (branchClash) {
        crossClashes.push({
          pair: pA.ji + pB.ji,
          label: `${formatBranchWithHanja(pA.ji)}·${formatBranchWithHanja(pB.ji)} 충`,
          posA: pA.jiPos,
          posB: pB.jiPos,
          isDayToDay,
          meaning: isDayToDay
            ? "속마음과 생활 리듬의 자리(일지)가 정면으로 부딪혀 끌림과 마찰이 함께 커요."
            : `A의 ${pA.jiPos}(${pillarMeaning[pA.pos]})와 B의 ${pB.jiPos}(${pillarMeaning[pB.pos]})가 충을 이루어 일 처리 기준이나 자존심이 걸린 순간 날카롭게 어긋나기 쉬워요.`,
        });
      }
      if (branchGrieve && !isDayToDay) {
        crossGrievances.push({
          pair: pA.ji + pB.ji,
          label: `${formatBranchWithHanja(pA.ji)}·${formatBranchWithHanja(pB.ji)} 원진`,
          posA: pA.jiPos,
          posB: pB.jiPos,
        });
      }
      if (branchSix && !isDayToDay) {
        crossSixHarmonies.push({
          pair: pA.ji + pB.ji,
          label: `${formatBranchWithHanja(pA.ji)}·${formatBranchWithHanja(pB.ji)} 육합`,
          posA: pA.jiPos,
          posB: pB.jiPos,
        });
      }
    }
  }

  // 두 원국을 합쳤을 때 새로 완성되는 삼합/방합 (개인 원국에 이미 있던 것 제외)
  const setA = new Set(pillarsA.map(p => p.ji));
  const setB = new Set(pillarsB.map(p => p.ji));
  const mergedSet = new Set([...setA, ...setB]);
  const crossGroupHarmonies = [];
  for (const group of tripleGroups) {
    const inMerged = [...group].every(ji => mergedSet.has(ji));
    const hasBoth = [...group].some(ji => setA.has(ji)) && [...group].some(ji => setB.has(ji));
    if (inMerged && hasBoth) {
      crossGroupHarmonies.push({
        type: "삼합",
        group,
        element: tripleElement[group],
        label: `${group} 삼합(${names[tripleElement[group]]} 국)`,
      });
    }
  }
  for (const group of seasonalGroups) {
    const inMerged = [...group].every(ji => mergedSet.has(ji));
    const hasBoth = [...group].some(ji => setA.has(ji)) && [...group].some(ji => setB.has(ji));
    if (inMerged && hasBoth) {
      crossGroupHarmonies.push({
        type: "방합",
        group,
        element: seasonalElement[group],
        label: `${group} 방합(${names[seasonalElement[group]]} 국)`,
      });
    }
  }

  // 기능적 해소 작용 (무오행 구원, 식상제살/소토, 관인상생, 인성 현실화 등)
  const functionalRemedies = [];
  function checkRemedies(giver, giverIndiv, receiver, receiverIndiv, direction) {
    const hasStrong = elem => (giver.counts[elem] ?? 0) >= 2 || giverIndiv.ownedGroupElements.includes(elem);

    // 1. 무오행(0자) 구원
    for (const missing of receiverIndiv.missingGroups) {
      if (hasStrong(missing.element)) {
        const groupImpact = {
          식상: "막혀 있던 표현력과 실행의 출구를 열어 주어 속으로 쌓인 답답함을 바깥으로 풀어 주는",
          재성: "약했던 현실 감각과 돈·결과의 그릇을 단단하게 받쳐 주는",
          관살: "느슨해지기 쉬운 기준과 책임의 틀을 잡아 주는",
          인성: "부족했던 여유·배움·정서적 버팀목이 되어 주는",
          비겁: "혼자 흔들릴 때 곁에서 중심과 추진력을 보태 주는",
        }[missing.group];
        functionalRemedies.push({
          direction,
          type: "결핍 십성 해소",
          element: missing.element,
          targetGroup: missing.group,
          summary: `상대에게 0자인 ${missing.group}(${missing.elementLabel})을 강한 ${names[missing.element]} 기운으로 직접 채워, ${groupImpact} 결정적 역할을 해요.`,
        });
      }
    }

    // 2. 과다 십성(3자 이상) 제어·전환 작용
    for (const excess of receiverIndiv.excessGroups) {
      if (excess.group === "관살") {
        const siksangElem = receiverIndiv.groupElements.식상;
        const insungElem = receiverIndiv.groupElements.인성;
        if (hasStrong(siksangElem)) {
          functionalRemedies.push({
            direction,
            type: "식상제살(압박 해소)",
            element: siksangElem,
            targetGroup: "관살",
            summary: `상대의 과한 관살(${excess.elementLabel} ${excess.count}자)로 인한 속압박과 경직을 강한 ${names[siksangElem]} 기운(상대 기준 식상)으로 뚫어 숨통을 틔워 주는 식상제살 작용이 일어나요.`,
          });
        } else if (hasStrong(insungElem)) {
          functionalRemedies.push({
            direction,
            type: "살인상생(압박 전환)",
            element: insungElem,
            targetGroup: "관살",
            summary: `상대의 과한 관살(${excess.elementLabel} ${excess.count}자) 부담을 ${names[insungElem]} 기운(상대 기준 인성)으로 감싸 지혜와 안정감으로 바꿔 주는 살인상생 작용이 일어나요.`,
          });
        }
      } else if (excess.group === "인성") {
        const jaesungElem = receiverIndiv.groupElements.재성;
        if (hasStrong(jaesungElem)) {
          functionalRemedies.push({
            direction,
            type: "재성 현실화(생각을 결과로)",
            element: jaesungElem,
            targetGroup: "인성",
            summary: `상대의 많은 인성(${excess.elementLabel} ${excess.count}자) 때문에 생각과 감정이 앞설 때, 강한 ${names[jaesungElem]} 기운(상대 기준 재성)이 현실적 틀과 돈·성과의 그릇으로 잡아 주는 작용이 일어나요.`,
          });
        }
      } else if (excess.group === "비겁") {
        const siksangElem = receiverIndiv.groupElements.식상;
        const gwanElem = receiverIndiv.groupElements.관살;
        if (hasStrong(siksangElem)) {
          functionalRemedies.push({
            direction,
            type: "식상 설기(추진력을 성과로)",
            element: siksangElem,
            targetGroup: "비겁",
            summary: `상대의 강한 비겁(${excess.elementLabel} ${excess.count}자) 에너지를 ${names[siksangElem]} 기운으로 풀어 생산적인 실행과 표현으로 연결해 줘요.`,
          });
        } else if (hasStrong(gwanElem)) {
          functionalRemedies.push({
            direction,
            type: "관살 조율(방향과 기준)",
            element: gwanElem,
            targetGroup: "비겁",
            summary: `상대의 강한 비겁(${excess.elementLabel} ${excess.count}자) 고집에 ${names[gwanElem]} 기운으로 명확한 기준과 질서를 세워 줘요.`,
          });
        }
      } else if (excess.group === "식상") {
        const jaesungElem = receiverIndiv.groupElements.재성;
        if (hasStrong(jaesungElem)) {
          functionalRemedies.push({
            direction,
            type: "식상생재(아이디어를 수익으로)",
            element: jaesungElem,
            targetGroup: "식상",
            summary: `상대의 넘치는 식상(${excess.elementLabel} ${excess.count}자) 아이디어를 ${names[jaesungElem]} 기운으로 실제 성과와 수익으로 연결해 주는 식상생재 흐름이 생겨요.`,
          });
        }
      }
    }
  }

  checkRemedies(a, indivA, b, indivB, "A→B");
  checkRemedies(b, indivB, a, indivA, "B→A");

  return {
    identicalPillars,
    skyEarthCombos,
    crossClashes,
    crossGrievances,
    crossSixHarmonies,
    crossGroupHarmonies,
    functionalRemedies,
  };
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

  // 정통 명리 심층 구조 (개인 내부 충·합·십성 편중 + 두 사람 4기둥 전체 교차 작용)
  const indivA = extractIndividualDynamics(a);
  const indivB = extractIndividualDynamics(b);
  const cross = extractCrossDynamics(a, b, indivA, indivB);

  // Gemini 풀이에 넘길 계산 결과. 새로 계산하지 않고 위에서 구한 값만 모은다.
  const yang = person => person.pillars.reduce((sum, { gan, ji }) => sum + "갑병무경임".includes(gan) + "자인진오신술".includes(ji), 0);
  const side = (person, indiv) => ({
    pillars: displayPillars(person), day: person.day, monthBranch: person.month.ji,
    counts: person.counts, yang: yang(person), total: person.pillars.length * 2, hourIncluded: Boolean(person.hour),
    dynamics: indiv,
  });
  const chartFacts = {
    a: side(a, indivA), b: side(b, indivB),
    stem: { relation: stem.relation, combination: stem.combination, aToB: stem.aToB, bToA: stem.bToA },
    branch: { tags: day.tags, facts: day.facts },
    complement: { toA: aHelp.filled, toB: bHelp.filled, aLow: aHelp.needs, bLow: bHelp.needs },
    climate: { balance: Number(percent(overall.balance)), heat: Number(percent(overall.heat)), moisture: Number(percent(overall.moisture)) },
    cross,
  };
  return { lineStyle, complementaryElements, highlights, detailPromptData, chartFacts, ...reading };
}
