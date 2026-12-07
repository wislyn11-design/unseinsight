"use client";

import { useCallback, useRef, useState } from "react";

type Failure = { status: "error"; message: string; retryAt?: number };
type SectionState<T> = { status: "loading" } | { status: "ready"; value: T } | Failure;

export class ReadingRateLimitError extends Error {
  constructor(message: string, readonly retryAt: number) {
    super(message);
  }
}

export function useProgressiveReading<Key extends string, Value>(
  fetchSection: (chartId: string, key: Key, signal?: AbortSignal) => Promise<Value>,
) {
  const [sections, setSections] = useState<Partial<Record<Key, SectionState<Value>>>>({});
  const [loading, setLoading] = useState(false);
  const active = useRef<{ signal?: AbortSignal } | null>(null);
  const deferred = useRef<{ keys: Key[]; retryAt: number } | null>(null);

  const start = useCallback(async (chartId: string, keys: readonly Key[], signal?: AbortSignal) => {
    if (signal?.aborted || (active.current && !active.current.signal?.aborted)) return;

    const batch = { signal };
    active.current = batch;
    deferred.current = null;
    setLoading(true);
    try {
      for (const [index, key] of keys.entries()) {
        if (signal?.aborted) return;
        setSections((current) => ({ ...current, [key]: { status: "loading" } }));
        try {
          const value = await fetchSection(chartId, key, signal);
          if (!signal?.aborted) setSections((current) => ({ ...current, [key]: { status: "ready", value } }));
        } catch (error) {
          if (signal?.aborted) return;
          const message = error instanceof Error ? error.message : "풀이를 불러오지 못했습니다.";
          const failure: Failure = { status: "error", message };
          if (error instanceof ReadingRateLimitError) {
            const waiting = keys.slice(index);
            const limited = { ...failure, retryAt: error.retryAt };
            deferred.current = { keys: waiting, retryAt: error.retryAt };
            setSections((current) => {
              const next = { ...current };
              for (const waitingKey of waiting) next[waitingKey] = limited;
              return next;
            });
            break;
          }
          setSections((current) => ({ ...current, [key]: failure }));
        }
      }
    } finally {
      if (active.current === batch) {
        active.current = null;
        if (!signal?.aborted) setLoading(false);
      }
    }
  }, [fetchSection]);

  function retry(chartId: string, key: Key) {
    const waiting = deferred.current;
    if (waiting && Date.now() < waiting.retryAt) return;
    const keys = waiting?.keys ?? [];
    return start(chartId, keys.includes(key) ? keys : [key, ...keys]);
  }

  function clear() {
    deferred.current = null;
    setSections({});
  }

  return { sections, loading, start, retry, clear };
}
