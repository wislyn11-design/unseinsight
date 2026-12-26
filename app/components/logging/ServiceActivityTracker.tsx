"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const SESSION_STORAGE_KEY = "unseinsight:logSessionId";
const LAST_ACTIVITY_STORAGE_KEY = "unseinsight:logLastActivityAt";
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30분 무활동 시 활동 세션 자동 종료
const ACTIVITY_THROTTLE_MS = 10 * 1000; // 마우스·스크롤 감지 쓰로틀 (10초)

function createNewSessionId() {
  try {
    return `sess_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  } catch {
    return `sess_${Math.random().toString(36).slice(2, 14)}`;
  }
}

function getOrRotateSessionId(forceNew = false) {
  if (typeof window === "undefined") return "";
  try {
    const now = Date.now();
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    const lastActive = Number(window.sessionStorage.getItem(LAST_ACTIVITY_STORAGE_KEY) || "0");
    const isExpired = lastActive > 0 && now - lastActive >= IDLE_TIMEOUT_MS;

    if (!forceNew && existing && !isExpired) {
      window.sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
      return existing;
    }

    const created = createNewSessionId();
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    window.sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
    return created;
  } catch {
    return createNewSessionId();
  }
}

function clearStoredSession() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
  } catch {
    // 무시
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
  const lastActivityAtRef = useRef<number>(Date.now());
  const lastThrottleAtRef = useRef<number>(0);
  const activePathRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string>("");
  const flushedLeaveRef = useRef<boolean>(false);
  const idleEndedRef = useRef<boolean>(false);

  // 페이지 진입·이동 감지
  useEffect(() => {
    if (!pathname) return;
    const now = Date.now();
    const wasIdle = idleEndedRef.current;

    // 1) 직전 페이지에서 이동해 왔다면 직전 페이지 체류시간 기록
    if (activePathRef.current && activePathRef.current !== pathname && !flushedLeaveRef.current) {
      const endRef = Math.min(now, lastActivityAtRef.current + IDLE_TIMEOUT_MS);
      const dwellMs = Math.max(0, endRef - enteredAtRef.current);
      if (dwellMs >= 400) {
        sendLogPayload(
          {
            event: "page_leave",
            sessionId: sessionIdRef.current || getOrRotateSessionId(false),
            path: activePathRef.current,
            prevPath: prevPathRef.current,
            dwellMs,
            meta: { nextPath: pathname, reason: "navigate" },
          },
          true,
        );
      }
    }

    const sessionId = getOrRotateSessionId(wasIdle);
    sessionIdRef.current = sessionId;

    const fromPath = wasIdle ? null : activePathRef.current;
    prevPathRef.current = fromPath;
    activePathRef.current = pathname;
    enteredAtRef.current = now;
    lastActivityAtRef.current = now;
    flushedLeaveRef.current = false;
    idleEndedRef.current = false;

    // 2) 현재 페이지 진입 기록 (이동 동선 prevPath → path 포함)
    sendLogPayload({
      event: "page_enter",
      sessionId,
      path: pathname,
      prevPath: fromPath,
      meta: {
        reason: wasIdle ? "session_resumed" : "page_enter",
        referrer:
          !fromPath && typeof document !== "undefined" && document.referrer
            ? document.referrer.slice(0, 200)
            : null,
      },
    });
  }, [pathname]);

  // 30분 무활동 자동 세션 종료 + 탭 닫기/전환 시 이탈 기록
  useEffect(() => {
    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const flushLeave = (reason: "exit_or_hide" | "idle_timeout") => {
      if (!activePathRef.current || flushedLeaveRef.current) return;
      const now = Date.now();
      const baseEnd = reason === "idle_timeout" ? lastActivityAtRef.current : now;
      const dwellMs = Math.max(0, baseEnd - enteredAtRef.current);
      flushedLeaveRef.current = true;

      if (reason === "idle_timeout" || dwellMs >= 400) {
        sendLogPayload(
          {
            event: "page_leave",
            sessionId: sessionIdRef.current || getOrRotateSessionId(false),
            path: activePathRef.current,
            prevPath: prevPathRef.current,
            dwellMs: Math.max(400, dwellMs),
            meta:
              reason === "idle_timeout"
                ? { reason: "idle_timeout", idleMinutes: 30 }
                : { reason: "exit_or_hide" },
          },
          true,
        );
      }

      if (reason === "idle_timeout") {
        idleEndedRef.current = true;
        sessionIdRef.current = "";
        clearStoredSession();
      }
    };

    const scheduleIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        flushLeave("idle_timeout");
      }, IDLE_TIMEOUT_MS);
    };

    const handleUserActivity = () => {
      const now = Date.now();

      // 30분 무활동으로 이미 세션이 끊긴 뒤 다시 움직이면 새 세션으로 재시작
      if (idleEndedRef.current && activePathRef.current) {
        const freshSessionId = getOrRotateSessionId(true);
        sessionIdRef.current = freshSessionId;
        enteredAtRef.current = now;
        lastActivityAtRef.current = now;
        lastThrottleAtRef.current = now;
        flushedLeaveRef.current = false;
        idleEndedRef.current = false;
        sendLogPayload({
          event: "page_enter",
          sessionId: freshSessionId,
          path: activePathRef.current,
          prevPath: null,
          meta: { reason: "session_resumed" },
        });
        scheduleIdleTimer();
        return;
      }

      if (now - lastThrottleAtRef.current < ACTIVITY_THROTTLE_MS) return;
      lastThrottleAtRef.current = now;
      lastActivityAtRef.current = now;
      try {
        window.sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
      } catch {
        // 무시
      }
      scheduleIdleTimer();
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushLeave("exit_or_hide");
      } else if (document.visibilityState === "visible") {
        const now = Date.now();
        const awayMs = now - lastActivityAtRef.current;
        if (awayMs >= IDLE_TIMEOUT_MS) {
          // 30분 이상 자리를 비웠다가 돌아오면 새 세션으로 전환
          idleEndedRef.current = false;
          const freshSessionId = getOrRotateSessionId(true);
          sessionIdRef.current = freshSessionId;
          enteredAtRef.current = now;
          lastActivityAtRef.current = now;
          flushedLeaveRef.current = false;
          if (activePathRef.current) {
            sendLogPayload({
              event: "page_enter",
              sessionId: freshSessionId,
              path: activePathRef.current,
              prevPath: null,
              meta: { reason: "session_resumed" },
            });
          }
        } else if (flushedLeaveRef.current) {
          enteredAtRef.current = now;
          lastActivityAtRef.current = now;
          flushedLeaveRef.current = false;
        }
        scheduleIdleTimer();
      }
    };

    const handlePageHide = () => flushLeave("exit_or_hide");

    scheduleIdleTimer();
    window.addEventListener("pointerdown", handleUserActivity, { passive: true });
    window.addEventListener("keydown", handleUserActivity, { passive: true });
    window.addEventListener("scroll", handleUserActivity, { passive: true });
    window.addEventListener("touchstart", handleUserActivity, { passive: true });
    window.addEventListener("mousemove", handleUserActivity, { passive: true });
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      window.removeEventListener("pointerdown", handleUserActivity);
      window.removeEventListener("keydown", handleUserActivity);
      window.removeEventListener("scroll", handleUserActivity);
      window.removeEventListener("touchstart", handleUserActivity);
      window.removeEventListener("mousemove", handleUserActivity);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return null;
}
