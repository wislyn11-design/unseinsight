"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import styles from "./DailyFortuneWait.module.css";

export const WAIT_BUCKET = "fortune-wait-media";
export const WAIT_TABLE = "fortune_wait_content";
export const DEFAULT_STORY = {
  title: "발밑의 한 걸음",
  body: "안개가 짙은 날에는 길 끝이 보이지 않습니다. 그래도 발밑의 돌 하나는 보입니다. 오늘 끝까지 내다보기 어려운 일이 있다면, 지금 할 수 있는 한 걸음은 무엇인지 생각해 보세요.",
  image_path: null,
};

export function waitImage(db, path) {
  return path
    ? db.storage.from(WAIT_BUCKET).getPublicUrl(path).data.publicUrl
    : "/fortune/dawn-pond.webp";
}

export function DailyFortuneWaitCard({ title, body, image, status, preview = false }) {
  const [failedImage, setFailedImage] = useState(null);
  const source = failedImage === image ? "/fortune/dawn-pond.webp" : image;
  return (
    <section className={styles.card} aria-label={preview ? "대기 화면 미리보기" : "오늘의 운세 대기 화면"}>
      <img className={styles.image} src={source} alt="" onError={() => setFailedImage(image)} />
      <div className={styles.shade} />
      <div className={styles.content}>
        <p className={styles.status} role={preview ? undefined : "status"}>
          <span className={styles.dot} aria-hidden="true" />
          {status || "오늘의 운세를 준비하고 있어요"}
        </p>
        <h2>{title || "이야기 제목"}</h2>
        <p className={styles.story}>{body || "이야기를 입력하면 여기에 표시됩니다."}</p>
      </div>
    </section>
  );
}

export default function DailyFortuneWait({ status }) {
  const [story, setStory] = useState({ ...DEFAULT_STORY, image: "/fortune/dawn-pond.webp" });

  useEffect(() => {
    const controller = new AbortController();
    async function loadStory() {
      try {
        const db = createClient();
        const { data, error } = await db.from(WAIT_TABLE).select("title,body,image_path")
          .eq("section", "today").abortSignal(controller.signal).maybeSingle();
        if (data && !error && !controller.signal.aborted) {
          setStory({ ...data, image: waitImage(db, data.image_path) });
        }
      } catch {
        // The bundled story remains available if the content request fails.
      }
    }
    void loadStory();
    return () => controller.abort();
  }, []);

  return <DailyFortuneWaitCard {...story} status={status} />;
}
