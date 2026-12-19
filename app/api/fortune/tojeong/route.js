import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/app/lib/supabase/server";
import {
  refundServiceCharge,
  unlockOrChargeService,
} from "@/app/lib/billing/coupon-wallet";
import { buildMonthlyRemedy } from "../../../lib/fortune/monthly-remedy.js";
import {
  buildTojeongInput, buildTojeongPrompt, TojeongInputError, TojeongValidationError,
  TOJEONG_PROMPT_VERSION, chapterGroups, requestSections, TOJEONG_YEAR, tojeongResponseSchema, validateTojeongReading,
} from "../../../lib/fortune/tojeong-reading.js";

export const runtime = "nodejs";
export const maxDuration = 120;

const PERIOD_KEY = `yearly:tojeong:${TOJEONG_YEAR}`;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const STAGED_PROMPT_VERSION = `${TOJEONG_PROMPT_VERSION}-grounded-reading-5`;
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30일 자동 갱신 주기
const SECTION_TOKEN_LIMIT = { yearlyOverview: 4096, months: 12288, categories: 6144 };
const RATE_LIMIT_MESSAGE = "풀이 생성 요청이 몰려 잠시 제한되었습니다. 잠시 후 이 항목을 다시 시도해 주세요.";
const RATE_LIMIT_SECONDS = 15;
let nextGenerationAt = 0;

function isWithinCacheTtl(createdAt) {
  if (!createdAt) return false;
  const ts = new Date(createdAt).getTime();
  return Number.isFinite(ts) && Date.now() - ts < CACHE_TTL_MS;
}

class TojeongReadingError extends Error {
  constructor(stage, message, cause) {
    super(message, { cause });
    this.stage = stage;
  }
}
const sectionKey = (section) => `${PERIOD_KEY}:${section}`;
const pending = new Map();
const resetting = new Set();

function extractProfile(chart) {
  return Array.isArray(chart?.birth_profiles) ? chart.birth_profiles[0] : chart?.birth_profiles;
}

function customerName(chart) {
  const profile = extractProfile(chart);
  const name = typeof profile?.profile_name === "string" ? profile.profile_name.trim() : "";
  return ["내 사주", "다른 사람"].includes(name) ? "" : name;
}

function chartPillarsSignature(natalChart) {
  return ["year", "month", "day", "hour"]
    .map((key) => {
      const p = natalChart?.[key];
      return p?.gan && p?.ji ? `${p.gan}${p.ji}` : "--";
    })
    .join("");
}

/** 사주 데이터 + 실제 프롬프트 본문 + 스키마까지 함께 해시해 프롬프트가 바뀌면 캐시를 자동 갱신한다. */
function buildCacheInputHash(engineVersion, input) {
  const promptDigest = createHash("sha256")
    .update(JSON.stringify({
      yearlyOverview: buildTojeongPrompt(input, "yearlyOverview"),
      categories: buildTojeongPrompt(input, "categories"),
      monthSample: buildTojeongPrompt(input, input.monthly2027[0]?.monthId || `${TOJEONG_YEAR}-01`),
      schemas: {
        yearlyOverview: tojeongResponseSchema("yearlyOverview"),
        categories: tojeongResponseSchema("categories"),
        months: tojeongResponseSchema("months"),
      },
    }))
    .digest("hex");
  return createHash("sha256")
    .update(JSON.stringify({ engineVersion, input, promptDigest }))
    .digest("hex");
}

function remedyForPeriod(chart, input, monthItem, userName) {
  if (!monthItem.signals?.some(({ tone }) => tone === "caution")) return null;
  const saeun = monthItem.month === 1
    ? input.factCatalog.find(({ factId }) => factId === "TOJEONG_SAEUN_BEFORE_IPCHUN")?.value
    : input.saeun2027;
  try {
    const guide = buildMonthlyRemedy({ chart, daeun: input.daeun2027, saeun, monthItem, userName });
    return guide.primaryCaution ? guide : null;
  } catch (error) {
    console.warn("월별 개운 가이드 생성 실패", { monthId: monthItem.monthId, name: error?.name });
    return null;
  }
}

function readingsFor(supabase, userId, chartId) {
  return (operation) => operation(supabase.from("saju_interpretations"))
    .eq("user_id", userId).eq("saju_chart_id", chartId).eq("interpretation_type", "overall");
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

function jsonError(error, status, headers) {
  return Response.json({ success: false, error }, { status, headers });
}

function parseReading(response, input, section) {
  if (response.candidates?.[0]?.finishReason === "MAX_TOKENS") {
    throw new Error("생성된 풀이가 출력 한도에 도달했습니다.");
  }
  const raw = (response.text ?? "").trim();
  const wrapped = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw);
  return validateTojeongReading(JSON.parse(wrapped?.[1] ?? raw), input, section);
}

async function generateReading(input, section) {
  const deadline = Date.now() + 95_000;
  const prompt = buildTojeongPrompt(input, section);
  const responseSchema = tojeongResponseSchema(section);
  let correction = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (Date.now() < nextGenerationAt) throw new TojeongReadingError("rate_limit", RATE_LIMIT_MESSAGE);
    const remaining = deadline - Date.now();
    let response;
    try {
      response = await createGeminiClient().models.generateContent({
        model: MODEL,
        contents: correction ? `${prompt}\n[다시 작성할 때 확인할 항목]\n${correction}` : prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema,
          temperature: correction ? 0.5 : (section === "coreSentence" ? 0.75 : 0.65),
          maxOutputTokens: (SECTION_TOKEN_LIMIT[section] ?? (section === "coreSentence" ? 1024 : 3072)) * (correction ? 1.5 : 1),
          httpOptions: { timeout: Math.min(55_000, remaining), retryOptions: { attempts: 1 } },
          ...(MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      });
    } catch (error) {
      if (Number(error?.status) !== 429) {
        throw new TojeongReadingError("gemini", "풀이 생성 서비스 응답이 지연되었거나 요청에 실패했습니다. 이 항목을 다시 시도해 주세요.", error);
      }
      if (!attempt && deadline - Date.now() > 15_000) {
        await delay(2_000 + Math.floor(Math.random() * 1_000));
        continue;
      }
      nextGenerationAt = Date.now() + RATE_LIMIT_SECONDS * 1_000;
      throw new TojeongReadingError("rate_limit", RATE_LIMIT_MESSAGE, error);
    }

    try {
      return parseReading(response, input, section);
    } catch (error) {
      const field = error instanceof TojeongValidationError ? error.field : undefined;
      const reason = error instanceof TojeongValidationError ? error.reason
        : response.candidates?.[0]?.finishReason === "MAX_TOKENS" ? "output_limit" : "invalid_json";
      console.warn("2027 토정비결 응답 검증", {
        section, attempt: attempt + 1, finishReason: response.candidates?.[0]?.finishReason, field, reason,
      });
      if (attempt || deadline - Date.now() <= 15_000) {
        throw new TojeongReadingError("validation", "생성된 풀이의 형식이나 근거가 맞지 않습니다. 이 항목을 다시 시도해 주세요.", error);
      }
      correction = field
        ? `${field}의 문제를 수정하고 해당 항목의 완결된 JSON을 다시 쓰세요. ${error.message}`
        : "본문이 중간에 잘리지 않도록 완결된 JSON 객체 하나를 반환하세요.";
      if (error instanceof TojeongValidationError && error.draft) {
        correction += `\n아래 JSON 문자열은 수정할 이전 본문입니다. 유효한 근거와 장면을 살려 고치고 원래 요청의 전체 JSON을 반환하세요.\n${JSON.stringify(error.draft)}`;
      }
    }
  }
}

async function findOrGenerate(supabase, userId, chartId, engineVersion, input, inputHash, billingTargetKey, section) {
  const isAnnualReading = section === "yearlyOverview" || chapterGroups[section] === "yearlyOverview";
  const promptVersion = isAnnualReading ? `${STAGED_PROMPT_VERSION}-annual-v10` : STAGED_PROMPT_VERSION;
  const filter = readingsFor(supabase, userId, chartId);
  const { data: rows, error } = await filter((table) => table
    .select("id, structured_result, input_snapshot, generation_status, prompt_version, model_name, period_key, created_at"))
    .in("period_key", [...new Set([sectionKey(section), sectionKey(chapterGroups[section] ?? section)])]).order("created_at", { ascending: false });
  if (error) throw new TojeongReadingError("cache", "저장된 토정비결을 조회하지 못했습니다.", error);

  for (const row of rows) {
    if (
      row.generation_status !== "completed" ||
      row.prompt_version !== promptVersion ||
      row.model_name !== MODEL ||
      row.input_snapshot?.inputHash !== inputHash ||
      !isWithinCacheTtl(row.created_at)
    ) continue;
    try {
      const saved = row.structured_result;
      const candidate = chapterGroups[section] === "months" && row.period_key === sectionKey("months")
        ? { months: saved.months.filter(month => month.monthId === section) } : saved;
      return { reading: validateTojeongReading(candidate, input, section) };
    } catch {
      // An invalid saved section is regenerated.
    }
  }

  // 결제 키는 사주(chartId+원국 4기둥)와 연도 기준으로 고정해, 30일 자동 갱신이나 프롬프트 개선 시에도 중복 차감되지 않게 한다.
  const billingResult = await unlockOrChargeService(supabase, {
    serviceCode: "tojeong_2027",
    targetKey: billingTargetKey,
    description: `${TOJEONG_YEAR}년 토정비결 열람`,
  });
  if (!billingResult.ok) {
    throw new TojeongReadingError(
      "payment",
      `${TOJEONG_YEAR}년 토정비결 열람에 ${billingResult.required.toLocaleString("ko-KR")}원이 필요하지만, 현재 사용 가능한 잔액이 ${billingResult.available.toLocaleString("ko-KR")}원입니다. 충전금·쿠폰 메뉴에서 충전해 주세요.`,
      billingResult,
    );
  }

  let result;
  try {
    result = await generateReading(input, section);
  } catch (genError) {
    if (billingResult.transactionId) {
      await refundServiceCharge(
        supabase,
        billingResult.transactionId,
        `${TOJEONG_YEAR}년 토정비결 생성 오류로 인한 쿠폰 자동 복구`,
      );
    }
    throw genError;
  }

  const payload = {
    user_id: userId, saju_chart_id: chartId, interpretation_type: "overall", period_key: sectionKey(section),
    title: "2027년 토정비결",
    content: Object.values(result.yearlyOverview ?? {})[0]?.text ?? Object.values(result.categories ?? {})[0]?.opportunity.text ?? result.months?.[0]?.body,
    structured_result: result, model_name: MODEL, prompt_version: promptVersion, engine_version: engineVersion,
    input_snapshot: { inputHash, year: TOJEONG_YEAR },
    generation_status: "completed", quality_status: "validated",
    is_training_approved: false, user_consent_for_improvement: false,
    created_at: new Date().toISOString(),
  };
  const existing = rows.find((row) => row.period_key === sectionKey(section));
  const { error: saveError } = await (existing
    ? filter((table) => table.update(payload)).eq("id", existing.id)
    : supabase.from("saju_interpretations").insert(payload));
  const billing = {
    charged: billingResult.charged,
    alreadyUnlocked: billingResult.alreadyUnlocked,
    wallet: billingResult.wallet,
  };
  if (saveError && saveError.code !== "23505") {
    console.error("2027 토정비결 저장 오류", { stage: "save", section, code: saveError.code });
    return { reading: result, billing, warning: "풀이는 생성됐지만 저장하지 못했습니다. 다음에 열면 다시 생성될 수 있습니다." };
  }
  return { reading: result, billing };
}

export function GET() {
  return Response.json({ success: true, service: "tojeong", year: TOJEONG_YEAR }, {
    headers: { "Cache-Control": "no-store" },
  });
}

async function handleReading(request, remove = false) {
  const started = performance.now();
  try {
    const body = await request.json().catch(() => null);
    const chartId = typeof body?.chartId === "string" ? body.chartId.trim() : "";
    const section = body?.section ?? "yearlyOverview";
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(chartId)) {
      return jsonError("저장된 만세력을 선택해 주세요.", 400);
    }
    if (!remove && section !== "signals" && !requestSections.includes(section)) return jsonError("올바른 풀이 항목을 선택해 주세요.", 400);

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return jsonError("로그인이 필요합니다.", 401);
    const { data: chart, error } = await supabase.from("saju_charts")
      .select(remove ? "id" : "id, chart_data, engine_version, birth_profiles(*)").eq("id", chartId).eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    if (!chart) return jsonError("본인의 저장된 만세력을 찾을 수 없습니다.", 404);

    const chartKey = `${user.id}:${chartId}:`;
    if (resetting.has(chartKey)) return jsonError("저장된 풀이를 삭제 중입니다. 잠시 후 다시 시도해 주세요.", 409);
    if (remove) {
      if ([...pending.keys()].some((key) => key.startsWith(chartKey))) {
        return jsonError("풀이 생성이 끝난 뒤 다시 삭제해 주세요.", 409);
      }
      resetting.add(chartKey);
      try {
        const filter = readingsFor(supabase, user.id, chartId);
        const { data: deleted, error: deleteError } = await filter((table) => table.delete())
          .in("period_key", [PERIOD_KEY, ...requestSections.map(sectionKey)]).select("id");
        if (deleteError) throw deleteError;

        const { data: remaining, error: checkError } = await filter((table) => table.select("id"))
          .in("period_key", [PERIOD_KEY, ...requestSections.map(sectionKey)]).limit(1);
        if (checkError) throw checkError;
        if (remaining.length) return jsonError("저장된 풀이가 남아 있습니다. 다시 시도해 주세요.", 409);
        return Response.json({ success: true, deletedCount: deleted.length });
      } finally {
        resetting.delete(chartKey);
      }
    }

    const engineVersion = chart.engine_version || chart.chart_data?.engineVersion || "manseryeok-v1";
    const profile = extractProfile(chart);
    const input = buildTojeongInput(chart.chart_data, engineVersion, profile);
    const includeRemedies = section === "signals" || section === "months"
      || input.monthly2027.some(({ monthId }) => monthId === section);
    const natalChart = chart.chart_data?.chart ?? chart.chart_data;
    const userName = includeRemedies ? customerName(chart) : "";
    const periods = input.monthly2027.map(item => {
      const { monthId, month, start, signals } = item;
      const remedy = includeRemedies && remedyForPeriod(natalChart, input, item, userName);
      return { monthId, month, start, signals, ...(remedy ? { remedy } : {}) };
    });
    const timing = { monthBasis: input.monthBasis, periods, annualSignals: input.saeun2027.signals };
    if (section === "signals") {
      return Response.json({ success: true, ...timing }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const inputHash = buildCacheInputHash(engineVersion, input);
    const billingTargetKey = `chart:${chartId}:${TOJEONG_YEAR}:${chartPillarsSignature(natalChart)}`;
    const key = `${chartKey}${section}:${inputHash}`;
    let job = pending.get(key);
    if (!job) {
      job = findOrGenerate(supabase, user.id, chartId, engineVersion, input, inputHash, billingTargetKey, section)
        .finally(() => pending.delete(key));
      pending.set(key, job);
    }
    const result = await job.catch(error => {
      if (section !== "bigFlow" || error.stage !== "validation") throw error;
      const signals = timing.annualSignals;
      return {
        provisional: true,
        reading: { yearlyOverview: { bigFlow: {
          text: signals.length
            ? signals.map(({ label, guidance }) => label + " · " + guidance).join("\n\n")
            : "올해 계획을 세울 때는 이어갈 일과 새로 맡을 일을 구분하고, 필요한 시간과 도움을 함께 살펴보세요.",
          reason: signals.map(({ label, basis }) => label + " · " + basis).join(" / "),
          evidenceFactIds: ["TOJEONG_SAEUN_2027"],
        } } },
      };
    });
    return Response.json({ success: true, ...result, ...timing }, {
      headers: { "Cache-Control": "private, no-store", "Server-Timing": `reading;dur=${Math.round(performance.now() - started)}` },
    });
  } catch (error) {
    if (error instanceof TojeongInputError) return jsonError(error.message, 422);
    const cause = error?.cause ?? error;
    console.error("2027 토정비결 처리 오류", {
      stage: error?.stage ?? (remove ? "delete" : "request"),
      name: cause?.name, code: cause?.code, status: cause?.status,
      field: cause?.field, reason: cause?.reason,
      elapsedMs: Math.round(performance.now() - started),
    });
    if (error instanceof TojeongReadingError) {
      if (error.stage === "payment") {
        return Response.json(
          {
            success: false,
            code: cause?.errorCode || "INSUFFICIENT_BALANCE",
            error: error.message,
            required: cause?.required ?? 0,
            available: cause?.available ?? 0,
          },
          { status: 402 },
        );
      }
      if (error.stage === "rate_limit") {
        const seconds = Math.max(1, Math.ceil((nextGenerationAt - Date.now()) / 1000));
        return jsonError(error.message, 429, { "Retry-After": String(seconds) });
      }
      return jsonError(error.message, error.stage === "cache" ? 500 : 502);
    }
    return jsonError(remove ? "저장된 토정비결을 삭제하지 못했습니다." : "2027년 토정비결을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
}

export async function POST(request) {
  return handleReading(request);
}

export async function DELETE(request) {
  return handleReading(request, true);
}
