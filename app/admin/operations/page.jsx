
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import OperationsShell, { OperationsIcon, useOperator } from "./OperationsShell";
import styles from "./Operations.module.css";

const ranges = [7, 30, 90];
const numberFormat = new Intl.NumberFormat("ko-KR");
const totals = [
  ["visitors", "오늘 방문자", "명", "members"],
  ["signups", "신규 가입", "명", "signup"],
  ["fortune_views", "운세 조회", "회", "spark"],
  ["pending", "상담 대기", "건", "consult"],
];

function VisitorChart({ rows }) {
  const step = Math.max(1, Math.ceil(Math.max(...rows.map((row) => Number(row.visitors))) / 4));
  const points = rows.map((row, index) => ({
    x: (index / Math.max(1, rows.length - 1)) * 800,
    y: 160 - (Number(row.visitors) / (step * 4)) * 160,
  }));
  const labels = Array.from({ length: Math.min(7, rows.length) }, (_, index) =>
    rows[Math.round(index * (rows.length - 1) / Math.max(1, Math.min(7, rows.length) - 1))].day.slice(5).replace("-", "."));
  const line = points.map(({ x, y }) => `${x},${y}`).join(" ");

  return (
    <div className={styles.chart} aria-label="일별 방문자 그래프">
      <div className={styles.axis} aria-hidden="true">
        {[4, 3, 2, 1, 0].map((index) => <span key={index}>{numberFormat.format(step * index)}</span>)}
      </div>
      <div className={styles.plot}>
        <svg viewBox="0 0 800 160" preserveAspectRatio="none" role="img"
          aria-label={rows.map(({ day, visitors }) => `${day} ${visitors}명`).join(", ")}>
          {[0, 40, 80, 120, 160].map((y) => (
            <line key={y} x1="0" x2="800" y1={y} y2={y} stroke="#26334b" vectorEffect="non-scaling-stroke" />
          ))}
          <polygon points={`0,160 ${line} 800,160`} fill="rgb(110 231 183 / .12)" />
          <polyline points={line} fill="none" stroke="#79eec0" strokeWidth="2.5"
            strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className={styles.dates} aria-hidden="true">
          {labels.map((label) => <span key={label}>{label}</span>)}
        </div>
      </div>
    </div>
  );
}

export default function OperationsPage() {
  const access = useOperator();
  const { db, status, consultLink } = access;
  const [days, setDays] = useState(7);
  const [report, setReport] = useState({ days: null, rows: [], error: false });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (status !== "ready") return;
    const controller = new AbortController();

    async function loadReport() {
      try {
        const { data, error } = await db.rpc("operations_summary", { p_days: days }).abortSignal(controller.signal);
        if (error) throw error;
        if (!controller.signal.aborted) setReport({ days, rows: data ?? [], error: false });
      } catch {
        if (!controller.signal.aborted) setReport({ days, rows: [], error: true });
      }
    }

    void loadReport();
    return () => controller.abort();
  }, [db, status, days, retry]);

  const today = report.rows.at(-1);
  const chartReady = report.days === days && report.rows.length > 0;
  const chartError = report.days === days && report.error;

  return (
    <OperationsShell section="overview" title="운영 현황" access={access}>
      <div className={styles.metrics}>
        {totals.map(([key, label, unit, icon]) => (
          <section key={key} className={styles.panel}>
            <div className={styles.metricLabel}><OperationsIcon name={icon} />{label}</div>
            <strong>{today?.[key] == null ? "—" : `${numberFormat.format(today[key])}${unit}`}</strong>
          </section>
        ))}
      </div>
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <h2>일별 방문자 추이</h2>
          <div className={styles.range} role="group" aria-label="방문자 그래프 기간">
            {ranges.map((range) => (
              <button key={range} type="button" aria-pressed={range === days} onClick={() => setDays(range)}>
                최근 {range}일
              </button>
            ))}
          </div>
        </div>
        {chartReady ? <VisitorChart rows={report.rows} /> : <div className={styles.placeholder}>
          <p role="status">{chartError ? "운영 통계를 불러오지 못했습니다." : "운영 통계를 불러오는 중입니다."}</p>
          {chartError && <button type="button" className={styles.button} onClick={() => {
            setReport({ days: null, rows: [], error: false });
            setRetry((value) => value + 1);
          }}>다시 시도</button>}
        </div>}
      </section>
      <div className={`${styles.panel} ${styles.consultRow}`}>
        <strong><OperationsIcon name="consult" />상담 대기 {today?.pending == null ? "—" : `${numberFormat.format(today.pending)}건`}</strong>
        <Link className={styles.button} href={consultLink}>상담 관리로 이동 <span aria-hidden="true">›</span></Link>
      </div>
    </OperationsShell>
  );
}
