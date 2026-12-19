export type FortuneStreamMeta = {
  mode?: string;
  pillarsLabel?: string;
  profileName?: string;
  [key: string]: unknown;
};

export type FortuneStreamResult<TReport> = FortuneStreamMeta & {
  success: boolean;
  cached?: boolean;
  report: TReport;
  error?: string;
};

/**
 * 실시간으로 들어오는 미완성 JSON 문자열을 안전하게 닫아 부분 객체로 파싱한다.
 */
export function parsePartialJson<T = Record<string, unknown>>(raw: string): Partial<T> | null {
  if (!raw || typeof raw !== "string") return null;
  let s = raw.trim();
  if (s.startsWith("```")) {
    const nl = s.indexOf("\n");
    if (nl === -1) return null;
    s = s.slice(nl + 1).trim();
  }
  if (s.endsWith("```")) {
    s = s.slice(0, -3).trim();
  }
  const startIdx = s.search(/[{\[]/);
  if (startIdx === -1) return null;
  s = s.slice(startIdx);

  const stack: string[] = [];
  let inString = false;
  let escape = false;
  let out = "";

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (escape) {
        out += ch;
        escape = false;
      } else if (ch === "\\") {
        out += ch;
        escape = true;
      } else if (ch === '"') {
        out += ch;
        inString = false;
      } else if (ch === "\n") {
        out += "\\n";
      } else if (ch === "\r") {
        out += "\\r";
      } else if (ch === "\t") {
        out += "\\t";
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') {
        out += ch;
        inString = true;
      } else if (ch === "{") {
        out += ch;
        stack.push("}");
      } else if (ch === "[") {
        out += ch;
        stack.push("]");
      } else if (ch === "}" || ch === "]") {
        out += ch;
        if (stack.length > 0 && stack[stack.length - 1] === ch) {
          stack.pop();
        }
      } else {
        out += ch;
      }
    }
  }

  let text = out;
  if (inString) {
    if (escape) {
      text = text.slice(0, -1);
    } else {
      for (let k = 1; k <= 4; k++) {
        if (text.length >= k + 1 && text.slice(-(k + 1)).startsWith("\\u")) {
          let bs = 0;
          let p = text.length - (k + 1) - 1;
          while (p >= 0 && text[p] === "\\") {
            bs += 1;
            p -= 1;
          }
          if (bs % 2 === 0) text = text.slice(0, -(k + 1));
          break;
        }
      }
    }
    text += '"';
  }

  const findOpenQuote = (str: string) => {
    let j = str.length - 2;
    while (j >= 0) {
      if (str[j] === '"') {
        let bs = 0;
        let p = j - 1;
        while (p >= 0 && str[p] === "\\") {
          bs += 1;
          p -= 1;
        }
        if (bs % 2 === 0) return j;
      }
      j -= 1;
    }
    return -1;
  };

  const closeSuffix = () => stack.slice().reverse().join("");

  for (let step = 0; step < 10; step++) {
    const t = text.trimEnd();
    if (!t) return null;
    try {
      return JSON.parse(t + closeSuffix()) as Partial<T>;
    } catch {
      // continue cleanup
    }

    const litMatch = t.match(
      /(?:true|false|null|t|tr|tru|f|fa|fal|fals|n|nu|nul|-?\d+(?:\.\d*)?(?:[eE][+-]?\d*)?)$/,
    );
    if (litMatch && litMatch[0].length > 0) {
      const prefix = t.slice(0, litMatch.index).trimEnd();
      const tok = litMatch[0];
      const isCompleteLit = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.test(
        tok,
      );
      if (prefix && ":,[".includes(prefix[prefix.length - 1]) && !isCompleteLit) {
        text = prefix;
        continue;
      }
    }

    if (t.endsWith(":")) {
      const t2 = t.slice(0, -1).trimEnd();
      if (t2.endsWith('"')) {
        const j = findOpenQuote(t2);
        if (j >= 0) {
          text = t2.slice(0, j).trimEnd();
          continue;
        }
      }
    }

    if (t.endsWith(",")) {
      text = t.slice(0, -1).trimEnd();
      continue;
    }

    if (stack.length > 0 && stack[stack.length - 1] === "}" && t.endsWith('"')) {
      const j = findOpenQuote(t);
      if (j >= 0) {
        const beforeKey = t.slice(0, j).trimEnd();
        if (beforeKey.endsWith("{") || beforeKey.endsWith(",")) {
          text = beforeKey;
          continue;
        }
      }
    }

    break;
  }

  try {
    return JSON.parse(text.trimEnd() + closeSuffix()) as Partial<T>;
  } catch {
    return null;
  }
}

/**
 * 30일 DB 캐시 히트(JSON 즉시 응답)와 신규 생성(NDJSON 실시간 스트리밍)을
 * 하나의 인터페이스로 자동 처리한다.
 */
export async function fetchFortuneStream<TReport>(
  url: string,
  body: Record<string, unknown>,
  handlers: {
    signal?: AbortSignal;
    onMeta?: (meta: FortuneStreamMeta) => void;
    onPartial?: (partial: Partial<TReport>, meta: FortuneStreamMeta) => void;
    onComplete?: (result: FortuneStreamResult<TReport>) => void;
  } = {},
): Promise<FortuneStreamResult<TReport>> {
  const res = await fetch(url, {
    method: "POST",
    signal: handlers.signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/x-ndjson, application/json",
    },
    body: JSON.stringify({ ...body, stream: true }),
  });

  const contentType = res.headers.get("content-type") || "";

  // 1) 30일 DB 캐시 히트 또는 비스트리밍 JSON 응답
  if (!contentType.includes("application/x-ndjson")) {
    const data = (await res.json().catch(() => null)) as FortuneStreamResult<TReport> | null;
    if (!res.ok || !data?.success || !data?.report) {
      throw new Error(data?.error || "풀이를 불러오지 못했습니다.");
    }
    handlers.onMeta?.(data);
    handlers.onComplete?.(data);
    return data;
  }

  if (!res.body) {
    throw new Error("스트리밍 응답을 읽을 수 없습니다.");
  }

  // 2) NDJSON 실시간 스트리밍 응답
  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let rawJson = "";
  let meta: FortuneStreamMeta = {};
  let finalResult: FortuneStreamResult<TReport> | null = null;
  let lastEmitAt = 0;

  const processLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let evt: Record<string, unknown>;
    try {
      evt = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      return;
    }

    if (evt.type === "meta") {
      meta = { ...meta, ...evt };
      handlers.onMeta?.(meta);
      return;
    }

    if (evt.type === "delta" && typeof evt.text === "string") {
      rawJson += evt.text;
      const now = performance.now();
      if (now - lastEmitAt >= 45) {
        const partial = parsePartialJson<TReport>(rawJson);
        if (partial && Object.keys(partial).length > 0) {
          lastEmitAt = now;
          handlers.onPartial?.(partial, meta);
        }
      }
      return;
    }

    if (evt.type === "done") {
      finalResult = evt as unknown as FortuneStreamResult<TReport>;
      handlers.onComplete?.(finalResult);
      return;
    }

    if (evt.type === "error") {
      throw new Error(typeof evt.error === "string" ? evt.error : "풀이 생성 중 오류가 발생했습니다.");
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      processLine(line);
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    processLine(buffer);
  }

  if (!finalResult) {
    const fallback = parsePartialJson<TReport>(rawJson);
    if (fallback && Object.keys(fallback).length > 0) {
      finalResult = {
        ...meta,
        success: true,
        cached: false,
        report: fallback as TReport,
      };
      handlers.onComplete?.(finalResult);
      return finalResult;
    }
    throw new Error("풀이 응답이 중간에 끊겼습니다. 잠시 후 다시 시도해 주세요.");
  }

  return finalResult;
}
