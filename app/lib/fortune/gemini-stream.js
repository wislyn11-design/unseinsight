export const FORTUNE_AI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
export const FORTUNE_AI_LOCATION = process.env.GOOGLE_CLOUD_LOCATION || "asia-northeast1";
export const FORTUNE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30일

export function isWithin30DayCache(createdAt) {
  if (!createdAt) return false;
  const ts = new Date(createdAt).getTime();
  return Number.isFinite(ts) && Date.now() - ts < FORTUNE_CACHE_TTL_MS;
}

export function parseGeminiJsonText(rawText) {
  const raw = String(rawText ?? "").trim();
  const wrapped = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw);
  return JSON.parse(wrapped?.[1] ?? raw);
}

/**
 * 단일 Gemini 호출을 NDJSON으로 실시간 스트리밍하여 추가 API 비용 없이
 * 첫 문장(~1.5초)부터 화면에 순차 표시하고, 완료 즉시 DB 캐시에 저장한다.
 */
export function createNdjsonStreamResponse({
  ai,
  model = FORTUNE_AI_MODEL,
  contents,
  config,
  meta = {},
  startedAt = performance.now(),
  dbMs = 0,
  transformReport,
  onComplete,
  errorMessage = "풀이를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.",
}) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj) => {
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      };

      const aiStart = performance.now();
      let rawText = "";

      try {
        send({ type: "meta", ...meta });

        const responseStream = await ai.models.generateContentStream({
          model,
          contents,
          config,
        });

        for await (const chunk of responseStream) {
          const delta = typeof chunk?.text === "string" ? chunk.text : "";
          if (!delta) continue;
          rawText += delta;
          send({ type: "delta", text: delta });
        }

        const aiMs = Math.round(performance.now() - aiStart);
        let report = parseGeminiJsonText(rawText);
        if (typeof transformReport === "function") {
          report = transformReport(report);
        }

        if (typeof onComplete === "function") {
          await onComplete(report, { aiMs, dbMs });
        }

        const totalMs = Math.round(performance.now() - startedAt);
        send({
          type: "done",
          success: true,
          cached: false,
          ...meta,
          report,
          timing: { dbMs, aiMs, totalMs },
        });
      } catch (err) {
        console.error("NDJSON 스트리밍 생성 오류:", {
          name: err?.name,
          status: err?.status,
          message: err?.message,
        });
        const msg =
          Number(err?.status) === 429
            ? "풀이 요청이 잠시 몰렸습니다. 몇 초 뒤 다시 시도해 주세요."
            : errorMessage;
        send({ type: "error", error: msg, status: Number(err?.status) || 500 });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
