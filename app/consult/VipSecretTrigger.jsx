"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { createClient } from "../lib/supabase/client";
import { LoginModal } from "../components/layout/login-modal";
import Consult from "./Consult";
import MessengerWindow from "./MessengerWindow";

export default function VipSecretTrigger({ compact = false } = {}) {
  const router = useRouter();
  const [mode, setMode] = useState("closed");
  const [loginOpen, setLoginOpen] = useState(false);
  const trigger = useRef(null);
  const [userId, setUserId] = useState(null);
  const [role, setRole] = useState(null);

  useEffect(() => {
    const db = createClient();
    let mounted = true;

    db.auth.getSession().then(({ data }) => {
      if (mounted) setUserId(data?.session?.user?.id ?? null);
    });

    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
      if (!session) setMode("closed");
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let live = true;
    setMode("closed");
    setRole(null);

    if (userId) {
      const db = createClient();
      async function checkRole() {
        const { data, error } = await db
          .from("dosa_chat_advisers")
          .select("user_id")
          .eq("user_id", userId)
          .eq("active", true)
          .maybeSingle();
        if (!live || error) return;
        setRole({ id: userId, adviser: Boolean(data) });
        if (
          typeof window !== "undefined" &&
          sessionStorage.getItem("consult-return") === window.location.pathname
        ) {
          sessionStorage.removeItem("consult-return");
          if (!data) setMode("open");
        }
      }
      checkRole();
    }

    return () => {
      live = false;
    };
  }, [userId]);

  const customer = Boolean(userId && role?.id === userId && !role.adviser);
  const isAdviser = Boolean(userId && role?.id === userId && role.adviser);

  const close = useCallback(() => {
    setMode("closed");
    trigger.current?.focus();
  }, []);

  const handleOpen = () => {
    if (!userId) {
      if (typeof window !== "undefined") {
        sessionStorage.setItem("consult-return", window.location.pathname);
      }
      setLoginOpen(true);
      return;
    }
    if (isAdviser) {
      router.push("/consult/me");
      return;
    }
    setMode("open");
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={handleOpen}
        aria-label="운세인사이트 삼원 심볼"
        aria-expanded={mode === "open"}
        className={`group inline-flex shrink-0 items-center justify-center rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C89B3C] ${
          compact
            ? "h-8 px-1.5 hover:bg-[#F5F6FA] active:scale-95"
            : "h-9 px-2 hover:bg-slate-100/80 active:scale-95"
        }`}
      >
        <svg
          width={compact ? 22 : 26}
          height={compact ? 10 : 12}
          viewBox="0 0 26 10"
          fill="none"
          aria-hidden="true"
          className="text-[#94A3B8] transition-colors duration-200 group-hover:text-[#C89B3C]"
        >
          <circle cx="4" cy="5" r="2.2" stroke="currentColor" strokeWidth="1.45" />
          <circle cx="13" cy="5" r="2.2" fill="currentColor" />
          <circle cx="22" cy="5" r="2.2" stroke="currentColor" strokeWidth="1.45" />
        </svg>
      </button>

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        nextPath={
          typeof window === "undefined"
            ? "/home"
            : window.location.pathname + window.location.search
        }
      />

      {customer && mode !== "closed" && (
        <MessengerWindow
          key={userId}
          title="운세인사이트 · 상담 메신저"
          minimized={mode === "min"}
          onMinimize={() => setMode("min")}
          onClose={close}
        >
          <Consult
            view="customer"
            embedded
            onRequestComplete={close}
            visible={mode === "open"}
          />
        </MessengerWindow>
      )}

      {customer &&
        mode === "min" &&
        typeof document !== "undefined" &&
        createPortal(
          <button
            type="button"
            className="vipRestore"
            onClick={() => setMode("open")}
          >
            도사님 상담 열기
          </button>,
          document.body,
        )}
    </>
  );
}
