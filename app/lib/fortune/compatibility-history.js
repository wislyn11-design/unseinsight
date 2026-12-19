import { compatibilitySectionIds, getCompatibilityPresentation } from "./compatibility-reading.js";

// 이전에 저장한 4단 풀이도 계속 읽을 수 있게 둔다. 새 5단 풀이는 소제목이 있어야 한다.
const legacySectionIds = ["temperament", "communication", "daily-life", "synergy"];
const badges = new Set(["두 사람 궁합", "배우자 궁합", "연인 궁합", "자녀 궁합", "부모 궁합", "형제·자매 궁합", "친구 궁합", "동업자 궁합", "기타 궁합"]);
const grades = new Set(["천생연분", "설레는 인연", "신중한 관계"]);

function text(value, limit) {
  return typeof value === "string" && value.trim().length && value.length <= limit ? value.trim() : null;
}

function normalizeBasis(value) {
  const { dayStrengths, dayBranches, complementary, sharedLow } = value ?? {};
  if (!Array.isArray(dayStrengths) || dayStrengths.length !== 2) return null;
  const strengths = dayStrengths.map(entry => ({
    stem: text(entry?.stem, 12), strength: text(entry?.strength, 100),
  }));
  const facts = { dayBranches: text(dayBranches, 140), complementary: text(complementary, 280), sharedLow: text(sharedLow, 140) };
  if (strengths.some(entry => !entry.stem || !entry.strength) || Object.values(facts).some(value => !value)) return null;
  return { dayStrengths: strengths, ...facts };
}

export function normalizeSavedCompatibility(input) {
  const { names, analysis, unknownTime, requestId, personIds } = input ?? {};
  const pair = normalizeCompatibilityPair(personIds);
  if (personIds !== undefined && !pair) return null;
  if (requestId !== undefined && !validCompatibilityPersonId(requestId)) return null;
  if (!Array.isArray(names) || names.length !== 2 || typeof unknownTime !== "boolean") return null;
  const named = names.map(name => text(name, 24));
  if (named.some(name => !name) || !analysis || !Number.isInteger(analysis.score)
    || analysis.score < 55 || analysis.score > 98 || !badges.has(analysis.relationBadge)
    || (!grades.has(analysis.grade) && analysis.grade !== getCompatibilityPresentation(analysis.relationBadge.replace(/ 궁합$/, ""), analysis.score).grade)) return null;
  const basis = normalizeBasis(analysis.basis);
  if (analysis.basis !== undefined && !basis) return null;
  const fields = ["headline", "summary", "goodPoint", "adjustPoint", "togetherAction"];
  const copy = Object.fromEntries(fields.map(field => [field, text(analysis[field], field === "summary" ? 1000 : 140)]));
  const sectionIds = Array.isArray(analysis.sections) && [compatibilitySectionIds, legacySectionIds].find(ids =>
    ids.length === analysis.sections.length && ids.every((id, index) => analysis.sections[index]?.id === id));
  if (Object.values(copy).some(value => !value) || !sectionIds) return null;
  const current = sectionIds === compatibilitySectionIds;
  const sections = analysis.sections.map(section => {
    const subtitle = section.subtitle === undefined ? null : text(section.subtitle, 120);
    if (!text(section.title, 120) || (current ? !subtitle : section.subtitle !== undefined && !subtitle)
      || !Array.isArray(section.sentences) || section.sentences.length < 3 || section.sentences.length > 8) return null;
    const sentences = section.sentences.map(sentence => text(sentence, 1000));
    return sentences.some(sentence => !sentence) ? null
      : { id: section.id, title: section.title.trim(), ...(subtitle && { subtitle }), sentences };
  });
  if (sections.some(section => !section)) return null;

  // 선택 입력 질문 & 답변 (있을 때만 검증 후 포함)
  const hasQuestion = analysis.question !== undefined && analysis.question !== null && String(analysis.question).trim() !== "";
  const question = hasQuestion ? text(analysis.question, 300) : null;
  const questionAnswer = hasQuestion ? text(analysis.questionAnswer, 2000) : null;
  const questionReason = hasQuestion && analysis.questionReason !== undefined && analysis.questionReason !== null && String(analysis.questionReason).trim() !== ""
    ? text(analysis.questionReason, 1200)
    : null;
  if (hasQuestion && (!question || !questionAnswer)) return null;

  return {
    names: named,
    unknownTime,
    ...(requestId && { requestId }),
    ...(pair && { personIds: pair }),
    analysis: {
      score: analysis.score,
      grade: analysis.grade,
      relationBadge: analysis.relationBadge,
      ...copy,
      sections,
      ...(basis && { basis }),
      ...(question && { question, questionAnswer, ...(questionReason && { questionReason }) }),
    },
  };
}

// Gemini 풀이의 각 항목 끝 문단은 명리 근거 설명이다. 저장 형식을 바꾸지 않으려고 문단 앞에 이 표시를 붙인다.
export const compatibilityReasonPrefix = "풀이 근거 · ";
export const compatibilityReadingEndpoint = "/api/fortune/compatibility-reading";

export const compatibilityRelations = ["본인", "배우자", "연인", "자녀", "부모", "형제·자매", "친구", "동업자", "기타"];
export const compatibilityPairRelations = ["배우자", "연인", "자녀", "부모", "형제·자매", "친구", "동업자", "기타"];
export const compatibilityHistoryEndpoint = "/api/fortune/compatibility-history";
export const compatibilityDuplicateMessage = "같은 두 사람과 동일한 관계·질문으로 이미 궁합을 봤습니다. 저장한 궁합에서 확인하거나 다른 질문을 입력해 다시 볼 수 있어요.";
export const compatibilityPeopleEndpoint = `${compatibilityHistoryEndpoint}?kind=people`;

export function validCompatibilityPersonId(id) {
  return typeof id === "string" && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id);
}

export function normalizeCompatibilityPair(ids) {
  if (!Array.isArray(ids) || ids.length !== 2 || !ids.every(validCompatibilityPersonId)) return null;
  const pair = ids.map(id => id.toLowerCase()).sort();
  return pair[0] !== pair[1] ? pair : null;
}

function keepPillar(value) {
  const { gan, ji } = value ?? {};
  if (typeof gan !== "string" || gan.length !== 1 || !"갑을병정무기경신임계甲乙丙丁戊己庚辛壬癸".includes(gan)
    || typeof ji !== "string" || ji.length !== 1 || !"자축인묘진사오미신유술해子丑寅卯辰巳午未申酉戌亥".includes(ji)) return null;
  return { gan, ji };
}

export function normalizeCompatibilityPerson(input) {
  const { id, gender, relation, birth, chart } = input ?? {};
  const name = text(input?.name, 24);
  if (!validCompatibilityPersonId(id) || !name || !["여", "남"].includes(gender)
    || !compatibilityRelations.includes(relation) || !birth || !chart
    || !["양력", "음력"].includes(birth.calType)
    || typeof birth.date !== "string" || !/^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(birth.date)
    || typeof birth.unknownTime !== "boolean"
    || (!birth.unknownTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(birth.time ?? ""))) return null;
  const source = chart.saju ?? chart;
  const pillars = source.pillars ?? source;
  const year = keepPillar(pillars.year);
  const month = keepPillar(pillars.month);
  const day = keepPillar(pillars.day);
  if (!year || !month || !day) return null;
  const hour = birth.unknownTime ? null : keepPillar(pillars.hour);
  const ohaengCount = source.ohaengCount ?? source.elementCounts ?? chart.ohaengCount ?? chart.elementCounts;
  const elements = ["목", "화", "토", "금", "수"];
  const counts = hour && elements.every(key => Number.isInteger(ohaengCount?.[key]) && ohaengCount[key] >= 0)
    && elements.reduce((sum, key) => sum + ohaengCount[key], 0) === 8
    ? Object.fromEntries(elements.map(key => [key, ohaengCount[key]])) : null;
  return { id, name, gender, relation, birth: {
    date: birth.date, calType: birth.calType, isLeap: birth.calType === "음력" && birth.isLeap === true,
    unknownTime: birth.unknownTime, time: birth.unknownTime ? "" : birth.time, yajasi: !birth.unknownTime && birth.yajasi === true,
  }, chart: { unknownTime: birth.unknownTime, saju: { year, month, day, ...(hour && { hour }), ...(counts && { ohaengCount: counts }) } } };
}

/** Keep HTML error responses and sign-in redirects out of the JSON parser. */
export async function readCompatibilityResponse(response, fallback) {
  const json = response.headers.get("content-type")?.includes("application/json");
  if (!json) {
    if (response.redirected || response.status === 401) {
      throw Object.assign(new Error("로그인 상태를 확인한 뒤 다시 시도해 주세요."), { status: 401 });
    }
    throw Object.assign(new Error(response.status === 404
      ? "궁합 저장 API를 찾을 수 없어요. 서버에 궁합 저장 route.js가 적용됐는지 확인해 주세요."
      : `${fallback} 서버에서 예상과 다른 응답을 보냈어요. (HTTP ${response.status})`), { status: response.status });
  }
  let data;
  try { data = await response.json(); } catch { throw new Error(fallback); }
  if (!response.ok) throw Object.assign(new Error(data?.error || fallback), { status: response.status });
  return data;
}
