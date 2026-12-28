import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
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
    relation: String(bp?.relationship || (bp?.is_primary ? "self" : "other")),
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

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const question = String(body?.question || "").trim();
    const chartId = String(body?.chartId || "").trim();
    const serviceKey = String(body?.serviceKey || "general").trim();
    const pinnedContext = String(body?.pinnedContext || "").trim().slice(0, 600);
    const rawHistory = Array.isArray(body?.history) ? body.history.slice(-8) : [];

    if (question.length < 1 || question.length > 500) {
      return NextResponse.json(
        { success: false, error: "질문은 1자 이상 500자 이내로 입력해 주세요." },
        { status: 400 },
      );
    }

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

    const todayInfo = getTodayKstInfo();

    // 사용자의 등록 만세력 조회 (활성 사주 + 가족 요약)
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

    const pageDesc = SERVICE_LABELS[serviceKey] || SERVICE_LABELS.general;
    const historyLines = rawHistory
      .filter((m) => m && (m.role === "user" || m.role === "seolhwa") && String(m.text || "").trim())
      .map((m) => `${m.role === "user" ? "고객" : "설화"}: ${String(m.text).slice(0, 260)}`)
      .join("\n");

    const prompt = `당신은 '운세인사이트'의 전담 명리 가이드이자 따뜻한 AI 상담사 **설화(雪花)**입니다.
고객은 지금 운세 서비스 화면을 읽다가 Floating 상담창으로 당신에게 직접 말을 걸었습니다.

[현재 시점 · 화면 맥락]
- 오늘 날짜: ${todayInfo.dateStr} (오늘 일진: ${todayInfo.iljin})
- 현재 고객이 보고 있는 메뉴: ${pageDesc}
${pinnedContext ? `- 고객이 짚어 준 문맥: "${pinnedContext}"` : ""}

[고객의 저장 만세력 팩트 (서버 확정)]
${activeSummary ? JSON.stringify(activeSummary, null, 2) : "아직 만세력이 등록되지 않았습니다. 일반적인 안내와 함께 /fortune/manseryeok 에서 사주를 등록하면 더 정확히 봐드릴 수 있다고 따뜻하게 덧붙이세요."}
${familyBriefs.length ? `\n[함께 등록된 가족·지인 사주 요약]\n${JSON.stringify(familyBriefs, null, 2)}` : ""}

${historyLines ? `[방금까지 나눈 대화]\n${historyLines}\n` : ""}
[고객의 질문]
"${question}"

[답변 작성 규칙 — 매우 중요]
1. 캐릭터와 말투:
   - 따뜻하고 차분하며 핵심을 정확히 짚어 주는 '설화'의 해요체로 대화하세요.
   - 로봇 같은 인사말 반복("안녕하세요! 저는 AI 설화입니다") 없이, 바로 질문의 핵심에 정면으로 공감하며 답하세요.
2. 길이 & 가독성 (매우 중요 — 답답함 방지):
   - 배경의 설화가 가려지지 않도록 **answer는 반드시 2~3문장(공백 포함 70~135자 이내, 1문단)**으로 짧고 따뜻하며 핵심만 명쾌하게 답하세요.
   - 불필요한 서론("재물운이 열리는 시기는 ~을 의미합니다" 같은 사전식 정의)은 생략하고, 바로 결론과 실용 조언부터 말하세요.
3. 어휘 분리 (엄격 적용):
   - **answer**에는 한자(漢字)와 명리 전문 용어(목(木)·화(火)·토(土)·금(金)·수(水)·오행·일간·원국·명식·십성·천간·지지·정관·편관·식신·상관·비겁·재성·인성·충·원진·조후 등)를 단 한 글자도 쓰지 마세요! 예를 들어 "목(木) 기운이 부족해요" 대신 "새로운 시작을 밀어주는 유연한 에너지가 비어 있어요"처럼 쉬운 일상어로 바꾸세요.
   - **reason**('명리 근거 보기' 접이식 영역)에만 실제 계산된 일주·오늘 일진·십성·오행 근거와 한자를 1~2문장으로 간결하게 적으세요. 없는 글자나 합충은 절대 지어내지 마세요.
4. followups: 고객이 바로 눌러 이어 물을 수 있는 짧은 후속 질문 2개 (각 10~26자).
5. suggestDosa: 큰 계약·투자·이혼·심각한 가족 갈등·건강 위기·중요 택일 등 전문가의 깊은 1:1 상담이 실제로 도움될 때만 true, 일상 질문이나 가벼운 사주 해석은 false로 반환하세요.`;

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: FORTUNE_AI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingBudget: 0 },
        temperature: 0.6,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            answer: { type: "STRING" },
            reason: { type: "STRING" },
            followups: { type: "ARRAY", items: { type: "STRING" } },
            suggestDosa: { type: "BOOLEAN" },
          },
          required: ["answer", "reason", "followups", "suggestDosa"],
          propertyOrdering: ["answer", "reason", "followups", "suggestDosa"],
        },
      },
    });

    const parsed = parseGeminiJsonText(response.text || "{}");
    const rawAnswer = String(parsed?.answer || "").trim() || "지금 말씀하신 내용을 사주 흐름과 함께 다시 살펴볼게요. 조금만 구체적으로 들려주실래요?";
    const answer = rawAnswer
      .replace(/\([\u4e00-\u9fff]+\)/g, "")
      .replace(/[\u4e00-\u9fff]+/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    const reason = String(parsed?.reason || "").trim();
    const followups = Array.isArray(parsed?.followups)
      ? parsed.followups.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 2)
      : [];
    const suggestDosa = Boolean(parsed?.suggestDosa);

    return NextResponse.json({
      success: true,
      reply: {
        answer,
        reason,
        followups,
        suggestDosa,
      },
      meta: {
        hasChart: Boolean(activeSummary),
        chartName: activeSummary?.name || "",
        todayIljin: todayInfo.iljin,
      },
    });
  } catch (err) {
    console.error("설화 상담창 API 오류:", err);
    return NextResponse.json(
      {
        success: false,
        error: "잠시 설화의 응답이 늦어지고 있어요. 한 번 더 말씀해 주세요.",
      },
      { status: 500 },
    );
  }
}
