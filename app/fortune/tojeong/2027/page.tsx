"use client";

import { useState } from "react";
import { openTojeongView, TOJEONG_VIEWS, useTojeongView } from "../../../lib/fortune/tojeong-navigation";
import { sampleReading } from "./sample";
import styles from "./Tojeong.module.css";

export default function Tojeong2027Page() {
  const view = useTojeongView();
  const [month, setMonth] = useState(3);
  const [areaIndex, setAreaIndex] = useState(0);
  const reading = sampleReading.months[month - 1];
  const area = sampleReading.areas[areaIndex];

  return (
    <article className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroContent}>
          <h1>2027년 토정비결</h1>
          <p className={styles.year}>정미년 · 붉은 양의 해</p>
          <p className={styles.headline}>{sampleReading.headline}</p>
        </div>
        <span className={styles.example}>예시 풀이</span>
      </header>

      <nav aria-label="토정비결 결과 메뉴" className={styles.nav}>
        {TOJEONG_VIEWS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => openTojeongView(id)}>
            {label}
          </button>
        ))}
      </nav>

      {view === "year" && (
        <section className={styles.resultSection} aria-labelledby="annual-title">
          <h2 id="annual-title">올해 총운</h2>
          <div className={styles.readingCard}>
            <div className={styles.cardLabel}>올해의 한 문장</div>
            <div className={styles.cardBody}>
              <h3>{sampleReading.headline}</h3>
              <p>{sampleReading.yearly}</p>
            </div>
          </div>
          <div className={styles.notable}>
            <h3>눈여겨볼 달</h3>
            <div className={styles.areaChoices}>
              {sampleReading.notableMonths.map((value) => (
                <button key={value} type="button" onClick={() => { setMonth(value); openTojeongView("months"); }}>
                  음력 {value}월 보기 <span aria-hidden="true">→</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {view === "months" && (
        <section className={styles.resultSection} aria-labelledby="monthly-title">
          <div className={styles.headingRow}>
            <h2 id="monthly-title">열두 달의 흐름</h2>
            <span>음력 기준</span>
          </div>
          <div className={styles.timelineScroll}>
            <ol className={styles.timeline} aria-label="음력 월 선택">
              {sampleReading.months.map(({ title }, index) => {
                const value = index + 1;
                const selected = month === value;
                return (
                  <li key={value}>
                    <button type="button" className={styles.month}
                      aria-label={`음력 ${value}월`} aria-pressed={selected}
                      aria-controls="monthly-reading" title={title}
                      onClick={() => setMonth(value)}>
                      {selected && <span className={styles.selected} aria-hidden="true">선택</span>}
                      <span className={styles.dot} aria-hidden="true" />
                      <span>{value}월</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <div id="monthly-reading" className={styles.readingCard} aria-live="polite" aria-atomic="true">
            <div className={styles.cardLabel}>음력 {month}월</div>
            <div className={styles.cardBody}>
              <h3>{reading.title}</h3>
              <p>{reading.detail}</p>
            </div>
          </div>
        </section>
      )}

      {view === "areas" && (
        <section className={styles.resultSection} aria-labelledby="areas-title">
          <h2 id="areas-title">분야별 운세</h2>
          <div className={styles.areaChoices} role="group" aria-label="운세 분야 선택">
            {sampleReading.areas.map(({ label }, index) => (
              <button key={label} type="button" aria-pressed={areaIndex === index}
                aria-controls="area-reading" onClick={() => setAreaIndex(index)}>
                {label}
              </button>
            ))}
          </div>
          <div id="area-reading" className={styles.readingCard} aria-live="polite" aria-atomic="true">
            <div className={styles.cardLabel}>분야별 풀이</div>
            <div className={styles.cardBody}><h3>{area.label}</h3><p>{area.detail}</p></div>
          </div>
        </section>
      )}
    </article>
  );
}
