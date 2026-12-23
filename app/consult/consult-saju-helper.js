"use client";

const STEMS = {
  甲: { hanja: "甲", kr: "갑목", stemKr: "갑", element: "목" },
  갑: { hanja: "甲", kr: "갑목", stemKr: "갑", element: "목" },
  乙: { hanja: "乙", kr: "을목", stemKr: "을", element: "목" },
  을: { hanja: "乙", kr: "을목", stemKr: "을", element: "목" },
  丙: { hanja: "丙", kr: "병화", stemKr: "병", element: "화" },
  병: { hanja: "丙", kr: "병화", stemKr: "병", element: "화" },
  丁: { hanja: "丁", kr: "정화", stemKr: "정", element: "화" },
  정: { hanja: "丁", kr: "정화", stemKr: "정", element: "화" },
  戊: { hanja: "戊", kr: "무토", stemKr: "무", element: "토" },
  무: { hanja: "戊", kr: "무토", stemKr: "무", element: "토" },
  己: { hanja: "己", kr: "기토", stemKr: "기", element: "토" },
  기: { hanja: "己", kr: "기토", stemKr: "기", element: "토" },
  庚: { hanja: "庚", kr: "경금", stemKr: "경", element: "금" },
  경: { hanja: "庚", kr: "경금", stemKr: "경", element: "금" },
  辛: { hanja: "辛", kr: "신금", stemKr: "신", element: "금" },
  신: { hanja: "辛", kr: "신금", stemKr: "신", element: "금" },
  壬: { hanja: "壬", kr: "임수", stemKr: "임", element: "수" },
  임: { hanja: "壬", kr: "임수", stemKr: "임", element: "수" },
  癸: { hanja: "癸", kr: "계수", stemKr: "계", element: "수" },
  계: { hanja: "癸", kr: "계수", stemKr: "계", element: "수" },
};

const BRANCHES = {
  子: { hanja: "子", kr: "자수", branchKr: "자", element: "수" },
  자: { hanja: "子", kr: "자수", branchKr: "자", element: "수" },
  丑: { hanja: "丑", kr: "축토", branchKr: "축", element: "토" },
  축: { hanja: "丑", kr: "축토", branchKr: "축", element: "토" },
  寅: { hanja: "寅", kr: "인목", branchKr: "인", element: "목" },
  인: { hanja: "寅", kr: "인목", branchKr: "인", element: "목" },
  卯: { hanja: "卯", kr: "묘목", branchKr: "묘", element: "목" },
  묘: { hanja: "卯", kr: "묘목", branchKr: "묘", element: "목" },
  辰: { hanja: "辰", kr: "진토", branchKr: "진", element: "토" },
  진: { hanja: "辰", kr: "진토", branchKr: "진", element: "토" },
  巳: { hanja: "巳", kr: "사화", branchKr: "사", element: "화" },
  사: { hanja: "巳", kr: "사화", branchKr: "사", element: "화" },
  午: { hanja: "午", kr: "오화", branchKr: "오", element: "화" },
  오: { hanja: "午", kr: "오화", branchKr: "오", element: "화" },
  未: { hanja: "未", kr: "미토", branchKr: "미", element: "토" },
  미: { hanja: "未", kr: "미토", branchKr: "미", element: "토" },
  申: { hanja: "申", kr: "신금", branchKr: "신", element: "금" },
  신: { hanja: "申", kr: "신금", branchKr: "신", element: "금" },
  酉: { hanja: "酉", kr: "유금", branchKr: "유", element: "금" },
  유: { hanja: "酉", kr: "유금", branchKr: "유", element: "금" },
  戌: { hanja: "戌", kr: "술토", branchKr: "술", element: "토" },
  술: { hanja: "戌", kr: "술토", branchKr: "술", element: "토" },
  亥: { hanja: "亥", kr: "해수", branchKr: "해", element: "수" },
  해: { hanja: "亥", kr: "해수", branchKr: "해", element: "수" },
};

export const ELEMENT_STYLE = {
  목: { label: "목(木)", color: "#15803d", bg: "#f0fdf4", border: "#bbf7d0" },
  화: { label: "화(火)", color: "#b91c1c", bg: "#fef2f2", border: "#fecaca" },
  토: { label: "토(土)", color: "#a16207", bg: "#fefce8", border: "#fde68a" },
  금: { label: "금(金)", color: "#334155", bg: "#f8fafc", border: "#cbd5e1" },
  수: { label: "수(水)", color: "#1d4ed8", bg: "#eff6ff", border: "#bfdbfe" },
};

const DAY_MASTER_GUIDE = {
  甲: { title: "갑목(甲木) 일간", trait: "곧게 뻗는 큰 나무 기질. 주도성·개척심·명예욕이 강하며 스스로 판을 짜는 일에 강점이 있습니다." },
  乙: { title: "을목(乙木) 일간", trait: "유연한 화초·덩굴 기질. 적응력과 인맥 활용력이 뛰어나며, 우회 돌파와 꾸준한 축적이 핵심입니다." },
  丙: { title: "병화(丙火) 일간", trait: "태양의 기질. 표현력·열정·대외 활동력이 뛰어나며, 감정 기복과 과열만 조절하면 큰 추진력을 냅니다." },
  丁: { title: "정화(丁火) 일간", trait: "촛불·난로의 기질. 섬세한 통찰과 집중력이 강하며, 전문성·배려·심리 파악에 탁월합니다." },
  戊: { title: "무토(戊土) 일간", trait: "큰 산의 기질. 묵직한 신뢰감과 포용력이 강점이며, 변화 시점의 결단력을 보완하면 좋습니다." },
  己: { title: "기토(己土) 일간", trait: "비옥한 대지 기질. 실속·관리력·다재다능함이 돋보이며, 한 가지 핵심에 집중할 때 성과가 큽니다." },
  庚: { title: "경금(庚金) 일간", trait: "단단한 원석·강철 기질. 결단력·실행력·원칙이 뚜렷하며, 공정함과 실리를 중시합니다." },
  辛: { title: "신금(辛金) 일간", trait: "정교한 보석 기질. 예리한 안목·완벽주의·미적 감각이 강하며, 자존심과 스트레스 관리가 포인트입니다." },
  壬: { title: "임수(壬水) 일간", trait: "큰 바다·강물 기질. 스케일이 크고 지혜·유연성이 뛰어나며, 목표 방향을 뚜렷이 잡을 때 크게 뻗습니다." },
  癸: { title: "계수(癸水) 일간", trait: "단비·시냇물 기질. 직관·기획력·공감 능력이 섬세하며, 조용히 실리를 챙기는 전략가형입니다." },
};

const MISSING_ELEMENT_TIP = {
  목: "목(木) 기운이 약해 새로운 시작·기획력·유연한 확장에 대한 실행 팁을 짚어주면 공감도가 높습니다.",
  화: "화(火) 기운이 약해 대외 표현력·적극성·활력 보충 방향을 안내해 주면 좋습니다.",
  토: "토(土) 기운이 약해 중심 잡기·안정적 기반·재정 관리의 균형을 강조해 주세요.",
  금: "금(金) 기운이 약해 단호한 결단·손절/정리 타이밍·원칙 세우기 조언이 효과적입니다.",
  수: "수(水) 기운이 약해 휴식·감정 이완·지혜로운 완급 조절을 챙겨주면 좋습니다.",
};

const FORTUNE_LABEL_MAP = {
  daily: "오늘의 운세",
  general: "사주총평",
  overall: "사주총평",
  wealth: "재물운",
  love: "연애운",
  compatibility: "궁합",
  yearly: "신년·토정비결",
  tojeong: "2027 토정비결",
  monthly: "월별 운세",
  daeun: "대운 흐름",
};

function parsePillarRaw(raw) {
  if (!raw) return null;
  if (typeof raw === "string") {
    const clean = raw.replace(/\s+/g, "").trim();
    if (clean.length < 2) return null;
    const stem = STEMS[clean[0]];
    const branch = BRANCHES[clean[1]];
    if (!stem && !branch) return null;
    return { stem: stem || null, branch: branch || null };
  }
  if (typeof raw === "object") {
    const stemChar =
      raw.stemHanja ||
      raw.stem?.hanja ||
      raw.heavenlyStem?.hanja ||
      raw.ganHanja ||
      raw.stem ||
      raw.gan ||
      raw.heavenlyStem ||
      raw.cheongan ||
      "";
    const branchChar =
      raw.branchHanja ||
      raw.branch?.hanja ||
      raw.earthlyBranch?.hanja ||
      raw.jiHanja ||
      raw.branch ||
      raw.ji ||
      raw.earthlyBranch ||
      raw.jiji ||
      "";

    const sKey = typeof stemChar === "string" ? stemChar.trim()[0] : "";
    const bKey = typeof branchChar === "string" ? branchChar.trim()[0] : "";
    const stem = STEMS[sKey] || null;
    const branch = BRANCHES[bKey] || null;

    if (stem || branch) return { stem, branch };

    const combo = String(raw.hanja || raw.pillar || raw.text || raw.label || "").trim();
    if (combo.length >= 2) {
      return parsePillarRaw(combo);
    }
  }
  return null;
}

export function buildCustomerSajuModel(rawSaju) {
  if (!rawSaju) return null;

  const cd = rawSaju.chart_data || rawSaju.chartData || rawSaju;
  const pRoot = cd?.pillars || cd?.fourPillars || cd?.saju || cd || {};

  const hour = parsePillarRaw(pRoot.hour || pRoot.hourPillar || pRoot.time || pRoot.siju);
  const day = parsePillarRaw(pRoot.day || pRoot.dayPillar || pRoot.ilju);
  const month = parsePillarRaw(pRoot.month || pRoot.monthPillar || pRoot.wolju);
  const year = parsePillarRaw(pRoot.year || pRoot.yearPillar || pRoot.nyeonju);

  const pillars = [
    { key: "hour", label: "시주", isDay: false, data: hour },
    { key: "day", label: "일주(나)", isDay: true, data: day },
    { key: "month", label: "월주", isDay: false, data: month },
    { key: "year", label: "년주", isDay: false, data: year },
  ];

  const hasAnyPillar = pillars.some((p) => p.data?.stem || p.data?.branch);

  const counts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  for (const p of pillars) {
    if (p.data?.stem?.element) counts[p.data.stem.element] += 1;
    if (p.data?.branch?.element) counts[p.data.branch.element] += 1;
  }

  const totalChars = Object.values(counts).reduce((a, b) => a + b, 0);
  const sortedElements = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const maxVal = sortedElements[0]?.[1] || 0;
  const dominant = sortedElements.filter(([, v]) => v === maxVal && v > 0).map(([k]) => k);
  const missing = Object.entries(counts)
    .filter(([, v]) => v === 0)
    .map(([k]) => k);

  const dayStemHanja = day?.stem?.hanja || "";
  const dayMasterInfo = DAY_MASTER_GUIDE[dayStemHanja] || null;

  const genderText =
    rawSaju.gender === "female" ? "여" : rawSaju.gender === "male" ? "남" : "";
  const calText =
    rawSaju.calendar_type === "lunar"
      ? rawSaju.is_leap_month
        ? "음력(윤달)"
        : "음력"
      : rawSaju.calendar_type === "solar"
        ? "양력"
        : "";
  const dateText = rawSaju.birth_date ? String(rawSaju.birth_date).replaceAll("-", ".") : "";
  const timeText =
    rawSaju.birth_time_unknown
      ? "시간 모름"
      : rawSaju.birth_time
        ? String(rawSaju.birth_time).slice(0, 5)
        : "";

  const metaLine = [
    rawSaju.profile_name || "",
    [genderText, calText, dateText, timeText].filter(Boolean).join(" · "),
  ]
    .filter(Boolean)
    .join(" ");

  const dominantText =
    dominant.length > 0
      ? dominant.map((k) => ELEMENT_STYLE[k].label).join("·") + " 중심"
      : "균형";

  const guidePoints = [];
  if (dayMasterInfo) {
    guidePoints.push(dayMasterInfo.trait);
  }
  if (totalChars > 0) {
    if (missing.length > 0) {
      guidePoints.push(MISSING_ELEMENT_TIP[missing[0]]);
    } else {
      guidePoints.push(
        `오행이 고루 갖춰져 있으며 ${dominantText} 에너지가 강해, 강점을 살리는 현실적 시기 조언이 잘 맞습니다.`,
      );
    }
  }

  return {
    hasAnyPillar,
    profileName: rawSaju.profile_name || "회원",
    metaLine,
    dayMasterLabel: day?.stem
      ? `${day.stem.kr}(${day.stem.hanja}${ELEMENT_STYLE[day.stem.element]?.label.slice(2, 3) || ""})`
      : "",
    dayMasterTitle: dayMasterInfo?.title || "",
    pillars,
    counts,
    dominant,
    missing,
    dominantText,
    guidePoints,
  };
}

export function formatFortuneTypeLabel(type, periodKey) {
  const pk = String(periodKey || "");
  if (pk.startsWith("wealth")) return "재물운";
  if (pk.startsWith("career")) return "직업운";
  if (pk.startsWith("yearly:tojeong")) return "2027 토정비결";
  if (pk.includes("children")) return "자녀운";
  if (pk.includes("compat")) return "궁합";
  return FORTUNE_LABEL_MAP[type] || "사주 풀이";
}

let sharedAudioCtx = null;

export function playConsultChime() {
  if (typeof window === "undefined") return false;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }
    const now = sharedAudioCtx.currentTime;
    const notes = [
      { freq: 880, start: 0, dur: 0.22 },
      { freq: 1174.66, start: 0.16, dur: 0.36 },
    ];
    for (const n of notes) {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

export function formatShortTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Seoul",
    });
  }
  return d.toLocaleDateString("ko-KR", {
    month: "numeric",
    day: "numeric",
    timeZone: "Asia/Seoul",
  });
}

export function formatMsgTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Seoul",
  });
}

export function formatElapsedTimer(startedAtIso, nowMs) {
  if (!startedAtIso) return "00:00";
  const start = new Date(startedAtIso).getTime();
  if (!Number.isFinite(start)) return "00:00";
  const sec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const mm = String(Math.floor(sec / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}
