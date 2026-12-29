/**
 * 운세인사이트 전 서비스 공통 명리 근거('이렇게 풀이했어요') 일간·일주 일치 검증 및 보호 유틸리티
 * - 저장된 만세력 원국의 실제 일간(예: 계수(癸水))을 프롬프트에 명시적으로 고정하고,
 *   AI가 같은 오행의 음양 쌍(예: 임수↔계수)이나 다른 천간으로 본인 일간을 오표기하는 현상을 차단·교정합니다.
 */

export const CHEONGAN = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
export const JIJI = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];

export const STEM_META = {
  갑: { gan: "갑", hanja: "甲", element: "목", elementHanja: "木", yinYang: "양(陽)", fullName: "갑목", fullLabel: "갑목(甲木)", siblingGan: "을", siblingLabel: "을목(乙木)" },
  을: { gan: "을", hanja: "乙", element: "목", elementHanja: "木", yinYang: "음(陰)", fullName: "을목", fullLabel: "을목(乙木)", siblingGan: "갑", siblingLabel: "갑목(甲木)" },
  병: { gan: "병", hanja: "丙", element: "화", elementHanja: "火", yinYang: "양(陽)", fullName: "병화", fullLabel: "병화(丙火)", siblingGan: "정", siblingLabel: "정화(丁火)" },
  정: { gan: "정", hanja: "丁", element: "화", elementHanja: "火", yinYang: "음(陰)", fullName: "정화", fullLabel: "정화(丁火)", siblingGan: "병", siblingLabel: "병화(丙火)" },
  무: { gan: "무", hanja: "戊", element: "토", elementHanja: "土", yinYang: "양(陽)", fullName: "무토", fullLabel: "무토(戊土)", siblingGan: "기", siblingLabel: "기토(己土)" },
  기: { gan: "기", hanja: "己", element: "토", elementHanja: "土", yinYang: "음(陰)", fullName: "기토", fullLabel: "기토(己土)", siblingGan: "무", siblingLabel: "무토(戊土)" },
  경: { gan: "경", hanja: "庚", element: "금", elementHanja: "金", yinYang: "양(陽)", fullName: "경금", fullLabel: "경금(庚金)", siblingGan: "신", siblingLabel: "신금(辛金)" },
  신: { gan: "신", hanja: "辛", element: "금", elementHanja: "金", yinYang: "음(陰)", fullName: "신금", fullLabel: "신금(辛金)", siblingGan: "경", siblingLabel: "경금(庚金)" },
  임: { gan: "임", hanja: "壬", element: "수", elementHanja: "水", yinYang: "양(陽)", fullName: "임수", fullLabel: "임수(壬水)", siblingGan: "계", siblingLabel: "계수(癸水)" },
  계: { gan: "계", hanja: "癸", element: "수", elementHanja: "水", yinYang: "음(陰)", fullName: "계수", fullLabel: "계수(癸水)", siblingGan: "임", siblingLabel: "임수(壬水)" },
};

export const BRANCH_META = {
  자: { ji: "자", hanja: "子", element: "수", elementHanja: "水", mainGan: "계" },
  축: { ji: "축", hanja: "丑", element: "토", elementHanja: "土", mainGan: "기" },
  인: { ji: "인", hanja: "寅", element: "목", elementHanja: "木", mainGan: "갑" },
  묘: { ji: "묘", hanja: "卯", element: "목", elementHanja: "木", mainGan: "을" },
  진: { ji: "진", hanja: "辰", element: "토", elementHanja: "土", mainGan: "무" },
  사: { ji: "사", hanja: "巳", element: "화", elementHanja: "火", mainGan: "병" },
  오: { ji: "오", hanja: "午", element: "화", elementHanja: "火", mainGan: "정" },
  미: { ji: "미", hanja: "未", element: "토", elementHanja: "土", mainGan: "기" },
  신: { ji: "신", hanja: "申", element: "금", elementHanja: "金", mainGan: "경" },
  유: { ji: "유", hanja: "酉", element: "금", elementHanja: "金", mainGan: "신" },
  술: { ji: "술", hanja: "戌", element: "토", elementHanja: "土", mainGan: "무" },
  해: { ji: "해", hanja: "亥", element: "수", elementHanja: "水", mainGan: "임" },
};

const HANJA_TO_GAN = {
  甲: "갑", 乙: "을", 丙: "병", 丁: "정", 戊: "무",
  己: "기", 庚: "경", 辛: "신", 壬: "임", 癸: "계",
};

const HANJA_TO_JI = {
  子: "자", 丑: "축", 寅: "인", 卯: "묘", 辰: "진", 巳: "사",
  午: "오", 未: "미", 申: "신", 酉: "유", 戌: "술", 亥: "해",
};

const FULLNAME_TO_GAN = Object.fromEntries(
  Object.values(STEM_META).map((m) => [m.fullName, m.gan]),
);

const SIPSEONG_TABLE = ["비견", "겁재", "식신", "상관", "편재", "정재", "편관", "정관", "편인", "정인"];
const ELEMENT_HANJA = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };

export function normalizeGan(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (STEM_META[s]) return s;
  if (HANJA_TO_GAN[s]) return HANJA_TO_GAN[s];
  if (FULLNAME_TO_GAN[s]) return FULLNAME_TO_GAN[s];
  const first = s[0];
  if (STEM_META[first]) return first;
  if (HANJA_TO_GAN[first]) return HANJA_TO_GAN[first];
  return "";
}

export function normalizeJi(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (BRANCH_META[s]) return s;
  if (HANJA_TO_JI[s]) return HANJA_TO_JI[s];
  const first = s[0];
  if (BRANCH_META[first]) return first;
  if (HANJA_TO_JI[first]) return HANJA_TO_JI[first];
  return "";
}

export function calcSipseongSimple(dayGan, targetGan) {
  const i = CHEONGAN.indexOf(normalizeGan(dayGan));
  const t = CHEONGAN.indexOf(normalizeGan(targetGan));
  if (i < 0 || t < 0) return "";
  const rel = (Math.floor(t / 2) - Math.floor(i / 2) + 5) % 5;
  const diff = i % 2 !== t % 2 ? 1 : 0;
  return SIPSEONG_TABLE[rel * 2 + diff] || "";
}

function formatPillarWithHanja(pillar) {
  if (!pillar) return "미상";
  const g = normalizeGan(pillar.gan || pillar.stem || pillar.heavenlyStem);
  const j = normalizeJi(pillar.ji || pillar.branch || pillar.earthlyBranch);
  if (!g || !j) return "미상";
  return `${g}${j}(${STEM_META[g].hanja}${BRANCH_META[j].hanja})`;
}

/**
 * 프롬프트 최상단에 삽입하는 [본인 일간 절대 고정] 블록
 */
export function buildDayMasterLockBlock(sajuOrStem, options = {}) {
  const dayGan =
    typeof sajuOrStem === "string"
      ? normalizeGan(sajuOrStem)
      : normalizeGan(sajuOrStem?.day?.gan || sajuOrStem?.day?.stem || sajuOrStem?.stem);
  const dayJi =
    typeof sajuOrStem === "string"
      ? normalizeJi(options.dayJi)
      : normalizeJi(sajuOrStem?.day?.ji || sajuOrStem?.day?.branch || options.dayJi);

  const meta = STEM_META[dayGan];
  if (!meta) return "";

  const dayPillarLabel =
    dayJi && BRANCH_META[dayJi]
      ? `${dayGan}${dayJi}(${meta.hanja}${BRANCH_META[dayJi].hanja})`
      : `${dayGan} 일주`;

  const lines = [
    "[★ 본인 일간·일주 절대 고정 — 오표기 엄격 금지]",
    `- 본인 일간(日干): ${meta.fullLabel} [${meta.yinYang} ${meta.element}(${meta.elementHanja})]`,
    `- 본인 일주(日柱): ${dayPillarLabel}`,
  ];

  if (typeof sajuOrStem === "object" && sajuOrStem?.year && sajuOrStem?.month && sajuOrStem?.day) {
    const yStr = formatPillarWithHanja(sajuOrStem.year);
    const mStr = formatPillarWithHanja(sajuOrStem.month);
    const dStr = formatPillarWithHanja(sajuOrStem.day);
    const hStr =
      sajuOrStem.hour && normalizeGan(sajuOrStem.hour.gan || sajuOrStem.hour.stem) && normalizeJi(sajuOrStem.hour.ji || sajuOrStem.hour.branch)
        ? formatPillarWithHanja(sajuOrStem.hour)
        : "미상";
    lines.push(`- 저장 원국 4기둥: 년주 ${yStr} · 월주 ${mStr} · 일주 ${dStr} · 시주 ${hStr}`);
  }

  if (options.iljinPillar?.gan && options.iljinPillar?.ji) {
    const ig = normalizeGan(options.iljinPillar.gan);
    const ij = normalizeJi(options.iljinPillar.ji);
    if (ig && ij) {
      lines.push(
        `- 오늘 일진(日辰): ${ig}${ij}(${STEM_META[ig].hanja}${BRANCH_META[ij].hanja}) — 오늘 일진과 본인 일주(${dayPillarLabel})를 절대 혼동하지 마세요.`,
      );
    }
  }

  lines.push(
    `- 절대 규칙: '이렇게 풀이했어요'(근거 영역)에 본인 일간을 적을 때는 반드시 '${meta.fullLabel}' 또는 '${meta.gan}(${meta.hanja}) 일간'으로만 표기하세요. 같은 ${meta.element}(${meta.elementHanja}) 오행인 '${meta.siblingLabel}'이나 다른 천간을 본인 일간으로 잘못 쓰면 서버 검증에서 즉시 거부됩니다.`,
  );

  return lines.join("\n");
}

/**
 * 직업운·재물운 등 raw 간지만 넘기던 API를 위한 서버 확정 명리 요약
 * (4기둥 한자 + 천간/지지본기 십성 + 오행 개수 + 2027 정미년 세운 십성)
 */
export function buildServerNatalSummary(saju, targetYear = 2027) {
  if (!saju || typeof saju !== "object") return "";
  const dayGan = normalizeGan(saju.day?.gan || saju.day?.stem);
  const dayJi = normalizeJi(saju.day?.ji || saju.day?.branch);
  if (!dayGan || !dayJi) return "";

  const pairs = [
    ["년주", saju.year],
    ["월주", saju.month],
    ["일주", saju.day],
    ["시주", saju.hour],
  ];

  const counts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  const pillarLines = [];

  for (const [label, p] of pairs) {
    const g = normalizeGan(p?.gan || p?.stem || p?.heavenlyStem);
    const j = normalizeJi(p?.ji || p?.branch || p?.earthlyBranch);
    if (!g || !j) {
      if (label === "시주") pillarLines.push("  * 시주: 미상(출생시간 미입력)");
      continue;
    }
    counts[STEM_META[g].element] += 1;
    counts[BRANCH_META[j].element] += 1;
    const gSip = label === "일주" ? `일간(본인·${STEM_META[g].fullLabel})` : calcSipseongSimple(dayGan, g);
    const jSip = calcSipseongSimple(dayGan, BRANCH_META[j].mainGan);
    pillarLines.push(
      `  * ${label}: ${g}${j}(${STEM_META[g].hanja}${BRANCH_META[j].hanja}) — 천간 ${STEM_META[g].fullName}(${gSip}) / 지지 본기 ${STEM_META[BRANCH_META[j].mainGan].fullName}(${jSip})`,
    );
  }

  const countText = Object.entries(counts)
    .map(([el, n]) => `${ELEMENT_HANJA[el]} ${n}자`)
    .join(", ");
  const missing = Object.entries(counts)
    .filter(([, n]) => n === 0)
    .map(([el]) => ELEMENT_HANJA[el]);
  const excess = Object.entries(counts)
    .filter(([, n]) => n >= 3)
    .map(([el, n]) => `${ELEMENT_HANJA[el]} ${n}자`);

  const lines = [
    "[서버 확정 만세력 정밀 분석 (절대 재계산 금지)]",
    ...pillarLines,
    `- 오행 분포: ${countText}`,
    `- 부족 오행(0자): ${missing.length ? missing.join(", ") : "없음"} / 강한 오행(3자+): ${excess.length ? excess.join(", ") : "없음"}`,
  ];

  if (targetYear === 2027) {
    const yGanSip = calcSipseongSimple(dayGan, "정");
    const yJiSip = calcSipseongSimple(dayGan, BRANCH_META["미"].mainGan);
    lines.push(
      `- 2027년 정미(丁未) 세운 십성(본인 ${STEM_META[dayGan].fullLabel} 기준): 천간 정화(丁火) ${yGanSip} / 지지 미토(未土·본기 기토) ${yJiSip}`,
    );
  }

  return lines.join("\n");
}

function finalConsonantCode(word) {
  if (!word) return 0;
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return 0;
  return code % 28;
}

function fitKoreanParticle(word, particle) {
  if (!particle) return "";
  const code = finalConsonantCode(word);
  const hasBatchim = code !== 0;
  if (particle === "으로" || particle === "로") {
    return hasBatchim && code !== 8 ? "으로" : "로";
  }
  const pairs = [
    ["이에요", "예요"],
    ["이라서", "라서"],
    ["은", "는"],
    ["이", "가"],
    ["을", "를"],
    ["과", "와"],
    ["이라", "라"],
    ["이고", "고"],
    ["이며", "며"],
  ];
  const pair = pairs.find(([a, b]) => particle === a || particle === b);
  return pair ? (hasBatchim ? pair[0] : pair[1]) : particle;
}

const OTHER_CONTEXT_GUARD =
  /(?:상대방|상대|배우자|남편|아내|부모님?|엄마|아빠|아버지|어머니|자녀|아이|동료|파트너|오늘|일진|세운|대운|월운)\s*(?:의|은|는|이|가)?\s*$/;

const STEM_FULL_ALT = "갑목|을목|병화|정화|무토|기토|경금|신금|임수|계수";
const PARTICLE_ALT = "이에요|예요|이라서|라서|에게는|에게|으로|에서|이라|이고|이며|은|는|이|가|을|를|에|의|과|와|도|로";

/**
 * 명리 근거 문자열('이렇게 풀이했어요')에서 본인 일간·일주를 다른 천간/간지로 잘못 표기한 사례 탐지
 */
export function detectWrongDayMasterMentions(text, actualDayGan, actualDayJi = "") {
  const str = String(text || "");
  const trueGan = normalizeGan(actualDayGan);
  const trueJi = normalizeJi(actualDayJi);
  if (!str || !trueGan || !STEM_META[trueGan]) return [];

  const trueMeta = STEM_META[trueGan];
  const hits = [];

  const isOtherContext = (startIdx) => {
    const prefix = str.slice(Math.max(0, startIdx - 18), startIdx);
    return OTHER_CONTEXT_GUARD.test(prefix);
  };

  // 패턴 1: "임수(壬水) 일간 / 임수 일간 / 임수 명식 / 임수 사주"
  const p1 = new RegExp(
    `(${STEM_FULL_ALT})(\\s*\\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\\))?(\\s*(?:일간|명식|사주|본원))`,
    "gu",
  );
  for (const m of str.matchAll(p1)) {
    if (isOtherContext(m.index)) continue;
    const foundGan = FULLNAME_TO_GAN[m[1]];
    if (foundGan && foundGan !== trueGan) {
      hits.push({
        kind: "stem_before_ilgan",
        found: m[0],
        foundGan,
        expected: trueMeta.fullLabel,
      });
    }
  }

  // 패턴 2: "일간 임수(壬水) / 일간인 임수 / 일간이 임수"
  const p2 = new RegExp(
    `(일간(?:인|은|이|의)?\\s*)(${STEM_FULL_ALT})(\\s*\\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\\))?`,
    "gu",
  );
  for (const m of str.matchAll(p2)) {
    if (isOtherContext(m.index)) continue;
    const foundGan = FULLNAME_TO_GAN[m[2]];
    if (foundGan && foundGan !== trueGan) {
      hits.push({
        kind: "ilgan_before_stem",
        found: m[0],
        foundGan,
        expected: trueMeta.fullLabel,
      });
    }
  }

  // 패턴 3: "임(壬) 일간" 또는 "일간 임(壬)"
  const p3a = /(?<![가-힣])([갑을병정무기경신임계])(\s*\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\))(\s*일간)/gu;
  for (const m of str.matchAll(p3a)) {
    if (isOtherContext(m.index)) continue;
    if (m[1] !== trueGan) {
      hits.push({
        kind: "char_before_ilgan",
        found: m[0],
        foundGan: m[1],
        expected: `${trueGan}(${trueMeta.hanja})`,
      });
    }
  }

  const p3b = /(일간(?:인|은|이|의)?\s*)([갑을병정무기경신임계])(\s*\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\))/gu;
  for (const m of str.matchAll(p3b)) {
    if (isOtherContext(m.index)) continue;
    if (m[2] !== trueGan) {
      hits.push({
        kind: "ilgan_before_char",
        found: m[0],
        foundGan: m[2],
        expected: `${trueGan}(${trueMeta.hanja})`,
      });
    }
  }

  // 패턴 4: "본인의 중심 기운인 임수 / 당신은 임수(壬水)"
  const p4 = new RegExp(
    `((?:본인|당신|고객님|이\\s*사주)(?:의|은|는|이)?\\s*(?:타고난\\s*)?(?:일간|중심\\s*기운|본성|본원)?(?:인|은|이)?\\s*)(${STEM_FULL_ALT})`,
    "gu",
  );
  for (const m of str.matchAll(p4)) {
    const foundGan = FULLNAME_TO_GAN[m[2]];
    if (foundGan && foundGan !== trueGan) {
      hits.push({
        kind: "self_identity_stem",
        found: m[0],
        foundGan,
        expected: trueMeta.fullLabel,
      });
    }
  }

  // 패턴 5: "임술(壬戌) 일주 / 일주 임술" (본인 일주와 다른 간지)
  if (trueJi && BRANCH_META[trueJi]) {
    const expectedPillar = `${trueGan}${trueJi}`;
    const expectedPillarLabel = `${trueGan}${trueJi}(${trueMeta.hanja}${BRANCH_META[trueJi].hanja})`;

    const p5a = /(?<![가-힣])([갑을병정무기경신임계][자축인묘진사오미신유술해])(\s*\([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]\))?(\s*일주)/gu;
    for (const m of str.matchAll(p5a)) {
      if (isOtherContext(m.index)) continue;
      if (m[1] !== expectedPillar) {
        hits.push({
          kind: "pillar_before_ilju",
          found: m[0],
          foundGan: m[1][0],
          expected: expectedPillarLabel,
        });
      }
    }

    const p5b = /(일주(?:인|가|는|에)?\s*)([갑을병정무기경신임계][자축인묘진사오미신유술해])(\s*\([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]\))?/gu;
    for (const m of str.matchAll(p5b)) {
      if (isOtherContext(m.index)) continue;
      if (m[2] !== expectedPillar) {
        hits.push({
          kind: "ilju_before_pillar",
          found: m[0],
          foundGan: m[2][0],
          expected: expectedPillarLabel,
        });
      }
    }
  }

  return hits;
}

/**
 * 여러 근거 필드({ field, text } 배열)를 한꺼번에 검사
 */
export function inspectReasonFields(entries, actualDayGan, actualDayJi = "") {
  const mismatches = [];
  for (const entry of entries || []) {
    if (!entry || typeof entry.text !== "string" || !entry.text.trim()) continue;
    const hits = detectWrongDayMasterMentions(entry.text, actualDayGan, actualDayJi);
    for (const hit of hits) {
      mismatches.push({
        field: entry.field,
        found: hit.found,
        expected: hit.expected,
      });
    }
  }
  return mismatches;
}

/**
 * 최종 안전망 자동 교정기: 본인 일간·일주 오표기만 정확히 원래 일간/일주로 치환 (조사 자동 보정)
 */
export function repairWrongDayMasterMentions(text, actualDayGan, actualDayJi = "") {
  let out = String(text || "");
  const trueGan = normalizeGan(actualDayGan);
  const trueJi = normalizeJi(actualDayJi);
  if (!out || !trueGan || !STEM_META[trueGan]) return out;

  const trueMeta = STEM_META[trueGan];
  const isOtherContext = (source, offset) => {
    const prefix = source.slice(Math.max(0, offset - 18), offset);
    return OTHER_CONTEXT_GUARD.test(prefix);
  };

  // 패턴 1: "임수(壬水) 일간" -> "계수(癸水) 일간"
  out = out.replace(
    new RegExp(
      `(${STEM_FULL_ALT})(\\s*\\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\\))?(\\s*(?:일간|명식|사주|본원))`,
      "gu",
    ),
    (match, stemFull, hanjaParen, suffix, offset, source) => {
      if (isOtherContext(source, offset)) return match;
      const foundGan = FULLNAME_TO_GAN[stemFull];
      if (!foundGan || foundGan === trueGan) return match;
      const nextHanja = hanjaParen
        ? hanjaParen.replace(/[甲乙丙丁戊己庚辛壬癸][木火土金水]?/, `${trueMeta.hanja}${trueMeta.elementHanja}`)
        : "";
      return `${trueMeta.fullName}${nextHanja}${suffix}`;
    },
  );

  // 패턴 2: "일간 임수(壬水)에게 / 일간 경금은" -> "일간 계수(癸水)에게 / 일간 계수는"
  out = out.replace(
    new RegExp(
      `(일간(?:인|은|이|의)?\\s*)(${STEM_FULL_ALT})(\\s*\\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\\))?(${PARTICLE_ALT})?(?![가-힣])`,
      "gu",
    ),
    (match, lead, stemFull, hanjaParen, particle, offset, source) => {
      if (isOtherContext(source, offset)) return match;
      const foundGan = FULLNAME_TO_GAN[stemFull];
      if (!foundGan || foundGan === trueGan) return match;
      const nextHanja = hanjaParen
        ? hanjaParen.replace(/[甲乙丙丁戊己庚辛壬癸][木火土金水]?/, `${trueMeta.hanja}${trueMeta.elementHanja}`)
        : "";
      const nextParticle = particle ? fitKoreanParticle(trueMeta.fullName, particle) : "";
      return `${lead}${trueMeta.fullName}${nextHanja}${nextParticle}`;
    },
  );

  // 패턴 3: "임(壬) 일간" / "일간 임(壬)"
  out = out.replace(
    /(?<![가-힣])([갑을병정무기경신임계])(\s*\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\))(\s*일간)/gu,
    (match, ch, hanjaParen, suffix, offset, source) => {
      if (isOtherContext(source, offset) || ch === trueGan) return match;
      const nextHanja = hanjaParen.replace(/[甲乙丙丁戊己庚辛壬癸][木火土金水]?/, trueMeta.hanja);
      return `${trueGan}${nextHanja}${suffix}`;
    },
  );
  out = out.replace(
    new RegExp(
      `(일간(?:인|은|이|의)?\\s*)([갑을병정무기경신임계])(\\s*\\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\\))(${PARTICLE_ALT})?(?![가-힣])`,
      "gu",
    ),
    (match, lead, ch, hanjaParen, particle, offset, source) => {
      if (isOtherContext(source, offset) || ch === trueGan) return match;
      const nextHanja = hanjaParen.replace(/[甲乙丙丁戊己庚辛壬癸][木火土金水]?/, trueMeta.hanja);
      const nextParticle = particle ? fitKoreanParticle(trueGan, particle) : "";
      return `${lead}${trueGan}${nextHanja}${nextParticle}`;
    },
  );

  // 패턴 4: "본인의 중심 기운인 임수" -> "본인의 중심 기운인 계수"
  out = out.replace(
    new RegExp(
      `((?:본인|당신|고객님|이\\s*사주)(?:의|은|는|이)?\\s*(?:타고난\\s*)?(?:일간|중심\\s*기운|본성|본원)?(?:인|은|이)?\\s*)(${STEM_FULL_ALT})(\\s*\\([甲乙丙丁戊己庚辛壬癸][木火土金水]?\\))?(${PARTICLE_ALT})?(?![가-힣])`,
      "gu",
    ),
    (match, lead, stemFull, hanjaParen, particle) => {
      const foundGan = FULLNAME_TO_GAN[stemFull];
      if (!foundGan || foundGan === trueGan) return match;
      const nextHanja = hanjaParen
        ? hanjaParen.replace(/[甲乙丙丁戊己庚辛壬癸][木火土金水]?/, `${trueMeta.hanja}${trueMeta.elementHanja}`)
        : "";
      const nextParticle = particle ? fitKoreanParticle(trueMeta.fullName, particle) : "";
      return `${lead}${trueMeta.fullName}${nextHanja}${nextParticle}`;
    },
  );

  // 패턴 5: "임술(壬戌) 일주 / 일주 임술" -> 본인 실제 일주로 교정
  if (trueJi && BRANCH_META[trueJi]) {
    const expectedPillar = `${trueGan}${trueJi}`;
    const expectedHanja = `${trueMeta.hanja}${BRANCH_META[trueJi].hanja}`;

    out = out.replace(
      /(?<![가-힣])([갑을병정무기경신임계][자축인묘진사오미신유술해])(\s*\([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]\))?(\s*일주)/gu,
      (match, pil, hanjaParen, suffix, offset, source) => {
        if (isOtherContext(source, offset) || pil === expectedPillar) return match;
        const nextHanja = hanjaParen
          ? hanjaParen.replace(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/, expectedHanja)
          : "";
        return `${expectedPillar}${nextHanja}${suffix}`;
      },
    );

    out = out.replace(
      new RegExp(
        `(일주(?:인|가|는|에)?\\s*)([갑을병정무기경신임계][자축인묘진사오미신유술해])(\\s*\\([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]\\))?(${PARTICLE_ALT})?(?![가-힣])`,
        "gu",
      ),
      (match, lead, pil, hanjaParen, particle, offset, source) => {
        if (isOtherContext(source, offset) || pil === expectedPillar) return match;
        const nextHanja = hanjaParen
          ? hanjaParen.replace(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/, expectedHanja)
          : "";
        const nextParticle = particle ? fitKoreanParticle(expectedPillar, particle) : "";
        return `${lead}${expectedPillar}${nextHanja}${nextParticle}`;
      },
    );
  }

  return out;
}
