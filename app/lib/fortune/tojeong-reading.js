import "server-only";

import { getDayMasterIdentity } from "../saju/display-profile.js";
import {
  buildDayMasterLockBlock,
  repairWrongDayMasterMentions,
} from "./day-master-guard.js";
import { buildSajuFeatureSnapshot } from "../saju/feature-snapshot.js";
import { getJijanggan } from "../saju/jijanggan.js";
import { getTransitSinsalNames } from "../saju/transit-sinsal-adapter.js";
import { getSeun } from "../saju/seun.js";
import { getSipseong } from "../saju/sipseong.js";
import solarTerms from "../saju/solarTermsKASI.json";
import { getWolun } from "../saju/wolun.js";

export const TOJEONG_YEAR = 2027;
export const TOJEONG_PROMPT_VERSION = "tojeong-2027-v8";
const terms = ["소한", "입춘", "경칩", "청명", "입하", "망종", "소서", "입추", "백로", "한로", "입동", "대설"];
const yearlyKeys = ["coreSentence", "bigFlow", "firstHalf", "secondHalf"];
const categoryKeys = ["wealth", "work", "love", "home"];

const elementKeys = ["목", "화", "토", "금", "수"];
const elementLabel = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };
const elementPlain = { 목: "나무", 화: "불", 토: "흙", 금: "쇠", 수: "물" };
const stemElement = { 갑: "목", 을: "목", 병: "화", 정: "화", 무: "토", 기: "토", 경: "금", 신: "금", 임: "수", 계: "수" };
const branchElement = { 자: "수", 축: "토", 인: "목", 묘: "목", 진: "토", 사: "화", 오: "화", 미: "토", 신: "금", 유: "금", 술: "토", 해: "수" };
const generates = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const controls = { 목: "토", 화: "금", 토: "수", 금: "목", 수: "화" };
const mother = { 목: "수", 화: "목", 토: "화", 금: "토", 수: "금" };
const controlledBy = { 목: "금", 화: "수", 토: "목", 금: "화", 수: "토" };
const stemHanjaMap = { 갑: "甲", 을: "乙", 병: "丙", 정: "丁", 무: "戊", 기: "己", 경: "庚", 신: "辛", 임: "壬", 계: "癸" };
const branchHanjaMap = { 자: "子", 축: "丑", 인: "寅", 묘: "卯", 진: "辰", 사: "巳", 오: "午", 미: "未", 신: "申", 유: "酉", 술: "戌", 해: "亥" };
const tripleGroups = [
  { group: "신자진", element: "수" },
  { group: "해묘미", element: "목" },
  { group: "인오술", element: "화" },
  { group: "사유축", element: "금" },
];
const seasonalGroups = [
  { group: "인묘진", element: "목" },
  { group: "사오미", element: "화" },
  { group: "신유술", element: "금" },
  { group: "해자축", element: "수" },
];

const stemCoreNature = {
  갑: "곧게 뻗어 방향을 먼저 세우고 밀고 나가는 주도적 기질",
  을: "겉은 유연하고 감각적이지만 상황 속에서 끈질기게 자리를 넓히는 기질",
  병: "감정과 생각이 숨겨지지 않고 밝고 빠르게 판을 여는 기질",
  정: "겉은 차분해도 속정이 깊고 작은 변화와 디테일을 예리하게 포착하는 기질",
  무: "한번 정한 기준을 쉽게 흔들지 않고 묵직하게 버텨내는 기질",
  기: "실속과 디테일을 챙겨 사람과 일을 현실적으로 굴리는 기질",
  경: "옳고 그름의 선이 분명하고 결단과 실행 속도가 빠른 기질",
  신: "자기 기준과 완성도가 까다롭고 깔끔한 마감을 중시하는 기질",
  임: "큰 판과 여러 가능성을 넓게 품고 흐름을 읽는 기질",
  계: "겉으로 요란하지 않아도 속생각이 깊고 상대의 맥락을 조용히 읽는 기질",
};

export class TojeongInputError extends Error {}

function getLifeStage(age) {
  if (age <= 13) {
    return {
      code: "child",
      label: "어린이·초등 시기",
      age,
      forbiddenTopics: "직장, 승진, 이직, 사업, 계약서, 부동산, 투자, 대출, 현금 관리, 결혼, 연애, 사회생활 평가",
      focusGuide: "아직 어린 성장기이므로 모든 내용을 배움과 호기심, 집중력, 생활 습관, 학교·또래 친구 관계, 가족의 응원, 스스로 해내는 성취감 관점으로 풀어 주세요.",
      categoryMap: {
        wealth: "용돈·물건을 아끼고 정리하는 실속 습관과 자원 감각",
        work: "학교생활, 배움의 집중력, 좋아하는 재능을 키우는 흐름",
        love: "또래 친구·선생님과 마음을 나누고 어울리는 교우 관계",
        home: "부모·형제와 함께하는 가정 분위기와 정서적 안정",
      },
      pillarDomain: {
        년주: "타고난 배경·집안 분위기",
        월주: "학교생활·또래 환경·규칙 습관",
        일주: "속마음·개인 습관·자존감",
        시주: "재능·호기심·앞으로 자랄 가능성",
      },
    };
  }
  if (age <= 19) {
    return {
      code: "teen",
      label: "청소년·학업 시기",
      age,
      forbiddenTopics: "직장 상사, 이직, 승진, 부동산, 주식 투자, 대출, 결혼, 사업 확장, 가계 현금 관리",
      focusGuide: "청소년·학업기이므로 학업과 시험, 진로 탐색, 집중력과 멘탈 관리, 또래·선생님·가족과의 소통, 시간과 용돈 관리 관점으로 풀어 주세요.",
      categoryMap: {
        wealth: "용돈·시간·에너지를 허투루 쓰지 않는 실속 관리",
        work: "학업 성취, 시험·과제, 진로와 특기를 다듬는 흐름",
        love: "또래 친구·이성·선후배 사이의 관계와 감정 소통",
        home: "부모·가족과의 소통, 집에서 얻는 심리적 지지와 거리감",
      },
      pillarDomain: {
        년주: "초년 배경·집안 환경",
        월주: "학교·학업·또래와 단체 활동",
        일주: "속마음·자존심·일상 리듬",
        시주: "진로·재능·목표 결실",
      },
    };
  }
  if (age <= 29) {
    return {
      code: "young_adult",
      label: "청년·사회초년 시기",
      age,
      forbiddenTopics: "노후 대비 단정, 자녀 교육 단정",
      focusGuide: "청년·사회초년기이므로 진로·취업·초기 커리어 기반, 독립과 인간관계, 기초 자산과 소비 기준을 세우는 관점으로 풀어 주세요.",
      categoryMap: {
        wealth: "수입·저축·소비 기준을 세우고 종잣돈을 지키는 흐름",
        work: "학업·취업·초기 커리어에서 실력과 역할을 넓히는 흐름",
        love: "연애·인연·주변 관계에서 감정 속도와 기준을 맞추는 흐름",
        home: "가족과의 독립·소통 및 생활 공간의 안정",
      },
      pillarDomain: {
        년주: "초년 배경·집안",
        월주: "진로·직장·사회활동 기준",
        일주: "속마음·연애·개인 생활",
        시주: "미래 계획·장기 프로젝트·결실",
      },
    };
  }
  if (age >= 65) {
    return {
      code: "senior",
      label: "원숙기·시니어 시기",
      age,
      forbiddenTopics: "취업 준비, 학업 성적, 무리한 고위험 투자 권유",
      focusGuide: "원숙기이므로 체력과 컨디션 관리, 무리하지 않는 생활 리듬, 자산 지키기, 가족·자녀·지인과의 편안한 거리와 여유 관점으로 풀어 주세요.",
      categoryMap: {
        wealth: "모아 둔 자산을 안전하게 지키고 불필요한 지출을 줄이는 흐름",
        work: "경험을 나누는 활동·사회적 역할과 체력 안배",
        love: "배우자·오랜 인연·지인들과의 따뜻한 교류",
        home: "자녀·가족과의 편안한 소통과 집안 평안",
      },
      pillarDomain: {
        년주: "집안·오랜 인연의 배경",
        월주: "대외 활동·사회적 교류",
        일주: "속마음·배우자·건강 리듬",
        시주: "자녀·말년의 여유와 결실",
      },
    };
  }
  return {
    code: "adult",
    label: "성인·활동기",
    age,
    forbiddenTopics: "",
    focusGuide: "성인 활동기이므로 일·커리어·재물·계약·인간관계·가정의 균형을 현실적이고 구체적으로 풀어 주세요.",
    categoryMap: {
      wealth: "수입·지출·저축·계약 등 돈과 재물의 실질적 흐름",
      work: "직장·사업·전문성·역할 확장과 성과의 흐름",
      love: "배우자·연인·가까운 인연과의 감정과 신뢰 흐름",
      home: "가족·집안일·주거와 일상의 안정 흐름",
    },
    pillarDomain: {
      년주: "초년·배경·집안",
      월주: "직장·사회활동·일 처리 기준",
      일주: "속마음·배우자·개인 생활",
      시주: "미래·결실·자녀·장기 프로젝트",
    },
  };
}

function normalizeTransitChart(savedChart) {
  const chart = { ...savedChart };
  for (const key of ["year", "month", "day", "hour"]) {
    const pillar = chart[key];
    if (pillar) chart[key] = { ...pillar, gan: readings[pillar.gan] ?? pillar.gan, ji: readings[pillar.ji] ?? pillar.ji };
  }
  return chart;
}

const branchClashes = { 자: "오", 오: "자", 축: "미", 미: "축", 인: "신", 신: "인", 묘: "유", 유: "묘", 진: "술", 술: "진", 사: "해", 해: "사" };
const branchSixHarmonies = { 자: "축", 축: "자", 인: "해", 해: "인", 묘: "술", 술: "묘", 진: "유", 유: "진", 사: "신", 신: "사", 오: "미", 미: "오" };
const branchGrievances = { 자: "미", 미: "자", 축: "오", 오: "축", 인: "유", 유: "인", 묘: "신", 신: "묘", 진: "해", 해: "진", 사: "술", 술: "사" };
const stemClashes = { 갑: "경", 경: "갑", 을: "신", 신: "을", 병: "임", 임: "병", 정: "계", 계: "정" };
const stemHarmonies = { 갑: "기", 기: "갑", 을: "경", 경: "을", 병: "신", 신: "병", 정: "임", 임: "정", 무: "계", 계: "무" };

function sipseongGroupOf(dayElem, targetElem) {
  if (targetElem === dayElem) return "비겁";
  if (targetElem === generates[dayElem]) return "식상";
  if (targetElem === controls[dayElem]) return "재성";
  if (targetElem === controlledBy[dayElem]) return "관살";
  return "인성";
}

function countChartElements(transitChart) {
  const counts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  for (const key of ["year", "month", "day", "hour"]) {
    const p = transitChart[key];
    if (!p?.gan || !p?.ji) continue;
    if (stemElement[p.gan]) counts[stemElement[p.gan]] += 1;
    if (branchElement[p.ji]) counts[branchElement[p.ji]] += 1;
  }
  return counts;
}

function labeledPillarsOf(transitChart) {
  return [
    transitChart.year && { pos: "년주", jiPos: "년지", ...transitChart.year },
    transitChart.month && { pos: "월주", jiPos: "월지", ...transitChart.month },
    transitChart.day && { pos: "일주", jiPos: "일지", ...transitChart.day },
    transitChart.hour && { pos: "시주", jiPos: "시지", ...transitChart.hour },
  ].filter(Boolean);
}

function extractNatalPsychology(transitChart, dayStem) {
  const dayElem = stemElement[dayStem];
  const counts = countChartElements(transitChart);
  const maxCount = Math.max(...elementKeys.map(k => counts[k]));
  const dominant = maxCount > 0 ? elementKeys.filter(k => counts[k] === maxCount) : [];
  const sameAsCore = Boolean(dayElem && dominant.includes(dayElem));

  const groupElements = {
    비겁: dayElem,
    식상: generates[dayElem],
    재성: controls[dayElem],
    관살: controlledBy[dayElem],
    인성: mother[dayElem],
  };
  const groupCounts = Object.fromEntries(
    Object.entries(groupElements).map(([group, elem]) => [group, counts[elem] ?? 0]),
  );
  const excessGroups = Object.entries(groupCounts)
    .filter(([, c]) => c >= 3)
    .map(([group, count]) => ({ group, element: groupElements[group], count }));
  const missingGroups = Object.entries(groupCounts)
    .filter(([, c]) => c === 0)
    .map(([group]) => ({ group, element: groupElements[group] }));

  const list = labeledPillarsOf(transitChart);
  const branchSet = new Set(list.map(p => p.ji));
  const internalClashes = [];
  const internalHarmonies = [];

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const p1 = list[i];
      const p2 = list[j];
      if (branchClashes[p1.ji] === p2.ji) {
        const isMonthDay = p1.jiPos === "월지" && p2.jiPos === "일지";
        internalClashes.push({
          label: `${p1.ji}${p2.ji}충(${branchHanjaMap[p1.ji] || ""}${branchHanjaMap[p2.ji] || ""}沖)`,
          positions: `${p1.jiPos}-${p2.jiPos}`,
          note: isMonthDay
            ? "월지와 일지가 정면으로 부딪히는 내면 충이라 평소엔 생각이 깊다가도 답답하거나 억울한 지점을 건드리면 순간적으로 예민해지고 직설적으로 반응하기 쉬워요."
            : `${p1.jiPos}와 ${p2.jiPos}에 내부 충이 있어 환경 변화가 클 때 마음의 기복이 생기기 쉬워요.`,
        });
      }
      if (branchSixHarmonies[p1.ji] === p2.ji) {
        internalHarmonies.push(`${p1.jiPos}-${p2.jiPos} ${p1.ji}${p2.ji} 육합`);
      }
    }
  }
  for (const { group, element } of tripleGroups) {
    if ([...group].every(ji => branchSet.has(ji))) {
      internalHarmonies.push(`원국 자체 ${group} 삼합(${elementLabel[element]} 국) — 겉모습보다 속에는 자기 주관과 일을 판으로 키우는 힘이 단단하게 숨어 있어요.`);
    }
  }
  for (const { group, element } of seasonalGroups) {
    if ([...group].every(ji => branchSet.has(ji))) {
      internalHarmonies.push(`원국 자체 ${group} 방합(${elementLabel[element]} 국) — 해당 기운의 결속력과 자기 기준이 매우 뚜렷해요.`);
    }
  }

  const signals = [];
  for (const item of excessGroups) {
    const desc = {
      관살: `관살(${elementLabel[item.element]})이 ${item.count}자로 과다해 겉은 묵직하고 무심해 보여도, 속으로는 책임감·완벽주의·자존심 때문에 압박을 혼자 많이 삭이는 구조예요.`,
      인성: `인성(${elementLabel[item.element]})이 ${item.count}자로 많아 눈치와 흡수력이 빠르고 생각이 깊은 대신, 머릿속 고민이 많아져 실행이 늦어지거나 예민해지기 쉬워요.`,
      비겁: `비겁(${elementLabel[item.element]})이 ${item.count}자로 강해 자기 주체성과 자존심이 뚜렷하고, 남에게 지거나 통제받는 상황을 특히 답답해해요.`,
      식상: `식상(${elementLabel[item.element]})이 ${item.count}자로 활발해 아이디어와 표현 욕구가 넘치고, 답답한 틀에 갇히면 바로 말이나 행동으로 돌파하려 해요.`,
      재성: `재성(${elementLabel[item.element]})이 ${item.count}자로 강해 현실 감각과 목표 의식이 뚜렷한 대신, 챙길 일이 많아 스스로를 몰아붙이기 쉬워요.`,
    }[item.group];
    if (desc) signals.push(desc);
  }
  for (const item of missingGroups) {
    const desc = {
      식상: `식상(${elementLabel[item.element]})이 0자라 머릿속에 기준과 구상은 많아도, 감정이나 생각을 가볍게 표현하거나 바깥으로 풀어내는 출구가 막혀 속으로 쌓아두기 쉬워요.`,
      재성: `재성(${elementLabel[item.element]})이 0자라 결과물이나 마무리를 꼼꼼히 챙기는 감각이 약해지기 쉬워, 구체적인 점검과 마감 틀이 필요해요.`,
      관살: `관살(${elementLabel[item.element]})이 0자라 외부 규칙이나 눈치보다 자기 리듬대로 움직이려는 성향이 강해, 약속된 기한과 선을 의식적으로 지켜야 해요.`,
      인성: `인성(${elementLabel[item.element]})이 0자라 남의 조언을 기다리기보다 직접 부딪혀 익히는 편이며, 혼자 쉬며 마음을 달래는 여유가 부족해지기 쉬워요.`,
      비겁: `비겁(${elementLabel[item.element]})이 0자라 주변 상황과 타인의 기대에 맞추느라 자기 몫이나 속마음을 뒤로 미루기 쉬워요.`,
    }[item.group];
    if (desc) signals.push(desc);
  }
  internalClashes.forEach(c => signals.push(c.note));

  return {
    dayStem: `${dayStem}(${stemHanjaMap[dayStem] || ""})`,
    coreNature: stemCoreNature[dayStem] || "",
    dominantElements: dominant.map(k => elementLabel[k]).join(", "),
    outerVsInner: sameAsCore
      ? "많은 기운과 본성이 같아 속마음이 겉으로도 일관되게 드러나요."
      : `속 본성은 ${elementPlain[dayElem] || ""} 기운인데 겉으로 가장 많이 깔린 기운은 ${dominant.map(k => elementPlain[k]).join("·")} 기운이라 겉모습과 속마음의 반전이 뚜렷해요.`,
    elementCounts: Object.fromEntries(elementKeys.map(k => [elementLabel[k], counts[k]])),
    groupCounts,
    excessGroups: excessGroups.map(x => `${x.group}(${elementLabel[x.element]} ${x.count}자)`),
    missingGroups: missingGroups.map(x => `${x.group}(${elementLabel[x.element]} 0자)`),
    internalClashes: internalClashes.map(c => `${c.positions} ${c.label}`),
    internalHarmonies,
    psychologySignals: signals,
    _rawCounts: counts,
    _groupCounts: groupCounts,
    _dayElem: dayElem,
  };
}

function buildYear2027Interactions(transitChart, current, daeun2027, natalPsych, lifeStage) {
  const list = labeledPillarsOf(transitChart);
  const allBranches = new Set(list.map(p => p.ji));
  const pillarImpacts = [];
  const conflicts = [];
  const harmonies = [];
  const domainMap = lifeStage.pillarDomain;

  for (const p of list) {
    const domain = domainMap[p.pos];
    if (stemClashes[current.gan] === p.gan) {
      const name = `${current.gan}${p.gan}충`;
      conflicts.push(name);
      pillarImpacts.push(`${p.pos} 천간 ${p.gan}(${stemHanjaMap[p.gan] || ""})과 세운 ${current.gan}(${stemHanjaMap[current.gan] || ""})의 천간 충 — ${domain} 영역에서 기존 계획·생각이 정면으로 점검받거나 방향이 틀어지기 쉬워요.`);
    }
    if (stemHarmonies[current.gan] === p.gan) {
      const name = `${current.gan}${p.gan}합`;
      harmonies.push(name);
      pillarImpacts.push(`${p.pos} 천간 ${p.gan}(${stemHanjaMap[p.gan] || ""})과 세운 ${current.gan}(${stemHanjaMap[current.gan] || ""})의 천간합 — ${domain} 영역에서 새로운 결합·합의·끌리는 역할이 생기기 쉬워요.`);
    }
    if (branchClashes[current.ji] === p.ji) {
      const name = `${p.ji}${current.ji}충`;
      conflicts.push(name);
      pillarImpacts.push(`${p.pos} 지지 ${p.ji}(${branchHanjaMap[p.ji] || ""})와 세운 ${current.ji}(${branchHanjaMap[current.ji] || ""})의 지지 충 — ${domain} 영역에서 자리 이동, 일정 재편, 기존 틀을 흔드는 변화가 들어와요.`);
    }
    if (branchSixHarmonies[current.ji] === p.ji) {
      const name = `${p.ji}${current.ji}육합`;
      harmonies.push(name);
      pillarImpacts.push(`${p.pos} 지지 ${p.ji}(${branchHanjaMap[p.ji] || ""})와 세운 ${current.ji}(${branchHanjaMap[current.ji] || ""})의 육합 — ${domain} 영역에서 손발이 맞고 기반이 안정되는 흐름이 생겨요.`);
    }
    if (branchGrievances[current.ji] === p.ji) {
      pillarImpacts.push(`${p.pos} 지지 ${p.ji}(${branchHanjaMap[p.ji] || ""})와 세운 ${current.ji}(${branchHanjaMap[current.ji] || ""})의 원진 — ${domain} 영역에서 사소한 말투나 표정 때문에 마음이 예민해지기 쉬우니 속뜻을 미리 단정하지 마세요.`);
    }
    if (current.ji === p.ji) {
      const isFuyin = current.gan === p.gan;
      pillarImpacts.push(isFuyin
        ? `${p.pos}와 세운이 ${current.gan}${current.ji}로 완전히 겹치는 복음(伏吟) — ${domain} 영역에서 예전에 미뤄 둔 숙제나 같은 고민이 다시 올라와 정면으로 매듭짓게 돼요.`
        : `${p.pos} 지지와 세운이 ${current.ji}(${branchHanjaMap[current.ji] || ""})로 겹치는 병존 — ${domain} 영역의 주제가 올해 유독 또렷하게 부각되고 고민이 깊어져요.`);
    }
  }

  if (current.ji === "미" && allBranches.has("축") && allBranches.has("술")) {
    conflicts.push("축술미 삼형");
    pillarImpacts.push("원국의 축(丑)·술(戌)에 세운 미(未)가 더해져 축술미 삼형이 형성돼요 — 여러 일을 한꺼번에 벌이면 과부하가 걸리니 우선순위 조정이 필수예요.");
  }
  if (current.ji === "미") {
    if (allBranches.has("해") && allBranches.has("묘")) {
      harmonies.push("해묘미 삼합");
      pillarImpacts.push("원국의 해(亥)·묘(卯)에 세운 미(未)가 만나 해묘미 목국 삼합이 강하게 움직여요 — 주변과 힘을 합쳐 판을 키우거나 새로운 시도를 펼치는 동력이 커져요.");
    } else if (allBranches.has("해") || allBranches.has("묘")) {
      harmonies.push("해묘미 반합");
      pillarImpacts.push("원국의 해(亥) 또는 묘(卯)와 세운 미(未)가 반합을 이루어, 혼자 끌고 가던 일에 협력이나 확장의 계기가 열려요.");
    }
    if (allBranches.has("사") && allBranches.has("오")) {
      harmonies.push("사오미 방합");
      pillarImpacts.push("원국의 사(巳)·오(午)에 세운 미(未)가 더해져 사오미 화국 방합이 완성돼요 — 추진력과 표현이 폭발적으로 커지는 대신 과열과 체력 소진을 경계해야 해요.");
    }
  }

  let daeunVsSaeun = "대운과 세운 사이에 뚜렷한 충·합은 없어, 큰 흐름 위에서 올해의 과제가 차분히 펼쳐져요.";
  if (daeun2027?.gan && daeun2027?.ji) {
    const dNotes = [];
    if (stemClashes[daeun2027.gan] === current.gan) dNotes.push(`바탕 흐름 천간 ${daeun2027.gan}과 세운 ${current.gan}의 충으로 방향을 점검·수정하는 전환점`);
    if (stemHarmonies[daeun2027.gan] === current.gan) dNotes.push(`바탕 흐름 천간 ${daeun2027.gan}과 세운 ${current.gan}의 합으로 큰 흐름과 올해 목표가 맞물림`);
    if (branchClashes[daeun2027.ji] === current.ji) dNotes.push(`바탕 흐름 지지 ${daeun2027.ji}와 세운 ${current.ji}의 충으로 환경·역할의 굵직한 교체 압력`);
    if (branchSixHarmonies[daeun2027.ji] === current.ji) dNotes.push(`바탕 흐름 지지 ${daeun2027.ji}와 세운 ${current.ji}의 육합으로 긴 호흡의 안정과 결속`);
    if (dNotes.length) daeunVsSaeun = dNotes.join(" / ");
  }

  const counts = natalPsych._rawCounts;
  const fireEarth = (counts.화 ?? 0) + (counts.토 ?? 0);
  let climateEffect;
  if ((counts.화 ?? 0) === 0 && (counts.토 ?? 0) <= 1) {
    climateEffect = "원국에 0자이던 화(火)와 부족하던 토(土)가 2027년 정미 세운으로 한꺼번에 들어와, 차갑고 막혀 있던 판에 온기와 현실 기반이 확 열리는 해갈의 해예요.";
  } else if ((counts.화 ?? 0) === 0) {
    climateEffect = "원국에 0자이던 화(火, 온기·표현·속도감)가 2027년 정화로 처음 들어와, 미뤄 두던 일에 불을 지피고 분위기가 밝아지는 전환점이에요.";
  } else if ((counts.화 ?? 0) <= 1 && (counts.토 ?? 0) <= 1) {
    climateEffect = "원국에 적던 화·토 기운이 2027년 정미로 보강되어, 머릿속 구상이 실제 현실의 틀과 결과물로 굳어지기 좋은 해갈 흐름이에요.";
  } else if (fireEarth >= 5) {
    climateEffect = "원국에 이미 화·토 기운이 5자 이상으로 많은 상태에서 뜨거운 정미 세운이 겹쳐, 조급함·고집 충돌·체력 과부하가 생기기 쉬우니 속도를 조절하고 식히는 여유가 꼭 필요해요.";
  } else if ((counts.토 ?? 0) >= 3) {
    climateEffect = "원국에 토 기운이 이미 3자 이상 많은 상태에서 미토가 더해져, 책임감과 짐이 무거워지기 쉬우니 모든 일을 혼자 짊어지지 말고 덜어내는 기준이 중요해요.";
  } else {
    climateEffect = "2027년 정미(화·토)의 온기와 현실 감각이 원국과 무난하게 어우러져, 벌인 일을 다듬고 현실적 마무리를 짓기에 알맞은 흐름이에요.";
  }

  const dayElem = natalPsych._dayElem;
  const stemGrp = sipseongGroupOf(dayElem, stemElement[current.gan]);
  const branchGrp = sipseongGroupOf(dayElem, branchElement[current.ji]);
  const gCounts = natalPsych._groupCounts;
  const sipseongImpacts = [];
  for (const [posLabel, grp] of [["세운 천간", stemGrp], ["세운 지지", branchGrp]]) {
    if (gCounts[grp] === 0) {
      sipseongImpacts.push(`${posLabel}(${grp})이 원국에 0자이던 결핍 영역을 열어 주어, 평소 잘 쓰지 않던 역량이나 새로운 생활 방식이 깨어나는 계기가 돼요.`);
    } else if (gCounts[grp] >= 3) {
      sipseongImpacts.push(`${posLabel}(${grp})이 원국에 이미 ${gCounts[grp]}자로 많은 영역에 겹쳐, 그 성향이 과하게 증폭되거나 피로가 쌓이기 쉬우니 과부하를 조절해야 해요.`);
    }
  }

  return {
    conflicts: [...new Set(conflicts)],
    harmonies: [...new Set(harmonies)],
    pillarImpacts,
    daeunVsSaeun,
    climateEffect,
    sipseongImpacts: [...new Set(sipseongImpacts)],
  };
}

function signalGuidanceByStage(code, stageCode) {
  const isChild = stageCode === "child";
  const isTeen = stageCode === "teen";
  const table = {
    NOBLE: isChild
      ? "혼자 풀기 어려운 숙제나 고민은 선생님이나 어른에게 먼저 질문해 보세요."
      : "혼자 막혔던 일은 경험 있는 사람에게 구체적으로 물어보세요.",
    MOVE: isChild
      ? "새 학년이나 새로운 활동에 들어갈 때 준비물과 일과표부터 미리 익혀 두세요."
      : isTeen
        ? "반 배정·학원·활동 환경이 바뀔 때 이동 시간과 공부 리듬을 먼저 맞춰 보세요."
        : "자리나 일정이 바뀐다면 이동 시간과 새 환경의 조건을 먼저 비교해 보세요.",
    DOCUMENT: isChild
      ? "배운 내용을 노트에 정리하고 알림장·준비물을 미리 챙기는 습관이 큰 힘이 돼요."
      : isTeen
        ? "시험·수행평가·지원서처럼 기록이 남는 일에 유리하니 마감일과 기준을 미리 정리하세요."
        : "신청이나 계약을 앞두고 있다면 필요한 서류와 마감일을 미리 확인하세요.",
    CAREER: isChild
      ? "학교나 모임에서 맡은 작은 역할을 끝까지 해내면 자신감과 믿음이 크게 자라요."
      : isTeen
        ? "학급·동아리·팀 과제에서 맡은 역할을 끝까지 책임지면 주변 신뢰가 단단해져요."
        : "새 역할을 제안받으면 맡을 범위와 결정 권한을 함께 확인하세요.",
    WEALTH: isChild
      ? "용돈이나 갖고 싶은 물건을 고를 때 꼭 필요한 것부터 정해 보는 습관을 들여 보세요."
      : isTeen
        ? "용돈과 시간을 미리 나누어 쓰면 꼭 필요한 목표에 집중하기 쉬워요."
        : "들어올 돈과 남는 돈을 구분해 비용까지 적어 보세요.",
    SPEECH: isChild
      ? "속상한 일이 있어도 바로 쏘아붙이지 말고, 한 번 숨을 고른 뒤 차분히 말해 보세요."
      : "의견이 갈릴 때는 전달하기 전에 상대가 이해한 내용을 한 번 확인하세요.",
    CHANGE: isChild
      ? "해야 할 일이 여러 개 겹칠 때는 가장 쉬운 것 하나부터 차례대로 끝내 보세요."
      : "여러 일정이 겹칠 때는 한꺼번에 바꾸기보다 변경 순서를 정하세요.",
    COST: isChild
      ? "친구 따라 충동적으로 물건을 사거나 무리한 약속을 잡지 않도록 한 번 더 생각해 보세요."
      : isTeen
        ? "분위기에 휩쓸린 지출이나 무리한 약속은 피하고 미리 정한 한도 안에서 움직이세요."
        : "공동 지출을 앞두고 있다면 각자 부담할 금액을 먼저 정하세요.",
  };
  return table[code] || "";
}

function extractTransitSignals(chart, transit, dayStem, type, stageCode = "adult") {
  const { gan, ji } = transit;
  const pillars = [chart.year, chart.month, chart.day, chart.hour].filter(Boolean);
  const names = getTransitSinsalNames(chart, { ...transit, type });
  const stemRole = getSipseong(dayStem, gan);
  const branchRole = getSipseong(dayStem, getJijanggan(ji).at(-1));
  const signals = [];
  function add(code, label, tone, basis) {
    if (basis) signals.push({ code, label, tone, basis, guidance: signalGuidanceByStage(code, stageCode) });
  }
  add("NOBLE", "귀인운", "positive", names.filter(name => ["천을귀인", "천덕귀인", "월덕귀인"].includes(name)).join("·"));
  const moving = names.filter(name => ["역마살", "지살"].includes(name));
  if ([chart.day?.ji, chart.month?.ji].includes(branchClashes[ji])) moving.push("일지 또는 월지와 지지 충");
  add("MOVE", "이동수", "neutral", moving.join("·"));
  const documents = [stemRole, branchRole].filter(role => ["정인", "편인"].includes(role));
  add("DOCUMENT", "문서운", "positive", [...new Set(documents)].join("·"));
  add("CAREER", "관운", "positive", stemRole === "정관" && stemRole);
  add("WEALTH", "재물운", "positive", ["정재", "편재"].includes(stemRole) && stemRole);
  const speech = pillars.some(pillar => pillar.gan === stemClashes[gan]) ? "천간 충"
    : stemRole === "상관" && pillars.some(pillar => getSipseong(dayStem, pillar.gan) === "정관") ? "상관과 원국 정관" : "";
  add("SPEECH", "구설수", "caution", speech);
  const branches = new Set(pillars.map(pillar => pillar.ji));
  const tension = ["축술미", "인사신", "자묘"].find(group =>
    group.includes(ji) && [...group].every(branch => branch === ji || branches.has(branch)));
  add("CHANGE", "변동 주의", "caution", tension && (tension.length === 3 ? tension + " 삼형" : tension + "형"));
  add("COST", "손재수", "caution", stemRole === "겁재" && stemRole);
  const caution = signals.find(signal => signal.tone === "caution");
  const opportunity = signals.find(signal => signal.tone !== "caution");
  if (type === "wolun") return [opportunity, caution].filter(Boolean);
  return [...signals.filter(signal => signal.tone !== "caution").slice(0, caution ? 3 : 4), ...(caution ? [caution] : [])];
}

function annualSignalFacts(chart, current) {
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

function parseAgeNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string") {
    const match = /-?\d+/.exec(value.trim());
    if (match) return Number(match[0]);
  }
  return NaN;
}

function extractYearFromValue(value) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1900 && value <= 2099) {
    return value;
  }
  if (typeof value === "string") {
    const match = /\b(19\d{2}|20\d{2})\b/.exec(value.trim()) || /(19\d{2}|20\d{2})/.exec(value.trim());
    if (match) {
      const yr = Number(match[1]);
      if (Number.isInteger(yr) && yr >= 1900 && yr <= 2099) return yr;
    }
  }
  return NaN;
}

function resolveBirthYear(chart, chartData, profile, periods = []) {
  const candidates = [
    chart?.solarDate,
    chart?.solar_date,
    chart?.solar?.year,
    chart?.birthYear,
    chart?.birth_year,
    chart?.birthDate,
    chart?.metadata?.solarDate,
    chart?.metadata?.birthDate,
    chart?.input?.year,
    chartData?.birthProfile?.solarDate,
    chartData?.birthProfile?.birthDate,
    profile?.solar_date,
    profile?.solarDate,
    profile?.birth_date,
    profile?.birthDate,
    profile?.birth_year,
    profile?.birthYear,
    chart?.lunarDate,
    chart?.lunar_date,
    chart?.lunar?.year,
  ];
  for (const raw of candidates) {
    const yr = extractYearFromValue(raw);
    if (Number.isInteger(yr)) return yr;
  }
  const rawDaeunList = [
    ...(Array.isArray(periods) ? periods : []),
    ...(Array.isArray(chart?.daeun) ? chart.daeun : []),
    ...(Array.isArray(chart?.daeun?.list) ? chart.daeun.list : []),
  ];
  for (const item of rawDaeunList) {
    const sy = extractYearFromValue(item?.startYear ?? item?.year);
    const sa = parseAgeNumber(item?.startAge ?? item?.age);
    if (Number.isInteger(sy) && Number.isInteger(sa) && sa >= 1 && sa <= 120) {
      const yr = sy - sa + 1;
      if (yr >= 1900 && yr <= 2099) return yr;
    }
  }
  return NaN;
}

export function buildTojeongInput(chartData, engineVersion, profile = null) {
  const chart = chartData?.chart ?? chartData;
  if (!chart?.day?.gan) throw new TojeongInputError("저장된 일간 정보가 없습니다. 사주 정보를 확인해 주세요.");
  const snapshot = buildSajuFeatureSnapshot(chartData, engineVersion);
  const displayIdentity = getDayMasterIdentity(chart);
  if (snapshot.validationStatus !== "validated" || !displayIdentity) {
    throw new TojeongInputError("저장된 만세력의 원국과 대운 데이터를 확인할 수 없습니다.");
  }

  const rawPeriods = Array.isArray(snapshot.daeunFeatures?.sequence) && snapshot.daeunFeatures.sequence.length
    ? snapshot.daeunFeatures.sequence
    : Array.isArray(chart?.daeun)
      ? chart.daeun
      : Array.isArray(chart?.daeun?.list)
        ? chart.daeun.list
        : [];

  const periods = rawPeriods
    .map(period => {
      const startAge = parseAgeNumber(period?.startAge ?? period?.age);
      const endAge = parseAgeNumber(period?.endAge);
      return { ...period, startAge, ...(Number.isInteger(endAge) ? { endAge } : {}) };
    })
    .filter(period => Number.isInteger(period.startAge) && period.gan && period.ji)
    .sort((a, b) => a.startAge - b.startAge);

  const birthYear = resolveBirthYear(chart, chartData, profile, periods);

  if (!Number.isInteger(birthYear)) {
    console.warn("2027 토정비결 생년 미확인", {
      chartKeys: Object.keys(chart || {}),
      profileKeys: Object.keys(profile || {}),
      solarDate: chart?.solarDate,
      lunarDate: chart?.lunarDate,
      profileBirthDate: profile?.birth_date,
    });
    throw new TojeongInputError("저장된 사주에서 출생 연도를 확인할 수 없습니다. 만세력에서 사주를 다시 저장해 주세요.");
  }
  if (!periods.length) {
    console.warn("2027 토정비결 대운표 미확인", {
      daeunSequenceLength: snapshot.daeunFeatures?.sequence?.length ?? 0,
      hasChartDaeun: Boolean(chart?.daeun),
    });
    throw new TojeongInputError("저장된 사주에서 대운표 정보를 확인할 수 없습니다. 만세력에서 사주를 다시 저장해 주세요.");
  }

  const age = TOJEONG_YEAR - birthYear + 1;
  const lifeStage = getLifeStage(age);
  const transitChart = normalizeTransitChart(chart);
  const withSipseong = ({ gan, ji }) => {
    const normGan = readings[gan] ?? gan;
    const normJi = readings[ji] ?? ji;
    const sipseong = getSipseong(displayIdentity.stem, normGan);
    if (!sipseong || typeof normJi !== "string" || !normJi) {
      throw new TojeongInputError("2027년 운세의 간지 근거를 확인할 수 없습니다.");
    }
    return { gan: normGan, ji: normJi, sipseong };
  };

  const applicable = periods.filter((period, index) => {
    const { startAge } = period;
    const nextStart = periods[index + 1]?.startAge;
    const endAge = Number.isInteger(period.endAge)
      ? period.endAge
      : (Number.isInteger(nextStart) ? nextStart - 1 : startAge + 9);
    return startAge <= age && age <= endAge;
  });

  let daeun2027;
  if (applicable.length >= 1) {
    const picked = applicable[applicable.length - 1];
    daeun2027 = { ...withSipseong(picked), startAge: picked.startAge };
  } else if (age < periods[0].startAge && transitChart.month?.gan && transitChart.month?.ji) {
    const firstDaeun = withSipseong(periods[0]);
    daeun2027 = {
      ...withSipseong(transitChart.month),
      startAge: 1,
      endAge: periods[0].startAge - 1,
      isPreDaeun: true,
      nextDaeunStartAge: periods[0].startAge,
      nextDaeun: firstDaeun,
      note: `2027년 기준 ${age}세로 첫 대운(${periods[0].startAge}세 ${firstDaeun.gan}${firstDaeun.ji}) 진입 전 초년 구간이라, 태어난 월주(月柱)를 바탕 흐름으로 봅니다.`,
    };
  } else {
    const fallbackPeriod = periods.filter(p => p.startAge <= age).at(-1) ?? periods[0];
    daeun2027 = { ...withSipseong(fallbackPeriod), startAge: fallbackPeriod.startAge, isExtendedDaeun: true };
  }

  const [previous, current] = getSeun(TOJEONG_YEAR - 1, 2);
  const branchMainStem = getJijanggan(current.ji).at(-1);
  const jiSipseong = getSipseong(displayIdentity.stem, branchMainStem);
  if (!jiSipseong) throw new TojeongInputError("세운 지지 본기의 십성을 확인할 수 없습니다.");

  const saeun2027 = {
    year: TOJEONG_YEAR,
    ...withSipseong(current),
    branchMainStem,
    jiSipseong,
    signals: extractTransitSignals(transitChart, current, displayIdentity.stem, "seun", lifeStage.code),
  };
  const monthly2027 = getWolun(TOJEONG_YEAR, current.gan, current.ji).map((item, index) => {
    const term = terms[index];
    const start = solarTerms[TOJEONG_YEAR]?.[term];
    if (item.month !== index + 1 || start?.month !== item.month) {
      throw new TojeongInputError("2027년 월운과 절기 시작 정보를 맞출 수 없습니다.");
    }
    const monthId = `${TOJEONG_YEAR}-${String(item.month).padStart(2, "0")}`;
    return {
      monthId,
      month: item.month,
      start: { term, ...start },
      ...withSipseong(item),
      signals: extractTransitSignals(transitChart, item, displayIdentity.stem, "wolun", lifeStage.code),
    };
  });
  if (monthly2027.length !== 12) throw new TojeongInputError("2027년 열두 달의 월운 데이터가 필요합니다.");

  const natalPsych = extractNatalPsychology(transitChart, displayIdentity.stem);
  const year2027Interactions = buildYear2027Interactions(transitChart, current, daeun2027, natalPsych, lifeStage);
  const { _rawCounts, _groupCounts, _dayElem, ...natalPsychPublic } = natalPsych;

  const factCatalog = snapshot.factCatalog.filter(({ factId }) => factId.startsWith("ORIGINAL_"))
    .map(({ factId, label, value }) => ({ factId, label, value, scope: "original" }));
  factCatalog.push(
    { factId: "TOJEONG_NATAL_PSYCHOLOGY", label: "원국 내부 심리·기질 구조", value: natalPsychPublic, scope: "original" },
    { factId: "TOJEONG_DAEUN_2027", label: daeun2027.isPreDaeun ? "2027년 초년 바탕 흐름(월주)" : "2027년 해당 대운", value: daeun2027, scope: "decade" },
    { factId: "TOJEONG_SAEUN_2027", label: "2027년 세운", value: saeun2027, scope: "year" },
    { factId: "TOJEONG_SAEUN_2027_INTERACTIONS", label: "2027년 세운과 원국·대운의 정밀 작용", value: year2027Interactions, scope: "year" },
    ...annualSignalFacts(transitChart, current),
    { factId: "TOJEONG_SAEUN_BEFORE_IPCHUN", label: "입춘 전 축월에 적용한 전년도 연운", value: { year: previous.year, ...withSipseong(previous) }, scope: monthly2027[0].monthId },
    ...monthly2027.map(({ monthId, ...value }) => ({ factId: `TOJEONG_MONTH_${monthId}`, label: `${value.month}월 월운`, value, scope: monthId })),
  );

  return {
    displayIdentity,
    age2027: age,
    lifeStage,
    originalFeatures: snapshot.originalFeatures,
    daeun2027,
    saeun2027,
    monthly2027,
    factCatalog,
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
    "토정비결 특유의 힘 있고 직관적인 서사로 쓰세요. 제목은 [변화·시련의 은유] → [전환점·조력] → [구체적 결실이나 새 터전]의 세 마디가 한 호흡으로 이어지는 구조입니다. '고요한 연못에 파문이 일어', '잔잔한 물결', '은은한 빛' 같은 정적·추상적 표현은 쓰지 마세요.",
    "조사를 생략하지 말고 소리 내어 읽었을 때 자연스럽게 흐르는 완전한 한국어 문장으로 쓰세요. 한 문장 안의 비유 공간(땅이면 비바람·길·터전, 물이면 물살·물길·나루)을 통일하세요.",
    "서버 입력의 headlineEvidence와 TOJEONG_SAEUN_2027_INTERACTIONS를 근거로 삼으세요. CONFLICTS와 BLESSINGS가 모두 제공되면 두 근거 ID를 모두 인용하세요. 근거에 천을귀인이 없으면 '귀인'이라는 단어를 쓰지 마세요.",
    "reason에서 제목의 이미지가 어떤 근거와 연결되는지 설명하고, 그 근거의 ID를 evidenceFactIds에 넣으세요. 제목 자체에는 명리 전문어를 넣지 마세요.",
  ].join(" "),
  bigFlow: [
    "3문단 9~12문장, 480~720자로 쓰세요. 각 문단 사이는 반드시 빈 줄(\\n\\n)로 구분하세요. 세운 근거(TOJEONG_SAEUN_2027, TOJEONG_SAEUN_2027_INTERACTIONS)와 원국·대운 근거(TOJEONG_NATAL_PSYCHOLOGY, TOJEONG_DAEUN_2027)를 함께 인용하세요.",
    "첫 문단: 올해 이 사주에 일어나는 **결정적 사건과 변화 영역**(TOJEONG_SAEUN_2027_INTERACTIONS의 pillarImpacts·climateEffect·sipseongImpacts)을 정면으로 짚어 주세요. 어느 생활 영역이 흔들리거나 열리는지, 차갑던 판이 해갈되는 해인지 아니면 센 기운이 과열되어 조절해야 하는 해인지를 선명하게 들려주세요.",
    "둘째 문단: 당신의 **겉모습 vs 속마음(TOJEONG_NATAL_PSYCHOLOGY의 psychologySignals·outerVsInner)**과 지금 지나는 큰 흐름이 올해 기운과 맞물릴 때 어떤 현실적 힘으로 쓰이고, 반대로 어떤 습관 때문에 스스로 발목을 잡기 쉬운지를 찌르듯 풀어 주세요. 읽는 사람이 '평소 내 성격 딱 그대로네!' 하고 무릎을 칠 정도로 구체적 심리·행동 메커니즘을 담으세요.",
    "셋째 문단: 올해 중요한 선택 앞에서 반드시 확인할 **구체적 행동 기준 1~2가지**로 맺으세요. '지혜가 필요해요', '노력이 필요해요', '내실을 다지세요', '소통이 중요해요' 같은 일반론은 절대 금지입니다.",
  ].join(" "),
  firstHalf: [
    "상반기를 2~3문단 7~9문장, 360~560자로 쓰세요. 각 문단 사이는 반드시 빈 줄(\\n\\n)로 구분하세요.",
    "**월별 6개월 나열 절대 금지:** '1월에는 ~, 2월에는 ~, 3월에는 ~, 4월에는 ~, 5월에는 ~, 6월에는 ~' 식으로 모든 달을 하나씩 읊지 마세요! 세부 월별 풀이는 '열두 달의 흐름' 탭이 따로 맡습니다.",
    "대신 상반기(1~6월) 전체를 관통하는 **큰 기세의 전환(예: 초반의 탐색·예열 → 중반의 뚜렷한 분기점)**을 하나의 흐름으로 엮고, 상반기 월 근거(TOJEONG_MONTH_2027-01~06) 중 기운이 가장 크게 바뀌는 **핵심 전환점 1~2개 시점만** 절기와 함께 짚어 주세요(근거 ID는 핵심 2~4개 인용).",
    "총운에서 이미 쓴 성격 설명이나 '사소한 오해에 주의하세요' 같은 주의 문구를 되풀이하지 말고, 상반기에 밀어붙일 과제와 속도를 조절할 시점을 분명히 대비해 주세요.",
  ].join(" "),
  secondHalf: [
    "하반기를 2~3문단 7~9문장, 360~560자로 쓰세요. 각 문단 사이는 반드시 빈 줄(\\n\\n)로 구분하세요.",
    "**월별 6개월 나열 절대 금지:** '7월에는 ~, 8월에는 ~, 9월에는 ~, 10월에는 ~, 11월에는 ~, 12월에는 ~' 식으로 6개 달을 줄줄이 나열하지 마세요! 세부 달별 풀이는 '열두 달의 흐름' 탭과 겹칩니다.",
    "대신 상반기에 벌여 놓은 흐름이 하반기(7~12월)에 어떤 **시험대·결실·정리 국면**으로 돌아오는지를 큰 이야기로 엮고, 하반기 월 근거 중 가장 결정적인 **핵심 변곡점 1~2개 시점만** 절기와 함께 짚어 주세요(근거 ID는 핵심 2~4개 인용).",
    "달은 '8월 입추 무렵', '10월 한로 전후'처럼 일상어로만 쓰고 간지 이름은 reason에만 쓰세요. 마지막 문단은 총운·상반기와 다른 관점으로 한 해를 매듭짓는 현실적인 정리 기준 하나만 남기세요.",
  ].join(" "),
};

const monthlyInstruction = [
  "각 달을 2문단 7~9문장으로 풀이하고 문단 사이를 빈 줄(\\n\\n)로 구분하세요. 해당 월의 TOJEONG_MONTH 근거를 인용하세요. 1월에는 입춘 전의 전년도 연운 근거를 참고하세요.",
  "첫 문단: 그 달 절기(start.term)의 기운 변화를 짧게 짚되, 곧바로 이 사람의 원국 기질(TOJEONG_NATAL_PSYCHOLOGY)이 이 달의 월운·signals를 만났을 때 겪게 될 **구체적 상황과 심리 반응**을 생생하게 그려 주세요. 배지 이름(귀인운·구설수 등)을 그대로 나열하지 마세요.",
  "둘째 문단: 그 상황에서 바로 써먹을 **현실 행동 하나**와 **피해야 할 역효과 행동 하나**를 들려주세요. 다른 달에도 갖다 붙일 수 있는 '오해를 피하세요 / 지혜가 필요해요' 같은 두루뭉술한 조언은 금지합니다.",
  "흐름이 평이한 달은 억지로 대박이나 위기를 만들지 말고, '속도를 늦추고 밀린 과제를 정리하기 좋은 달'처럼 담담하고 실용적으로 쓰세요.",
].join(" ");

const sectionInstructions = {
  yearlyOverview: Object.entries(yearlyInstructions).map(([key, instruction]) => `${key} — ${instruction}`).join("\n"),
  categories: [
    "분야는 wealth(재물·자원), work(일·학업), love(관계·인연), home(가정·집안)입니다. 요청된 분야마다 opportunity와 caution을 각각 2문단 4~6문장으로 쓰고 문단 사이를 빈 줄(\\n\\n)로 구분하세요.",
    "서버 입력의 lifeStage.categoryMap에 적힌 연령대별 해석 기준을 반드시 따르세요. 어린이·청소년 사주에 직장·투자·부동산·계약·결혼 이야기를 절대 쓰지 마세요.",
    "네 분야 모두 '이 분야에서 올해 당신에게 보이는 것은~' 같은 기계적 도입을 금지합니다. TOJEONG_SAEUN_2027_INTERACTIONS의 pillarImpacts와 TOJEONG_NATAL_PSYCHOLOGY를 각 분야에 맞게 직접 연결하세요.",
    "opportunity: 이 분야에서 올해 열리는 구체적 기회와 그 기회를 현실 성과로 잡기 위한 실행 포인트. (과장된 횡재·대박 단정 금지)",
    "caution: 같은 장면에서 이 사람 특유의 성격·습관 때문에 생기기 쉬운 현실적 함정과, 결정 전 체크할 구체적 기준 하나.",
    "네 분야가 서로 같은 조언을 돌려막기하지 않도록 각 분야의 고유 장면을 뚜렷이 구분하세요.",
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
    text: { ...string, description: "공백 포함 18~32자의 힘 있는 한 줄 총운 제목. 명리 전문어와 끝 마침표 없이 해로 끝냅니다." },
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

function withoutSignalGuidance(fact) {
  const signals = fact.value?.signals;
  if (!Array.isArray(signals)) return fact;
  return { ...fact, value: { ...fact.value, signals: signals.map(({ guidance: _guidance, ...signal }) => signal) } };
}

export function buildTojeongPrompt(input, request, context = {}) {
  const section = chapterGroups[request] ?? request;
  const { displayIdentity, age2027, lifeStage, monthBasis, firstHalfMonths, secondHalfMonths } = input;
  const scopes = new Set(["original", "decade", "year"]);
  if (request === monthIds[0]) scopes.delete("year");
  if (request === "firstHalf") firstHalfMonths.forEach(id => scopes.add(id));
  if (request === "secondHalf") secondHalfMonths.forEach(id => scopes.add(id));
  if (monthIds.includes(request)) scopes.add(request);
  const factCatalog = (chapterGroups[request] || section === "categories"
    ? input.factCatalog.filter(fact => scopes.has(fact.scope)) : input.factCatalog).map(withoutSignalGuidance);
  const data = { displayIdentity, age2027, lifeStage, monthBasis, factCatalog };
  if (request === "bigFlow" && typeof context.headline === "string" && context.headline) data.headline = context.headline;
  if (section === "yearlyOverview" && ["coreSentence", "bigFlow", section].includes(request)) {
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

  const ageRule = lifeStage
    ? `[연령대 맞춤 절대 규칙 — 2027년 기준 ${age2027}세 (${lifeStage.label})]
- ${lifeStage.focusGuide}
${lifeStage.forbiddenTopics ? `- 이 연령대에 어긋나는 금지 어휘: ${lifeStage.forbiddenTopics}. 본문에 단 한 번도 등장시키지 마세요.` : ""}`
    : "";

  return `당신은 30년 넘게 사람들의 사주를 마주 앉아 짚어 온 통찰력 있는 정통 명리 상담가입니다.
읽는 사람이 "평소 내 성격과 올해 고민을 어쩜 이렇게 정확히 짚지? 맞아, 맞아!" 하고 무릎을 치게 만드는 2027년 토정비결 풀이를 쓰세요.

[서버 입력]
${JSON.stringify(data)}

${ageRule}

[공통 원칙]
1. 서버 입력(factCatalog)에 있는 근거만 사용하세요. 입력에 없는 합·충·형·파·해, 신강·신약, 용신을 새로 추정하지 마세요. 단, 서버가 TOJEONG_NATAL_PSYCHOLOGY와 TOJEONG_SAEUN_2027_INTERACTIONS에 담아 준 심리 구조·4기둥별 충합·해갈/과열 작용은 적극적으로 깊이 있게 녹여 쓰세요.
2. 입력 설명 문장을 단어 그대로 복붙하지 말고, 손님에게 직접 들려주듯 자연스럽고 생생한 상담가의 언어로 풀어 쓰세요.
3. 사고·합격·이별·횡재·승진 등 특정 사건을 단정·예언하지 마세요. 독자의 직업·직급·가족 상황을 지어내지 말고 '~할 때', '만약 ~한다면'처럼 가정형으로 쓰세요.
4. 각 evidenceFactIds에는 실제로 핵심 근거로 삼은 ID만 중복 없이 1~8개 골라 넣으세요. 월 근거는 해당 월 또는 그 달이 속한 반기에만 사용하세요. 1월은 입춘 전이므로 전년도 연운 근거를 사용하세요.

[화자와 문체 — 뻔한 AI 덕담과 반복 완전 제거]
1. 독자를 '당신'이라고 부르고 처음부터 끝까지 **100% 해요체(~해요, ~예요, ~거예요, ~보세요)**로만 쓰세요. **합쇼체(~합니다, ~입니다, ~습니다)는 단 한 문장도 섞지 마세요!** (coreSentence의 text만 '~ 해'로 끝나는 한 줄 제목)
2. **'겉모습 vs 속마음'과 '현실 행동 패턴'을 찌르세요:** 누구나 듣기 좋은 추상적 미사여구 대신, 이 사주가 실제로 겪는 내면의 압박·예민함·결단 타이밍·감정 패턴을 현실 장면으로 짚어 주세요.
3. **금지 상투어 (절대 사용 금지):** "지혜가 필요해요", "지혜가 필요합니다", "노력이 필요해요", "신경 써야 해요", "사소한 오해가 생기기 쉬우니", "역량을 최대한 발휘하세요", "내실을 다지세요", "서로 존중하세요", "대화가 중요해요", "찜질방·온천에 가보세요", "화분을 키워 보세요", "성실히 노력하면 인정받을 거예요".
4. **주제 반복 금지:** 같은 주의사항(예: 말조심·오해 주의)을 여러 문단이나 여러 항목에 걸쳐 계속 되풀이하지 마세요. 항목마다 서로 다른 각도와 새 장면을 꺼내세요.
5. 같은 어미로 끝나는 문장을 두 번 연달아 쓰지 말고, 관찰('~이 보여요'), 판단('~하는 형국이에요'), 예고('~면 길이 트여요'), 현실 당부('~부터 기준을 세워 두세요')를 리듬감 있게 섞어 쓰세요.

[본문에 쓰지 않는 말]
본문(text, body)에는 명리 전문 용어와 한자를 절대 쓰지 마세요.
금지 대상: 십성 이름(비견·겁재·식신·상관·편재·정재·편관·정관·편인·정인·비겁·식상·재성·관살·인성), 충·형·삼형·원진·육합·삼합·방합·복음, 신살 이름(천을귀인·천덕귀인·월덕귀인 등), 세운·대운·월운·원국·일주·일간·월지·일지·천간·지지·오행, 간지 이름(정미·갑목·을목·계수·미토 등), 지지 묶음(해묘미·축술미·사오미·인오술 등).
이런 용어와 한자는 오직 reason에만 정확하고 전문적으로 쓰세요.
동음이의어('지지'→'응원·뒷받침', '상관없다'→'관계없다', '정화'→'맑게 하다', '일간'→'며칠 사이')도 본문에서 피해 쓰세요.
천을귀인·천덕귀인·월덕귀인 근거가 있을 때만 본문에 일상어 '귀인'을 쓸 수 있어요.

[명리 근거 설명 (reason)]
${buildDayMasterLockBlock(displayIdentity?.stem || "")}
reason은 '당신의 사주로 토정비결을 이렇게 풀이했어요'에 표시됩니다. 본문과 같은 해요체로 2~4문장, 어떤 명리 근거(본인 실제 일간, 원국 심리 구조, 2027 정미(丁未) 세운과의 기둥별 충·합·병존, 오행 해갈/과열, 대운·월운 십성 등)를 보았는지와 본문 해석의 연결 고리를 설득력 있게 설명하세요. 명리 용어는 반드시 서버 factCatalog에 실제 존재하는 간지·충·합만 첫 등장에 한글과 한자를 함께 쓰세요.

[작성 지시]
${instruction}

출력 전 내부 점검(출력 금지):
- 2027년 기준 ${age2027}세(${lifeStage?.label || ""})의 연령대에 어긋나는 표현(어린이/청소년에게 직장·투자·계약·결혼 등)이 한 군데도 없는지.
- 합쇼체(~합니다/~입니다/~습니다)가 섞이지 않고 100% 해요체로 통일됐는지.
- '지혜가 필요해요', '사소한 오해' 같은 상투어가 반복되지 않았는지, 상·하반기에서 6개월을 줄줄이 나열하지 않았는지.
- 본문과 reason이 같은 근거·해석을 말하며 본문에 명리 용어·간지·한자가 섞이지 않았는지.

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
  "水": "수",
};

function finalConsonant(word) {
  const code = (word || "").charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return 0;
  return code % 28;
}
const hasBatchim = word => finalConsonant(word) !== 0;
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

const bodyParticles = "이에요|예요|이라서|라서|에게는|에게|으로|에서|이라|이고|이며|은|는|이|가|을|를|에|의|과|와|도|로";
const bodyBranchGroups = new RegExp(
  `(?<![가-힣])(?:해묘미|인오술|사유축|신자진|인묘진|사오미|신유술|해자축|축술미|인사신)(?:[ \\t]*(?:삼합|방합|삼형|합|형|목국|화국|금국|수국))?(?:[ \\t]*의?[ \\t]*(?:힘|기운))?(${bodyParticles})?(?![가-힣])`,
  "gu",
);
const bodyTechRegex = new RegExp(
  `(?<![가-힣])(삼형|형충파해|천을귀인|천덕귀인|월덕귀인|관인상생|살인상생|식신생재|식상생재|식신제살|식상제살|상관견관|용신|기신|십성|십신|지장간|신살|정관|편관|비견|겁재|편인|정인|식신|상관|정재|편재|비겁|식상|재성|관살|인성|일간|일지|월지|년지|시지|년주|월주|시주|일주|세운|대운|월운|원국|천간|지지|오행|복음|원진|육합|삼합|방합|천간합|갑목|을목|병화|정화|무토|기토|경금|신금|임수|계수|미토|축토|진토|술토)(${bodyParticles})?(?![가-힣])`
  + "|(?:[갑을병정무기경신임계][자축인묘진사오미신유술해]|[자축인묘진사오미신유술해]{2})(?:충|합|원진)",
  "gu",
);
const BODY_PLAIN_MAP = {
  삼형: "겹치는 부담과 조정",
  형충파해: "크고 작은 흔들림",
  천을귀인: "도움이 되는 귀인",
  천덕귀인: "든든한 조력자",
  월덕귀인: "따뜻한 조력자",
  관인상생: "책임이 신뢰로 이어지는 흐름",
  살인상생: "부담을 지혜로 바꾸는 흐름",
  식신생재: "꾸준한 실행이 성과로 이어지는 흐름",
  식상생재: "아이디어가 결실로 이어지는 흐름",
  식신제살: "막힌 압박을 풀어 내는 힘",
  식상제살: "답답한 틀을 뚫어 내는 힘",
  상관견관: "기존 기준과의 부딪힘",
  용신: "도움이 되는 기운",
  기신: "부담이 되는 기운",
  십성: "타고난 역할 흐름",
  십신: "타고난 역할 흐름",
  지장간: "속에 숨은 기운",
  신살: "특유의 기운 흐름",
  정관: "안정된 역할과 기준",
  편관: "무거운 책임과 압박",
  비견: "단단한 자기 주관",
  겁재: "치열한 경쟁 기운",
  편인: "남다른 직관과 고민",
  정인: "따뜻한 배움과 문서운",
  식신: "꾸준히 풀어 내는 재능",
  상관: "솔직하고 날카로운 표현력",
  정재: "안정적인 살림과 관리 감각",
  편재: "크게 움직이는 재물 흐름",
  비겁: "자기 주체성",
  식상: "표현과 실행력",
  재성: "현실 감각과 결실",
  관살: "책임감과 압박",
  인성: "생각과 흡수력",
  일간: "타고난 본성",
  일지: "속마음의 자리",
  월지: "사회적 환경",
  년지: "기본 바탕",
  시지: "결실의 자리",
  년주: "초년 바탕",
  월주: "사회적 자리",
  일주: "핵심 기질",
  시주: "미래와 결실의 자리",
  세운: "올해의 흐름",
  대운: "10년의 큰 흐름",
  월운: "이 달의 흐름",
  원국: "타고난 바탕",
  천간: "겉으로 드러난 흐름",
  지지: "바탕을 받치는 흐름",
  오행: "기운",
  복음: "되풀이되는 과제",
  원진: "미묘한 서운함",
  육합: "자연스러운 어울림",
  삼합: "한데 모이는 힘",
  방합: "같은 방향의 힘",
  천간합: "서로 맞물리는 결합",
  갑목: "곧게 뻗는 나무 기질",
  을목: "유연하고 끈질긴 기질",
  병화: "밝고 솔직한 기질",
  정화: "섬세하고 깊은 불 기운",
  무토: "묵직하고 단단한 기질",
  기토: "실속 있고 꼼꼼한 기질",
  경금: "결단력 있는 기질",
  신금: "예리하고 깔끔한 기질",
  임수: "넓고 유연한 기질",
  계수: "조용하고 속 깊은 기질",
  미토: "뜨겁고 단단한 흙 기운",
  축토: "차분히 쌓아 두는 흙 기운",
  진토: "품이 넓은 흙 기운",
  술토: "마무리하는 흙 기운",
};

// 간혹 섞여 나오는 합쇼체 문장 종결을 자연스러운 해요체로 통일한다.
const POLITE_ENDINGS = [
  [/필요합니다(?=[.!?]?(?:\s|$))/gu, "필요해요"],
  [/중요합니다(?=[.!?]?(?:\s|$))/gu, "중요해요"],
  [/가능합니다(?=[.!?]?(?:\s|$))/gu, "가능해요"],
  [/있습니다(?=[.!?]?(?:\s|$))/gu, "있어요"],
  [/없습니다(?=[.!?]?(?:\s|$))/gu, "없어요"],
  [/됩니다(?=[.!?]?(?:\s|$))/gu, "돼요"],
  [/합니다(?=[.!?]?(?:\s|$))/gu, "해요"],
  [/좋습니다(?=[.!?]?(?:\s|$))/gu, "좋아요"],
  [/않습니다(?=[.!?]?(?:\s|$))/gu, "않아요"],
  [/높습니다(?=[.!?]?(?:\s|$))/gu, "높아요"],
  [/많습니다(?=[.!?]?(?:\s|$))/gu, "많아요"],
  [/쉽습니다(?=[.!?]?(?:\s|$))/gu, "쉬워요"],
  [/어렵습니다(?=[.!?]?(?:\s|$))/gu, "어려워요"],
  [/것입니다(?=[.!?]?(?:\s|$))/gu, "거예요"],
  [/바랍니다(?=[.!?]?(?:\s|$))/gu, "바라요"],
];

function unifyHaeyoStyle(text) {
  let out = text;
  for (const [pattern, replacement] of POLITE_ENDINGS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

function sanitizeBodyPlain(text) {
  let out = text.replace(bodyBranchGroups, (match, particle) => {
    const plain = /축술미|인사신|삼형/.test(match) ? "겹치는 부담과 조정" : "한데 모이는 힘";
    return plain + fitParticle(plain, particle || "");
  });
  out = out.replace(bodyTechRegex, (match, term, particle) => {
    if (term) {
      const plain = BODY_PLAIN_MAP[term] || "타고난 기운";
      return plain + fitParticle(plain, particle || "");
    }
    if (match.endsWith("충")) return "서로 부딪히는 변화";
    if (match.endsWith("원진")) return "미묘한 오해";
    return "자연스러운 맞물림";
  });
  out = unifyHaeyoStyle(out);
  return out
    .replace(/(모이는 힘|어울림|기질|흐름)의\s+(?:기운|성향)/g, "$1")
    .replace(/(성향|기운|흐름|기질|자리)\s+\1/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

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

  const trueDayStem = input?.displayIdentity?.stem || "";
  function check(entry, textKey, field, allowed, required = []) {
    if (trueDayStem && entry && typeof entry.reason === "string" && entry.reason.trim()) {
      entry.reason = repairWrongDayMasterMentions(entry.reason, trueDayStem);
    }
    const raw = entry?.[textKey];
    const isHeadline = field === "yearlyOverview.coreSentence";
    let text = typeof raw === "string" ? normalizeReadingText(raw)
      .replace(/[（(]\s*[）)]/gu, "")
      .replace(/[（(]\p{Script=Han}+[）)]/gu, "")
      .replace(/\p{Script=Han}+/gu, "")
      .trim() : "";
    if (!text) throw new TojeongValidationError(field, "missing_text", "해당 풀이 본문이 누락되었습니다.");
    if (!/[가-힣]/u.test(text)) {
      throw new TojeongValidationError(field, "unpaired_hanja", "본문에 한글로 풀이되지 않은 한자가 남아 있습니다.");
    }

    if (isHeadline) {
      text = text.replace(/[.。]+$/u, "").trim();
      const headlineTerms = text.match(bodyTechRegex);
      if (text.length < 14 || text.length > 38 || text.includes("\n") ||
          /[\r\n"'“”‘’]|\d{4}년|\p{Script=Han}/u.test(raw) ||
          !/ 해$/u.test(text) || headlineTerms) {
        throw new TojeongValidationError(field, "headline_style",
          "명리 전문어·연도·따옴표 없이, 공백 포함 18~32자에 '해'로 끝나는 한 줄 제목을 다시 쓰세요.");
      }
    } else {
      text = sanitizeBodyPlain(text);
    }

    if (field === "yearlyOverview.secondHalf") {
      const ganji = [input.saeun2027, input.daeun2027, ...input.monthly2027.filter(({ monthId }) => input.secondHalfMonths.includes(monthId))]
        .map(({ gan, ji }) => (readings[gan] ?? gan) + (readings[ji] ?? ji));
      const ganjiRegex = new RegExp(`(?<![가-힣])(?:${[...new Set(ganji)].join("|")})(?=(?:년|월|일|운)?(?:에게는|에게|에는|으로|에서|부터|까지|은|는|이|가|을|를|에|의|과|와|도)?(?![가-힣]))`, "gu");
      text = text.replace(ganjiRegex, "이 시기");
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

    const reason = typeof entry.reason === "string" ? unifyHaeyoStyle(entry.reason.trim()) : "";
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
