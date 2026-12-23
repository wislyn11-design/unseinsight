"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import VipMoonPortal from "@/app/consult/VipMoonPortal";
import styles from "./DragonHero.module.css";

const assetRoot = "/brand/dragon-hero";

export default function DragonHero() {
  const videoRef = useRef<HTMLVideoElement>(null);

  const tryPlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    if (video.paused) {
      void video.play().catch(() => {
        // 브라우저 자동재생 정책 시 포스터 유지 후 사용자 상호작용 시 재생
      });
    }
  }, []);

  useEffect(() => {
    tryPlay();

    const onVisibility = () => {
      if (document.visibilityState === "visible") tryPlay();
    };
    const onFirstInteract = () => {
      tryPlay();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onFirstInteract, { once: true, passive: true });
    window.addEventListener("keydown", onFirstInteract, { once: true, passive: true });

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onFirstInteract);
      window.removeEventListener("keydown", onFirstInteract);
    };
  }, [tryPlay]);

  return (
    <section className={styles.hero} aria-labelledby="dragon-hero-title">
      <div
        className={styles.artwork}
        data-dragon-artwork="true"
        style={{ pointerEvents: "none" }}
      >
        <video
          ref={videoRef}
          className={styles.video}
          src={`${assetRoot}/loop.mp4`}
          poster={`${assetRoot}/poster.webp`}
          preload="auto"
          autoPlay
          muted
          playsInline
          loop
          disablePictureInPicture
          tabIndex={-1}
          aria-hidden="true"
          onLoadedData={tryPlay}
          onCanPlay={tryPlay}
          style={{ pointerEvents: "none" }}
        />
      </div>

      <div className={styles.content}>
        <h1 id="dragon-hero-title" className={styles.title}>
          내 삶의 흐름을
          <br />
          이해하는 가장 쉬운 방법
        </h1>
        <Link className={styles.cta} href="/saju/input">
          <span className={styles.ctaLabel}>무료로 사주 보기</span>
          <span className={styles.ctaArrow} aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ width: 20, height: 20, display: "block" }}
            >
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </span>
        </Link>
      </div>

      {/* 메인 페이지 보름달 위 완전 무표시 VIP 비밀 상담 입구 */}
      <VipMoonPortal posterSrc={`${assetRoot}/poster.webp`} loginNextPath="/home" />
    </section>
  );
}
