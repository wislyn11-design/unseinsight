import { analyzeCompatibility } from "./compatibility.js";

const CHEONGAN = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
const JIJI = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];

const GAN_HAN = {
  갑: "甲", 을: "乙", 병: "丙", 정: "丁", 무: "戊",
  기: "己", 경: "庚", 신: "辛", 임: "壬", 계: "癸",
};
const JI_HAN = {
  자: "子", 축: "丑", 인: "寅", 묘: "卯", 진: "辰", 사: "巳",
  오: "午", 미: "未", 신: "申", 유: "酉", 술: "戌", 해: "亥",
};
const GAN_EL = {
  갑: "목", 을: "목", 병: "화", 정: "화", 무: "토",
  기: "토", 경: "금", 신: "금", 임: "수", 계: "수",
};
const JI_EL = {
  인: "목", 묘: "목", 사: "화", 오: "화", 진: "토", 술: "토",
  축: "토", 미: "토", 신: "금", 유: "금", 해: "수", 자: "수",
};
const JI_MAIN_GAN = {
  자: "계", 축: "기", 인: "갑", 묘: "을", 진: "무", 사: "병",
  오: "정", 미: "기", 신: "경", 유: "신", 술: "무", 해: "임",
};
const EL_HAN = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };
const EL_PLAIN = { 목: "나무", 화: "불", 토: "흙", 금: "쇠", 수: "물" };
const EL_STEMS_BRANCHES = {
  목: "갑·을·인·묘",
  화: "병·정·사·오",
  토: "무·기·진·술·축·미",
  금: "경·신·신(申)·유",
  수: "임·계·해·자",
};
const GENERATES = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const CONTROLS = { 목: "토", 화: "금", 토: "수", 금: "목", 수: "화" };
const MOTHER = { 목: "수", 화: "목", 토: "화", 금: "토", 수: "금" };
const CONTROLLED_BY = { 목: "금", 화: "수", 토: "목", 금: "화", 수: "토" };
const SIPSEONG = ["비견", "겁재", "식신", "상관", "편재", "정재", "편관", "정관", "편인", "정인"];

const UPCOMING_SAEUN = [
  { year: 2026, gan: "병", ji: "오", label: "2026 병오(丙午)" },
  { year: 2027, gan: "정", ji: "미", label: "2027 정미(丁未)" },
  { year: 2028, gan: "무", ji: "신", label: "2028 무신(戊申)" },
  { year: 2029, gan: "기", ji: "유", label: "2029 기유(己酉)" },
  { year: 2030, gan: "경", ji: "술", label: "2030 경술(庚戌)" },
];

export function calcSipseong(dayGan, targetGan) {
  const i = CHEONGAN.indexOf(dayGan);
  const t = CHEONGAN.indexOf(targetGan);
  if (i < 0 || t < 0) return "";
  const rel = (Math.floor(t / 2) - Math.floor(i / 2) + 5) % 5;
  const diff = i % 2 !== t % 2 ? 1 : 0;
  return SIPSEONG[rel * 2 + diff] || "";
}

function sipseongCategory(sip) {
  if (sip === "비견" || sip === "겁재") return "비겁";
  if (sip === "식신" || sip === "상관") return "식상";
  if (sip === "편재" || sip === "정재") return "재성";
  if (sip === "편관" || sip === "정관") return "관성";
  if (sip === "편인" || sip === "정인") return "인성";
  return "";
}

export function unwrapChart(chartData) {
  if (!chartData || typeof chartData !== "object") return null;
  if (chartData.chart && typeof chartData.chart === "object") return chartData.chart;
  if (chartData.saju && typeof chartData.saju === "object") return chartData.saju;
  return chartData;
}

export function normalizeGender(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["남", "male", "m", "남성", "남자"].includes(s)) return "남";
  if (["여", "female", "f", "여성", "여자"].includes(s)) return "여";
  return "";
}

export function computeAgeInfo(birthDate, solarDate) {
  const ref = String(solarDate || birthDate || "").trim();
  const match = ref.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (!match) {
    return { birthYear: null, internationalAge: null, koreanAge: null };
  }
  const by = Number(match[1]);
  const bm = Number(match[2]);
  const bd = Number(match[3]);
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const cy = nowKst.getUTCFullYear();
  const cm = nowKst.getUTCMonth() + 1;
  const cd = nowKst.getUTCDate();
  let intl = cy - by;
  if (cm < bm || (cm === bm && cd < bd)) intl -= 1;
  const korean = cy - by + 1;
  return {
    birthYear: by,
    internationalAge: Math.max(0, intl),
    koreanAge: Math.max(1, korean),
  };
}

export function resolveLifeStage(viewMode, ageInfo) {
  if (viewMode === "parent_view") {
    return {
      key: "parent",
      label: "부모 사주 기준 자녀운",
      badge: "부모 사주로 보는 자녀운",
      directionFocus: "부모 원국의 자녀별(관성·식상)과 자녀궁(시주)으로 보는 자녀 인연, 타고난 자녀 성향, 양육 태도",
      timingFocus: "원국의 부족한 기운과 자녀별이 살아나는 득자(출산)·자녀 발복·경사 시기(대운·세운)",
      relationFocus: "부모의 주도 성향과 자녀궁 기질이 만났을 때의 관계 결, 통제를 줄이고 온기를 채우는 소통법",
      suggestedQuestions: [
        "우리 사주에서 자녀 인연이나 경사가 가장 강하게 들어오는 시기는 언제인가요?",
        "자녀와 부딪히지 않으려면 부모인 제가 가장 먼저 조심해야 할 태도는 무엇인가요?",
        "자녀가 나중에 어떤 분야에서 크게 자라고 발복할 가능성이 높을까요?",
      ],
    };
  }

  const age = ageInfo?.koreanAge ?? ageInfo?.internationalAge;
  if (age !== null && age <= 12) {
    return {
      key: "early",
      label: "영유아 · 초등기",
      badge: `${age}세 · 영유아·초등`,
      directionFocus: "정서 안정, 놀이·탐구 성향, 기초 집중력과 생활 루틴, 재능이 싹트는 환경",
      timingFocus: "환경 적응(입학·학년 전환), 자신감과 표현력이 트이는 해와 쉬어갈 해",
      relationFocus: "애착과 정서적 안정, 꾸중보다 효과적인 칭찬 방식과 하루 소통 습관",
      suggestedQuestions: [
        "이 아이의 흥미와 기초 집중력을 자연스럽게 키워 주는 환경은 무엇인가요?",
        "감정이 상하거나 고집을 부릴 때 부모가 어떻게 달래 주면 좋을까요?",
        "앞으로 2~3년 안에 아이가 눈에 띄게 성장하는 시기는 언제인가요?",
      ],
    };
  }
  if (age !== null && age <= 19) {
    return {
      key: "teen",
      label: "청소년기",
      badge: `${age}세 · 청소년기`,
      directionFocus: "공부 스타일과 집중 지속력, 진로·전공 적성 방향, 또래 교우관계와 자존감 관리",
      timingFocus: "시험·입시·전공 선택에 집중력이 올라가는 해와 컨디션 관리가 필요한 시기",
      relationFocus: "사춘기 반발을 줄이는 대화법, 통제 대신 자율성을 살리는 경계 설정",
      suggestedQuestions: [
        "공부 집중력과 실력이 크게 트이는 시기와 잘 맞는 학습 방식은 무엇인가요?",
        "사춘기 자녀와 부딪히지 않고 속마음을 열게 하는 대화법이 궁금해요.",
        "이 아이의 기질에 잘 맞는 진로 방향과 경험해 볼 활동은 어떤 것인가요?",
      ],
    };
  }
  if (age !== null && age <= 29) {
    return {
      key: "young_adult",
      label: "청년기",
      badge: `${age}세 · 청년기`,
      directionFocus: "직무 적성과 첫 커리어 안착, 경제 관념과 자립 역량, 사회·연애 인연의 결",
      timingFocus: "취업·이직·시험·독립 또는 좋은 인연이 열리는 핵심 연도와 대운 흐름",
      relationFocus: "성인 자녀의 독립성을 존중하는 거리 두기, 조언이 잔소리가 되지 않는 소통법",
      suggestedQuestions: [
        "취업이나 진로·자립의 길이 시원하게 열리는 시기는 언제인가요?",
        "성인이 된 자녀에게 부모가 어디까지 조언하고 어디서 한 발 물러서야 할까요?",
        "이 아이가 사회생활과 대인관계에서 특히 조심해야 할 부분은 무엇인가요?",
      ],
    };
  }
  if (age !== null && age <= 49) {
    return {
      key: "adult",
      label: "성인기",
      badge: `${age}세 · 성인기`,
      directionFocus: "직장·사업의 확장과 안정, 가정·결혼 생활의 균형, 자산 기반 관리와 컨디션",
      timingFocus: "승진·사업 도약·문서(집·자산)·가정 경사가 들어오는 대운과 향후 3년 흐름",
      relationFocus: "간섭 대신 정서적 든든함이 되는 부모 역할, 자녀 가정과의 건강한 거리 두기",
      suggestedQuestions: [
        "앞으로 자녀의 일·사업이나 경제적 기반이 크게 안정되는 시기는 언제인가요?",
        "성인 자녀의 가정·결혼이나 인간관계에서 부모가 응원해 줄 포인트는 무엇인가요?",
        "자녀가 무리하기 쉬운 지점과 건강·마음을 챙길 조언이 궁금해요.",
      ],
    };
  }
  return {
    key: "senior",
    label: "장년기",
    badge: age !== null ? `${age}세 · 장년기` : "성인 자녀",
    directionFocus: "인생 후반의 역할과 보람, 건강·컨디션 관리, 가족 화목과 마음의 여유",
    timingFocus: "큰 무리를 피하고 쌓아 온 결실을 평온하게 지키는 시기와 전환 흐름",
    relationFocus: "수평적 동반자로서 서로의 일상과 건강을 챙기는 따뜻한 가족 소통법",
    suggestedQuestions: [
      "앞으로 자녀가 건강과 마음의 안정을 지키며 평온하게 보내려면 무엇을 챙길까요?",
      "자녀와 세대 차이 없이 따뜻하게 소통하고 서로 힘이 되는 방법이 궁금해요.",
      "향후 몇 년간 자녀에게 좋은 경사나 반가운 변화가 들어오는 시기는 언제인가요?",
    ],
  };
}

function formatPillarText(label, p, dayGan, isDay = false) {
  if (!p?.gan || !p?.ji || !CHEONGAN.includes(p.gan) || !JIJI.includes(p.ji)) return null;
  const ganH = GAN_HAN[p.gan] || "";
  const jiH = JI_HAN[p.ji] || "";
  const ganSip = isDay ? "일간(본인)" : calcSipseong(dayGan, p.gan);
  const jiSip = calcSipseong(dayGan, JI_MAIN_GAN[p.ji]);
  return {
    label,
    gan: p.gan,
    ji: p.ji,
    ganji: `${p.gan}${p.ji}`,
    hanja: `${ganH}${jiH}`,
    formatted: `${p.gan}${p.ji}(${ganH}${jiH})`,
    ganElement: GAN_EL[p.gan],
    jiElement: JI_EL[p.ji],
    ganSipseong: ganSip,
    jiSipseong: jiSip,
    summaryLine: `${label}: ${p.gan}${p.ji}(${ganH}${jiH}) — ${ganSip} / ${jiSip}`,
  };
}

function analyzeSingleChartCore(saju, gender) {
  if (!saju?.year?.gan || !saju?.month?.gan || !saju?.day?.gan) {
    throw new Error("저장된 만세력의 년주·월주·일주 정보를 확인할 수 없습니다.");
  }
  const dayGan = saju.day.gan;
  const dayElem = GAN_EL[dayGan];
  const hasHour = Boolean(
    saju.hour?.gan &&
      saju.hour?.ji &&
      CHEONGAN.includes(saju.hour.gan) &&
      JIJI.includes(saju.hour.ji),
  );

  const pillars = [
    formatPillarText("년주", saju.year, dayGan, false),
    formatPillarText("월주", saju.month, dayGan, false),
    formatPillarText("일주", saju.day, dayGan, true),
    ...(hasHour ? [formatPillarText("시주", saju.hour, dayGan, false)] : []),
  ].filter(Boolean);

  const elementCounts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  const sipseongCounts = { 비겁: 0, 식상: 0, 재성: 0, 관성: 0, 인성: 0 };

  for (const p of pillars) {
    if (p.ganElement) elementCounts[p.ganElement] += 1;
    if (p.jiElement) elementCounts[p.jiElement] += 1;
    if (p.label !== "일주") {
      const c1 = sipseongCategory(p.ganSipseong);
      if (c1) sipseongCounts[c1] += 1;
    }
    const c2 = sipseongCategory(p.jiSipseong);
    if (c2) sipseongCounts[c2] += 1;
  }

  const totalGlyphs = pillars.length * 2;
  const supportCount = elementCounts[dayElem] + elementCounts[MOTHER[dayElem]];
  const supportRatio = totalGlyphs > 0 ? supportCount / totalGlyphs : 0.5;
  const strengthTendency =
    supportRatio >= 0.58 ? "신강(身強) 경향" : supportRatio <= 0.35 ? "신약(身弱) 경향" : "중화(中和) 경향";

  const missingElements = Object.entries(elementCounts)
    .filter(([, cnt]) => cnt === 0)
    .map(([el]) => el);
  const excessElements = Object.entries(elementCounts)
    .filter(([, cnt]) => cnt >= 3)
    .map(([el, cnt]) => ({ element: el, label: EL_HAN[el], count: cnt }));

  const monthJi = saju.month.ji;
  const isWinter = ["해", "자", "축"].includes(monthJi);
  const isSummer = ["사", "오", "미"].includes(monthJi);
  let climate = "균형";
  const specialPatterns = [];

  if ((isWinter || elementCounts.수 >= 4) && elementCounts.화 === 0) {
    climate = "한습(寒濕 · 무화)";
    specialPatterns.push("원국에 화(火) 기운이 없는 무화(無火)·한습 구조로, 따뜻한 화(火) 기운이 들어올 때 막혔던 흐름이 크게 풀립니다.");
  } else if (isWinter && elementCounts.화 <= 1) {
    climate = "다소 차가움(한습 경향)";
  } else if ((isSummer || elementCounts.화 >= 4) && elementCounts.수 === 0) {
    climate = "조열(燥熱 · 무수)";
    specialPatterns.push("원국에 수(水) 기운이 없는 조열 구조로, 차분히 식혀 주는 수(水) 기운이 들어올 때 균형이 살아납니다.");
  } else if (isSummer && elementCounts.수 <= 1) {
    climate = "다소 뜨거움(조열 경향)";
  }

  if (elementCounts.수 >= 4 && elementCounts.토 >= 1 && elementCounts.화 === 0) {
    specialPatterns.push("수(水) 기운이 매우 강해 토(土)가 물을 가두기보다 물에 젖어 흐르기 쉬운 수다토류(水多土流) 경향을 띱니다.");
  } else if (elementCounts.목 >= 4 && elementCounts.화 === 0) {
    specialPatterns.push("목(木) 기운이 강하게 뭉쳐 있어 화(火)로 표현·발산의 통로를 열어 줄 때 잠재력이 빛납니다.");
  } else if (elementCounts.토 >= 4 && elementCounts.목 === 0) {
    specialPatterns.push("토(土) 기운이 두터워 목(木)이나 금(金)으로 막힌 흐름에 숨통을 틔워 줄 때 발전이 빨라집니다.");
  }

  // 성별에 따른 자녀별(남: 관성, 여: 식상) & 보조 기운 & 시주(자녀궁)
  const isMale = gender === "남";
  const primaryStarName = isMale ? "관성(정관·편관)" : "식상(식신·상관)";
  const primaryStarElement = isMale ? CONTROLLED_BY[dayElem] : GENERATES[dayElem];
  const secondaryStarName = isMale ? "식상(식신·상관)" : "관성(정관·편관)";
  const secondaryStarElement = isMale ? GENERATES[dayElem] : CONTROLLED_BY[dayElem];

  const primaryStarLocations = [];
  const secondaryStarLocations = [];
  for (const p of pillars) {
    if (p.label !== "일주" && p.ganElement === primaryStarElement) {
      primaryStarLocations.push(`${p.label} 천간 ${p.gan}(${GAN_HAN[p.gan]}, ${p.ganSipseong})`);
    }
    if (p.jiElement === primaryStarElement) {
      primaryStarLocations.push(`${p.label} 지지 ${p.ji}(${JI_HAN[p.ji]}, ${p.jiSipseong})`);
    }
    if (p.label !== "일주" && p.ganElement === secondaryStarElement) {
      secondaryStarLocations.push(`${p.label} 천간 ${p.gan}(${GAN_HAN[p.gan]}, ${p.ganSipseong})`);
    }
    if (p.jiElement === secondaryStarElement) {
      secondaryStarLocations.push(`${p.label} 지지 ${p.ji}(${JI_HAN[p.ji]}, ${p.jiSipseong})`);
    }
  }

  const hourPillar = pillars.find((p) => p.label === "시주") || null;
  let palaceHint = "출생 시간이 미상이라 시주(자녀궁)는 단정하지 않고 년·월·일주와 오행 흐름 중심으로 살핍니다.";
  if (hourPillar) {
    const hCats = [sipseongCategory(hourPillar.ganSipseong), sipseongCategory(hourPillar.jiSipseong)].filter(Boolean);
    if (hCats.includes("비겁")) {
      palaceHint = `자녀궁(시주)에 ${hourPillar.ganSipseong}/${hourPillar.jiSipseong}(비겁)이 강하게 자리해, 자녀가 자아와 독립심이 뚜렷하고 부모와 수평적·동료 같은 관계를 이루기 쉽습니다.`;
    } else if (hCats.includes("식상")) {
      palaceHint = `자녀궁(시주)에 ${hourPillar.ganSipseong}/${hourPillar.jiSipseong}(식상)이 자리해, 재치·표현력·창의성이 살아 있고 정서적 교감이 활발한 흐름입니다.`;
    } else if (hCats.includes("관성")) {
      palaceHint = `자녀궁(시주)에 ${hourPillar.ganSipseong}/${hourPillar.jiSipseong}(관성)이 자리해, 책임감과 자기 기준이 분명하고 바르게 성장하려는 성향이 뚜렷합니다.`;
    } else if (hCats.includes("인성")) {
      palaceHint = `자녀궁(시주)에 ${hourPillar.ganSipseong}/${hourPillar.jiSipseong}(인성)이 자리해, 생각이 깊고 학구적이며 부모와의 정서적 유대가 깊은 편입니다.`;
    } else if (hCats.includes("재성")) {
      palaceHint = `자녀궁(시주)에 ${hourPillar.ganSipseong}/${hourPillar.jiSipseong}(재성)이 자리해, 현실 감각과 생활력이 일찍 트이고 실질적 결과를 중시하는 편입니다.`;
    }
  }

  // 조후 및 자녀운 발복 보완 오행 도출
  const favorableElements = [];
  if (climate.includes("한습")) favorableElements.push("화");
  else if (climate.includes("조열")) favorableElements.push("수");
  if (!favorableElements.includes(primaryStarElement) && elementCounts[primaryStarElement] <= 1) {
    favorableElements.push(primaryStarElement);
  }
  for (const el of missingElements) {
    if (!favorableElements.includes(el) && favorableElements.length < 2) {
      favorableElements.push(el);
    }
  }
  if (favorableElements.length === 0) {
    favorableElements.push(GENERATES[dayElem]);
  }

  // 대운 정리
  const solarMatch = String(saju?.solarDate || "").match(/^(\d{4})/);
  const birthSolarYear = solarMatch ? Number(solarMatch[1]) : null;
  const rawDaeuns = Array.isArray(saju?.daeun?.daeuns) ? saju.daeun.daeuns : [];
  const daeunList = rawDaeuns.slice(0, 8).map((d, idx, arr) => {
    const startAge = Number.isFinite(Number(d?.startAge)) ? Number(d.startAge) : null;
    const nextStart = Number.isFinite(Number(arr[idx + 1]?.startAge)) ? Number(arr[idx + 1].startAge) : null;
    const endAge = startAge !== null ? (nextStart !== null ? nextStart - 1 : startAge + 9) : null;
    const startYear = birthSolarYear !== null && startAge !== null ? birthSolarYear + startAge - 1 : null;
    const endYear = birthSolarYear !== null && endAge !== null ? birthSolarYear + endAge - 1 : null;
    const gan = d?.gan || String(d?.ganji || "")[0] || "";
    const ji = d?.ji || String(d?.ganji || "")[1] || "";
    const gEl = GAN_EL[gan] || "";
    const jEl = JI_EL[ji] || "";
    const bringsFavorable = favorableElements.includes(gEl) || favorableElements.includes(jEl);
    const bringsChildStar = gEl === primaryStarElement || jEl === primaryStarElement;
    return {
      index: idx + 1,
      ageRange: startAge !== null && endAge !== null ? `${startAge}~${endAge}세` : `${idx + 1}대운`,
      yearRange: startYear !== null && endYear !== null ? `${startYear}~${endYear}년` : "",
      startAge,
      endAge,
      startYear,
      endYear,
      ganji: gan && ji ? `${gan}${ji}(${GAN_HAN[gan] || ""}${JI_HAN[ji] || ""})` : "",
      ganSipseong: calcSipseong(dayGan, gan),
      jiSipseong: calcSipseong(dayGan, JI_MAIN_GAN[ji]),
      elements: [gEl, jEl].filter(Boolean).map((e) => EL_HAN[e]),
      bringsFavorable,
      bringsChildStar,
    };
  });

  // 2026~2030 세운 정리
  const saeunHighlights = UPCOMING_SAEUN.map((s) => {
    const gEl = GAN_EL[s.gan];
    const jEl = JI_EL[s.ji];
    const gSip = calcSipseong(dayGan, s.gan);
    const jSip = calcSipseong(dayGan, JI_MAIN_GAN[s.ji]);
    const matchedFav = favorableElements.filter((el) => el === gEl || el === jEl);
    const matchedChildStar = gEl === primaryStarElement || jEl === primaryStarElement;
    return {
      year: s.year,
      ganji: s.label,
      sipseong: `${gSip} / ${jSip}`,
      elements: [EL_HAN[gEl], EL_HAN[jEl]],
      bringsFavorable: matchedFav.length > 0,
      bringsChildStar: matchedChildStar,
    };
  });

  return {
    pillarsLabel: pillars.map((p) => p.formatted).join(" · "),
    pillarLines: pillars.map((p) => p.summaryLine),
    dayPillar: `${saju.day.gan}${saju.day.ji}(${GAN_HAN[saju.day.gan] || ""}${JI_HAN[saju.day.ji] || ""})`,
    dayElement: EL_HAN[dayElem],
    dayElementPlain: EL_PLAIN[dayElem],
    hasHour,
    elementCounts: Object.fromEntries(Object.entries(elementCounts).map(([k, v]) => [EL_HAN[k], v])),
    sipseongCounts,
    strengthTendency,
    climate,
    missingElements: missingElements.map((e) => EL_HAN[e]),
    excessElements,
    specialPatterns,
    childrenMyeongri: {
      genderLabel: isMale ? "남성(건명)" : gender === "여" ? "여성(곤명)" : "성별 미지정",
      primaryStar: `${primaryStarName} — ${EL_HAN[primaryStarElement]}`,
      primaryStarLocations: primaryStarLocations.length > 0 ? primaryStarLocations : ["원국 겉글자에 드러나지 않음(운에서 보충)"],
      secondaryStar: `${secondaryStarName} — ${EL_HAN[secondaryStarElement]}`,
      secondaryStarLocations: secondaryStarLocations.length > 0 ? secondaryStarLocations : ["원국 겉글자에 드러나지 않음"],
      childrenPalace: hourPillar ? `${hourPillar.formatted} — ${hourPillar.ganSipseong} / ${hourPillar.jiSipseong}` : "출생 시간 미상",
      palaceHint,
      favorableElements: favorableElements.map((e) => `${EL_HAN[e]} (${EL_STEMS_BRANCHES[e]})`),
    },
    daeunSu: saju?.daeun?.daeunSu ?? daeunList[0]?.startAge ?? null,
    daeunDirection:
      typeof saju?.daeun?.isForward === "boolean"
        ? saju.daeun.isForward
          ? "순행"
          : "역행"
        : "",
    daeunList,
    saeunHighlights,
  };
}

export function buildChildrenAnalysisContext({
  targetChartData,
  targetProfile,
  parentChartData = null,
  parentProfile = null,
  viewMode = "child_view",
}) {
  const saju = unwrapChart(targetChartData);
  const gender = normalizeGender(targetProfile?.gender || saju?.gender);
  const ageInfo = computeAgeInfo(targetProfile?.birth_date || targetProfile?.birthDate, saju?.solarDate);
  const lifeStage = resolveLifeStage(viewMode, ageInfo);
  const core = analyzeSingleChartCore(saju, gender);

  let parentChildHarmony = null;
  if (viewMode === "child_view" && parentChartData) {
    try {
      const parentSaju = unwrapChart(parentChartData);
      const pName = parentProfile?.profile_name || parentProfile?.profileName || "부모님";
      const cName = targetProfile?.profile_name || targetProfile?.profileName || "자녀";
      const pGender = normalizeGender(parentProfile?.gender || parentSaju?.gender) || "여";
      const cGender = gender || "여";
      const compat = analyzeCompatibility(
        { saju: parentSaju, unknownTime: Boolean(parentProfile?.birth_time_unknown) },
        { saju, unknownTime: Boolean(targetProfile?.birth_time_unknown) },
        { relationType: "자녀", names: [pName, cName], genders: [pGender, cGender] },
      );
      parentChildHarmony = {
        parentName: pName,
        childName: cName,
        parentPillars: compat.chartFacts?.a?.pillars || "",
        childPillars: compat.chartFacts?.b?.pillars || "",
        score: compat.score,
        grade: compat.grade,
        stemRelation: compat.chartFacts?.stem || null,
        branchTags: compat.chartFacts?.branch?.tags || [],
        complementaryElements: compat.complementaryElements || [],
        parentToChild: compat.chartFacts?.complement?.toB || [],
        childToParent: compat.chartFacts?.complement?.toA || [],
        functionalRemedies: (compat.chartFacts?.cross?.functionalRemedies || []).slice(0, 4),
        crossClashes: (compat.chartFacts?.cross?.crossClashes || []).slice(0, 3),
        parentCore: analyzeSingleChartCore(parentSaju, pGender).childrenMyeongri,
      };
    } catch {
      parentChildHarmony = null;
    }
  }

  return {
    viewMode,
    profileName: targetProfile?.profile_name || targetProfile?.profileName || (viewMode === "parent_view" ? "본인" : "자녀"),
    gender,
    birthDate: targetProfile?.birth_date || targetProfile?.birthDate || saju?.solarDate || "",
    ageInfo,
    lifeStage,
    core,
    parentChildHarmony,
  };
}


/**
 * 4번 탭 '부모·자식 궁합' 전용 (v2 심층 엔진):
 * - 선택된 가족 구성원(2~8명)의 개별 원국 + 심리 신호 + 원국 내부 충/합
 * - 모든 구성원 쌍의 4기둥 전체 교차 작용(천간합·육합·삼합·충·원진·기능보완)
 * - 부모 결핍 오행을 자녀가 채우는 '가족 퍼즐(유일 오행 보유자)' 자동 감지
 * - 2026~2028년(병오·정미·무신) 구성원별 상승/과열/충돌 세운 브리핑
 */
const FAMILY_STEM_PAIRS = ["갑기", "을경", "병신", "정임", "무계"];
const FAMILY_BRANCH_CLASHES = ["자오", "축미", "인신", "묘유", "진술", "사해"];
const FAMILY_BRANCH_HARMONIES = ["자축", "인해", "묘술", "진유", "사신", "오미"];

function pairInList(list, a, b) {
  return list.includes(a + b) || list.includes(b + a);
}

function extractCrossStemCombos(aName, aSaju, bName, bSaju) {
  const posList = [
    ["년주", "year"],
    ["월주", "month"],
    ["일주", "day"],
    ["시주", "hour"],
  ];
  const combos = [];
  for (const [posA, kA] of posList) {
    const gA = aSaju?.[kA]?.gan;
    if (!gA || !GAN_HAN[gA]) continue;
    for (const [posB, kB] of posList) {
      const gB = bSaju?.[kB]?.gan;
      if (!gB || !GAN_HAN[gB]) continue;
      if (pairInList(FAMILY_STEM_PAIRS, gA, gB)) {
        const isDayToDay = kA === "day" && kB === "day";
        combos.push({
          label: `${gA}${gB}합(${GAN_HAN[gA]}${GAN_HAN[gB]}合)`,
          detail: `${aName} ${posA}(${gA}) ↔ ${bName} ${posB}(${gB})${isDayToDay ? " [일간 정합 · 강한 끌림과 기준 결속]" : ""}`,
          isDayToDay,
        });
      }
    }
  }
  return combos;
}

function computeMemberTransit2026_2028(member) {
  const saju = member.saju;
  const core = member.core;
  const branches = [
    ["년지", saju?.year?.ji],
    ["월지", saju?.month?.ji],
    ["일지", saju?.day?.ji],
    ["시지", saju?.hour?.ji],
  ].filter(([, ji]) => Boolean(ji && JI_HAN[ji]));

  const favEls = (core.childrenMyeongri?.favorableElements || []).map((t) => String(t).slice(0, 1));
  const excessEls = (core.excessElements || []).map((e) => e.element);
  const climate = core.climate || "";

  const targetYears = UPCOMING_SAEUN.slice(0, 3); // 2026 병오, 2027 정미, 2028 무신
  return targetYears.map((yr) => {
    const gEl = GAN_EL[yr.gan];
    const jEl = JI_EL[yr.ji];
    const clashes = [];
    const harmonies = [];
    for (const [pos, ji] of branches) {
      if (pairInList(FAMILY_BRANCH_CLASHES, ji, yr.ji)) {
        clashes.push(`${pos} ${ji}(${JI_HAN[ji]})-${yr.ji}(${JI_HAN[yr.ji]})충`);
      }
      if (pairInList(FAMILY_BRANCH_HARMONIES, ji, yr.ji)) {
        harmonies.push(`${pos} ${ji}(${JI_HAN[ji]})-${yr.ji}(${JI_HAN[yr.ji]})합`);
      }
    }
    const bringsFav = favEls.includes(gEl) || favEls.includes(jEl);
    const addsExcess = excessEls.includes(gEl) || excessEls.includes(jEl);
    const overheatRisk =
      (gEl === "화" || jEl === "화" || jEl === "토") &&
      (climate.includes("조열") ||
        (Number(core.elementCounts?.["화(火)"]) || 0) >= 3 ||
        (Number(core.elementCounts?.["토(土)"]) || 0) >= 3);

    let signal = "안정·정돈";
    if (bringsFav && !overheatRisk && clashes.length === 0) signal = "상승·기회";
    else if (overheatRisk || clashes.length > 0) signal = "과열·변동·체력 주의";
    else if (addsExcess) signal = "부담 가중·속도 조절";

    return {
      year: yr.year,
      ganji: yr.label,
      signal,
      bringsFavorable: bringsFav,
      overheatRisk,
      clashes,
      harmonies,
    };
  });
}

export function buildFamilyCompatibilityContext(members = []) {
  const analyzedMembers = members.map((m) => {
    const saju = unwrapChart(m.chartData);
    const gender = normalizeGender(m.gender || saju?.gender);
    const ageInfo = computeAgeInfo(m.birthDate, saju?.solarDate);
    const lifeStage = resolveLifeStage(m.isParent ? "parent_view" : "child_view", ageInfo);
    const core = analyzeSingleChartCore(saju, gender);

    // 원국 내부 충/합 요약
    const posArr = [
      ["년지", saju?.year?.ji],
      ["월지", saju?.month?.ji],
      ["일지", saju?.day?.ji],
      ["시지", saju?.hour?.ji],
    ].filter(([, ji]) => Boolean(ji && JI_HAN[ji]));
    const internalClashes = [];
    for (let i = 0; i < posArr.length; i += 1) {
      for (let j = i + 1; j < posArr.length; j += 1) {
        if (pairInList(FAMILY_BRANCH_CLASHES, posArr[i][1], posArr[j][1])) {
          internalClashes.push(
            `${posArr[i][0]}(${posArr[i][1]})-${posArr[j][0]}(${posArr[j][1]}) 충`,
          );
        }
      }
    }

    const built = {
      chartId: m.chartId,
      profileName: m.profileName || "가족",
      roleLabel: m.roleLabel || (m.isParent ? (gender === "남" ? "아빠" : "엄마") : "자녀"),
      displayLabel: m.displayLabel || m.profileName || "가족",
      isParent: Boolean(m.isParent),
      isChild: Boolean(m.isChild),
      gender: gender || "미지정",
      birthDate: m.birthDate || saju?.solarDate || "",
      birthTimeUnknown: Boolean(m.birthTimeUnknown),
      ageInfo,
      lifeStage: { key: lifeStage.key, label: lifeStage.label, badge: lifeStage.badge },
      saju,
      core,
      internalClashes,
      psychologySignals: [],
    };
    built.transits = computeMemberTransit2026_2028(built);
    return built;
  });

  // 모든 구성원 쌍(pair)에 대해 정밀 교차 궁합 계산 (부모×자녀 우선, 남매·부부 포함)
  const rawPairs = [];
  for (let i = 0; i < analyzedMembers.length; i += 1) {
    for (let j = i + 1; j < analyzedMembers.length; j += 1) {
      const a = analyzedMembers[i];
      const b = analyzedMembers[j];

      let pairType = "family";
      let priority = 3;
      if ((a.isParent && b.isChild) || (a.isChild && b.isParent)) {
        pairType = "parent-child";
        priority = 1;
      } else if (a.isChild && b.isChild) {
        pairType = "child-child";
        priority = 2;
      } else if (a.isParent && b.isParent) {
        pairType = "parent-parent";
        priority = 2;
      }

      // 부모×자녀는 항상 부모를 앞(a)으로 정렬
      const first = a.isChild && b.isParent ? b : a;
      const second = a.isChild && b.isParent ? a : b;

      try {
        const relationType =
          pairType === "parent-child" ? "자녀" : pairType === "parent-parent" ? "배우자" : "가족";
        const compat = analyzeCompatibility(
          { saju: first.saju, unknownTime: first.birthTimeUnknown },
          { saju: second.saju, unknownTime: second.birthTimeUnknown },
          {
            relationType,
            names: [first.displayLabel, second.displayLabel],
            genders: [first.gender === "남" ? "남" : "여", second.gender === "남" ? "남" : "여"],
          },
        );

        // 개인 핵심 십성 구조 (정형 문장 복붙을 막기 위해 간결한 팩트 태그로만 전달)
        if (first.psychologySignals.length === 0 && compat.chartFacts?.a?.dynamics) {
          const d = compat.chartFacts.a.dynamics;
          const tags = [];
          for (const ex of d.excessGroups || []) tags.push(`${ex.group}(${ex.elementLabel}) ${ex.count}자 과다`);
          for (const ms of d.missingGroups || []) tags.push(`${ms.group}(${ms.elementLabel}) 0자 결핍`);
          for (const ic of d.internalClashes || []) tags.push(`원국 내부 ${ic.positions} ${ic.label}`);
          for (const ih of d.internalHarmonies || []) {
            if (ih.type === "자체 삼합" || ih.type === "자체 방합") tags.push(ih.label);
          }
          first.psychologySignals = tags.slice(0, 6);
        }
        if (second.psychologySignals.length === 0 && compat.chartFacts?.b?.dynamics) {
          const d = compat.chartFacts.b.dynamics;
          const tags = [];
          for (const ex of d.excessGroups || []) tags.push(`${ex.group}(${ex.elementLabel}) ${ex.count}자 과다`);
          for (const ms of d.missingGroups || []) tags.push(`${ms.group}(${ms.elementLabel}) 0자 결핍`);
          for (const ic of d.internalClashes || []) tags.push(`원국 내부 ${ic.positions} ${ic.label}`);
          for (const ih of d.internalHarmonies || []) {
            if (ih.type === "자체 삼합" || ih.type === "자체 방합") tags.push(ih.label);
          }
          second.psychologySignals = tags.slice(0, 6);
        }

        const cross = compat.chartFacts?.cross || {};
        const stemCombos = extractCrossStemCombos(
          first.displayLabel,
          first.saju,
          second.displayLabel,
          second.saju,
        );

        rawPairs.push({
          priority,
          pairType,
          pairLabel: `${first.displayLabel} × ${second.displayLabel}`,
          personA: first.displayLabel,
          personB: second.displayLabel,
          score: compat.score,
          grade: compat.grade,
          stemRelation: compat.chartFacts?.stem || null,
          dayBranchTags: compat.chartFacts?.branch?.tags || [],
          dayBranchFacts: compat.chartFacts?.branch?.facts || [],
          complementaryElements: compat.complementaryElements || [],
          aGivesToB: (compat.chartFacts?.complement?.toB || []).map((e) => EL_HAN[e] || e),
          bGivesToA: (compat.chartFacts?.complement?.toA || []).map((e) => EL_HAN[e] || e),
          crossStemCombos: stemCombos.slice(0, 4),
          crossSixHarmonies: (cross.crossSixHarmonies || []).slice(0, 4).map((h) => h.label || `${h.posA}-${h.posB} 육합`),
          crossGroupHarmonies: (cross.crossGroupHarmonies || []).slice(0, 3).map((g) => g.label || g.group),
          skyEarthCombos: (cross.skyEarthCombos || []).slice(0, 3).map((s) => s.detail),
          crossClashes: (cross.crossClashes || []).slice(0, 4).map((c) => `${c.posA}-${c.posB} ${c.label}${c.isDayToDay ? "(일지 정충)" : ""}`),
          crossGrievances: (cross.crossGrievances || []).slice(0, 4).map((g) => `${g.posA}-${g.posB} ${g.label}`),
          functionalRemedies: (cross.functionalRemedies || []).slice(0, 4).map((f) => (typeof f === "string" ? f : f.label || f.type || "")).filter(Boolean),
          relationContext:
            pairType === "parent-child"
              ? `부모(${first.displayLabel}) → 자녀(${second.displayLabel})`
              : pairType === "child-child"
                ? (first.gender && second.gender
                    ? first.gender === second.gender
                      ? (first.gender === "남" ? "형제" : "자매")
                      : "남매"
                    : "자녀 사이")
                : pairType === "parent-parent"
                  ? "부부(부모 축)"
                  : "가족",
        });
      } catch {
        rawPairs.push({
          priority,
          pairType,
          pairLabel: `${first.displayLabel} × ${second.displayLabel}`,
          personA: first.displayLabel,
          personB: second.displayLabel,
          score: 72,
          grade: "보통",
          stemRelation: null,
          dayBranchTags: [],
          dayBranchFacts: [],
          complementaryElements: [],
          aGivesToB: [],
          bGivesToA: [],
          crossStemCombos: [],
          crossSixHarmonies: [],
          crossGroupHarmonies: [],
          skyEarthCombos: [],
          crossClashes: [],
          crossGrievances: [],
          functionalRemedies: [],
        });
      }
    }
  }

  rawPairs.sort((x, y) => x.priority - y.priority || y.score - x.score);
  const pairs = rawPairs.slice(0, 10).map(({ priority: _p, ...rest }) => rest);

  // 선택된 가족 전체의 오행 합산 분포 계산
  const familyTotals = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  for (const m of analyzedMembers) {
    for (const [kHan, cnt] of Object.entries(m.core.elementCounts || {})) {
      const k = kHan.slice(0, 1);
      if (k in familyTotals) familyTotals[k] += Number(cnt) || 0;
    }
  }

  const totalGlyphs = Object.values(familyTotals).reduce((a, b) => a + b, 0) || 1;
  const sortedEls = Object.entries(familyTotals).sort((a, b) => b[1] - a[1]);
  const dominantElements = sortedEls
    .filter(([, v]) => v / totalGlyphs >= 0.25)
    .map(([k, v]) => `${EL_HAN[k]} (${v}자, ${Math.round((v / totalGlyphs) * 100)}%)`);
  const lackingElements = sortedEls
    .filter(([, v]) => v === 0 || v / totalGlyphs <= 0.1)
    .map(([k, v]) => `${EL_HAN[k]} (${v}자, ${Math.round((v / totalGlyphs) * 100)}%)`);

  const parents = analyzedMembers.filter((m) => m.isParent);
  const children = analyzedMembers.filter((m) => m.isChild);
  const childGenders = new Set(children.map((c) => c.gender).filter((g) => g === "남" || g === "여"));
  const siblingTerm =
    children.length < 2
      ? ""
      : childGenders.size === 2
        ? "남매"
        : childGenders.has("남")
          ? "형제"
          : childGenders.has("여")
            ? "자매"
            : "자녀들";

  // 가족 퍼즐 특이 구조 자동 감지 (부모에게 없는 오행을 특정 자녀가 채워 주는 구조 등)
  const familyPuzzleSignals = [];
  for (const el of ["목", "화", "토", "금", "수"]) {
    const keyHan = EL_HAN[el];
    if (parents.length > 0 && children.length > 0) {
      const parentsZero = parents.every((p) => (Number(p.core.elementCounts?.[keyHan]) || 0) === 0);
      if (parentsZero) {
        const carriers = children.filter((c) => (Number(c.core.elementCounts?.[keyHan]) || 0) >= 1);
        if (carriers.length > 0) {
          familyPuzzleSignals.push(
            `부모 전원에게 없는 ${keyHan}(${EL_PLAIN[el]}) 기운을 ${carriers.map((c) => `${c.displayLabel}(${c.core.elementCounts[keyHan]}자)`).join(", ")}가 단독으로 채워 주는 핵심 퍼즐 구조입니다.`,
          );
        }
      }
    }
  }

  // 부모 두 분의 기질 대비(같은 오행·일지 충·조후 보완 등) 감지
  if (parents.length >= 2) {
    const pPair = pairs.find((p) => p.pairType === "parent-parent");
    if (pPair) {
      const notes = [];
      if (pPair.stemRelation?.relation === "같은 오행") {
        notes.push("부모 두 분이 같은 중심 오행(비견)이라 양쪽 모두 자기 기준과 고집이 뚜렷함");
      }
      if ((pPair.dayBranchTags || []).includes("충")) {
        notes.push("부모 두 분의 생활 리듬·자존심 자리가 정면으로 부딪히는 구조(일지 충)라, 평소 보완력은 크지만 자녀 교육 이견 시 양보 없는 대립 위험이 큼");
      }
      if ((pPair.complementaryElements || []).length >= 2) {
        notes.push(`부모 간 상호 보완 오행(${pPair.complementaryElements.join("·")})이 풍부해 합심하면 가정 기반이 매우 단단함`);
      }
      if (notes.length > 0) {
        familyPuzzleSignals.push(`부부 축 역학(${pPair.pairLabel}): ${notes.join(" / ")}`);
      }
    }
  }

  // 2026~2028년 연도별 가족 세운 요약
  const familyTransits = [2026, 2027, 2028].map((yr) => {
    const yrMeta = UPCOMING_SAEUN.find((u) => u.year === yr);
    const rising = [];
    const caution = [];
    const steady = [];
    for (const m of analyzedMembers) {
      const t = (m.transits || []).find((x) => x.year === yr);
      if (!t) continue;
      const detail = `${m.displayLabel}${t.clashes.length ? `(${t.clashes.join(", ")})` : t.overheatRisk ? "(과열·체력주의)" : ""}`;
      if (t.signal.includes("상승")) rising.push(detail);
      else if (t.signal.includes("주의") || t.signal.includes("부담")) caution.push(detail);
      else steady.push(detail);
    }
    return {
      year: yr,
      ganji: yrMeta?.label || `${yr}년`,
      risingMembers: rising,
      cautionMembers: caution,
      steadyMembers: steady,
    };
  });

  const avgScore =
    pairs.length > 0
      ? Math.round(pairs.reduce((acc, p) => acc + (Number(p.score) || 72), 0) / pairs.length)
      : 75;

  return {
    memberCount: analyzedMembers.length,
    parentCount: parents.length,
    childCount: children.length,
    isMultiChild: children.length >= 2,
    siblingTerm,
    isGroup: analyzedMembers.length >= 3,
    selectionSummary: analyzedMembers.map((m) => m.displayLabel).join(" · "),
    avgPairScore: avgScore,
    familyPuzzleSignals,
    familyTransits,
    members: analyzedMembers.map((m) => ({
      chartId: m.chartId,
      displayLabel: m.displayLabel,
      profileName: m.profileName,
      roleLabel: m.roleLabel,
      isParent: m.isParent,
      isChild: m.isChild,
      gender: m.gender,
      birthDate: m.birthDate,
      ageLabel:
        m.ageInfo?.internationalAge !== null && m.ageInfo?.internationalAge !== undefined
          ? `만 ${m.ageInfo.internationalAge}세`
          : "연령 미상",
      lifeStage: m.lifeStage.label,
      pillarsLabel: m.core.pillarsLabel,
      pillarLines: m.core.pillarLines,
      dayPillar: m.core.dayPillar,
      dayElement: m.core.dayElement,
      dayElementPlain: m.core.dayElementPlain,
      strengthTendency: m.core.strengthTendency,
      climate: m.core.climate,
      elementCounts: m.core.elementCounts,
      missingElements: m.core.missingElements,
      excessElements: m.core.excessElements,
      internalClashes: m.internalClashes,
      psychologySignals: m.psychologySignals,
      childrenMyeongri: m.core.childrenMyeongri,
    })),
    pairs,
    familyElementTotals: Object.fromEntries(
      Object.entries(familyTotals).map(([k, v]) => [EL_HAN[k], v]),
    ),
    dominantElements,
    lackingElements,
  };
}
