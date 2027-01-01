/**
 * 운세인사이트 전 서비스 통합 채팅·상담 DB 저장 모듈
 * - 설화 메시지창과 동일한 테이블(seolhwa_chat_sessions, seolhwa_chat_messages)을 사용해
 *   모든 운세 메뉴(오늘의 운세·사주총평·직업운·재물운·자녀운·토정비결 Q&A·궁합 질문·고민 점괘·오늘 일정 점보기)의
 *   사용자 질문과 AI 상담 답변을 하나의 DB에 일관된 메타데이터로 누적합니다.
 * - 기존 사주풀이 본문/캐시(saju_interpretations 등)는 전혀 변경하지 않으며,
 *   저장 중 예외가 발생해도 원래 API 응답을 방해하지 않도록 안전하게 격리합니다.
 */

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
  자: "수", 축: "토", 인: "목", 묘: "목", 진: "토", 사: "화",
  오: "화", 미: "토", 신: "금", 유: "금", 술: "토", 해: "수",
};

const EL_HAN = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };

function isMissingColumnError(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return code === "42703" || code === "PGRST204" || msg.includes("column");
}

function formatPillar(p) {
  const g = String(p?.gan || p?.stem || "").trim();
  const j = String(p?.ji || p?.branch || "").trim();
  if (!g || !j) return "";
  return `${g}${j}(${GAN_HAN[g] || ""}${JI_HAN[j] || ""})`;
}

export function deriveSajuContext(chartData, profile = null) {
  const saju = unwrapSajuObject(chartData);
  if (!saju || typeof saju !== "object") return {};
  const dayGan = String(saju?.day?.gan || saju?.day?.stem || "").trim();
  const dayJi = String(saju?.day?.ji || saju?.day?.branch || "").trim();
  if (!dayGan || !dayJi) return {};

  const yearPillar = formatPillar(saju?.year);
  const monthPillar = formatPillar(saju?.month);
  const dayPillar = formatPillar(saju?.day);
  const hourPillar = formatPillar(saju?.hour);
  const monthJi = String(saju?.month?.ji || saju?.month?.branch || "").trim();

  const counts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  for (const p of [saju?.year, saju?.month, saju?.day, saju?.hour]) {
    const g = String(p?.gan || p?.stem || "").trim();
    const j = String(p?.ji || p?.branch || "").trim();
    if (GAN_EL[g]) counts[GAN_EL[g]] += 1;
    if (JI_EL[j]) counts[JI_EL[j]] += 1;
  }

  const missingElements = Object.entries(counts)
    .filter(([, v]) => v === 0)
    .map(([k]) => EL_HAN[k]);
  const excessElements = Object.entries(counts)
    .filter(([, v]) => v >= 3)
    .map(([k, v]) => `${EL_HAN[k]} ${v}자`);

  const bp = Array.isArray(profile) ? profile[0] : profile;
  const pillarsLabel = [
    yearPillar ? `년주 ${yearPillar}` : "",
    monthPillar ? `월주 ${monthPillar}` : "",
    dayPillar ? `일주 ${dayPillar}` : "",
    hourPillar ? `시주 ${hourPillar}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    dayGan,
    dayJi,
    dayPillar,
    yearPillar,
    monthPillar,
    monthJi,
    hourPillar,
    pillarsLabel,
    elementCounts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [EL_HAN[k], v])),
    missingElements,
    excessElements,
    todayDate: new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10),
    relation: String(bp?.relationship || (bp?.is_primary ? "self" : "")),
  };
}

function isMissingTableError(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

function unwrapSajuObject(chartData) {
  if (!chartData || typeof chartData !== "object") return null;
  if (chartData.saju && typeof chartData.saju === "object") return chartData.saju;
  if (chartData.chart && typeof chartData.chart === "object") {
    if (chartData.chart.saju && typeof chartData.chart.saju === "object") return chartData.chart.saju;
    return chartData.chart;
  }
  return chartData;
}

function normalizeGender(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["남", "male", "m", "남성", "남자"].includes(s)) return "남";
  if (["여", "female", "f", "여성", "여자"].includes(s)) return "여";
  return "미지정";
}

function computeAgeGroupFromBirthDate(birthDate) {
  const m = String(birthDate || "").trim().match(/^(\d{4})/);
  if (!m) return "미상";
  const nowYear = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear();
  const age = nowYear - Number(m[1]);
  if (!Number.isFinite(age) || age < 0 || age > 130) return "미상";
  if (age < 20) return "10대 이하";
  if (age < 30) return "20대";
  if (age < 40) return "30대";
  if (age < 50) return "40대";
  if (age < 60) return "50대";
  return "60대 이상";
}

export function deriveChartMeta(chartData, profile = null) {
  const saju = unwrapSajuObject(chartData);
  const bp = Array.isArray(profile) ? profile[0] : profile;
  const g = String(saju?.day?.gan || saju?.day?.stem || "").trim();
  const j = String(saju?.day?.ji || saju?.day?.branch || "").trim();
  const dayPillar = g && j ? `${g}${j}(${GAN_HAN[g] || ""}${JI_HAN[j] || ""})` : "";
  const birthDate = String(
    bp?.birth_date || bp?.solar_date || bp?.birthDate || saju?.solarDate || chartData?.birthDate || "",
  ).trim();
  const gender = normalizeGender(bp?.gender || saju?.gender || chartData?.gender);
  const ageGroup = computeAgeGroupFromBirthDate(birthDate);
  return { dayPillar, ageGroup, gender };
}

export function inferTopicCategory(serviceKey, question = "") {
  const q = String(question || "");
  if (/(돈|재물|수입|투자|주식|코인|부동산|매출|사업|빚|지출|계약|금전|로또|적금)/.test(q)) {
    return "재물";
  }
  if (/(이직|퇴사|승진|직장|회사|취업|면접|커리어|직업|창업|업무|상사)/.test(q)) {
    return "직업·진로";
  }
  if (/(아이|자녀|아들|딸|육아|학원|학교|진학|입시|고등|중학|초등|부모)/.test(q)) {
    return "자녀·육아";
  }
  if (/(연애|결혼|이혼|남편|아내|배우자|남자친구|여자친구|썸|재회|사랑|궁합)/.test(q)) {
    return "연애·부부";
  }
  if (/(친구|동료|인간관계|갈등|오해|사람|모임|구설|평판)/.test(q)) {
    return "대인관계";
  }
  if (/(건강|병원|아프|수면|체력|피곤|스트레스|컨디션|다이어트)/.test(q)) {
    return "건강·컨디션";
  }
  if (/(시험|합격|공부|자격증|수능|성적|학업)/.test(q)) {
    return "학업·시험";
  }
  if (/(이사|매매|집|아파트|전세|월세|문서|청약|분양)/.test(q)) {
    return "이사·문서";
  }

  const byService = {
    wealth: "재물",
    career: "직업·진로",
    children: "자녀·육아",
    compatibility: "연애·부부",
    tojeong: "일상·운세",
    oracle: "일상·운세",
    today: "일상·운세",
    today_plan: "일상·운세",
    saju: "일상·운세",
  };
  return byService[serviceKey] || "일상·운세";
}

export function inferEmotionTag(question = "") {
  const q = String(question || "");
  if (/(불안|걱정|무서|두려|큰일|망하|힘들|위험)/.test(q)) return "불안·걱정";
  if (/(답답|지치|지침|막막|우울|외로|포기)/.test(q)) return "답답·지침";
  if (/(싸웠|다툼|갈등|서운|화나|짜증|미워|부딪)/.test(q)) return "갈등·서운";
  if (/(할까요|말까요|괜찮을까요|선택|결정|고민|이직|퇴사|계약|바꿔도)/.test(q)) return "결정고민";
  if (/(기대|설레|좋을까요|대박|행운|기회|열리)/.test(q)) return "기대·설렘";
  return "궁금";
}

/**
 * 설화 메시지창과 동일한 Supabase 테이블(seolhwa_chat_sessions / seolhwa_chat_messages)에
 * 사용자 질문 + AI 상담 답변 1턴을 안전하게 저장합니다.
 */
export async function recordUnifiedChatTurn({
  supabase,
  userId,
  chartId = "",
  serviceKey = "general",
  question = "",
  answer = "",
  headline = "",
  reason = "",
  followups = [],
  topicCategory = "",
  emotionTag = "",
  dayPillar = "",
  ageGroup = "",
  gender = "",
  birthDate = "",
  chartData = null,
  profile = null,
  suggestDosa = false,
}) {
  try {
    if (!supabase || !userId) return { saved: false, reason: "no_auth" };
    const cleanQuestion = String(question || "").trim().slice(0, 1000);
    const cleanAnswer = String(answer || "").trim().slice(0, 4000);
    if (!cleanQuestion || !cleanAnswer) return { saved: false, reason: "empty" };

    const chartKey = String(chartId || "").trim() || "default";
    const resolvedService = String(serviceKey || "general").trim() || "general";
    const resolvedTopic = String(topicCategory || "").trim() || inferTopicCategory(resolvedService, cleanQuestion);
    const resolvedEmotion = String(emotionTag || "").trim() || inferEmotionTag(cleanQuestion);

    const derived = chartData || profile ? deriveChartMeta(chartData, profile) : null;
    const resolvedSajuContext = chartData ? deriveSajuContext(chartData, profile) : {};
    const resolvedDayPillar = String(dayPillar || derived?.dayPillar || "").trim();
    const resolvedAgeGroup =
      String(ageGroup || "").trim() ||
      (birthDate ? computeAgeGroupFromBirthDate(birthDate) : "") ||
      derived?.ageGroup ||
      "미상";
    const resolvedGender =
      gender ? normalizeGender(gender) : derived?.gender || "미지정";

    const cleanHeadline = String(headline || "").trim().slice(0, 180);
    const cleanReason = String(reason || "").trim().slice(0, 1500);
    const cleanFollowups = Array.isArray(followups)
      ? followups.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 3)
      : [];

    // [1] 기존 활성 설화 세션 조회 (동일 user_id + saju_chart_id)
    const { data: activeSession, error: sessErr } = await supabase
      .from("seolhwa_chat_sessions")
      .select("id, rolling_summary, message_count")
      .eq("user_id", userId)
      .eq("saju_chart_id", chartKey)
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (sessErr) {
      if (isMissingTableError(sessErr)) return { saved: false, reason: "table_missing" };
      throw sessErr;
    }

    const nowIso = new Date().toISOString();
    const snippet = `[${resolvedTopic}] ${cleanQuestion.slice(0, 42)}`;
    const prevSummary = String(activeSession?.rolling_summary || "").trim();
    const mergedSummary = prevSummary
      ? `${prevSummary} / ${snippet}`.slice(-220)
      : snippet;

    let sessionId = activeSession?.id || null;
    if (!sessionId) {
      const { data: created, error: createErr } = await supabase
        .from("seolhwa_chat_sessions")
        .insert({
          user_id: userId,
          saju_chart_id: chartKey,
          last_service_key: resolvedService,
          rolling_summary: mergedSummary,
          message_count: 2,
          is_active: true,
          updated_at: nowIso,
        })
        .select("id")
        .single();

      if (createErr) throw createErr;
      sessionId = created?.id || null;
    } else {
      const nextCount = Number(activeSession.message_count || 0) + 2;
      const { error: updErr } = await supabase
        .from("seolhwa_chat_sessions")
        .update({
          last_service_key: resolvedService,
          rolling_summary: mergedSummary,
          message_count: nextCount,
          updated_at: nowIso,
        })
        .eq("id", sessionId)
        .eq("user_id", userId);

      if (updErr) throw updErr;
    }

    if (!sessionId) return { saved: false, reason: "no_session" };

    // [2] 사용자 질문 + AI 상담 답변 2건을 설화 통합 메시지 테이블에 함께 저장
    const baseRows = [
      {
        session_id: sessionId,
        user_id: userId,
        saju_chart_id: chartKey,
        role: "user",
        headline: "",
        content: cleanQuestion,
        reason: "",
        followups: [],
        service_key: resolvedService,
        topic_category: resolvedTopic,
        emotion_tag: resolvedEmotion,
        day_pillar: resolvedDayPillar,
        age_group: resolvedAgeGroup,
        gender: resolvedGender,
        suggest_dosa: Boolean(suggestDosa),
      },
      {
        session_id: sessionId,
        user_id: userId,
        saju_chart_id: chartKey,
        role: "seolhwa",
        headline: cleanHeadline,
        content: cleanAnswer,
        reason: cleanReason,
        followups: cleanFollowups,
        service_key: resolvedService,
        topic_category: resolvedTopic,
        emotion_tag: resolvedEmotion,
        day_pillar: resolvedDayPillar,
        age_group: resolvedAgeGroup,
        gender: resolvedGender,
        suggest_dosa: Boolean(suggestDosa),
      },
    ];

    let { error: insErr } = await supabase
      .from("seolhwa_chat_messages")
      .insert(baseRows.map((row) => ({ ...row, saju_context: resolvedSajuContext })));

    if (insErr && isMissingColumnError(insErr)) {
      const retry = await supabase.from("seolhwa_chat_messages").insert(baseRows);
      insErr = retry.error;
    }

    if (insErr) throw insErr;
    return { saved: true, sessionId };
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.warn(`[통합 채팅 DB 저장 경고:${serviceKey}]`, err?.message || err);
    }
    return { saved: false, reason: "error" };
  }
}
