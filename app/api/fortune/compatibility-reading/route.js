import { createClient } from "@/app/lib/supabase/server";
import { createGeminiClient, GEMINI_MODEL } from "@/app/lib/gemini-client.js";
import { validCompatibilityPersonId } from "@/app/lib/fortune/compatibility-history.js";
import {
  buildCompatibilityGeminiInput, buildCompatibilityPrompt, compatibilityResponseSchema,
  CompatibilityValidationError, validateCompatibilityReading,
} from "@/app/lib/fortune/compatibility-gemini.js";

export const runtime = "nodejs";
export const maxDuration = 120;

const peopleTable = "fortune_compatibility_people";
const pending = new Map();

class ReadingError extends Error {
  constructor(status, message, cause) {
    super(message, { cause });
    this.status = status;
  }
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function parse(response) {
  if (response.candidates?.[0]?.finishReason === "MAX_TOKENS") {
    throw new CompatibilityValidationError("output", "풀이가 출력 한도에서 잘렸어요. 문단 길이를 지키며 완결된 JSON 객체를 다시 쓰세요.");
  }
  const raw = (response.text ?? "").trim();
  const wrapped = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw);
  return JSON.parse(wrapped?.[1] ?? raw);
}

async function generate(input) {
  const ai = createGeminiClient();
  const prompt = buildCompatibilityPrompt(input);
  const deadline = Date.now() + 110_000;
  let correction = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let response;
    try {
      response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: correction ? `${prompt}\n\n[다시 작성할 때 고칠 점]\n${correction}` : prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: compatibilityResponseSchema(),
          temperature: correction ? 0.5 : 0.7,
          maxOutputTokens: correction ? 14336 : 10240,
          httpOptions: { timeout: Math.min(55_000, deadline - Date.now()), retryOptions: { attempts: 1 } },
          ...(GEMINI_MODEL === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 256 } } : {}),
        },
      });
    } catch (error) {
      throw new ReadingError(Number(error?.status) === 429 ? 429 : 502,
        Number(error?.status) === 429 ? "풀이 요청이 몰려 잠시 제한되었어요. 잠시 후 다시 시도해 주세요."
          : "풀이 생성 서비스 응답이 지연되었거나 실패했어요. 다시 시도해 주세요.", error);
    }
    try {
      return validateCompatibilityReading(parse(response), input);
    } catch (error) {
      console.warn("궁합 풀이 응답 검증", {
        attempt: attempt + 1, field: error?.field, finishReason: response.candidates?.[0]?.finishReason, message: error?.message,
      });
      if (attempt || deadline - Date.now() < 45_000) {
        throw new ReadingError(502, "생성된 풀이의 형식이 맞지 않았어요. 다시 시도해 주세요.", error);
      }
      correction = error instanceof CompatibilityValidationError
        ? `${error.field}: ${error.message}${error.draft ? `\n고칠 이전 문장: ${String(error.draft).slice(0, 800)}` : ""}\n나머지 항목도 점검해 전체 JSON을 다시 반환하세요.`
        : "완결된 JSON 객체 하나만 반환하세요.";
    }
  }
  throw new ReadingError(502, "생성된 풀이의 형식이 맞지 않았어요. 다시 시도해 주세요.");
}

export async function POST(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return json({ error: "요청 형식이 올바르지 않습니다." }, 415);
  }
  try {
    const body = await request.json().catch(() => null);
    const anchorId = String(body?.anchorId ?? "").toLowerCase();
    const personId = String(body?.personId ?? "").toLowerCase();
    if (!validCompatibilityPersonId(anchorId) || !validCompatibilityPersonId(personId) || anchorId === personId) {
      return json({ error: "궁합 볼 두 사람을 다시 선택해 주세요." }, 400);
    }
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return json({ error: "로그인한 뒤 궁합 풀이를 볼 수 있어요." }, 401);

    const { data: rows, error } = await db.from(peopleTable).select("id, profile")
      .eq("user_id", user.id).in("id", [anchorId, personId]);
    if (error) throw error;
    const find = id => rows.find(row => row.id.toLowerCase() === id);
    const anchorRow = find(anchorId);
    const personRow = find(personId);
    if (!anchorRow || !personRow) return json({ error: "등록된 사주 두 사람을 다시 선택해 주세요." }, 400);
    const anchor = { ...anchorRow.profile, id: anchorRow.id };
    const person = { ...personRow.profile, id: personRow.id };

    // 같은 두 사람을 연달아 눌러도 Gemini는 한 번만 부른다.
    const key = `${user.id}:${anchorId}:${personId}`;
    let job = pending.get(key);
    if (!job) {
      const input = buildCompatibilityGeminiInput(anchor, person);
      job = generate(input).then(generated => {
        const { detailPromptData: _prompt, chartFacts: _facts, highlights: _highlights, lineStyle: _line, complementaryElements: _elements, ...analysis } = input.analysis;
        return { ...analysis, ...generated };
      }).finally(() => pending.delete(key));
      pending.set(key, job);
    }
    return json({ analysis: await job });
  } catch (error) {
    if (error instanceof ReadingError) return json({ error: error.message }, error.status);
    if (error instanceof TypeError && /만세력/.test(error.message)) return json({ error: error.message }, 422);
    console.error("궁합 풀이 처리 오류", { name: error?.name, code: error?.code, message: error?.message });
    return json({ error: "궁합 풀이를 만들지 못했어요. 잠시 후 다시 시도해 주세요." }, 500);
  }
}
