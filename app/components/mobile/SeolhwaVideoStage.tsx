"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const VIDEO_SOURCES = {
  intro: "/images/mobile/seolhwa-intro-v1.mp4",
  idle: "/images/mobile/seolhwa-idle-loop.mp4",
  poster: "/images/mobile/guide-character.png",
} as const;

type VideoPhase = "intro" | "idle" | "fallback";

type SeolhwaVideoStageProps = {
  isLoggedIn: boolean;
  onStartFunnel: () => void;
  onRequireLogin: () => void;
};

export default function SeolhwaVideoStage({
  isLoggedIn,
  onStartFunnel,
  onRequireLogin,
}: SeolhwaVideoStageProps) {
  const introVideoRef = useRef<HTMLVideoElement | null>(null);
  const idleVideoRef = useRef<HTMLVideoElement | null>(null);
  const autoMutedFallbackRef = useRef(false);

  const [phase, setPhase] = useState<VideoPhase>("intro");
  const [isMuted, setIsMuted] = useState(false);

  // 1) 진입 시 소리 켜진 상태(유음)로 자동재생 우선 시도 -> 브라우저 차단 시 무음 자동재생 폴백
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setPhase("fallback");
      return;
    }

    const introEl = introVideoRef.current;
    if (!introEl) return;

    let cancelled = false;

    const startIntro = async () => {
      try {
        introEl.muted = false;
        await introEl.play();
        if (!cancelled) {
          autoMutedFallbackRef.current = false;
          setIsMuted(false);
        }
      } catch {
        if (cancelled) return;
        // 새로고침·외부 링크 직입·iOS 정책 등으로 유음 자동재생이 차단되면 무음으로 자동재생
        try {
          introEl.muted = true;
          autoMutedFallbackRef.current = true;
          setIsMuted(true);
          await introEl.play();
        } catch {
          if (!cancelled) {
            setPhase("fallback");
          }
        }
      }
    };

    void startIntro();

    return () => {
      cancelled = true;
      introEl.pause();
      introEl.muted = true;
      idleVideoRef.current?.pause();
    };
  }, []);

  const stopAllAudio = () => {
    if (introVideoRef.current) {
      introVideoRef.current.pause();
      introVideoRef.current.muted = true;
    }
    setIsMuted(true);
  };

  // 인트로 종료 또는 건너뛰기 -> 대기 루프(idle)로 크로스페이드 + 하단 CTA 노출
  const switchToIdle = () => {
    if (phase === "idle") return;

    stopAllAudio();

    const idleEl = idleVideoRef.current;
    if (idleEl) {
      idleEl.currentTime = 0;
      idleEl.muted = true;
      idleEl.play().catch(() => {
        setPhase("fallback");
      });
    }

    setPhase("idle");
  };

  // 소리끄기 / 소리켜기 토글
  const handleToggleSound = () => {
    const introEl = introVideoRef.current;
    if (!introEl || phase !== "intro") return;

    if (isMuted) {
      // 브라우저 차단으로 무음 시작했던 경우에만 처음부터 또렷하게 들리도록 되감기
      if (autoMutedFallbackRef.current && introEl.currentTime > 1.5) {
        introEl.currentTime = 0;
      }
      autoMutedFallbackRef.current = false;
      introEl.muted = false;
      introEl.play().catch(() => {});
      setIsMuted(false);
    } else {
      introEl.muted = true;
      setIsMuted(true);
    }
  };

  const isIntro = phase === "intro";

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[#0E1B33]">
      {/* 기본 포스터 / 폴백 레이어 */}
      <img
        src={VIDEO_SOURCES.poster}
        alt="운세인사이트 안내자 설화"
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_14%] ${
          phase === "fallback" ? "seolhwa-breathe" : ""
        }`}
      />

      {/* 대기 스마일 루프(idle, 4초 무음) 레이어 */}
      {phase !== "fallback" && (
        <video
          ref={idleVideoRef}
          src={VIDEO_SOURCES.idle}
          poster={VIDEO_SOURCES.poster}
          muted
          loop
          playsInline
          preload={phase === "idle" ? "auto" : "metadata"}
          onError={() => {
            if (phase === "idle") setPhase("fallback");
          }}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_14%] transition-opacity duration-500 ${
            phase === "idle" ? "z-[1] opacity-100" : "z-0 opacity-0"
          }`}
        />
      )}

      {/* 첫 번째 인사(v1) 레이어 */}
      {phase !== "fallback" && (
        <video
          ref={introVideoRef}
          src={VIDEO_SOURCES.intro}
          poster={VIDEO_SOURCES.poster}
          muted={isMuted}
          playsInline
          preload="auto"
          onEnded={switchToIdle}
          onError={() => switchToIdle()}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_14%] transition-opacity duration-500 ${
            isIntro ? "z-[2] opacity-100" : "z-0 opacity-0"
          }`}
        />
      )}

      {/* 인트로 중엔 상단만 옅게, 종료 후엔 하단 버튼 가독성 그라데이션 적용 */}
      <div
        className={`pointer-events-none absolute inset-0 z-[3] transition-opacity duration-500 ${
          isIntro ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "linear-gradient(180deg, rgba(14,27,51,0.34) 0%, rgba(14,27,51,0) 18%)",
        }}
      />
      <div
        className={`pointer-events-none absolute inset-0 z-[3] transition-opacity duration-500 ${
          isIntro ? "opacity-0" : "opacity-100"
        }`}
        style={{
          background:
            "linear-gradient(180deg, rgba(14,27,51,0.42) 0%, rgba(14,27,51,0.02) 20%, rgba(14,27,51,0) 64%, rgba(14,27,51,0.78) 84%, #0E1B33 100%)",
        }}
      />

      {/* 상단 영역 */}
      <div className="relative z-10 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        {isIntro ? (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleToggleSound}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/40 px-3.5 py-2 text-[13px] font-semibold text-white/95 backdrop-blur-md transition active:scale-95"
              aria-label={isMuted ? "소리켜기" : "소리끄기"}
            >
              <span aria-hidden="true">{isMuted ? "🔇" : "🔊"}</span>
              <span>{isMuted ? "소리켜기" : "소리끄기"}</span>
            </button>

            <button
              type="button"
              onClick={switchToIdle}
              className="rounded-full border border-white/20 bg-black/35 px-3.5 py-2 text-[13px] font-semibold text-white/95 backdrop-blur-md transition active:scale-95"
            >
              건너뛰기
            </button>
          </div>
        ) : (
          <header className="seolhwa-fade-up flex items-center justify-between">
            <Link
              href="/home"
              className="inline-flex items-center gap-1 rounded-full bg-black/30 px-3.5 py-2 text-[13px] font-semibold text-white/95 backdrop-blur-md active:bg-black/45"
            >
              <span aria-hidden="true">←</span>
              <span>홈으로</span>
            </Link>
            <span className="rounded-full border border-white/25 bg-black/25 px-3 py-1.5 text-[12px] font-bold tracking-tight text-[#F6DFA2] backdrop-blur-md">
              운세인사이트 · 설화
            </span>
          </header>
        )}
      </div>

      {/* 하단 CTA 영역: 인사말이 끝나거나 건너뛰기를 눌렀을 때만 표시 */}
      {!isIntro && (
        <div className="seolhwa-fade-up relative z-10 mx-auto w-full max-w-[480px] px-5 pb-[calc(22px+env(safe-area-inset-bottom))] pt-4">
          <p className="mb-3 text-center text-[13.5px] font-semibold text-white/90 drop-shadow">
            당신의 사주, <span className="text-[#F6D273]">편안하고 정확하게</span> 풀어드릴게요
          </p>

          <button
            type="button"
            onClick={onStartFunnel}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#F6C84C] px-5 py-4 text-[17px] font-extrabold text-[#10203D] shadow-[0_8px_24px_rgba(246,200,76,0.34)] transition active:scale-[0.98]"
          >
            <span>무료 사주 시작하기</span>
            <span aria-hidden="true">→</span>
          </button>

          {!isLoggedIn && (
            <button
              type="button"
              onClick={onRequireLogin}
              className="mt-2.5 block w-full py-1 text-center text-[13px] font-medium text-white/75 underline underline-offset-4 active:text-white"
            >
              이미 회원이신가요? 바로 로그인하기
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 2~5단계 상단 배너용 경량 대기 스마일 루프 (무음 · 폴백 안전)
 */
export function SeolhwaIdleBanner() {
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setUseFallback(true);
    }
  }, []);

  if (useFallback) {
    return (
      <img
        src={VIDEO_SOURCES.poster}
        alt="설화"
        className="seolhwa-breathe h-full w-full object-cover object-[50%_15%]"
      />
    );
  }

  return (
    <video
      src={VIDEO_SOURCES.idle}
      poster={VIDEO_SOURCES.poster}
      muted
      loop
      autoPlay
      playsInline
      preload="metadata"
      onError={() => setUseFallback(true)}
      className="h-full w-full object-cover object-[50%_15%]"
    />
  );
}