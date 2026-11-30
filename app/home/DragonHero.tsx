"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import styles from "./DragonHero.module.css";

const assetRoot = "/brand/dragon-hero";
const motionPreference = "(prefers-reduced-motion: reduce)";

function subscribeToMotionPreference(onChange: () => void) {
  const media = window.matchMedia(motionPreference);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(motionPreference).matches;
}

export default function DragonHero() {
  const reduceMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion, () => true);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    void video.play().catch(() => {
      // The poster remains visible when the browser blocks autoplay.
    });
  }, [reduceMotion]);

  return (
    <section className={styles.hero} aria-labelledby="dragon-hero-title">
      <div className={styles.artwork} aria-hidden="true">
        {reduceMotion ? null : (
          <video ref={videoRef} className={styles.video} src={`${assetRoot}/loop.mp4`}
            poster={`${assetRoot}/poster.webp`} autoPlay muted playsInline loop tabIndex={-1} />
        )}
      </div>
      <div className={styles.content}>
        <h1 id="dragon-hero-title">내 삶의 흐름을<br />이해하는 가장 쉬운 방법</h1>
        <Link className={styles.cta} href="/saju/input">
          무료로 사주 보기 <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}
