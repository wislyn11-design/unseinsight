"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/app/lib/supabase/client";

const SESSION_STORAGE_KEY = "unseinsight:logSessionId";
const ACTIVITY_LAST_AT_KEY = "unseinsight:logLastActivityAt";
const ADMIN_LAST_AT_KEY = "unseinsight:adminLastActivityAt";

// ① 모든 방문자 활동(로그) 세션 종료 기준: 10분 (로그아웃 없음, 나간 시간·체류시간만 마감)
const ACTIVITY_IDLE_MINUTES = 10;
const ACTIVITY_IDLE_MS = ACTIVITY_IDLE_MINUTES * 60 * 1000;

// ② 관리자 페이지(/admin/*) 자동 로그아웃 기준: 30분
const ADMIN_LOGOUT_MINUTES = 30;
const ADMIN_LOGOUT_MS = ADMIN_LOGOUT_MINUTES * 60 * 1000;

const ACTIVITY_THROTTLE_MS = 5 * 1000;

function isAdminPath(pathname: string | null | undefined) {
  return typeof pathname === "string" && pathname.startsWith("/admin");
}

function createNewSessionId() {
  try {
    return `sess_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  } catch {
    return `sess_${Math.random().toString(36).slice(2, 14)}`;
  }
}

function readTimestamp(key: string, includeLocal = true) {
  if (typeof window === "undefined") return 0;
  try {
    const sessVal = Number(window.sessionStorage.getItem(key) || "0");
    const localVal = includeLocal ? Number(window.localStorage.getItem(key) || "0") : 0;
    return Math.max(
      Number.isFinite(sessVal) ? sessVal : 0,
      Number.isFinite(localVal) ? localVal : 0,
    );
  } catch {
    return 0;
  }
}

function writeTimestamp(key: string, ts: number, includeLocal = true) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, String(ts));
    if (includeLocal) {
      window.localStorage.setItem(key, String(ts));
    }
  } catch {
    // 무시
  }
}

function getOrRotateSessionId(forceNew = false) {
  if (typeof window === "undefined") return "";
  try {
    const now = Date.now();
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    const lastActive = readTimestamp(ACTIVITY_LAST_AT_KEY, false);
    const isExpired = lastActive > 0 && now - lastActive >= ACTIVITY_IDLE_MS;

    if (!forceNew && existing && !isExpired) {
      writeTimestamp(ACTIVITY_LAST_AT_KEY, now, false);
      return existing;
    }

    const created = createNewSessionId();
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    writeTimestamp(ACTIVITY_LAST_AT_KEY, now, false);
    return created;
  } catch {
    return createNewSessionId();
  }
}

function clearStoredActivitySession() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(ACTIVITY_LAST_AT_KEY);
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
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [showAdminExpiredModal, setShowAdminExpiredModal] = useState(false);

  const isLoggedInRef = useRef<boolean>(false);
  const adminExpiredPendingRef = useRef<boolean>(false);
  const adminSigningOutRef = useRef<boolean>(false);

  const prevPathRef = useRef<string | null>(null);
  const enteredAtRef = useRef<number>(Date.now());
  const lastActivityAtRef = useRef<number>(Date.now());
  const lastAdminActivityAtRef = useRef<number>(Date.now());
  const lastThrottleAtRef = useRef<number>(0);
  const activePathRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string>("");
  const flushedLeaveRef = useRef<boolean>(false);
  const activityIdleEndedRef = useRef<boolean>(false);

  // 로그인 상태 동기화 (관리자 페이지 30분 자동 로그아웃 판별용)
  useEffect(() => {
    let active = true;

    const syncAuth = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!active) return;
        const loggedIn = Boolean(data?.user);
        isLoggedInRef.current = loggedIn;
        if (loggedIn) {
          adminExpiredPendingRef.current = false;
          setShowAdminExpiredModal(false);
        }
      } catch {
        // 무시
      }
    };

    void syncAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const loggedIn = Boolean(session?.user);
      isLoggedInRef.current = loggedIn;
      if (event === "SIGNED_IN" && loggedIn) {
        adminExpiredPendingRef.current = false;
        adminSigningOutRef.current = false;
        setShowAdminExpiredModal(false);
        const now = Date.now();
        lastActivityAtRef.current = now;
        lastAdminActivityAtRef.current = now;
        writeTimestamp(ACTIVITY_LAST_AT_KEY, now, false);
        writeTimestamp(ADMIN_LAST_AT_KEY, now, true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  // 페이지 진입·이동 감지
  useEffect(() => {
    if (!pathname) return;
    const now = Date.now();
    const wasIdle = activityIdleEndedRef.current;

    // 1) 직전 페이지에서 이동해 왔다면 직전 페이지 체류시간 기록
    if (activePathRef.current && activePathRef.current !== pathname && !flushedLeaveRef.current) {
      const endRef = Math.min(now, lastActivityAtRef.current + ACTIVITY_IDLE_MS);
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
    writeTimestamp(ACTIVITY_LAST_AT_KEY, now, false);
    flushedLeaveRef.current = false;
    activityIdleEndedRef.current = false;

    if (isAdminPath(pathname)) {
      lastAdminActivityAtRef.current = now;
      writeTimestamp(ADMIN_LAST_AT_KEY, now, true);
    } else {
      // 일반 페이지로 이동 시 관리자 만료 모달 상태 해제
      adminExpiredPendingRef.current = false;
      setShowAdminExpiredModal(false);
    }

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

  // ① 모든 방문자 10분 무활동 활동 세션 종료 (로그아웃 없음)
  // ② 관리자 페이지(/admin/*) 30분 무활동 자동 로그아웃 + 재로그인 안내 모달
  useEffect(() => {
    let activityTimer: ReturnType<typeof setTimeout> | null = null;
    let adminTimer: ReturnType<typeof setTimeout> | null = null;

    const closeActivitySessionOnly = () => {
      if (activityIdleEndedRef.current) return;
      const lastActive = Math.max(
        lastActivityAtRef.current,
        readTimestamp(ACTIVITY_LAST_AT_KEY, false),
      );
      const dwellMs = Math.max(400, Math.max(0, lastActive - enteredAtRef.current));
      const sid = sessionIdRef.current || "";

      activityIdleEndedRef.current = true;
      flushedLeaveRef.current = true;

      if (activePathRef.current) {
        sendLogPayload(
          {
            event: "page_leave",
            sessionId: sid,
            path: activePathRef.current,
            prevPath: prevPathRef.current,
            dwellMs,
            meta: { reason: "idle_timeout", idleMinutes: ACTIVITY_IDLE_MINUTES },
          },
          true,
        );
      }

      sessionIdRef.current = "";
      clearStoredActivitySession();
    };

    const resumeActivitySessionIfEnded = () => {
      if (!activityIdleEndedRef.current || !activePathRef.current) return;
      const now = Date.now();
      const freshSessionId = getOrRotateSessionId(true);
      sessionIdRef.current = freshSessionId;
      enteredAtRef.current = now;
      lastActivityAtRef.current = now;
      writeTimestamp(ACTIVITY_LAST_AT_KEY, now, false);
      flushedLeaveRef.current = false;
      activityIdleEndedRef.current = false;

      sendLogPayload({
        event: "page_enter",
        sessionId: freshSessionId,
        path: activePathRef.current,
        prevPath: null,
        meta: { reason: "session_resumed" },
      });
    };

    const expireAdminSession = async (showModalImmediately: boolean) => {
      if (!isAdminPath(activePathRef.current)) return;

      closeActivitySessionOnly();

      if (adminExpiredPendingRef.current) {
        if (showModalImmediately) setShowAdminExpiredModal(true);
        return;
      }

      if (!isLoggedInRef.current || adminSigningOutRef.current) return;

      adminSigningOutRef.current = true;
      adminExpiredPendingRef.current = true;

      sendLogPayload(
        {
          category: "security",
          severity: "info",
          event: "auth.session_timeout",
          sessionId: sessionIdRef.current || null,
          path: activePathRef.current || "/admin",
          meta: {
            idleMinutes: ADMIN_LOGOUT_MINUTES,
            reason: "admin_idle_timeout",
            scope: "admin",
          },
        },
        true,
      );

      try {
        await supabase.auth.signOut();
      } catch {
        // 무시
      } finally {
        isLoggedInRef.current = false;
        adminSigningOutRef.current = false;
      }

      if (showModalImmediately) {
        setShowAdminExpiredModal(true);
      }
    };

    const flushPageHide = () => {
      if (!activePathRef.current || flushedLeaveRef.current) return;
      const dwellMs = Math.max(0, Date.now() - enteredAtRef.current);
      if (dwellMs < 400) return;
      flushedLeaveRef.current = true;
      sendLogPayload(
        {
          event: "page_leave",
          sessionId: sessionIdRef.current || getOrRotateSessionId(false),
          path: activePathRef.current,
          prevPath: prevPathRef.current,
          dwellMs,
          meta: { reason: "exit_or_hide" },
        },
        true,
      );
    };

    const scheduleTimers = () => {
      if (activityTimer) clearTimeout(activityTimer);
      activityTimer = setTimeout(() => {
        const lastAct = Math.max(
          lastActivityAtRef.current,
          readTimestamp(ACTIVITY_LAST_AT_KEY, false),
        );
        const remaining = ACTIVITY_IDLE_MS - (Date.now() - lastAct);
        if (remaining > 1500) {
          lastActivityAtRef.current = lastAct;
          activityTimer = setTimeout(closeActivitySessionOnly, remaining);
          return;
        }
        closeActivitySessionOnly();
      }, ACTIVITY_IDLE_MS);

      if (adminTimer) clearTimeout(adminTimer);
      if (isAdminPath(activePathRef.current)) {
        adminTimer = setTimeout(() => {
          if (!isAdminPath(activePathRef.current)) return;
          const sharedAdminLast = Math.max(
            lastAdminActivityAtRef.current,
            readTimestamp(ADMIN_LAST_AT_KEY, true),
          );
          const remaining = ADMIN_LOGOUT_MS - (Date.now() - sharedAdminLast);
          if (remaining > 1500) {
            lastAdminActivityAtRef.current = sharedAdminLast;
            adminTimer = setTimeout(() => {
              void expireAdminSession(false);
            }, remaining);
            return;
          }
          void expireAdminSession(false);
        }, ADMIN_LOGOUT_MS);
      }
    };

    const checkAndBlockIfAdminExpired = (event?: Event) => {
      if (!isAdminPath(activePathRef.current)) return false;

      const target = event?.target as HTMLElement | null;
      if (target?.closest?.("[data-session-expired-modal='true']")) {
        return false;
      }

      if (adminExpiredPendingRef.current) {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        setShowAdminExpiredModal(true);
        return true;
      }

      const sharedAdminLast = Math.max(
        lastAdminActivityAtRef.current,
        readTimestamp(ADMIN_LAST_AT_KEY, true),
      );
      if (
        isLoggedInRef.current &&
        sharedAdminLast > 0 &&
        Date.now() - sharedAdminLast >= ADMIN_LOGOUT_MS
      ) {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        void expireAdminSession(true);
        return true;
      }

      return false;
    };

    const recordActiveTouch = () => {
      const now = Date.now();
      if (activityIdleEndedRef.current) {
        resumeActivitySessionIfEnded();
      } else if (now - lastThrottleAtRef.current < ACTIVITY_THROTTLE_MS) {
        return;
      }

      lastThrottleAtRef.current = now;
      lastActivityAtRef.current = now;
      writeTimestamp(ACTIVITY_LAST_AT_KEY, now, false);

      if (isAdminPath(activePathRef.current)) {
        lastAdminActivityAtRef.current = now;
        writeTimestamp(ADMIN_LAST_AT_KEY, now, true);
      }

      scheduleTimers();
    };

    const handleInteractiveAttempt = (event: Event) => {
      if (checkAndBlockIfAdminExpired(event)) return;
      recordActiveTouch();
    };

    const handlePassiveActivity = () => {
      if (adminExpiredPendingRef.current && isAdminPath(activePathRef.current)) return;

      if (isAdminPath(activePathRef.current) && isLoggedInRef.current) {
        const sharedAdminLast = Math.max(
          lastAdminActivityAtRef.current,
          readTimestamp(ADMIN_LAST_AT_KEY, true),
        );
        if (sharedAdminLast > 0 && Date.now() - sharedAdminLast >= ADMIN_LOGOUT_MS) {
          void expireAdminSession(false);
          return;
        }
      }

      recordActiveTouch();
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushPageHide();
        return;
      }

      if (document.visibilityState === "visible") {
        const now = Date.now();

        // 관리자 페이지에서 30분 이상 자리를 비웠다 돌아오면 자동 로그아웃 + 안내 모달
        if (isAdminPath(activePathRef.current)) {
          const sharedAdminLast = Math.max(
            lastAdminActivityAtRef.current,
            readTimestamp(ADMIN_LAST_AT_KEY, true),
          );
          if (adminExpiredPendingRef.current) {
            setShowAdminExpiredModal(true);
            return;
          }
          if (
            isLoggedInRef.current &&
            sharedAdminLast > 0 &&
            now - sharedAdminLast >= ADMIN_LOGOUT_MS
          ) {
            void expireAdminSession(true);
            return;
          }
        }

        // 일반 페이지는 로그아웃 없이 10분 경과 시 새 활동 세션으로만 자연스럽게 이어감
        const awayMs = now - lastActivityAtRef.current;
        if (awayMs >= ACTIVITY_IDLE_MS) {
          activityIdleEndedRef.current = true;
          resumeActivitySessionIfEnded();
        } else if (flushedLeaveRef.current) {
          enteredAtRef.current = now;
          lastActivityAtRef.current = now;
          writeTimestamp(ACTIVITY_LAST_AT_KEY, now, false);
          flushedLeaveRef.current = false;
        }

        if (isAdminPath(activePathRef.current)) {
          lastAdminActivityAtRef.current = now;
          writeTimestamp(ADMIN_LAST_AT_KEY, now, true);
        }

        scheduleTimers();
      }
    };

    scheduleTimers();
    window.addEventListener("click", handleInteractiveAttempt, true);
    window.addEventListener("keydown", handleInteractiveAttempt, true);
    window.addEventListener("pointerdown", handlePassiveActivity, { passive: true });
    window.addEventListener("scroll", handlePassiveActivity, { passive: true });
    window.addEventListener("touchstart", handlePassiveActivity, { passive: true });
    window.addEventListener("mousemove", handlePassiveActivity, { passive: true });
    window.addEventListener("pagehide", flushPageHide);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (activityTimer) clearTimeout(activityTimer);
      if (adminTimer) clearTimeout(adminTimer);
      window.removeEventListener("click", handleInteractiveAttempt, true);
      window.removeEventListener("keydown", handleInteractiveAttempt, true);
      window.removeEventListener("pointerdown", handlePassiveActivity);
      window.removeEventListener("scroll", handlePassiveActivity);
      window.removeEventListener("touchstart", handlePassiveActivity);
      window.removeEventListener("mousemove", handlePassiveActivity);
      window.removeEventListener("pagehide", flushPageHide);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [supabase, pathname]);

  const handleConfirmRelogin = () => {
    adminExpiredPendingRef.current = false;
    setShowAdminExpiredModal(false);
    router.push("/home");
  };

  const handleReloadPage = () => {
    adminExpiredPendingRef.current = false;
    setShowAdminExpiredModal(false);
    window.location.reload();
  };

  if (!showAdminExpiredModal) return null;

  return (
    <div
      data-session-expired-modal="true"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-expired-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        backgroundColor: "rgba(15, 23, 42, 0.58)",
        backdropFilter: "blur(3px)",
        fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "460px",
          borderRadius: "20px",
          backgroundColor: "#ffffff",
          border: "1.5px solid #dce5f3",
          padding: "30px 28px 26px",
          boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
          color: "#132240",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: "54px",
            height: "54px",
            margin: "0 auto 16px",
            borderRadius: "999px",
            backgroundColor: "#edf3ff",
            color: "#2158dc",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "26px",
            fontWeight: 800,
          }}
          aria-hidden="true"
        >
          ⏱
        </div>
        <h2
          id="session-expired-title"
          style={{
            margin: 0,
            fontSize: "23px",
            fontWeight: 800,
            color: "#102650",
            letterSpacing: "-0.02em",
          }}
        >
          관리자 세션이 종료되었습니다
        </h2>
        <p
          style={{
            margin: "14px 0 0",
            fontSize: "18px",
            lineHeight: 1.65,
            color: "#344054",
            fontWeight: 600,
            wordBreak: "keep-all",
          }}
        >
          오랫동안 요청이 없어서 세션이 종료되었습니다.
          <br />
          다시 로그인해 주세요.
        </p>
        <p
          style={{
            margin: "10px 0 0",
            fontSize: "14.5px",
            color: "#667085",
          }}
        >
          (보안을 위해 관리자 페이지는 {ADMIN_LOGOUT_MINUTES}분 이상 활동이 없으면 자동 로그아웃됩니다.)
        </p>
        <div
          style={{
            marginTop: "24px",
            display: "flex",
            gap: "10px",
            justifyContent: "center",
          }}
        >
          <button
            type="button"
            onClick={handleReloadPage}
            style={{
              flex: 1,
              height: "48px",
              borderRadius: "12px",
              border: "1px solid #cdd8ec",
              backgroundColor: "#ffffff",
              color: "#475467",
              fontSize: "16.5px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            현재 화면 새로고침
          </button>
          <button
            type="button"
            autoFocus
            onClick={handleConfirmRelogin}
            style={{
              flex: 1.4,
              height: "48px",
              borderRadius: "12px",
              border: 0,
              backgroundColor: "#2158dc",
              color: "#ffffff",
              fontSize: "17px",
              fontWeight: 800,
              cursor: "pointer",
              boxShadow: "0 6px 16px rgba(33, 88, 220, 0.25)",
            }}
          >
            다시 로그인하기
          </button>
        </div>
      </div>
    </div>
  );
}
