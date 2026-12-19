"use client";

import { useEffect } from "react";
import { loadActiveSajuChart } from "@/app/lib/saju/chart-storage";

export default function HomePrewarmer() {
  useEffect(() => {
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        const entry = await loadActiveSajuChart({
          requirePersisted: true,
          requireAuthenticated: true,
        });
        const chartId = entry?.chartId;
        if (cancelled || !chartId) return;

        const sessionKey = `unseinsight:prewarmed:v1:${chartId}`;
        if (sessionStorage.getItem(sessionKey) === "1") return;
        sessionStorage.setItem(sessionKey, "1");

        // 인기 무료 메뉴 순차 백그라운드 사전 생성 (이미 30일 캐시가 있으면 0.2초 만에 통과)
        const jobs = [
          {
            url: "/api/fortune/wealth",
            body: { mode: "lifetime", chartId },
          },
          {
            url: "/api/fortune/wealth",
            body: { mode: "timing", chartId },
          },
          {
            url: "/api/fortune/career",
            body: {
              mode: "analyze",
              chartId,
              topicTitle: "평생 직업사주 · 적성 찾기",
              answers: [],
              skipped: true,
            },
          },
        ];

        for (const job of jobs) {
          if (cancelled) break;
          await fetch(job.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(job.body),
          }).catch(() => {});
        }
      } catch {
        // 백그라운드 작업 실패는 화면에 영향을 주지 않음
      }
    }, 1500); // /home 렌더링 직후 1.5초 뒤 조용히 시작

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return null;
}
