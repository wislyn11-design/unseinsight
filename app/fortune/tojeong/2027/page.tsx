"use client";

import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { loadActiveSajuChart } from "../../../lib/saju/chart-storage";
import { openTojeongView, TOJEONG_VIEWS, useTojeongView } from "../../../lib/fortune/tojeong-navigation";
import { ReadingRateLimitError, useProgressiveReading } from "../../../lib/fortune/use-progressive-reading";
import { annotateTojeongTerms } from "../../../lib/fortune/tojeong-term-guide";
import { TOJEONG_SIGNAL_GUIDE } from "../../../lib/fortune/tojeong-signal-guide";
import styles from "./Tojeong.module.css";
import MonthlyRemedyCard, { type MonthlyRemedyData } from "./MonthlyRemedyCard";

const categories = [
  { key: "wealth", label: "재물" },
  { key: "work", label: "일·사업" },
  { key: "love", label: "애정·관계" },
  { key: "home", label: "가정·생활" },
] as const;

const yearlySections = [
  { key: "bigFlow", label: "올해의 큰 흐름" },
  { key: "firstHalf", label: "상반기 흐름" },
  { key: "secondHalf", label: "하반기 흐름" },
] as const;

type Category = (typeof categories)[number]["key"];
type Reason = { reason?: string; evidenceLabels?: string[] };
type Text = { text: string } & Reason;
type Month = { monthId: string; body: string } & Reason;
const annualKeys = ["coreSentence", "bigFlow", "firstHalf", "secondHalf"] as const;
const monthKeys = Array.from({ length: 12 }, (_, index) => `2027-${String(index + 1).padStart(2, "0")}`);
type Section = string;
type TransitSignal = { code: string; label: string; tone: "positive" | "neutral" | "caution"; basis: string; guidance: string };
type Timing = {
  annualSignals?: TransitSignal[];
  monthBasis: string;
  periods: { monthId: string; month: number; start: { term: string; month: number; day: number; hour: number; minute: number }; signals?: TransitSignal[]; remedy?: MonthlyRemedyData }[];
};
type Result = Timing & {
  success: true;
  warning?: string;
  provisional?: boolean;
  reading: Partial<{
    yearlyOverview: Record<"coreSentence" | (typeof yearlySections)[number]["key"], Text>;
    categories: Record<Category, { opportunity: Text; caution: Text }>;
    months: Month[];
  }>;
};

async function requestTojeong<T>(chartId: string, method: "POST" | "DELETE", section?: Section, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/fortune/tojeong", {
    method, signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chartId, section }),
  });
  if (response.redirected || response.status === 401 || response.status === 403) {
    throw new Error("로그인 상태를 확인한 뒤 다시 시도해 주세요.");
  }
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json().catch(() => null) : null;
  if (response.status === 429) {
    const value = response.headers.get("retry-after");
    const retryAt = value && /^\d+$/.test(value) ? Date.now() + Number(value) * 1000
      : (value ? Date.parse(value) : NaN);
    throw new ReadingRateLimitError(
      typeof data?.error === "string" ? data.error : "풀이 요청이 몰렸습니다. 잠시 후 다시 시도해 주세요.",
      Number.isFinite(retryAt) ? retryAt : Date.now() + 15_000,
    );
  }
  if (response.ok && data?.success === true) {
    if (method === "DELETE") return data;
    if (section && Array.isArray(data.periods)) {
      if (section === "signals" && Array.isArray(data.annualSignals)) return data;
      const reading = data.reading;
      if (reading?.yearlyOverview?.[section] || reading?.categories?.[section] ||
          reading?.months?.[0]?.monthId === section) return data;
    }
  }
  if (!response.ok && typeof data?.error === "string" && data.error.trim()) throw new Error(data.error);
  if (response.status === 404 || response.status === 405) {
    throw new Error(`토정비결 API에 접근할 수 없습니다 (HTTP ${response.status}). app/api/fortune/tojeong/route.js가 적용되었는지 확인해 주세요.`);
  }

  if (!data) {
    throw new Error(`토정비결 API에서 풀이 응답을 받지 못했습니다 (HTTP ${response.status}). 서버 로그를 확인해 주세요.`);
  }
  throw new Error("토정비결 풀이 응답이 올바르지 않습니다.");
}

function fetchSection(chartId: string, section: Section, signal?: AbortSignal) {
  return requestTojeong<Result>(chartId, "POST", section, signal);
}

// Positive signals are opportunities; caution and neutral (movement) signals are risks to steer around.
const isFavorable = (tone: TransitSignal["tone"]) => tone === "positive";

function SignalPill({ label, tone }: Pick<TransitSignal, "label" | "tone">) {
  return <span className={`${styles.signalPill} ${isFavorable(tone) ? styles.pillFavorable : styles.pillCaution}`}>{label}</span>;
}

const ANNUAL_SIGNAL_GROUPS = [
  { key: "favorable", className: styles.signalCardFavorable, title: "올해 밀고 나가야 할 운", tag: "기회", intro: "올해  당신에게 힘을 실어 주는 흐름이에요. 망설이기보다 먼저 손을 내밀어 붙잡으세요.", match: isFavorable },
  { key: "caution", className: styles.signalCardCaution, title: "올해 피해 가야 할 운", tag: "주의", intro: "올해 발목을 잡기 쉬운 흐름이에요. 문제가 생기기 쉬운 상황을 미리 알아 두고 대처하세요.", match: (tone: TransitSignal["tone"]) => !isFavorable(tone) },
] as const;

function AnnualSignalGroups({ signals }: { signals?: TransitSignal[] }) {
  if (!signals?.length) return null;
  return <div className={styles.signalCards}>
    {ANNUAL_SIGNAL_GROUPS.map(({ key, className, title, tag, intro, match }) => {
      const items = signals.filter(({ tone }) => match(tone));
      return items.length ? <section key={key} className={`${styles.signalCard} ${className}`} aria-label={`${title} (${tag})`}>
        <h3 className={styles.signalCardTitle}>{title} <span>{tag}</span></h3>
        <p className={styles.signalCardIntro}>{intro}</p>
        <ul className={styles.signalItems}>
          {items.map(({ code, label, tone, guidance }) => (
            <li key={code}>
              <SignalPill label={label} tone={tone} />
              <p>{TOJEONG_SIGNAL_GUIDE[code] ?? guidance}</p>
            </li>
          ))}
        </ul>
      </section> : null;
    })}
  </div>;
}

function ReadingReason({ items }: { items: { label: string; entry?: Reason }[] }) {
  const available = items.filter(({ entry }) => entry?.reason || entry?.evidenceLabels?.length);
  return (
    <details className={styles.readingReason}>
      <summary>당신의 사주로 토정비결을 이렇게 풀이했어요</summary>
      {available.length === 0 && <p>풀이가 준비되면 여기에 명리 근거가 표시됩니다.</p>}
      {available.map(({ label, entry }) => (
        <div key={label} className={styles.reasonEntry}>
          <h3>{label}</h3>
          {entry?.reason && <p>{annotateTojeongTerms(entry.reason)}</p>}
          {!!entry?.evidenceLabels?.length && <p>참고한 근거 · {entry.evidenceLabels.join(" · ")}</p>}
        </div>
      ))}
    </details>
  );
}

export default function Tojeong2027Page() {
  const view = useTojeongView();
  const [monthIndex, setMonthIndex] = useState(0);
  const [category, setCategory] = useState<Category>("wealth");
  const [timing, setTiming] = useState<Timing>();
  const [chartId, setChartId] = useState("");
  const [profileName, setProfileName] = useState("");
  const [starting, setStarting] = useState(true);
  const [reload, setReload] = useState(0);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [needsChart, setNeedsChart] = useState(false);
  const progress = useProgressiveReading(fetchSection);
  const { start } = progress;
  const lifecycle = useRef<AbortController | null>(null);
  const { sections, loading } = progress;
  const selected = view === "months" ? monthKeys[monthIndex] : category;
  const desired = view === "year" ? annualKeys : [selected];
  const next = desired.find(key => !sections[key]);
  const [clock, setClock] = useState(() => Date.now());
  const retryAt = Math.max(0, ...Object.values(sections).map(state =>
    state?.status === "error" ? state.retryAt ?? 0 : 0));
  useEffect(() => {
    if (retryAt <= clock) return;
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(1, retryAt - Date.now() + 1));
    return () => window.clearTimeout(timer);
  }, [retryAt, clock]);
  useEffect(() => {
    if (starting || resetting || loading || !chartId || !next || retryAt > clock) return;
    void start(chartId, [next], lifecycle.current?.signal);
  }, [starting, resetting, loading, chartId, next, retryAt, clock, start, lifecycle]);

  function result(key: string) {
    const state = sections[key];
    return state?.status === "ready" ? state.value : undefined;
  }
  function status(key: string, label: string) {
    const state = sections[key];
    if (state?.status === "ready") return state.value.warning && <p role="status">{state.value.warning}</p>;
    if (state?.status === "error") return <div className={styles.areaChoices}>
      <p role="alert">{label} · {state.message}</p>
      <button type="button" disabled={loading || resetting || retryAt > clock}
        onClick={() => void start(chartId, [key], lifecycle.current?.signal)}>이 항목 다시 시도</button>
    </div>;
    if (state?.status === "loading" || key === next) return <p role="status">{label} 풀이를 준비하고 있습니다.</p>;      
    return null;
  }
  const summary = result("coreSentence")?.reading.yearlyOverview?.coreSentence;
  const monthly = result(monthKeys[monthIndex]);
  const month = monthly?.reading.months?.[0];
  const period = (timing ?? monthly)?.periods[monthIndex];
  const monthlyRemedy = period?.remedy ?? monthly?.periods[monthIndex]?.remedy;
  const area = result(category)?.reading.categories?.[category];

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    const { signal } = controller;
    async function loadReading() {
      setStarting(true);
      setError("");
      setNeedsChart(false);
      try {
        const entry = await loadActiveSajuChart({ requirePersisted: true, requireAuthenticated: true, signal });
        if (signal.aborted) return;
        if (!entry?.chartId) {
          setNeedsChart(true);
          return;
        }
        setChartId(entry.chartId);
        const currentChartId = entry.chartId;
        void requestTojeong<Timing>(currentChartId, "POST", "signals", signal)
          .then(data => { if (!signal.aborted) setTiming(data); })
          .catch(() => { /* Reading responses also include timing and badges. */ });
        const name = entry.birthProfile?.profileName?.trim();
        setProfileName(name && name !== "내 사주" ? name : "");

      } catch (cause) {
        if (signal.aborted) return;
        setError(cause instanceof SyntaxError
          ? "저장된 만세력 조회 API의 응답이 올바르지 않습니다."
          : cause instanceof Error ? cause.message : "풀이를 불러오지 못했습니다.");
      } finally {
        if (!signal.aborted) setStarting(false);
      }
    }
    void loadReading();
    return () => controller.abort();
  }, [reload, start]);

  async function deleteReading() {
    if (!chartId || !window.confirm("현재 선택한 만세력의 2027년 토정비결을 삭제할까요? 삭제된 풀이는 복구할 수 없습니다.")) return;
    setResetting(true);
    setError("");
    setNotice("");
    setNeedsChart(false);
    try {
      await requestTojeong(chartId, "DELETE");
      progress.clear();
      setTiming(undefined);
      setMonthIndex(0);
      setCategory("wealth");
      setNotice("저장된 풀이를 삭제했습니다. 올해 총운부터 다시 풀이합니다.");
      setStarting(true);
      setReload((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "저장된 풀이를 삭제하지 못했습니다.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <article className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroContent}>
          <h1>2027년 토정비결</h1>
          <p className={styles.year}>정미년 · 붉은 양의 해</p>
          <p className={styles.headline}>내 만세력으로 읽는 2027년 신년운세</p>
        </div>
      </header>


      <div className={styles.resultSection}>
        {view === "year" && (
          <div className={styles.annualHeading}>
            <h2 id="annual-title">{profileName ? `${profileName}님의 올해 총운` : "올해 총운"}</h2>
            {chartId && (
              <button type="button" className={styles.deleteButton} onClick={deleteReading}
                disabled={starting || progress.loading || resetting}>
                {resetting ? "삭제 중…" : "저장된 풀이 삭제"}
              </button>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {error && !chartId && !starting && <div className={styles.areaChoices}>
          <button type="button" onClick={() => setReload((value) => value + 1)}>다시 시도</button>
        </div>}
        {needsChart && <div className={styles.areaChoices}>
          <Link href="/saju/input">사주정보 입력하기</Link>
        </div>}
        {notice && view === "year" && <p role="status">{notice}</p>}
        {starting && !needsChart && <p role="status">저장된 만세력을 확인하고 있습니다.</p>}
      </div>

      <nav aria-label="토정비결 결과 메뉴" className={styles.nav}>
        {TOJEONG_VIEWS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => openTojeongView(id)}>{label}</button> 
        ))}
      </nav>

      {view === "year" && chartId && (
        <section className={styles.resultSection} aria-labelledby="annual-title">
          {summary?.text && (
            <div className={styles.annualSummary}>
              <p className={styles.annualSummaryLabel}>올해의 핵심 한 문장</p>
              <p className={styles.annualSummaryText}>{summary.text}</p>
            </div>
          )}
          <AnnualSignalGroups signals={(timing ?? result("coreSentence") ?? result("bigFlow"))?.annualSignals} />        
          {status("coreSentence", "올해의 한 문장")}
          {yearlySections.map(({ key, label }) => {
            const entry = result(key)?.reading.yearlyOverview?.[key];
            return <div key={key} className={styles.readingCard}>
              <h3 className={styles.cardLabel}>{label}</h3>
              <div className={styles.cardBody}>
                {entry?.text && <p style={{ whiteSpace: "pre-line" }}>{entry.text}</p>}
                {result(key)?.provisional && <div className={styles.areaChoices}>
                  <p>만세력 근거로 먼저 정리한 요약입니다.</p>
                  <button type="button" disabled={loading || resetting || retryAt > clock}
                    onClick={() => void start(chartId, [key], lifecycle.current?.signal)}>상세 풀이 다시 시도</button>   
                </div>}
                {status(key, label)}
                {!sections[key] && key !== next && <p>앞선 풀이가 끝나면 이어서 불러옵니다.</p>}
                {sections[key]?.status === "ready" && !entry?.text && (
                  <button type="button" disabled={loading || resetting || retryAt > clock}
                    onClick={() => void start(chartId, [key], lifecycle.current?.signal)}>이 항목 다시 시도</button>     
                )}
              </div>
            </div>;
          })}
          <ReadingReason items={[
            { label: "올해의 한 문장", entry: summary },
            ...yearlySections.map(({ key, label }) => ({ label, entry: result(key)?.reading.yearlyOverview?.[key] })),   
          ]} />
        </section>
      )}

      {view === "months" && chartId && (
        <section className={styles.resultSection} aria-labelledby="monthly-title">
          <div className={styles.headingRow}>
            <h2 id="monthly-title">열두 달의 흐름</h2>
            <span>{(timing ?? monthly)?.monthBasis}</span>
          </div>
          <div className={styles.timelineScroll}>
            <ol className={styles.timeline} aria-label="절기월 선택">
              {monthKeys.map((monthId, index) => {
                const selected = index === monthIndex;
                return (
                  <li key={monthId}>
                    <button type="button" className={styles.month} aria-pressed={selected}
                      aria-controls="monthly-reading" onClick={() => setMonthIndex(index)}>
                      {selected && <span className={styles.selected} aria-hidden="true">선택</span>}
                      <span className={styles.dot} aria-hidden="true" />
                      <span>{index + 1}월</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          {status(monthKeys[monthIndex], `${monthIndex + 1}월`)}
          {month && period && <div id="monthly-reading" className={styles.readingCard} aria-live="polite" aria-atomic="true">
            <div className={`${styles.cardLabel} ${styles.monthLabel}`}>
              <span>{period.month}월 · {period.start.term}</span>
              {!!period.signals?.length && <span className={styles.monthSignals} aria-label={`${period.month}월의 핵심 시그널`}>
                {period.signals.slice(0, 2).map(({ code, label, tone }) => <SignalPill key={code} label={label} tone={tone} />)}
              </span>}
            </div>
            <div className={styles.cardBody}>
              <h3>{period.start.month}월 {period.start.day}일 {period.start.hour}:{String(period.start.minute).padStart(2, "0")} 시작</h3>
              <p>{month.body}</p>
            </div>
          </div>}
          <ReadingReason key={monthIndex} items={[{ label: `${monthIndex + 1}월`, entry: month }]} />
          {monthlyRemedy && <MonthlyRemedyCard key={monthlyRemedy.monthId} data={monthlyRemedy} />}
        </section>
      )}

      {view === "areas" && chartId && (
        <section className={styles.resultSection} aria-labelledby="areas-title">
          <h2 id="areas-title">분야별 운세</h2>
          <div className={styles.areaChoices} role="group" aria-label="운세 분야 선택">
            {categories.map(({ key, label }) => (
              <button key={key} type="button" aria-pressed={category === key} aria-controls="area-reading"
                onClick={() => setCategory(key)}>{label}</button>
            ))}
          </div>
          {status(category, categories.find(item => item.key === category)!.label)}
          {area && <div id="area-reading" aria-live="polite">
            <div className={styles.readingCard}>
              <h3 className={styles.cardLabel}>활용할 기회</h3>
              <div className={styles.cardBody}>
                <p>{area.opportunity.text}</p>
              </div>
            </div>
            <div className={styles.readingCard}>
              <h3 className={styles.cardLabel}>살펴볼 점</h3>
              <div className={styles.cardBody}>
                <p>{area.caution.text}</p>
              </div>
            </div>
          </div>}
          <ReadingReason key={category} items={[
            { label: "활용할 기회", entry: area?.opportunity },
            { label: "살펴볼 점", entry: area?.caution },
          ]} />
        </section>
      )}
    </article>
  );
}
