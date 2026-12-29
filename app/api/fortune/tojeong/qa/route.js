import { recordUnifiedChatTurn } from "@/app/lib/fortune/unified-chat-db.js";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/app/lib/supabase/server";
import {
  refundServiceCharge,
  unlockOrChargeService,
} from "@/app/lib/billing/coupon-wallet";
import {
  buildTojeongInput,
  TojeongInputError,
  TOJEONG_YEAR,
} from "../../../../lib/fortune/tojeong-reading.js";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const QA_PERIOD_KEY = `yearly:tojeong:${TOJEONG_YEAR}:qa`;
const QA_SERVICE_CODE = "tojeong_2027_qa_10";
const QA_PACK_SIZE = 10;
const QA_PACK_PRICE = 1000;
const EVENT_FREE_LIMIT = Number(process.env.TOJEONG_QA_FREE_LIMIT || 10);
// 오픈 이벤트 종료일 (KST). 종료하려면 .env에 TOJEONG_QA_FREE_UNTIL=off 설정.
const FREE_EVENT_UNTIL_RAW = process.env.TOJEONG_QA_FREE_UNTIL || "2027-02-28T23:59:59+09:00";

function isFreeEventActive() {
  if (!FREE_EVENT_UNTIL_RAW || FREE_EVENT_UNTIL_RAW.toLowerCase() === "off") return false;
  const endMs = Date.parse(FREE_EVENT_UNTIL_RAW);
  return Number.isFinite(endMs) && Date.now() <= endMs;
}

function formatEventEndDate() {
  if (!isFreeEventActive()) return "";
  const d = new Date(FREE_EVENT_UNTIL_RAW);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

function extractProfile(chart) {
  return Array.isArray(chart?.birth_profiles) ? chart.birth_profiles[0] : chart?.birth_profiles;
}

function createGeminiClient() {
  const key = process.env.GCP_SERVICE_ACCOUNT_KEY;
  const localKeyFile = join(process.cwd(), "config", "service-account-key.json");
  const googleAuthOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS ? undefined
    : key ? { credentials: JSON.parse(key) }
    : existsSync(localKeyFile) ? { keyFile: localKeyFile } : undefined;
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GOOGLE_CLOUD_PROJECT || "906229574147",
    location: process.env.GOOGLE_CLOUD_LOCATION || "asia-northeast1",
    googleAuthOptions,
  });
}

function jsonError(error, status, extra = {}) {
  return Response.json({ success: false, error, ...extra }, { status });
}

function readingsFor(supabase, userId, chartId) {
  return (operation) => operation(supabase.from("saju_interpretations"))
    .eq("user_id", userId)
    .eq("saju_chart_id", chartId)
    .eq("interpretation_type", "overall")
    .eq("period_key", QA_PERIOD_KEY);
}

function normalizeThread(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  const messages = Array.isArray(obj.messages) ? obj.messages : [];
  const packsPurchased = Number.isInteger(obj.packsPurchased) && obj.packsPurchased >= 0 ? obj.packsPurchased : 0;
  const eventFreeUsed = Number.isInteger(obj.eventFreeUsed) && obj.eventFreeUsed >= 0 ? obj.eventFreeUsed : 0;
  const paidUsed = Number.isInteger(obj.paidUsed) && obj.paidUsed >= 0 ? obj.paidUsed : 0;
  return { messages, packsPurchased, eventFreeUsed, paidUsed };
}

function buildQuotaSnapshot(thread) {
  const freeEventActive = isFreeEventActive();
  const paidTotal = thread.packsPurchased * QA_PACK_SIZE;
  const paidRemaining = Math.max(0, paidTotal - thread.paidUsed);
  const eventFreeRemaining = freeEventActive ? Math.max(0, EVENT_FREE_LIMIT - thread.eventFreeUsed) : 0;
  const totalRemaining = eventFreeRemaining + paidRemaining;

  return {
    freeEventActive,
    freeEventUntil: formatEventEndDate(),
    eventFreeLimit: EVENT_FREE_LIMIT,
    eventFreeUsed: thread.eventFreeUsed,
    eventFreeRemaining,
    packSize: QA_PACK_SIZE,
    packPrice: QA_PACK_PRICE,
    packsPurchased: thread.packsPurchased,
    paidUsed: thread.paidUsed,
    paidRemaining,
    totalRemaining,
    needsPurchase: totalRemaining <= 0,
  };
}

function qaResponseSchema() {
  const string = { type: "STRING" };
  return {
    type: "OBJECT",
    properties: {
      answer: string,
      reason: string,
      followUps: { type: "ARRAY", items: string },
    },
    required: ["answer", "reason", "followUps"],
  };
}

function buildQaPrompt({ input, profileName, sectionKey, sectionLabel, sectionText, quotedText, question, history }) {
  const relevantScopes = new Set(["original", "decade", "year"]);
  if (typeof sectionKey === "string" && /^\d{4}-\d{2}$/.test(sectionKey)) {
    relevantScopes.add(sectionKey);
  }
  const facts = input.factCatalog.filter((fact) => relevantScopes.has(fact.scope));
  const recentHistory = history.slice(-6).map((item) => ({
    role: item.role,
    context: item.contextLabel || "",
    text: String(item.content || "").slice(0, 400),
  }));

  const lifeStage = input.lifeStage;
  const ageRule = lifeStage
    ? `[연령대 기준 — 2027년 ${input.age2027}세 (${lifeStage.label})]
- ${lifeStage.focusGuide}
${lifeStage.forbiddenTopics ? `- 금지 어휘: ${lifeStage.forbiddenTopics}` : ""}`
    : "";

  return `당신은 30년 넘게 수많은 사람의 사주를 마주 앉아 풀어 온 통찰력 있는 정통 명리 상담가입니다.
손님(${profileName ? `${profileName}님` : "당신"})이 자신의 2027년 정미년 토정비결 풀이를 읽다가 궁금한 점이 생겨 실시간으로 질문했습니다.
아래 만세력 근거와 방금 손님이 읽고 있던 문맥을 정확히 연결해, 핵심만 찌르듯 현실적이고 명쾌하게 답해 주세요.

[사주 및 2027년 정미년 서버 검증 근거]
${JSON.stringify({
  displayIdentity: input.displayIdentity,
  age2027: input.age2027,
  lifeStage,
  factCatalog: facts,
})}

${ageRule}

[손님이 지금 보고 있던 구간]
- 구역: ${sectionLabel || "2027년 올해 총운"}
${quotedText ? `- 손님이 직접 드래그해 지정한 문장: "${quotedText}"` : ""}
${sectionText ? `- 해당 구역 풀이 본문 발췌:\n${sectionText.slice(0, 1400)}` : ""}

${recentHistory.length ? `[직전 대화 맥락]\n${JSON.stringify(recentHistory)}` : ""}

[손님의 질문]
"${question}"

[답변 작성 원칙]
1. answer (2~3문단, 240~520자, 문단 사이 \\n\\n):
   - 첫 문장에서 질문에 대한 핵심 결론(시기·방향·기준)을 바로 말해 주세요.
   - 손님이 지정한 문장이나 보고 있던 구역의 맥락을 정확히 짚어, 왜 그런 흐름이 나오는지와 지금 당장 써먹을 현실 행동·판단 기준을 구체적으로 들려주세요.
   - 처음부터 끝까지 100% 자연스러운 해요체(~해요, ~예요, ~보세요)로 쓰세요. 합쇼체(~합니다/~입니다)는 쓰지 마세요.
   - 명리 전문 용어(일간·일지·십성·충·합·신살·원국·세운·대운·간지)와 한자는 answer에 절대 쓰지 마세요.
   - 사고·합격·이별·횡재·투자 수익률을 단정하지 마세요.
   - "지혜가 필요해요", "내실을 다지세요", "서로 존중하세요" 같은 뻔한 클리셰를 쓰지 마세요.
2. reason (2~3문장, 100~280자):
   - 답변의 근거가 된 명리 요소(원국 심리 구조, 2027년 정미(丁未) 세운과의 충·합, 해당 월운·대운 십성 등)를 해요체로 설명하세요. 첫 등장 명리 용어에는 한자를 함께 표기하세요(예: 정계충(丁癸沖)).
3. followUps (문자열 2개):
   - 이 답변을 읽고 손님이 바로 이어서 물어볼 만한 자연스러운 후속 질문 2개 (각 15~34자).

마크다운 없이 {"answer": 문자열, "reason": 문자열, "followUps": [문자열, 문자열]} JSON 하나만 반환하세요.`;
}

function cleanAnswerText(text) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/[（(]\s*\p{Script=Han}+\s*[）)]/gu, "")
    .replace(/\p{Script=Han}+/gu, "")
    .replace(/필요합니다(?=[.!?]?(?:\s|$))/gu, "필요해요")
    .replace(/있습니다(?=[.!?]?(?:\s|$))/gu, "있어요")
    .replace(/없습니다(?=[.!?]?(?:\s|$))/gu, "없어요")
    .replace(/합니다(?=[.!?]?(?:\s|$))/gu, "해요")
    .replace(/됩니다(?=[.!?]?(?:\s|$))/gu, "돼요")
    .trim();
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const chartId = (searchParams.get("chartId") || "").trim();
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(chartId)) {
      return jsonError("유효한 사주 정보를 선택해 주세요.", 400);
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return jsonError("로그인이 필요합니다.", 401);

    const { data: rows, error } = await readingsFor(supabase, user.id, chartId)((table) =>
      table.select("id, structured_result").order("created_at", { ascending: false }).limit(1),
    );
    if (error) throw error;

    const thread = normalizeThread(rows?.[0]?.structured_result);
    return Response.json(
      {
        success: true,
        messages: thread.messages,
        quota: buildQuotaSnapshot(thread),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("토정비결 Q&A 조회 오류", error);
    return jsonError("질문 내역을 불러오지 못했습니다.", 500);
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const chartId = typeof body?.chartId === "string" ? body.chartId.trim() : "";
    const question = typeof body?.question === "string"
      ? body.question.replace(/\s+/g, " ").trim().slice(0, 300)
      : "";
    const sectionKey = typeof body?.sectionKey === "string" ? body.sectionKey.trim().slice(0, 40) : "bigFlow";
    const sectionLabel = typeof body?.sectionLabel === "string" ? body.sectionLabel.trim().slice(0, 60) : "올해 총운";
    const sectionText = typeof body?.sectionText === "string" ? body.sectionText.trim().slice(0, 2000) : "";
    const quotedText = typeof body?.quotedText === "string" ? body.quotedText.replace(/\s+/g, " ").trim().slice(0, 260) : "";
    const confirmPurchase = body?.confirmPurchase === true;

    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(chartId)) {
      return jsonError("저장된 만세력을 선택해 주세요.", 400);
    }
    if (question.length < 2) {
      return jsonError("궁금한 내용을 2자 이상 입력해 주세요.", 400);
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return jsonError("로그인이 필요합니다.", 401);

    const { data: chart, error: chartError } = await supabase
      .from("saju_charts")
      .select("id, chart_data, engine_version, birth_profiles(*)")
      .eq("id", chartId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (chartError) throw chartError;
    if (!chart) return jsonError("본인의 저장된 만세력을 찾을 수 없습니다.", 404);

    const { data: existingRows, error: threadError } = await readingsFor(supabase, user.id, chartId)((table) =>
      table.select("id, structured_result").order("created_at", { ascending: false }).limit(1),
    );
    if (threadError) throw threadError;

    const existingRow = existingRows?.[0] ?? null;
    const thread = normalizeThread(existingRow?.structured_result);
    const quotaBefore = buildQuotaSnapshot(thread);

    let usedMode = "event_free"; // "event_free" | "paid_existing" | "paid_new_pack"
    let billingInfo = null;
    let transactionIdToRefund = null;

    if (quotaBefore.eventFreeRemaining > 0) {
      usedMode = "event_free";
    } else if (quotaBefore.paidRemaining > 0) {
      usedMode = "paid_existing";
    } else {
      // 무료 이벤트 종료 또는 무료 횟수 소진 후 10회권(1,000원) 구매 필요
      if (!confirmPurchase) {
        return Response.json(
          {
            success: false,
            code: "QA_PACK_REQUIRED",
            error: `질문 ${QA_PACK_SIZE}회권(${QA_PACK_PRICE.toLocaleString("ko-KR")}원)을 사용하시면 바로 이어서 질문하실 수 있어요.`,
            quota: quotaBefore,
          },
          { status: 402 },
        );
      }

      const nextPackNumber = thread.packsPurchased + 1;
      let billingResult;
      try {
        billingResult = await unlockOrChargeService(supabase, {
          serviceCode: QA_SERVICE_CODE,
          targetKey: `chart:${chartId}:${TOJEONG_YEAR}:qa:pack:${nextPackNumber}`,
          description: `${TOJEONG_YEAR}년 토정비결 실시간 질문 ${QA_PACK_SIZE}회권 (#${nextPackNumber})`,
        });
      } catch (rpcError) {
        console.error("토정비결 질문권 차감 RPC 오류", rpcError);
        return jsonError(
          `질문권 결제 항목(${QA_SERVICE_CODE}, ${QA_PACK_PRICE}원)이 아직 DB에 등록되지 않았습니다. 관리자 설정을 확인해 주세요.`,
          500,
        );
      }

      if (!billingResult.ok) {
        return Response.json(
          {
            success: false,
            code: billingResult.errorCode || "INSUFFICIENT_BALANCE",
            error: `실시간 질문 ${QA_PACK_SIZE}회권 이용에 ${(billingResult.required || QA_PACK_PRICE).toLocaleString("ko-KR")}원이 필요하지만, 현재 사용 가능한 잔액이 ${billingResult.available.toLocaleString("ko-KR")}원입니다.`,
            required: billingResult.required || QA_PACK_PRICE,
            available: billingResult.available,
            quota: quotaBefore,
          },
          { status: 402 },
        );
      }

      usedMode = "paid_new_pack";
      transactionIdToRefund = billingResult.transactionId;
      billingInfo = {
        charged: billingResult.charged,
        alreadyUnlocked: billingResult.alreadyUnlocked,
        wallet: billingResult.wallet,
      };
    }

    const engineVersion = chart.engine_version || chart.chart_data?.engineVersion || "manseryeok-v1";
    const profile = extractProfile(chart);
    const profileNameRaw = typeof profile?.profile_name === "string" ? profile.profile_name.trim() : "";
    const profileName = ["내 사주", "다른 사람"].includes(profileNameRaw) ? "" : profileNameRaw;
    const input = buildTojeongInput(chart.chart_data, engineVersion, profile);

    const prompt = buildQaPrompt({
      input,
      profileName,
      sectionKey,
      sectionLabel,
      sectionText,
      quotedText,
      question,
      history: thread.messages,
    });

    let parsed;
    try {
      const response = await createGeminiClient().models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: qaResponseSchema(),
          temperature: 0.65,
          maxOutputTokens: 2048,
          httpOptions: { timeout: 45_000, retryOptions: { attempts: 1 } },
          ...(MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      });
      const rawText = (response.text ?? "").trim();
      const wrapped = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(rawText);
      parsed = JSON.parse(wrapped?.[1] ?? rawText);
    } catch (genError) {
      if (transactionIdToRefund) {
        await refundServiceCharge(
          supabase,
          transactionIdToRefund,
          `${TOJEONG_YEAR}년 토정비결 질문 답변 생성 오류로 인한 자동 복구`,
        );
      }
      console.error("토정비결 Q&A 생성 오류", genError);
      return jsonError("답변을 생성하는 중 지연이 발생했어요. 잠시 후 다시 질문해 주세요.", 502);
    }

    const answer = cleanAnswerText(parsed?.answer);
    const reason = typeof parsed?.reason === "string" ? parsed.reason.trim() : "";
    const followUps = Array.isArray(parsed?.followUps)
      ? parsed.followUps.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 3)
      : [];

    if (!answer) {
      if (transactionIdToRefund) {
        await refundServiceCharge(supabase, transactionIdToRefund, "빈 답변으로 인한 자동 복구");
      }
      return jsonError("답변 형식을 확인하지 못했어요. 다시 시도해 주세요.", 502);
    }

    const nowIso = new Date().toISOString();
    const userMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: question,
      contextKey: sectionKey,
      contextLabel: sectionLabel,
      quote: quotedText || "",
      createdAt: nowIso,
    };
    const assistantMessage = {
      id: `a-${Date.now() + 1}`,
      role: "assistant",
      content: answer,
      reason,
      followUps,
      contextKey: sectionKey,
      contextLabel: sectionLabel,
      createdAt: nowIso,
    };

    const nextThread = {
      messages: [...thread.messages, userMessage, assistantMessage].slice(-60),
      packsPurchased: thread.packsPurchased + (usedMode === "paid_new_pack" ? 1 : 0),
      eventFreeUsed: thread.eventFreeUsed + (usedMode === "event_free" ? 1 : 0),
      paidUsed: thread.paidUsed + (usedMode === "event_free" ? 0 : 1),
    };

    const payload = {
      user_id: user.id,
      saju_chart_id: chartId,
      interpretation_type: "overall",
      period_key: QA_PERIOD_KEY,
      title: `${TOJEONG_YEAR}년 토정비결 실시간 질문`,
      content: answer.slice(0, 500),
      structured_result: nextThread,
      model_name: MODEL,
      prompt_version: "tojeong-qa-v1",
      engine_version: engineVersion,
      input_snapshot: { year: TOJEONG_YEAR, count: nextThread.messages.length },
      generation_status: "completed",
      quality_status: "validated",
      is_training_approved: false,
      user_consent_for_improvement: false,
    };

    const { error: saveError } = await (existingRow
      ? readingsFor(supabase, user.id, chartId)((table) => table.update(payload)).eq("id", existingRow.id)
      : supabase.from("saju_interpretations").insert(payload));
    if (saveError) {
      console.error("토정비결 Q&A 저장 오류", saveError);
    }

    await recordUnifiedChatTurn({
      supabase,
      userId: user.id,
      chartId,
      serviceKey: "tojeong",
      question,
      headline: sectionLabel ? `2027 토정비결 · ${sectionLabel}` : "2027 토정비결 상담",
      answer,
      reason,
      followups: followUps,
      chartData: chart.chart_data,
      profile,
    });

    return Response.json({
      success: true,
      userMessage,
      assistantMessage,
      messages: nextThread.messages,
      quota: buildQuotaSnapshot(nextThread),
      ...(billingInfo ? { billing: billingInfo } : {}),
    });
  } catch (error) {
    if (error instanceof TojeongInputError) {
      return jsonError(error.message, 422);
    }
    console.error("토정비결 Q&A 처리 오류", error);
    return jsonError("질문을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
}

export async function DELETE(request) {
  try {
    const body = await request.json().catch(() => null);
    const chartId = typeof body?.chartId === "string" ? body.chartId.trim() : "";
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(chartId)) {
      return jsonError("유효한 사주 정보를 선택해 주세요.", 400);
    }
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return jsonError("로그인이 필요합니다.", 401);

    const { data: rows } = await readingsFor(supabase, user.id, chartId)((table) =>
      table.select("id, structured_result").order("created_at", { ascending: false }).limit(1),
    );
    const existing = rows?.[0];
    if (existing) {
      const thread = normalizeThread(existing.structured_result);
      // 대화 내용만 비우고 구매한 이용권 횟수는 그대로 보존한다.
      const cleared = { ...thread, messages: [] };
      await readingsFor(supabase, user.id, chartId)((table) =>
        table.update({ structured_result: cleared }),
      ).eq("id", existing.id);
    }
    return Response.json({ success: true });
  } catch (error) {
    console.error("토정비결 Q&A 대화 비우기 오류", error);
    return jsonError("대화 내역을 비우지 못했습니다.", 500);
  }
}
