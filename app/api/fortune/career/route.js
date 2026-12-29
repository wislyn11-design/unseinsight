import { recordUnifiedChatTurn } from "@/app/lib/fortune/unified-chat-db.js";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/app/lib/supabase/server";
import { createNdjsonStreamResponse } from "@/app/lib/fortune/gemini-stream";
import {
  buildDayMasterLockBlock,
  buildServerNatalSummary,
  inspectReasonFields,
  normalizeGan,
  normalizeJi,
  repairWrongDayMasterMentions,
} from "@/app/lib/fortune/day-master-guard";

export const runtime = "nodejs";
export const maxDuration = 90;

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const LOCATION = process.env.GOOGLE_CLOUD_LOCATION || "asia-northeast1";
const TARGET_YEAR = 2027;
const CAREER_PROMPT_VERSION = "career-v2";
const CAREER_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30일 자동 갱신 주기

function isWithinCareerCacheTtl(createdAt) {
  if (!createdAt) return false;
  const ts = new Date(createdAt).getTime();
  return Number.isFinite(ts) && Date.now() - ts < CAREER_CACHE_TTL_MS;
}

function buildCareerPeriodKey(topicTitle, answers, skipped) {
  const normalizedTopic = String(topicTitle || "default").trim().slice(0, 40);
  // 사전 질문을 건너뛰었거나 답변이 없는 기본 풀이는 30일 DB 캐시 적용
  if (skipped || !Array.isArray(answers) || answers.length === 0) {
    return `career-base:${normalizedTopic}`;
  }
  return null;
}

function isValidCachedCareerReport(report) {
  return Boolean(
    report &&
      typeof report === "object" &&
      typeof report.coreSentence === "string" &&
      report.coreSentence.trim().length > 0 &&
      Array.isArray(report.narrative) &&
      report.narrative.length > 0,
  );
}

function createGeminiClient() {
  const key = process.env.GCP_SERVICE_ACCOUNT_KEY;
  const localKeyFile = join(process.cwd(), "config", "service-account-key.json");
  const googleAuthOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS
    ? undefined
    : key
      ? { credentials: JSON.parse(key) }
      : existsSync(localKeyFile)
        ? { keyFile: localKeyFile }
        : undefined;
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GOOGLE_CLOUD_PROJECT || "906229574147",
    location: LOCATION,
    googleAuthOptions,
  });
}

function jsonError(error, status = 400) {
  return Response.json({ success: false, error }, { status });
}

function extractProfile(chart) {
  return Array.isArray(chart?.birth_profiles)
    ? chart.birth_profiles[0]
    : chart?.birth_profiles;
}

function getCustomerName(profile) {
  const name = typeof profile?.profile_name === "string" ? profile.profile_name.trim() : "";
  return ["내 사주", "다른 사람"].includes(name) ? "" : name;
}

function formatPillar(p) {
  if (!p) return "미상";
  const gan = p.gan || p.stem || p.heavenlyStem || "";
  const ji = p.ji || p.branch || p.earthlyBranch || "";
  const ganTenGod = p.ganTenGod || p.stemTenGod || p.tenGodGan || "";
  const jiTenGod = p.jiTenGod || p.branchTenGod || p.tenGodJi || "";
  const core = gan || ji ? `${gan}${ji}` : "미상";
  const extras = [ganTenGod, jiTenGod].filter(Boolean).join("/");
  return extras ? `${core}(${extras})` : core;
}

function summarizeChartForCareer(chart) {
  const raw = chart?.chart_data ?? {};
  const natal = raw.chart ?? raw;
  const profile = extractProfile(chart) ?? {};

  const pillars = {
    year: formatPillar(natal.year),
    month: formatPillar(natal.month),
    day: formatPillar(natal.day),
    hour: formatPillar(natal.hour),
  };

  const compactExtras = {};
  const candidateKeys = [
    "dayMaster",
    "ilgan",
    "oheng",
    "fiveElements",
    "elementCounts",
    "tenGods",
    "sipsin",
    "strength",
    "yongshin",
    "heeshin",
    "daeun",
    "currentDaeun",
    "saeun",
    "shinsal",
    "relations",
  ];
  for (const key of candidateKeys) {
    if (natal[key] !== undefined) compactExtras[key] = natal[key];
    else if (raw[key] !== undefined) compactExtras[key] = raw[key];
  }

  let extraJson = "";
  try {
    extraJson = JSON.stringify(compactExtras);
    if (extraJson.length > 3500) extraJson = `${extraJson.slice(0, 3500)}...`;
  } catch {
    extraJson = "{}";
  }

  const dayGan = normalizeGan(natal.day?.gan || natal.day?.stem);
  const dayJi = normalizeJi(natal.day?.ji || natal.day?.branch);
  return {
    name: getCustomerName(profile),
    gender: profile.gender || raw.gender || "",
    birthDate: profile.birth_date || profile.solar_date || raw.birthDate || "",
    dayGan,
    dayJi,
    dayMasterLock: buildDayMasterLockBlock(natal),
    serverNatalSummary: buildServerNatalSummary(natal, TARGET_YEAR),
    pillars,
    pillarsLabel: `년주 ${pillars.year} · 월주 ${pillars.month} · 일주 ${pillars.day} · 시주 ${pillars.hour}`,
    extraJson,
  };
}

const ANALYZE_SCHEMA = {
  type: "object",
  required: [
    "coreSentence",
    "situationSummary",
    "narrative",
    "dilemmaTitle",
    "optionA",
    "optionB",
    "months",
    "checklist",
    "myeongriReason",
  ],
  properties: {
    coreSentence: { type: "string" },
    situationSummary: { type: "string" },
    narrative: {
      type: "array",
      items: { type: "string" },
    },
    dilemmaTitle: { type: "string" },
    optionA: {
      type: "object",
      required: ["label", "tag", "pros", "caution"],
      properties: {
        label: { type: "string" },
        tag: { type: "string" },
        pros: { type: "array", items: { type: "string" } },
        caution: { type: "string" },
      },
    },
    optionB: {
      type: "object",
      required: ["label", "tag", "pros", "caution"],
      properties: {
        label: { type: "string" },
        tag: { type: "string" },
        pros: { type: "array", items: { type: "string" } },
        caution: { type: "string" },
      },
    },
    months: {
      type: "array",
      items: {
        type: "object",
        required: ["month", "signal", "keyword", "advice"],
        properties: {
          month: { type: "integer" },
          signal: { type: "string", enum: ["opportunity", "steady", "caution"] },
          keyword: { type: "string" },
          advice: { type: "string" },
        },
      },
    },
    checklist: {
      type: "array",
      items: {
        type: "object",
        required: ["title", "detail"],
        properties: {
          title: { type: "string" },
          detail: { type: "string" },
        },
      },
    },
    myeongriReason: {
      type: "object",
      required: ["summary", "evidenceLabels"],
      properties: {
        summary: { type: "string" },
        evidenceLabels: { type: "array", items: { type: "string" } },
      },
    },
  },
};

const FOLLOWUP_SCHEMA = {
  type: "object",
  required: ["answer", "reason", "followUps"],
  properties: {
    answer: { type: "string" },
    reason: { type: "string" },
    followUps: { type: "array", items: { type: "string" } },
  },
};

function parseGeminiJson(response) {
  const raw = (response.text ?? "").trim();
  const wrapped = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw);
  return JSON.parse(wrapped?.[1] ?? raw);
}

function buildAnalyzePrompt(chartSummary, topicTitle, answers, skipped) {
  const answerBlock =
    !skipped && Array.isArray(answers) && answers.length > 0
      ? answers
          .map(
            (item, idx) =>
              `Q${idx + 1}. ${String(item.question || "").slice(0, 120)}\nA${idx + 1}. ${String(item.answer || "").slice(0, 220)}`,
          )
          .join("\n\n")
      : "(고객이 사전 질문을 건너뛰고 만세력 사주 원국 기준의 기본 직업운 풀이를 요청했습니다.)";

  return `당신은 운세인사이트의 사주 기반 커리어·직업운 전문 상담가입니다.
아래 제공된 만세력 사주 원국과 고객의 현재 고민·답변을 결합해, 현실적이면서도 깊이 있는 맞춤형 직업운 풀이를 작성하세요.

[필수 작성 규칙]
1. 제공된 만세력 사주 원국을 절대 임의로 재계산하지 말고, 있는 그대로 해석 근거로 삼으세요.
2. "무조건 합격합니다", "반드시 퇴사하세요", "100% 승진합니다" 같은 단정적 예언은 금지합니다.
   대신 "움직일 때 유리한 조건 vs 지킬 때 유리한 조건", "시기별 기회의 결", "구체적 행동 전략"으로 안내하세요.
3. 본문(coreSentence, situationSummary, narrative, optionA/B, months, checklist)에는
   정관·편관·식상·인성·비겁·역마·충·합 같은 전문 명리 용어를 쓰지 말고,
   직장인·구직자·사업가가 바로 이해하는 일상 언어로 풀어 쓰세요.
4. 모든 명리학적 근거(일간, 십성, 오행 균형, 2027년 정미년 세운과의 관계, 이동수 등)는 오직 myeongriReason 안에만 정리하세요.
5. narrative는 서로 다른 시각의 3개 문단으로 작성하세요:
   - 1문단: 고객의 현재 고민(또는 타고난 일의 기질)에 대한 핵심 진단
   - 2문단: ${TARGET_YEAR}년 흐름에서 기회가 열리는 지점과 일하는 방식의 강점
   - 3문단: 현실적으로 피해야 할 함정과 실속을 챙기는 전략
6. optionA와 optionB는 고객의 고민 주제("${topicTitle}")에 딱 맞는 두 가지 현실 갈림길로 구성하세요. (각 pros는 2~3개)
7. months는 ${TARGET_YEAR}년 1월부터 12월까지 반드시 12개 모두 순서대로 채우고,
   signal은 "opportunity"(기회), "steady"(안정), "caution"(점검) 중 하나로 배분하며,
   keyword는 2~6글자(예: "이직 물꼬", "실력 축적", "조건 점검"), advice는 1~2문장으로 쓰세요.
8. checklist는 고객이 이번 주 안에 바로 실행해 볼 수 있는 구체적인 행동 3개로 작성하세요.

${chartSummary.dayMasterLock ? `${chartSummary.dayMasterLock}

` : ""}${chartSummary.serverNatalSummary ? `${chartSummary.serverNatalSummary}

` : ""}[고객 정보 & 만세력 원국]
- 이름/호칭: ${chartSummary.name || "고객님"}
- 성별: ${chartSummary.gender || "미상"}
- 생년월일: ${chartSummary.birthDate || "미상"}
- 사주 원국: ${chartSummary.pillarsLabel}
- 저장된 추가 만세력 정보: ${chartSummary.extraJson}

[선택한 직업운 고민 주제]
${topicTitle}

[고객과의 사전 질문 대화]
${answerBlock}

위 규칙에 맞춰 지정된 JSON 스키마로만 응답하세요.`;
}

function buildFollowupPrompt(chartSummary, topicTitle, answers, reportSummary, history, question, quotedSection) {
  const answerBlock =
    Array.isArray(answers) && answers.length > 0
      ? answers
          .map((item, idx) => `Q${idx + 1}: ${item.question} → A${idx + 1}: ${item.answer}`)
          .join("\n")
      : "없음";

  const historyBlock =
    Array.isArray(history) && history.length > 0
      ? history
          .slice(-6)
          .map((m) => `${m.role === "user" ? "고객" : "상담가"}: ${String(m.content || "").slice(0, 260)}`)
          .join("\n")
      : "없음";

  return `당신은 운세인사이트의 사주 기반 커리어·직업운 상담가입니다.
고객이 직업운 풀이를 보며 이어서 질문했습니다.

[필수 규칙]
1. 제공된 만세력 사주 원국과 고객의 사전 답변, 이전 맥락을 반영해 구체적이고 현실적으로 답하세요.
2. 단정적 예언("무조건 된다/안 된다")을 피하고, 판단 기준과 실행 조언을 2~3개의 읽기 편한 문단으로 정리하세요.
3. answer 본문에는 전문 명리 용어를 쓰지 말고, 명리 근거(일간·십성·오행·2027년 정미년 흐름 등)는 reason 필드에만 적으세요.
4. followUps에는 고객이 이어서 물어보기 좋은 짧은 후속 질문 2개를 제안하세요.

${chartSummary.dayMasterLock ? `${chartSummary.dayMasterLock}

` : ""}${chartSummary.serverNatalSummary ? `${chartSummary.serverNatalSummary}

` : ""}[사주 원국]
- 호칭: ${chartSummary.name || "고객님"}
- 원국: ${chartSummary.pillarsLabel}
- 추가 데이터: ${chartSummary.extraJson}

[직업운 주제] ${topicTitle || "직업운 상담"}
[사전 답변 요약]
${answerBlock}

[방금 본 풀이 핵심 요약]
${String(reportSummary || "없음").slice(0, 900)}

[고객이 짚은 구역]
${quotedSection || "전체 직업운"}

[최근 대화 기록]
${historyBlock}

[고객의 새 질문]
${question}

지정된 JSON 스키마로만 응답하세요.`;
}

export async function POST(request) {
  const startedAt = performance.now();
  try {
    const body = await request.json().catch(() => null);
    const chartId = typeof body?.chartId === "string" ? body.chartId.trim() : "";
    const mode = body?.mode === "followup" ? "followup" : "analyze";

    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(chartId)) {
      return jsonError("저장된 만세력을 먼저 선택해 주세요.", 400);
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return jsonError("로그인이 필요합니다.", 401);
    }

    const topicTitle =
      typeof body?.topicTitle === "string" && body.topicTitle.trim()
        ? body.topicTitle.trim().slice(0, 60)
        : "평생 직업사주 · 적성 찾기";
    const answers = Array.isArray(body?.answers) ? body.answers.slice(0, 5) : [];
    const skipped = Boolean(body?.skipped);
    const cachePeriodKey =
      mode === "analyze" ? buildCareerPeriodKey(topicTitle, answers, skipped) : null;

    const dbStart = performance.now();
    const chartPromise = supabase
      .from("saju_charts")
      .select("id, chart_data, engine_version, birth_profiles(*)")
      .eq("id", chartId)
      .eq("user_id", user.id)
      .maybeSingle();

    const cachePromise = cachePeriodKey
      ? supabase
          .from("saju_interpretations")
          .select(
            "id, structured_result, generation_status, prompt_version, model_name, engine_version, created_at",
          )
          .eq("user_id", user.id)
          .eq("saju_chart_id", chartId)
          .eq("interpretation_type", "overall")
          .eq("period_key", cachePeriodKey)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null });

    const [chartRes, cacheRes] = await Promise.all([chartPromise, cachePromise]);
    const dbMs = Math.round(performance.now() - dbStart);

    if (chartRes.error) throw chartRes.error;
    const chart = chartRes.data;
    if (!chart) {
      return jsonError("본인의 저장된 만세력을 찾을 수 없습니다.", 404);
    }

    const chartSummary = summarizeChartForCareer(chart);
    const existingCache = cacheRes?.error ? null : cacheRes?.data;

    if (mode === "analyze") {
      // DB 캐시 히트 (30일 이내) 시 Gemini 호출 없이 즉시 반환
      if (
        cachePeriodKey &&
        existingCache &&
        existingCache.generation_status === "completed" &&
        existingCache.prompt_version === CAREER_PROMPT_VERSION &&
        existingCache.model_name === MODEL &&
        isWithinCareerCacheTtl(existingCache.created_at) &&
        (!chart.engine_version ||
          !existingCache.engine_version ||
          existingCache.engine_version === chart.engine_version) &&
        isValidCachedCareerReport(existingCache.structured_result) &&
        inspectReasonFields(
          [
            { field: "myeongriReason.summary", text: existingCache.structured_result?.myeongriReason?.summary || "" },
            ...(Array.isArray(existingCache.structured_result?.myeongriReason?.evidenceLabels)
              ? existingCache.structured_result.myeongriReason.evidenceLabels.map((t, i) => ({
                  field: `myeongriReason.evidenceLabels[${i}]`,
                  text: String(t || ""),
                }))
              : []),
          ],
          chartSummary.dayGan,
          chartSummary.dayJi,
        ).length === 0
      ) {
        const totalMs = Math.round(performance.now() - startedAt);
        return Response.json(
          {
            success: true,
            mode: "analyze",
            cached: true,
            pillarsLabel: chartSummary.pillarsLabel,
            profileName: chartSummary.name,
            report: existingCache.structured_result,
          },
          {
            headers: {
              "Cache-Control": "private, no-store",
              "Server-Timing": `db;dur=${dbMs}, total;dur=${totalMs}`,
            },
          },
        );
      }

      const ai = createGeminiClient();
      const wantsStream = Boolean(body?.stream);
      const prompt = buildAnalyzePrompt(chartSummary, topicTitle, answers, skipped);
      const config = {
        responseMimeType: "application/json",
        responseSchema: ANALYZE_SCHEMA,
        temperature: 0.65,
        maxOutputTokens: 4096,
        httpOptions: { timeout: 60_000, retryOptions: { attempts: 1 } },
        ...(MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      };
      const meta = {
        mode: "analyze",
        pillarsLabel: chartSummary.pillarsLabel,
        profileName: chartSummary.name,
      };
      const transformReport = (report) => {
        if (Array.isArray(report?.months)) {
          report.months.sort((a, b) => Number(a.month) - Number(b.month));
        }
        if (chartSummary.dayGan && report?.myeongriReason) {
          if (typeof report.myeongriReason.summary === "string") {
            report.myeongriReason.summary = repairWrongDayMasterMentions(
              report.myeongriReason.summary,
              chartSummary.dayGan,
              chartSummary.dayJi,
            );
          }
          if (Array.isArray(report.myeongriReason.evidenceLabels)) {
            report.myeongriReason.evidenceLabels = report.myeongriReason.evidenceLabels.map((lbl) =>
              repairWrongDayMasterMentions(String(lbl || ""), chartSummary.dayGan, chartSummary.dayJi),
            );
          }
        }
        return report;
      };
      const persist = async (report) => {
        if (!cachePeriodKey) return;
        const payload = {
          user_id: user.id,
          saju_chart_id: chart.id,
          interpretation_type: "overall",
          period_key: cachePeriodKey,
          title:
            (typeof report?.coreSentence === "string" && report.coreSentence.trim().slice(0, 180)) ||
            topicTitle,
          content: [
            report?.coreSentence,
            ...(Array.isArray(report?.narrative) ? report.narrative : []),
          ]
            .filter(Boolean)
            .join("\n\n"),
          structured_result: report,
          model_name: MODEL,
          prompt_version: CAREER_PROMPT_VERSION,
          engine_version: chart.engine_version || "v1",
          input_snapshot: {
            chartId: chart.id,
            topicTitle,
            pillarsLabel: chartSummary.pillarsLabel,
            source: "career-api",
          },
          generation_status: "completed",
          quality_status: "validated",
          is_training_approved: false,
          user_consent_for_improvement: false,
          created_at: new Date().toISOString(),
        };
        try {
          const saveQuery = existingCache?.id
            ? supabase
                .from("saju_interpretations")
                .update(payload)
                .eq("id", existingCache.id)
                .eq("user_id", user.id)
            : supabase.from("saju_interpretations").insert(payload);
          const { error: saveError } = await saveQuery;
          if (saveError) {
            console.error("직업운 DB 캐시 저장 오류", { message: saveError.message });
          }
        } catch (err) {
          console.error("직업운 DB 캐시 저장 예외", { message: err?.message });
        }
      };

      if (wantsStream) {
        return createNdjsonStreamResponse({
          ai,
          model: MODEL,
          contents: prompt,
          config,
          meta,
          startedAt,
          dbMs,
          transformReport,
          onComplete: persist,
          errorMessage: "직업운 풀이를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        });
      }

      const aiStart = performance.now();
      const response = await ai.models.generateContent({ model: MODEL, contents: prompt, config });
      const aiMs = Math.round(performance.now() - aiStart);
      const report = transformReport(parseGeminiJson(response));
      await persist(report);

      const totalMs = Math.round(performance.now() - startedAt);
      return Response.json(
        { success: true, cached: false, ...meta, report },
        {
          headers: {
            "Cache-Control": "private, no-store",
            "Server-Timing": `db;dur=${dbMs}, ai;dur=${aiMs}, total;dur=${totalMs}`,
          },
        },
      );
    }

    // mode === "followup"
    const question = typeof body?.question === "string" ? body.question.trim().slice(0, 320) : "";
    if (question.length < 2) {
      return jsonError("질문을 2글자 이상 입력해 주세요.", 400);
    }

    const reportSummary = typeof body?.reportSummary === "string" ? body.reportSummary : "";
    const history = Array.isArray(body?.history) ? body.history.slice(-8) : [];
    const quotedSection = typeof body?.quotedSection === "string" ? body.quotedSection.slice(0, 140) : "";

    const ai = createGeminiClient();
    const aiStart = performance.now();
    const prompt = buildFollowupPrompt(
      chartSummary,
      topicTitle,
      answers,
      reportSummary,
      history,
      question,
      quotedSection,
    );

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: FOLLOWUP_SCHEMA,
        temperature: 0.65,
        maxOutputTokens: 2048,
        httpOptions: { timeout: 45_000, retryOptions: { attempts: 1 } },
        ...(MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    });
    const aiMs = Math.round(performance.now() - aiStart);

    const parsed = parseGeminiJson(response);
    await recordUnifiedChatTurn({
      supabase,
      userId: user.id,
      chartId: chart.id,
      serviceKey: "career",
      question,
      headline: topicTitle ? `직업운 상담 · ${topicTitle}` : "직업운 상담",
      answer: parsed.answer || "",
      reason: parsed.reason || "",
      followups: Array.isArray(parsed.followUps) ? parsed.followUps.slice(0, 2) : [],
      chartData: chart.chart_data,
      profile: extractProfile(chart),
    });
    const totalMs = Math.round(performance.now() - startedAt);
    return Response.json(
      {
        success: true,
        mode: "followup",
        answer: parsed.answer || "",
        reason: chartSummary.dayGan
          ? repairWrongDayMasterMentions(parsed.reason || "", chartSummary.dayGan, chartSummary.dayJi)
          : parsed.reason || "",
        followUps: Array.isArray(parsed.followUps) ? parsed.followUps.slice(0, 2) : [],
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
          "Server-Timing": `db;dur=${dbMs}, ai;dur=${aiMs}, total;dur=${totalMs}`,
        },
      },
    );
  } catch (error) {
    console.error("직업운 API 오류", {
      name: error?.name,
      status: error?.status,
      message: error?.message,
    });
    if (Number(error?.status) === 429) {
      return jsonError("풀이 요청이 잠시 몰렸습니다. 몇 초 뒤 다시 시도해 주세요.", 429);
    }
    return jsonError("직업운 풀이를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
}
