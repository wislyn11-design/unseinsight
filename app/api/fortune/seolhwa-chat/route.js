import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import {
  buildDayMasterLockBlock,
  repairWrongDayMasterMentions,
} from "@/app/lib/fortune/day-master-guard";
import {
  FORTUNE_AI_LOCATION,
  FORTUNE_AI_MODEL,
  parseGeminiJsonText,
} from "@/app/lib/fortune/gemini-stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || "906229574147";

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
const SIPSEONG = ["비견", "겁재", "식신", "상관", "편재", "정재", "편관", "정관", "편인", "정인"];

const SERVICE_LABELS = {
  today: "오늘의 운세 (하루의 흐름과 일정 점보기)",
  saju: "사주총평 (평생 사주와 인생 지도)",
  tojeong: "2027년 토정비결 (정미년 신년운세)",
  wealth: "재물운 (돈의 그릇과 타이밍)",
  career: "직업운 (커리어와 이직·도전 타이밍)",
  compatibility: "궁합 (두 사람의 조화와 관계 풀이)",
  children: "자녀운 (인연·기질·부모자식 궁합)",
  oracle: "고민 점괘 (두 장의 카드 점괘)",
  manseryeok: "만세력 (사주 원국표 확인)",
  general: "운세인사이트 전반",
};

const VALID_TOPICS = new Set([
  "재물",
  "직업·진로",
  "자녀·육아",
  "연애·부부",
  "대인관계",
  "건강·컨디션",
  "학업·시험",
  "이사·문서",
  "일상·운세",
]);

const VALID_EMOTIONS = new Set([
  "궁금",
  "불안·걱정",
  "기대·설렘",
  "갈등·서운",
  "답답·지침",
  "결정고민",
]);

const VALID_FEEDBACK_SIGNALS = new Set([
  "none",
  "confirmed",
  "partial",
  "mismatch",
  "fact_correction",
  "outcome_report",
]);

function isMissingColumnError(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return code === "42703" || code === "PGRST204" || msg.includes("column");
}

function mergePersonalMemory(prevMemory, nextMemo) {
  const prev = String(prevMemory || "").trim();
  const next = String(nextMemo || "").replace(/\s+/g, " ").trim();
  if (!next) return prev;
  const items = prev ? prev.split(" | ").map((s) => s.trim()).filter(Boolean) : [];
  const norm = (s) => s.replace(/[^0-9A-Za-z가-힣]/g, "");
  const bigrams = (s) => {
    const n = norm(s);
    const set = new Set();
    for (let i = 0; i < n.length - 1; i += 1) set.add(n.slice(i, i + 2));
    return set;
  };
  const nextNorm = norm(next);
  const nextBi = bigrams(next);
  const isNearDup = items.some((item) => {
    const itemNorm = norm(item);
    if (!itemNorm || !nextNorm) return false;
    if (itemNorm.includes(nextNorm) || nextNorm.includes(itemNorm)) return true;
    const itemBi = bigrams(item);
    if (itemBi.size === 0 || nextBi.size === 0) return false;
    let common = 0;
    for (const bg of nextBi) {
      if (itemBi.has(bg)) common += 1;
    }
    return common / Math.min(itemBi.size, nextBi.size) >= 0.6;
  });
  if (isNearDup) return prev;
  const updated = [...items, next];
  while (updated.length > 1 && updated.join(" | ").length > 360) {
    updated.shift();
  }
  return updated.join(" | ").slice(0, 360);
}

function configureGoogleCredentials() {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return;
  const serviceAccountJson = process.env.GCP_SERVICE_ACCOUNT_KEY;
  if (serviceAccountJson) {
    try {
      JSON.parse(serviceAccountJson);
    } catch {
      throw new Error("GCP_SERVICE_ACCOUNT_KEY가 올바른 JSON 형식이 아닙니다.");
    }
    const tmpPath = path.join("/tmp", "service-account-key.json");
    fs.writeFileSync(tmpPath, serviceAccountJson, { encoding: "utf8", mode: 0o600 });
    process.env.GOOGLE_APPLICATION_CREDENTIALS = tmpPath;
    return;
  }
  const localKeyPath = path.join(process.cwd(), "config", "service-account-key.json");
  if (!fs.existsSync(localKeyPath)) {
    throw new Error("Google Cloud 서비스 계정 키 파일을 찾을 수 없습니다.");
  }
  process.env.GOOGLE_APPLICATION_CREDENTIALS = localKeyPath;
}

function getAiClient() {
  configureGoogleCredentials();
  return new GoogleGenAI({
    vertexai: true,
    project: PROJECT_ID,
    location: FORTUNE_AI_LOCATION,
  });
}

function calcSipseong(dayGan, targetGan) {
  const i = CHEONGAN.indexOf(dayGan);
  const t = CHEONGAN.indexOf(targetGan);
  if (i < 0 || t < 0) return "";
  const rel = (Math.floor(t / 2) - Math.floor(i / 2) + 5) % 5;
  const diff = i % 2 !== t % 2 ? 1 : 0;
  return SIPSEONG[rel * 2 + diff] || "";
}

function unwrapChart(chartData) {
  if (!chartData || typeof chartData !== "object") return null;
  if (chartData.chart && typeof chartData.chart === "object") return chartData.chart;
  if (chartData.saju && typeof chartData.saju === "object") return chartData.saju;
  return chartData;
}

function normalizeGender(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["남", "male", "m", "남성", "남자"].includes(s)) return "남";
  if (["여", "female", "f", "여성", "여자"].includes(s)) return "여";
  return "";
}

function computeAgeGroup(approxAge) {
  if (!Number.isFinite(approxAge) || approxAge < 0) return "미상";
  if (approxAge < 20) return "10대 이하";
  if (approxAge < 30) return "20대";
  if (approxAge < 40) return "30대";
  if (approxAge < 50) return "40대";
  if (approxAge < 60) return "50대";
  return "60대 이상";
}

function getTodayKstInfo() {
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const y = nowKst.getUTCFullYear();
  const m = nowKst.getUTCMonth() + 1;
  const d = nowKst.getUTCDate();
  const baseUtc = Date.UTC(2000, 0, 1); // 2000-01-01 = 무오(戊午)
  const curUtc = Date.UTC(y, m - 1, d);
  const deltaDays = Math.round((curUtc - baseUtc) / 86400000);
  const gan = CHEONGAN[((4 + deltaDays) % 10 + 10) % 10];
  const ji = JIJI[((6 + deltaDays) % 12 + 12) % 12];
  return {
    dateStr: `${y}년 ${m}월 ${d}일`,
    iljin: `${gan}${ji}(${GAN_HAN[gan]}${JI_HAN[ji]})`,
    iljinGan: gan,
    iljinJi: ji,
    year: y,
  };
}

function stripHanja(text) {
  return String(text || "")
    .replace(/\([\u4e00-\u9fff]+\)/g, "")
    .replace(/[\u4e00-\u9fff]+/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * 설화 말풍선 문장별 자연스러운 줄바꿈 포매터
 * - 이미 있는 \n 은 존중하고, 한 줄에 2문장 이상 붙어 있으면 문장 종결부호(. ! ?) 뒤에서 자동 줄바꿈
 */
function formatReadableLines(rawText) {
  const cleaned = stripHanja(rawText).replace(/\r\n/g, "\n");
  if (!cleaned) return "";

  const splitSentence = (line) =>
    line
      .replace(/([가-힣"'”’])([.!?])\s+(?=[가-힣A-Za-z0-9"'“‘])/g, "$1$2\n")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

  const lines = [];
  for (const part of cleaned.split("\n")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    lines.push(...splitSentence(trimmed));
  }
  return lines.join("\n");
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

function summarizeSingleChart(row, todayInfo) {
  const bp = Array.isArray(row?.birth_profiles) ? row.birth_profiles[0] : row?.birth_profiles;
  const saju = unwrapChart(row?.chart_data);
  if (!saju?.year?.gan || !saju?.month?.gan || !saju?.day?.gan) return null;

  const dayGan = saju.day.gan;
  const hasHour = Boolean(
    saju.hour?.gan &&
      saju.hour?.ji &&
      CHEONGAN.includes(saju.hour.gan) &&
      JIJI.includes(saju.hour.ji),
  );

  const pairs = [
    ["년주", saju.year],
    ["월주", saju.month],
    ["일주", saju.day],
    ...(hasHour ? [["시주", saju.hour]] : []),
  ];

  const elementCounts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  const pillarTexts = [];

  for (const [label, p] of pairs) {
    if (!p?.gan || !p?.ji) continue;
    if (GAN_EL[p.gan]) elementCounts[GAN_EL[p.gan]] += 1;
    if (JI_EL[p.ji]) elementCounts[JI_EL[p.ji]] += 1;
    const gSip = label === "일주" ? "일간(본인)" : calcSipseong(dayGan, p.gan);
    const jSip = calcSipseong(dayGan, JI_MAIN_GAN[p.ji]);
    pillarTexts.push(
      `${label} ${p.gan}${p.ji}(${GAN_HAN[p.gan] || ""}${JI_HAN[p.ji] || ""}) [${gSip}/${jSip}]`,
    );
  }

  const missing = Object.entries(elementCounts)
    .filter(([, v]) => v === 0)
    .map(([k]) => EL_HAN[k]);
  const excess = Object.entries(elementCounts)
    .filter(([, v]) => v >= 3)
    .map(([k, v]) => `${EL_HAN[k]} ${v}자`);

  const todayGanSip = calcSipseong(dayGan, todayInfo.iljinGan);
  const todayJiSip = calcSipseong(dayGan, JI_MAIN_GAN[todayInfo.iljinJi]);

  const birthDate = String(bp?.birth_date || saju?.solarDate || "").trim();
  const byMatch = birthDate.match(/^(\d{4})/);
  const approxAge = byMatch ? todayInfo.year - Number(byMatch[1]) : null;
  const name = String(bp?.profile_name || "").trim() || "회원님";
  const gender = normalizeGender(bp?.gender || saju?.gender) || "미지정";

  return {
    chartId: row.id,
    name: name === "내 사주" ? "본인" : name,
    gender,
    birthDate,
    approxAge,
    ageGroup: computeAgeGroup(approxAge),
    relation: String(bp?.relationship || (bp?.is_primary ? "self" : "other")),
    dayGan: saju.day.gan,
    dayJi: saju.day.ji,
    pillarsLabel: pillarTexts.join(" · "),
    dayPillar: `${saju.day.gan}${saju.day.ji}(${GAN_HAN[saju.day.gan] || ""}${JI_HAN[saju.day.ji] || ""})`,
    elementCounts: Object.fromEntries(
      Object.entries(elementCounts).map(([k, v]) => [EL_HAN[k], v]),
    ),
    missingElements: missing,
    excessElements: excess,
    todaySipseong: `${todayGanSip} / ${todayJiSip}`,
  };
}

function formatPriceWon(salePrice, regularPrice) {
  const sale = Number(salePrice);
  const reg = Number(regularPrice);
  const hasSale = Number.isFinite(sale) && sale >= 0;
  const hasReg = Number.isFinite(reg) && reg >= 0;

  if (hasSale && sale === 0 && (!hasReg || reg === 0)) return "무료";
  if (hasSale && hasReg && sale > 0 && reg > sale) {
    return `${sale.toLocaleString("ko-KR")}원 (정가 ${reg.toLocaleString("ko-KR")}원)`;
  }
  const effective = hasSale && sale > 0 ? sale : hasReg && reg > 0 ? reg : 0;
  return effective > 0 ? `${effective.toLocaleString("ko-KR")}원` : "가격은 쇼핑몰에서 확인";
}

/**
 * Supabase talisman_products 테이블에서 현재 판매 중(status='active')인 부적 상품을 실시간 조회
 * - 관리자 페이지에서 상품을 새로 올리거나 가격·설명을 수정하면 배포 없이 설화가 즉시 반영합니다.
 */
async function fetchLiveTalismanCatalog(supabase) {
  try {
    const { data, error } = await supabase
      .from("talisman_products")
      .select(
        "id, code, name, modal_headline, subtitle, description, badge_text, regular_price, sale_price, duration_days, is_living_talisman, sort_order",
      )
      .eq("status", "active")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(25);

    if (error || !Array.isArray(data)) return [];

    return data
      .filter((item) => item && item.id && String(item.name || "").trim())
      .map((item) => {
        const name = String(item.name).trim();
        const badge = String(item.badge_text || "").trim();
        const subtitle = String(item.subtitle || item.modal_headline || "").trim();
        const desc = String(item.description || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 90);
        const priceText = formatPriceWon(item.sale_price, item.regular_price);
        const durationDays = Number(item.duration_days);
        const durationText =
          Number.isFinite(durationDays) && durationDays > 0 ? `${durationDays}일` : "";
        return {
          id: String(item.id),
          code: String(item.code || ""),
          name,
          badge,
          priceText,
          durationText,
          isLiving: Boolean(item.is_living_talisman),
          summary: [subtitle, desc].filter(Boolean).join(" · ").slice(0, 120),
          url: `/store/${encodeURIComponent(String(item.id))}`,
        };
      });
  } catch (err) {
    console.warn("설화 부적 쇼핑몰 실시간 조회 경고:", err?.message || err);
    return [];
  }
}

/**
 * GET /api/fortune/seolhwa-chat?chartId=...
 * 로그인 사용자의 활성 설화 대화 기록을 Supabase DB에서 불러옴 (PC·모바일 실시간 동기화)
 */
export async function GET(request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ success: true, dbReady: false, messages: [] });
    }

    const { searchParams } = new URL(request.url);
    const chartKey = String(searchParams.get("chartId") || "default").trim() || "default";

    const { data: session, error: sessErr } = await supabase
      .from("seolhwa_chat_sessions")
      .select("id, last_service_key, rolling_summary, message_count, updated_at")
      .eq("user_id", user.id)
      .eq("saju_chart_id", chartKey)
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (sessErr) {
      if (isMissingTableError(sessErr)) {
        return NextResponse.json({ success: true, dbReady: false, messages: [] });
      }
      throw sessErr;
    }

    if (!session?.id) {
      return NextResponse.json({
        success: true,
        dbReady: true,
        sessionId: null,
        messages: [],
      });
    }

    const { data: rows, error: msgErr } = await supabase
      .from("seolhwa_chat_messages")
      .select("id, role, headline, content, reason, followups, service_key, suggest_dosa, created_at")
      .eq("session_id", session.id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(24);

    if (msgErr) {
      if (isMissingTableError(msgErr)) {
        return NextResponse.json({ success: true, dbReady: false, messages: [] });
      }
      throw msgErr;
    }

    const messages = (rows || []).reverse().map((r) => ({
      id: r.id,
      role: r.role === "user" ? "user" : "seolhwa",
      headline: String(r.headline || ""),
      text: String(r.content || ""),
      reason: String(r.reason || ""),
      followups: Array.isArray(r.followups) ? r.followups : [],
      serviceKey: String(r.service_key || "general"),
      suggestDosa: Boolean(r.suggest_dosa),
    }));

    return NextResponse.json({
      success: true,
      dbReady: true,
      sessionId: session.id,
      messages,
    });
  } catch (err) {
    console.warn("설화 대화 DB 조회 경고:", err?.message || err);
    return NextResponse.json({ success: true, dbReady: false, messages: [] });
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const action = String(body?.action || "chat").trim();
    const chartId = String(body?.chartId || "").trim();
    const chartKey = chartId || "default";

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "로그인 후 설화와 대화하실 수 있어요." },
        { status: 401 },
      );
    }

    // 새 대화 시작: 기존 DB 기록은 빅데이터 통계를 위해 삭제하지 않고 비활성 아카이브 처리
    if (action === "reset") {
      try {
        await supabase
          .from("seolhwa_chat_sessions")
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq("user_id", user.id)
          .eq("saju_chart_id", chartKey)
          .eq("is_active", true);
      } catch (archErr) {
        if (!isMissingTableError(archErr)) {
          console.warn("설화 세션 아카이브 경고:", archErr?.message || archErr);
        }
      }
      return NextResponse.json({ success: true, archived: true });
    }

    const question = String(body?.question || "").trim();
    const serviceKey = String(body?.serviceKey || "general").trim();
    const pinnedContext = String(body?.pinnedContext || "").trim().slice(0, 600);
    const rawHistory = Array.isArray(body?.history) ? body.history.slice(-8) : [];
    const lastHistSeolhwa = [...rawHistory].reverse().find((m) => m?.role === "seolhwa");
    const isClarifyingReply = Boolean(
      body?.isClarifyingReply || lastHistSeolhwa?.isClarifying,
    );

    if (question.length < 1 || question.length > 500) {
      return NextResponse.json(
        { success: false, error: "질문은 1자 이상 500자 이내로 입력해 주세요." },
        { status: 400 },
      );
    }

    const todayInfo = getTodayKstInfo();

    // [실시간 쇼핑몰 연동] 부적 상품 목록을 만세력 조회와 병렬로 가져옴 (추가 대기시간 0ms)
    const liveTalismanCatalogPromise = fetchLiveTalismanCatalog(supabase);

    // 1) 사용자의 등록 만세력 조회 (활성 사주 + 가족 요약)
    let activeSummary = null;
    let familyBriefs = [];
    try {
      const { data: rows } = await supabase
        .from("saju_charts")
        .select(
          "id, chart_data, birth_profiles(id, profile_name, birth_date, birth_time_unknown, gender, is_primary, relationship, profile_kind)",
        )
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(12);

      const list = Array.isArray(rows) ? rows : [];
      const activeRow =
        (chartId ? list.find((r) => r.id === chartId) : null) ||
        list.find((r) => {
          const bp = Array.isArray(r.birth_profiles) ? r.birth_profiles[0] : r.birth_profiles;
          return Boolean(bp?.is_primary || bp?.relationship === "self" || bp?.profile_kind === "self");
        }) ||
        list[0] ||
        null;

      if (activeRow) {
        activeSummary = summarizeSingleChart(activeRow, todayInfo);
        if (serviceKey === "children" || serviceKey === "compatibility") {
          familyBriefs = list
            .filter((r) => r.id !== activeRow.id)
            .slice(0, 6)
            .map((r) => summarizeSingleChart(r, todayInfo))
            .filter(Boolean)
            .map((s) => ({
              name: s.name,
              gender: s.gender,
              birthDate: s.birthDate,
              dayPillar: s.dayPillar,
              elements: s.elementCounts,
            }));
        }
      }
    } catch (dbErr) {
      console.warn("설화 상담창 만세력 조회 경고:", dbErr?.message || dbErr);
    }

    // 2) 기존 DB 세션의 장기 기억 요약 + 맞춤 기억(personal_memory) + 근황 안부 시점 조회
    let activeSession = null;
    let dbReady = true;
    let learningColsReady = true;
    let checkinCandidate = null;
    try {
      let { data: sess, error: sessErr } = await supabase
        .from("seolhwa_chat_sessions")
        .select("id, rolling_summary, personal_memory, last_checkin_at, message_count, updated_at")
        .eq("user_id", user.id)
        .eq("saju_chart_id", chartKey)
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (sessErr && isMissingColumnError(sessErr)) {
        learningColsReady = false;
        const fallback = await supabase
          .from("seolhwa_chat_sessions")
          .select("id, rolling_summary, message_count, updated_at")
          .eq("user_id", user.id)
          .eq("saju_chart_id", chartKey)
          .eq("is_active", true)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        sess = fallback.data;
        sessErr = fallback.error;
      }

      if (sessErr) {
        if (isMissingTableError(sessErr)) dbReady = false;
      } else {
        activeSession = sess || null;
      }

      // [근황 안부] 마지막 대화/안부로부터 3일(72시간) 이상 지나 재방문한 경우, 과거 핵심 고민 1건을 부드럽게 참조
      if (activeSession?.id && rawHistory.length <= 2) {
        const refTime = activeSession.last_checkin_at || activeSession.updated_at;
        const elapsedMs = refTime ? Date.now() - Date.parse(refTime) : 0;
        if (Number.isFinite(elapsedMs) && elapsedMs >= 72 * 60 * 60 * 1000) {
          const { data: pastMsg } = await supabase
            .from("seolhwa_chat_messages")
            .select("topic_category, content, created_at")
            .eq("user_id", user.id)
            .eq("saju_chart_id", chartKey)
            .eq("role", "user")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (pastMsg?.content) {
            checkinCandidate = {
              topic: String(pastMsg.topic_category || "일상·운세"),
              snippet: String(pastMsg.content).replace(/\s+/g, " ").trim().slice(0, 60),
            };
          }
        }
      }
    } catch {
      dbReady = false;
    }

    const liveTalismanCatalog = await liveTalismanCatalogPromise;
    const liveCatalogPromptText = liveTalismanCatalog.length > 0
      ? liveTalismanCatalog
          .map((p, idx) => {
            const tags = [
              p.badge ? `[${p.badge}]` : "",
              p.isLiving ? "[살아있는 부적]" : "",
              p.durationText ? `보관 ${p.durationText}` : "",
            ]
              .filter(Boolean)
              .join(" ");
            return `${idx + 1}. id="${p.id}" | 상품명: ${p.name} | 가격: ${p.priceText}${tags ? ` | ${tags}` : ""}${p.summary ? ` | 설명: ${p.summary}` : ""}`;
          })
          .join("\n")
      : "(현재 판매 중인 상품이 아직 등록되지 않았거나 일시적으로 불러오지 못했습니다. 쇼핑몰 메뉴(/store)에서 직접 확인하시라고 안내하세요.)";

    const pageDesc = SERVICE_LABELS[serviceKey] || SERVICE_LABELS.general;
    const historyLines = rawHistory
      .filter((m) => m && (m.role === "user" || m.role === "seolhwa") && String(m.text || "").trim())
      .map((m) => `${m.role === "user" ? "고객" : "설화"}: ${String(m.text).replace(/\n+/g, " ").slice(0, 260)}`)
      .join("\n");

    const clarifyDirective = isClarifyingReply
      ? `[★ 최우선 지시 — 이미 확인 완료됨]
방금 전 설화가 고객에게 상황을 되물었고, 고객이 그에 대한 답("${question}")을 방금 선택·입력했습니다.
- 이번 턴에서는 **절대 다시 되묻지 마세요!** 반드시 needsClarification: false, clarifyChoices: [] 로 반환하세요.
- 직전 대화에서 고객이 처음 물었던 원래 질문과 방금 확인된 상황("${question}")을 정확히 연결해, 오늘 일진·고객 사주에 딱 맞는 구체적이고 명쾌한 풀이를 해 주세요.`
      : `[★ 스마트 되묻기 판단 규칙 — 생뚱맞은 추측 방지]
고객의 질문이 **전제(상황)에 따라 길흉이나 조언이 정반대로 달라지는 경우**에는 멋대로 추측해서 답하지 말고, 딱 1번만 짧게 되물어 확인하세요.
- **되물어야 하는 경우 (needsClarification: true)**:
  * "오늘 홈페이지 개발해도 될까요?", "오늘 작업/공부 해도 될까요?" → 원래 하던 일의 연장인지, 새로 시작하는 일인지, 기획·정리인지 알 수 없을 때
  * "이직/퇴사/창업 해도 될까요?" → 이미 제안받은 곳이 있는지, 막연한 고민인지 알 수 없을 때
  * "계약/투자/돈 써도 될까요?" → 오래 검토해 둔 건지, 갑자기 들어온 제안인지 알 수 없을 때
  * "그 사람 만나도 될까요?", "연락해도 될까요?" → 상대와의 관계나 현재 분위기를 알 수 없을 때
  * "아이 진로/학원 바꿔도 될까요?" → 자녀 중 누구 이야기인지, 아이가 원하는지 부모 생각인지 알 수 없을 때
- **되묻지 않고 바로 답변하는 경우 (needsClarification: false)**:
  * "오늘 내 운세 핵심은?", "오늘 피할 말이나 선택은?", "내 강점은?", "올해 재물운 언제 열려요?"처럼 맥락이 분명한 질문
  * 이미 질문 안에 상황이 구체적으로 적혀 있는 경우 (예: "원래 하던 개발 오늘 마무리해도 될까요?")
  * 운세인사이트 서비스 안내 질문 (예: "부적 쇼핑몰 있어요?", "전문가 상담은 어떻게 해요?", "어떤 메뉴가 있어요?")
  * 고객이 단순히 감정을 털어놓거나 위로를 구하는 경우
- **needsClarification: true 일 때 작성 형식**:
  * headline: 짧고 따뜻한 확인 인사 1줄 (예: "한 가지만 먼저 여쭤볼게요." / "정확히 봐드리려고 하나만 확인할게요.", 12~26자)
  * answer: 풀이가 갈리는 핵심 전제 1가지만 묻는 친근한 질문 1~2문장 (문장마다 \n 줄바꿈, 28~75자). 아직 결론을 내리지 마세요.
  * clarifyChoices: 고객이 클릭 한 번으로 바로 답할 수 있는 구체적 상황 선택지 **2~3개** (각 7~20자, 자연스러운 1인칭 구어체. 예: ["원래 하던 개발 이어서 해요", "오늘 새로 시작해요", "기획·정리만 하려 해요"])
  * reason: "" (빈 문자열), followups: [] (빈 배열), suggestDosa: false, suggestStore: false, recommendedProductIds: []`;

    const prompt = `당신은 '운세인사이트'의 전담 명리 가이드이자 따뜻한 AI 상담사 **설화(雪花)**입니다.
고객은 지금 운세 서비스 화면을 읽다가 설화 상담창으로 직접 말을 걸었습니다.

[운세인사이트 플랫폼 공식 서비스 안내 — 설화가 반드시 알고 안내할 정보]
당신은 사주 풀이뿐 아니라 '운세인사이트' 서비스 전반을 안내하는 전담 가이드입니다. 고객이 아래 기능을 묻거나 상황에 맞을 때 정확히 안내하세요.
1. **운세 메뉴**: 오늘의 운세, 사주총평, 2027년 토정비결, 재물운, 직업운, 궁합, 자녀운·가족궁합, 고민 점괘, 만세력(사주 등록·조회).
2. **부적 쇼핑몰 (/store)**: 운세인사이트에서 운영하는 공식 부적 쇼핑몰이 있습니다. 아래는 지금 이 순간 Supabase DB에 실제로 등록되어 판매 중인 최신 부적 상품 목록입니다.
[실시간 판매 중인 부적 상품 목록 — 총 ${liveTalismanCatalog.length}종]
${liveCatalogPromptText}
   ※ 부적 안내 절대 규칙:
   - 고객이 부적·쇼핑몰·상품 종류·가격·추천 부적·기운 보완 아이템을 물어볼 때, 반드시 위 목록에 실제로 있는 **정확한 상품명과 가격**만 안내하세요. 목록에 없는 부적 이름이나 가격을 절대 지어내지 마세요.
   - 일반 사주 질문에 억지로 부적을 영업하지 말고, 고객이 부적·쇼핑몰을 묻거나 기운 보완 방법을 찾을 때만 과장·공포 조장 없이 마음을 다잡는 용도로 따뜻하게 추천하세요.
3. **전문가 1:1 심층 상담 (/consult)**: AI 설화의 안내를 넘어 큰 계약·투자·이직·결혼·이혼·가족 갈등·택일 등 깊이 있는 판단이 필요할 때, 운세인사이트의 명리 전문가와 1:1로 심층 상담을 받을 수 있는 메뉴입니다.
4. **소원함 · 마이페이지**: 마음을 담아 기원하는 소원함과, 등록한 사주·부적·상담 내역을 모아 보는 마이페이지가 있습니다.
※ 호칭 절대 규칙: 상담 전문가를 부를 때 **'도사님'이라는 표현은 절대 사용하지 말고**, 반드시 **'전문가'** 또는 **'명리 전문가'**라고 불러 주세요.

[현재 시점 · 화면 맥락]
- 오늘 날짜: ${todayInfo.dateStr} (오늘 일진: ${todayInfo.iljin})
- 현재 고객이 보고 있는 메뉴: ${pageDesc}
${pinnedContext ? `- 고객이 짚어 준 문맥: "${pinnedContext}"` : ""}
${activeSession?.rolling_summary ? `- 이전 상담 기억 요약: ${activeSession.rolling_summary}` : ""}
${activeSession?.personal_memory ? `- [설화가 기억해 둔 고객님의 실제 성향·근황]: ${activeSession.personal_memory}` : ""}
${checkinCandidate ? `- [재방문 근황 안부 힌트(3일+ 경과)]: 지난번에 고객이 '${checkinCandidate.topic}' 관련으로 "${checkinCandidate.snippet}" 고민을 나눈 적이 있습니다. 이번 질문에 먼저 성실히 답한 뒤, 흐름이 자연스러울 때만 마지막에 1문장으로 "지난번 고민하시던 일은 요즘 좀 어떠신가요?"처럼 따뜻하게 안부를 건네세요.` : ""}

${activeSummary?.dayGan ? `${buildDayMasterLockBlock(activeSummary.dayGan, { dayJi: activeSummary.dayJi, iljinPillar: { gan: todayInfo.iljinGan, ji: todayInfo.iljinJi } })}

` : ""}[고객의 저장 만세력 팩트 (서버 확정)]
${activeSummary ? JSON.stringify(activeSummary, null, 2) : "아직 만세력이 등록되지 않았습니다. 일반적인 안내와 함께 만세력 메뉴에서 사주를 등록하면 더 정확히 봐드릴 수 있다고 따뜻하게 덧붙이세요."}
${familyBriefs.length ? `\n[함께 등록된 가족·지인 사주 요약]\n${JSON.stringify(familyBriefs, null, 2)}` : ""}

${historyLines ? `[방금까지 나눈 대화]\n${historyLines}\n` : ""}
[고객의 질문/답변]
"${question}"

${clarifyDirective}

[공통 답변 작성 규칙 — 매우 중요]
1. 캐릭터와 말투:
   - 따뜻하고 차분하며 핵심을 정확히 짚어 주는 '설화'의 해요체로 대화하세요.
   - 로봇 같은 자기소개 반복 없이 바로 핵심부터 공감하며 답하세요.
2. **가독성 & 문장별 줄바꿈 (최우선)**:
   - **headline**: 핵심 결론(또는 확인 질문 도입) 한 줄 (14~34자, 따옴표 없이). 금빛 강조 첫 줄로 표시됩니다.
   - **answer**: needsClarification이 false일 때는 headline을 이어받는 구체적 이유와 실용 조언 **2~3문장(총 65~140자 이내)**.
   - **반드시 한 문장이 끝날 때마다 줄바꿈(\\n)을 넣어** 읽기 편하게 나누세요!
   - 사전식 서론("~이란 ~을 의미합니다")은 절대 쓰지 마세요.
3. 어휘 분리 (엄격 적용):
   - **headline**, **answer**, **clarifyChoices**, **followups**에는 한자(漢字)와 명리 전문 용어(목(木)·화(火)·토(土)·금(金)·수(水)·오행·일간·원국·명식·십성·천간·지지·정관·편관·식신·상관·비겁·재성·인성·충·원진·조후 등)를 단 한 글자도 쓰지 말고 쉬운 일상어로 풀어 주세요.
   - **reason**('명리 근거 보기' 접이식 영역)에만 실제 계산된 일주·오늘 일진·십성·오행 근거와 한자를 1~2문장으로 간결하게 적으세요. 없는 글자나 합충은 절대 지어내지 마세요.
4. followups: needsClarification이 false일 때만, 고객이 바로 눌러 이어 물을 수 있는 짧은 후속 질문 2개 (각 10~24자).
5. 추천 버튼 플래그:
   - **suggestDosa**: 고객이 1:1 전문가 상담을 직접 문의했거나, 큰 계약·투자·이혼·심각한 가족 갈등·건강 위기·중요 택일 등 전문가의 깊은 1:1 상담이 실제로 도움될 때 true (일반 질문·되묻기 단계는 false).
   - **suggestStore**: 고객이 부적·쇼핑몰·부적 추천·기운 보완 부적을 물어봤거나, 부적 쇼핑몰 안내가 자연스럽게 어울릴 때 true (그 외에는 false).
   - **recommendedProductIds**: suggestStore가 true이고 위 [실시간 판매 중인 부적 상품 목록]에서 고객의 질문·사주에 어울리는 실제 상품이 있을 때, 해당 상품의 정확한 \`id\` 문자열을 최대 2개까지 배열로 반환하세요. 부적 안내가 불필요하거나 되묻기 단계면 반드시 빈 배열 \`[]\`을 반환하세요.
   - **호칭 금지**: headline, answer, reason, followups 어디에도 '도사님' 대신 반드시 '전문가'라고 적으세요.
6. 빅데이터 분류 태그 & 자연 반응 분석 (백그라운드 저장용 — 화면에 절대 평가 요구 금지):
   - **대화 속 자연 확인**: 매 턴마다 묻지 말고, 핵심 성향·흐름을 짚은 경우에만 가끔 말투로 자연스럽게 "요즘도 비슷한 느낌을 받으실 때가 있나요?"처럼 부드럽게 확인하세요. ("제 풀이가 맞나요?" 같은 평가성 질문은 절대 금지!)
   - **topicCategory**: 반드시 다음 중 하나 선택 → "재물" | "직업·진로" | "자녀·육아" | "연애·부부" | "대인관계" | "건강·컨디션" | "학업·시험" | "이사·문서" | "일상·운세"
   - **emotionTag**: 반드시 다음 중 하나 선택 → "궁금" | "불안·걱정" | "기대·설렘" | "갈등·서운" | "답답·지침" | "결정고민"
   - **userFeedbackSignal**: 직전 설화 풀이나 과거 상담에 대한 고객의 이번 메시지 반응을 다음 중 하나로 조용히 분류하세요:
     * "confirmed": 고객이 "맞아요", "딱 제 성격이에요", "소름 돋네요" 등 공감·적중을 표현한 경우
     * "partial": 일부는 맞고 일부는 다르다고 말한 경우
     * "mismatch": "그건 좀 다른데요", "저는 오히려 반대예요" 등 성향·해석 차이를 말한 경우
     * "fact_correction": 고객이 일간·생년월일·가족관계 등 명리 팩트 오류를 직접 정정한 경우
     * "outcome_report": "지난번 말씀하신 대로 잘 풀렸어요/계약했어요/불합격했어요" 등 실제 결과·근황을 알려 준 경우
     * "none": 일반 질문이거나 해당 없는 경우
   - **extractedTraitMemo**: 고객이 이번 메시지에서 새로 밝힌 본인의 실제 성향·상황·결과가 있다면 향후 맞춤 상담에 기억해 둘 1줄 메모(최대 45자, 실명·연락처 등 개인식별정보 제외). 이미 기억된 성향·근황과 같거나 새로 추가할 내용이 없으면 빈 문자열 "".`;

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: FORTUNE_AI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingBudget: 0 },
        temperature: 0.55,
        maxOutputTokens: 1280,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            needsClarification: { type: "BOOLEAN" },
            headline: { type: "STRING" },
            answer: { type: "STRING" },
            clarifyChoices: { type: "ARRAY", items: { type: "STRING" } },
            reason: { type: "STRING" },
            followups: { type: "ARRAY", items: { type: "STRING" } },
            suggestDosa: { type: "BOOLEAN" },
            suggestStore: { type: "BOOLEAN" },
            recommendedProductIds: { type: "ARRAY", items: { type: "STRING" } },
            topicCategory: { type: "STRING" },
            emotionTag: { type: "STRING" },
            userFeedbackSignal: { type: "STRING" },
            extractedTraitMemo: { type: "STRING" },
          },
          required: [
            "needsClarification",
            "headline",
            "answer",
            "clarifyChoices",
            "reason",
            "followups",
            "suggestDosa",
            "suggestStore",
            "recommendedProductIds",
            "topicCategory",
            "emotionTag",
            "userFeedbackSignal",
            "extractedTraitMemo",
          ],
          propertyOrdering: [
            "needsClarification",
            "headline",
            "answer",
            "clarifyChoices",
            "reason",
            "followups",
            "suggestDosa",
            "suggestStore",
            "recommendedProductIds",
            "topicCategory",
            "emotionTag",
            "userFeedbackSignal",
            "extractedTraitMemo",
          ],
        },
      },
    });

    const parsed = parseGeminiJsonText(response.text || "{}");
    const rawClarifyChoices = Array.isArray(parsed?.clarifyChoices)
      ? parsed.clarifyChoices.map((x) => stripHanja(x)).filter(Boolean).slice(0, 3)
      : [];

    // 서버 강제 가드: 이미 확인 답변을 받은 턴이거나 선택지가 2개 미만이면 되묻기 비활성화
    const needsClarification = Boolean(
      !isClarifyingReply &&
        parsed?.needsClarification &&
        rawClarifyChoices.length >= 2,
    );
    const clarifyChoices = needsClarification ? rawClarifyChoices : [];

    const sanitizeExpertTerm = (s) =>
      String(s || "")
        .replace(/도사님과/g, "전문가와")
        .replace(/도사님이/g, "전문가가")
        .replace(/도사님은/g, "전문가는")
        .replace(/도사님을/g, "전문가를")
        .replace(/도사님께/g, "전문가에게")
        .replace(/도사님들/g, "전문가분들")
        .replace(/도사님/g, "전문가");

    const headline = sanitizeExpertTerm(stripHanja(parsed?.headline || ""));
    const rawAnswer =
      String(parsed?.answer || "").trim() ||
      "지금 말씀하신 고민을 사주 흐름과 함께 살펴볼게요.\n조금만 구체적인 상황을 들려주실래요?";
    const answer = sanitizeExpertTerm(formatReadableLines(rawAnswer));
    const rawReason = needsClarification ? "" : sanitizeExpertTerm(String(parsed?.reason || "").trim());
    const reason = rawReason && activeSummary?.dayGan
      ? repairWrongDayMasterMentions(rawReason, activeSummary.dayGan, activeSummary.dayJi)
      : rawReason;
    const followups = needsClarification
      ? []
      : Array.isArray(parsed?.followups)
        ? parsed.followups.map((x) => sanitizeExpertTerm(stripHanja(x))).filter(Boolean).slice(0, 2)
        : [];
    const suggestDosa = needsClarification ? false : Boolean(parsed?.suggestDosa);
    const catalogById = new Map(liveTalismanCatalog.map((p) => [p.id, p]));
    const rawRecIds =
      !needsClarification && Array.isArray(parsed?.recommendedProductIds)
        ? parsed.recommendedProductIds.map((x) => String(x || "").trim()).filter(Boolean)
        : [];
    const seenRec = new Set();
    const recommendedProducts = [];
    for (const pid of rawRecIds) {
      if (seenRec.has(pid)) continue;
      const found = catalogById.get(pid);
      if (found) {
        seenRec.add(pid);
        recommendedProducts.push({
          id: found.id,
          name: found.name,
          priceText: found.priceText,
          badge: found.badge,
          url: found.url,
        });
      }
      if (recommendedProducts.length >= 2) break;
    }
    const suggestStore = needsClarification
      ? false
      : Boolean(parsed?.suggestStore || recommendedProducts.length > 0);
    const topicCategory = VALID_TOPICS.has(parsed?.topicCategory)
      ? parsed.topicCategory
      : "일상·운세";
    const emotionTag = VALID_EMOTIONS.has(parsed?.emotionTag)
      ? parsed.emotionTag
      : "궁금";
    const userFeedbackSignal = VALID_FEEDBACK_SIGNALS.has(parsed?.userFeedbackSignal)
      ? parsed.userFeedbackSignal
      : "none";
    const extractedTraitMemo = String(parsed?.extractedTraitMemo || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);

    // 3) Supabase DB에 사용자 질문 + 설화 답변 + 통계 메타 자동 저장
    let dbSaved = false;
    if (dbReady) {
      try {
        const nowIso = new Date().toISOString();
        let sessionId = activeSession?.id || null;
        let nextCount = Number(activeSession?.message_count || 0) + 2;

        // 최근 관심사를 한 줄로 이어 붙이는 가벼운 롤링 요약 (최대 220자)
        const snippet = `[${topicCategory}] ${question.slice(0, 42)}`;
        const prevSummary = String(activeSession?.rolling_summary || "").trim();
        const mergedSummary = prevSummary
          ? `${prevSummary} / ${snippet}`.slice(-220)
          : snippet;

        // 고객의 실제 성향·근황을 누적하는 맞춤 기억 (유사 중복 제거, 최대 360자)
        const prevMemory = String(activeSession?.personal_memory || "").trim();
        const mergedMemory = mergePersonalMemory(prevMemory, extractedTraitMemo);

        const sessionExtra = learningColsReady
          ? {
              personal_memory: mergedMemory,
              ...(checkinCandidate ? { last_checkin_at: nowIso } : {}),
            }
          : {};

        if (!sessionId) {
          const { data: created, error: createErr } = await supabase
            .from("seolhwa_chat_sessions")
            .insert({
              user_id: user.id,
              saju_chart_id: chartKey,
              last_service_key: serviceKey,
              rolling_summary: mergedSummary,
              message_count: 2,
              is_active: true,
              updated_at: nowIso,
              ...sessionExtra,
            })
            .select("id")
            .single();

          if (createErr) throw createErr;
          sessionId = created?.id || null;
          nextCount = 2;
        } else {
          await supabase
            .from("seolhwa_chat_sessions")
            .update({
              last_service_key: serviceKey,
              rolling_summary: mergedSummary,
              message_count: nextCount,
              updated_at: nowIso,
              ...sessionExtra,
            })
            .eq("id", sessionId)
            .eq("user_id", user.id);
        }

        if (sessionId) {
          const dayPillar = activeSummary?.dayPillar || "";
          const ageGroup = activeSummary?.ageGroup || "미상";
          const gender = activeSummary?.gender || "미지정";
          const pillarsLabel = String(activeSummary?.pillarsLabel || "");
          const yearMatch = pillarsLabel.match(/년주\s+([^\s\[]+)/);
          const monthMatch = pillarsLabel.match(/월주\s+([^\s\[]+)/);
          const hourMatch = pillarsLabel.match(/시주\s+([^\s\[]+)/);
          const monthPillar = monthMatch ? monthMatch[1] : "";
          const sajuContext = activeSummary
            ? {
                dayGan: activeSummary.dayGan || "",
                dayJi: activeSummary.dayJi || "",
                dayPillar,
                yearPillar: yearMatch ? yearMatch[1] : "",
                monthPillar,
                monthJi: monthPillar ? monthPillar.slice(1, 2) : "",
                hourPillar: hourMatch ? hourMatch[1] : "",
                pillarsLabel,
                elementCounts: activeSummary.elementCounts || {},
                missingElements: Array.isArray(activeSummary.missingElements)
                  ? activeSummary.missingElements
                  : [],
                excessElements: Array.isArray(activeSummary.excessElements)
                  ? activeSummary.excessElements
                  : [],
                todaySipseong: activeSummary.todaySipseong || "",
                todayDate: new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10),
                todayIljin:
                  todayInfo?.iljinGan && todayInfo?.iljinJi
                    ? `${todayInfo.iljinGan}${todayInfo.iljinJi}`
                    : "",
                relation: activeSummary.relation || "",
              }
            : {};

          const baseRows = [
            {
              session_id: sessionId,
              user_id: user.id,
              saju_chart_id: chartKey,
              role: "user",
              headline: "",
              content: question,
              reason: "",
              followups: [],
              service_key: serviceKey,
              topic_category: topicCategory,
              emotion_tag: emotionTag,
              day_pillar: dayPillar,
              age_group: ageGroup,
              gender,
              suggest_dosa: suggestDosa,
              ...(learningColsReady
                ? {
                    user_feedback_signal: userFeedbackSignal,
                    extracted_trait_memo: extractedTraitMemo,
                  }
                : {}),
            },
            {
              session_id: sessionId,
              user_id: user.id,
              saju_chart_id: chartKey,
              role: "seolhwa",
              headline,
              content: answer,
              reason,
              followups,
              service_key: serviceKey,
              topic_category: topicCategory,
              emotion_tag: emotionTag,
              day_pillar: dayPillar,
              age_group: ageGroup,
              gender,
              suggest_dosa: suggestDosa,
              ...(learningColsReady
                ? {
                    user_feedback_signal: "none",
                    extracted_trait_memo: "",
                  }
                : {}),
            },
          ];

          let { error: insErr } = await supabase
            .from("seolhwa_chat_messages")
            .insert(baseRows.map((row) => ({ ...row, saju_context: sajuContext })));

          if (insErr && isMissingColumnError(insErr)) {
            const retry = await supabase.from("seolhwa_chat_messages").insert(baseRows);
            insErr = retry.error;
          }

          if (insErr) throw insErr;
          dbSaved = true;
        }
      } catch (saveErr) {
        if (!isMissingTableError(saveErr)) {
          console.warn("설화 대화 DB 저장 경고:", saveErr?.message || saveErr);
        }
      }
    }

    return NextResponse.json({
      success: true,
      reply: {
        needsClarification,
        headline,
        answer,
        clarifyChoices,
        reason,
        followups,
        suggestDosa,
        suggestStore,
        recommendedProducts,
        topicCategory,
        emotionTag,
      },
      meta: {
        hasChart: Boolean(activeSummary),
        chartName: activeSummary?.name || "",
        todayIljin: todayInfo.iljin,
        dbSaved,
      },
    });
  } catch (err) {
    console.error("설화 상담창 API 오류:", err);
    return NextResponse.json(
      {
        success: false,
        error: "잠시 설화의 응답이 늦어지고 있어요.\n한 번 더 말씀해 주세요.",
      },
      { status: 500 },
    );
  }
}
