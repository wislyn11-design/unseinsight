"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const SESSION_STORAGE_KEY = "unseinsight:logSessionId";

function getOrCreateSessionId() {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const created = `sess_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return `sess_${Math.random().toString(36).slice(2, 14)}`;
  }
}

function sendLogPayload(payload: Record<string, unknown>, useBeacon = false) {
  try {
    const json = JSON.stringify(payload);
    if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([json], { type: "application/json" });
      if (navigator.sendBeacon("/api/logs/collect", blob)) return;
    }
    void fetch("/api/logs/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // 로그 전송 실패가 화면 동작을 방해하지 않도록 무시
  }
}

export default function ServiceActivityTracker() {
  const pathname = usePathname();
  const prevPathRef = useRef<string | null>(null);
  const enteredAtRef = useRef<number>(Date.now());
  const activePathRef = useRef<string | null>(null);
  const flushedLeaveRef = useRef<boolean>(false);

  useEffect(() => {
    if (!pathname) return;
    const sessionId = getOrCreateSessionId();
    const now = Date.now();

    // 1) 직전 페이지에서 이동해 왔다면 직전 페이지 체류시간 기록
    if (activePathRef.current && activePathRef.current !== pathname && !flushedLeaveRef.current) {
      const dwellMs = Math.max(0, now - enteredAtRef.current);
      if (dwellMs >= 400) {
        sendLogPayload(
          {
            event: "page_leave",
            sessionId,
            path: activePathRef.current,
            prevPath: prevPathRef.current,
            dwellMs,
            meta: { nextPath: pathname },
          },
          true,
        );
      }
    }

    const fromPath = activePathRef.current;
    prevPathRef.current = fromPath;
    activePathRef.current = pathname;
    enteredAtRef.current = now;
    flushedLeaveRef.current = false;

    // 2) 현재 페이지 진입 기록 (이동 동선 prevPath → path 포함)
    sendLogPayload({
      event: "page_enter",
      sessionId,
      path: pathname,
      prevPath: fromPath,
      meta: {
        referrer:
          !fromPath && typeof document !== "undefined" && document.referrer
            ? document.referrer.slice(0, 200)
            : null,
      },
    });
  }, [pathname]);

  // 탭 닫기·앱 전환 시 현재 머문 시간 유실 없이 전송
  useEffect(() => {
    const flushLeave = () => {
      if (!activePathRef.current || flushedLeaveRef.current) return;
      const dwellMs = Math.max(0, Date.now() - enteredAtRef.current);
      if (dwellMs < 400) return;
      flushedLeaveRef.current = true;
      sendLogPayload(
        {
          event: "page_leave",
          sessionId: getOrCreateSessionId(),
          path: activePathRef.current,
          prevPath: prevPathRef.current,
          dwellMs,
          meta: { reason: "exit_or_hide" },
        },
        true,
      );
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushLeave();
      } else if (document.visibilityState === "visible" && flushedLeaveRef.current) {
        // 다시 탭으로 돌아왔을 때 체류시간 새로 측정
        enteredAtRef.current = Date.now();
        flushedLeaveRef.current = false;
      }
    };

    window.addEventListener("pagehide", flushLeave);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", flushLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return null;
}
