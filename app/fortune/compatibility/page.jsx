"use client";

import { useEffect, useRef, useState } from "react";
import { COMPATIBILITY_VIEWS, compatibilityHref, useCompatibilityView } from "../../lib/fortune/compatibility-navigation";
import { compatibilityStrengthSummary, getCompatibilityPresentation } from "../../lib/fortune/compatibility-reading.js";
import { analyzeCompatibility } from "../../lib/fortune/compatibility.js";
import { withCompatibilityParticle as particle } from "../../lib/fortune/compatibility-particles.js";
import { createClient } from "@/app/lib/supabase/client";
import {
  compatibilityRelations as relations, compatibilityPeopleEndpoint, compatibilityHistoryEndpoint,
  compatibilityDuplicateMessage, normalizeCompatibilityPair, normalizeCompatibilityPerson,
  normalizeSavedCompatibility, readCompatibilityResponse,
  compatibilityReadingEndpoint, compatibilityReasonPrefix,
} from "../../lib/fortune/compatibility-history.js";
import {
  clearActiveSajuChart,
  createStoredSajuChart,
  deleteSajuProfile,
  loadSajuChartById,
  persistActiveSajuChart,
  readActiveSajuChart,
} from "@/app/lib/saju/chart-storage";
import { enrichDaeunSinsal } from "@/app/lib/saju/transit-sinsal-adapter";
import styles from "./Compatibility.module.css";

const readingLoadingMessage = "두 분의 궁합 풀이를 쓰고 있어요. 30초~1분 정도 걸려요.";

const romance = relation => ["배우자", "연인"].includes(relation);

async function readBirth(values) {
  const name = String(values.get("name")).trim();
  if (!name) throw new Error("이름 또는 별칭을 입력해 주세요.");
  const [year, month, day] = String(values.get("birthDate")).split("-").map(Number);
  if (!Number.isInteger(year) || year < 1900 || year > 2099 || !Number.isInteger(month)
    || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 31) {
    throw new Error("생년월일을 YYYY-MM-DD 형식으로 입력해 주세요.");
  }
  const calType = values.get("calType");
  if (calType === "양력") {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
      throw new Error("달력에 있는 생년월일을 입력해 주세요.");
    }
  } else if (day > 30) {
    throw new Error("음력 날짜는 30일까지 입력할 수 있습니다.");
  }
  const unknownTime = values.has("unknownTime");
  const time = String(values.get("time") || "");
  const gender = values.get("gender");
  const isLeap = calType === "음력" && values.has("isLeap");
  const yajasi = !unknownTime && values.has("yajasi");
  const response = await fetch("/api/saju", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      year, month, day, gender, calType,
      isLeap,
      isLeapMonth: isLeap,
      hour: unknownTime ? 12 : Number(time.slice(0, 2)),
      hourInput: unknownTime ? "" : time.replace(":", ""),
      yajasi,
    }),
  });
  const result = await readCompatibilityResponse(response, "만세력을 불러오지 못했어요.");
  if (result.success !== true || !result.saju) {
    throw new Error("만세력을 불러오지 못했습니다. 입력한 생년월일과 윤달 여부를 확인해 주세요.");
  }
  return {
    id: crypto.randomUUID(),
    name,
    gender,
    relation: values.get("relation"),
    birth: { date: String(values.get("birthDate")), calType, time, unknownTime, isLeap, yajasi },
    chart: { ...result, unknownTime },
    rawSaju: result.saju,
  };
}

function BirthForm({ onSave, current, onCancel, selfExists, busy, setBusy, accountEpoch }) {
  const [calendar, setCalendar] = useState(current?.birth.calType ?? "양력");
  const [date, setDate] = useState(current?.birth.date ?? "");
  const [unknown, setUnknown] = useState(current?.birth.unknownTime ?? false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    if (values.get("relation") === "본인" && selfExists) {
      setError("본인은 한 명만 등록할 수 있습니다. 목록에서 기존 본인 사주의 수정 버튼을 눌러주세요.");
      return;
    }
    const epoch = accountEpoch.current;
    setBusy(true);
    setError("");
    try {
      const entry = await readBirth(values);
      if (epoch === accountEpoch.current) await onSave(entry);
    } catch (cause) {
      if (epoch === accountEpoch.current) setError(cause instanceof TypeError || cause instanceof SyntaxError
        ? "만세력 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." : cause.message);
    } finally {
      if (epoch === accountEpoch.current) setBusy(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={submit} autoComplete="off">
      <fieldset disabled={busy}>
        <div className={styles.fields}>
          <label className={styles.field}>
            <span>이름 또는 별명</span>
            <input name="name" autoFocus={Boolean(current)} maxLength={24} required placeholder="예: 지우" defaultValue={current?.name} />
          </label>
          <label className={styles.field}>
            <span>나와의 관계</span>
            <select name="relation" defaultValue={current?.relation ?? ""} required>
              <option value="" disabled>관계 선택</option>
              {relations.map(relation => <option key={relation} disabled={relation === "본인" && selfExists}>{relation}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>성별</span>
            <select name="gender" defaultValue={current?.gender ?? "여"}>
              <option value="여">여성</option>
              <option value="남">남성</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>양력 · 음력</span>
            <select name="calType" value={calendar} onChange={event => setCalendar(event.target.value)}>
              <option>양력</option>
              <option>음력</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>생년월일</span>
            {calendar === "양력"
              ? <input name="birthDate" type="date" min="1900-01-01" max="2099-12-31" value={date} onChange={event => setDate(event.target.value)} required />
              : <input name="birthDate" type="text" pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}" title="YYYY-MM-DD" placeholder="예: 1990-05-10" value={date} onChange={event => setDate(event.target.value)} required />}
          </label>
          <label className={styles.field}>
            <span>태어난 시간</span>
            <input name="time" type="time" defaultValue={current?.birth.time} disabled={unknown} required={!unknown} />
          </label>
        </div>

        <div className={styles.formFooter}>
          <div className={styles.options}>
            <label className={styles.checkPill}>
              <input name="unknownTime" type="checkbox" checked={unknown} onChange={event => setUnknown(event.target.checked)} />
              <span>태어난 시간 모름</span>
            </label>
            {calendar === "음력" && (
              <label className={styles.checkPill}>
                <input name="isLeap" type="checkbox" defaultChecked={current?.birth.isLeap} />
                <span>윤달</span>
              </label>
            )}
            {!unknown && (
              <label className={styles.checkPill}>
                <input name="yajasi" type="checkbox" defaultChecked={current?.birth.yajasi} />
                <span>야자시 적용</span>
              </label>
            )}
          </div>
          <div className={styles.formButtons}>
            {onCancel && (
              <button className={styles.secondary} type="button" onClick={onCancel}>
                수정 취소
              </button>
            )}
            <button className={styles.primary} type="submit">
              {busy ? "만세력 계산 중…" : current ? "수정 내용 저장" : "+ 사주 추가"}
            </button>
          </div>
        </div>
      </fieldset>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </form>
  );
}

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
});

function pairTitle(names) {
  return `${particle(names[0], "와/과")} ${names[1]} 궁합`;
}

function relationTone(relation) {
  if (relation === "본인") return "self";
  if (romance(relation)) return "rose";
  if (["자녀", "부모"].includes(relation)) return "gold";
  return "blue";
}

function GenderIcon({ female }) {
  return (
    <span role="img" aria-label={female ? "여성" : "남성"} className={styles.gender}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        {female && <path className={styles.avatarHair} d="M13 27C12 13 17 7 24 7s12 6 11 20c0 4 2 6 4 9H9c2-3 4-5 4-9Z" />}
        <path className={styles.avatarShirt} d="M4 48v-5c1-8 10-12 20-12s19 4 20 12v5Z" />
        <path className={styles.avatarSkin} d="M20 28h8v6c-2 4-6 4-8 0Z" />
        <path className={styles.avatarSkin} d="M15 18c0-6 4-9 9-9s9 3 9 9v4c0 7-4 11-9 11s-9-4-9-11Z" />
        {female
          ? <path className={styles.avatarHair} d="M13 21C11 12 17 7 24 7s13 5 11 15c-4-1-7-4-9-8-3 4-7 6-13 7Z" />
          : <path className={styles.avatarHair} d="M15 22c-5-7 0-14 7-14 5-3 12 1 12 7l-1 7-3-6c-4 1-7 1-11-1Z" />}
      </svg>
    </span>
  );
}

function ScoreRing({ score, grade }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  return (
    <div className={styles.scoreBox}>
      <div className={styles.scoreRingWrap}>
        <svg className={styles.scoreSvg} viewBox="0 0 120 120" aria-hidden="true">
          <circle className={styles.scoreTrack} cx="60" cy="60" r={radius} />
          <circle
            className={styles.scoreProgress}
            cx="60"
            cy="60"
            r={radius}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className={styles.scoreCenter}>
          <strong>{clamped}</strong>
          <span>점</span>
        </div>
      </div>
      <span className={styles.scoreGrade}>{grade}</span>
    </div>
  );
}

function savedStrengths(analysis) {
  if (analysis.basis) return analysis.basis.dayStrengths;
  return analysis.sections.find(section => section.id === "temperament")?.sentences.slice(0, 2).map(sentence => ({
    strength: sentence.match(/‘([^’]+)’/)?.[1],
  })) ?? [];
}

function CompatibilityResult({ reading, onSave, saveStatus }) {
  const { names, analysis, unknownTime } = reading;
  const { grade, titles } = getCompatibilityPresentation(analysis.relationBadge.replace(/ 궁합$/, ""), analysis.score);
  const strengths = savedStrengths(analysis);
  const goodPoint = compatibilityStrengthSummary(strengths.map(item => item.strength)) || analysis.goodPoint;

  return (
    <article className={styles.inlineResult}>
      <div className={styles.reportHero}>
        <div className={styles.reportHeroMain}>
          <div className={styles.reportHeroTop}>
            <span className={styles.heroRelationBadge}>{analysis.relationBadge}</span>
            <span className={styles.heroPairName}>{pairTitle(names)}</span>
            {onSave && (
              <button
                type="button"
                onClick={() => onSave(reading)}
                className={styles.heroSaveBtn}
                disabled={["saving", "saved"].includes(saveStatus?.state)}
              >
                {saveStatus?.state === "saving" ? "저장 중…"
                  : saveStatus?.state === "saved" ? "저장 완료"
                    : saveStatus?.state === "error" ? "다시 저장" : "결과 저장"}
              </button>
            )}
          </div>
          <h3 className={styles.reportHeadline}>{analysis.headline}</h3>
          <p className={styles.reportSummary}>{analysis.summary}</p>
        </div>
        <ScoreRing score={analysis.score} grade={grade} />
      </div>

      {saveStatus?.message && <p className={styles.saveStatus} role="status">{saveStatus.message}</p>}

      <dl className={styles.keywords}>
        <div className={styles.keywordCard} data-accent="good">
          <dt><span className={styles.keywordDot} aria-hidden="true" />잘 맞는 점</dt>
          <dd>{goodPoint}</dd>
        </div>
        <div className={styles.keywordCard} data-accent="adjust">
          <dt><span className={styles.keywordDot} aria-hidden="true" />맞춰갈 점</dt>
          <dd>{analysis.adjustPoint}</dd>
        </div>
        <div className={styles.keywordCard} data-accent="action">
          <dt><span className={styles.keywordDot} aria-hidden="true" />함께 해볼 일</dt>
          <dd>{analysis.togetherAction}</dd>
        </div>
      </dl>

      <div className={styles.reading}>
        <div className={styles.readingHeading}>
          <h3>자세한 궁합 풀이</h3>
          <p>항목을 눌러 두 분의 기운 흐름을 자세히 살펴보세요.</p>
        </div>
        <div className={styles.sectionList}>
          {analysis.sections.map((section, index) => (
            <details key={section.id} className={styles.sectionCard} open={index === 0}>
              <summary className={styles.sectionSummary}>
                <span className={styles.sectionIndex}>{String(index + 1).padStart(2, "0")}</span>
                <span className={styles.sectionTitleText}>{section.title || titles[index]}</span>
                <span className={styles.sectionChevron} aria-hidden="true" />
              </summary>
              <div className={styles.sectionBody}>
                {section.subtitle && <p className={styles.sectionSubtitle}>{section.subtitle}</p>}
                {section.sentences.map((sentence, sentenceIdx) => sentence.startsWith(compatibilityReasonPrefix)
                  ? (
                    <div key={sentenceIdx} className={styles.sectionReason}>
                      <strong>이렇게 풀이했어요</strong>
                      <p>{sentence.slice(compatibilityReasonPrefix.length)}</p>
                    </div>
                  )
                  : <p key={sentenceIdx} className={styles.sectionParagraph}>{sentence}</p>)}
              </div>
            </details>
          ))}
        </div>
        {unknownTime && (
          <p className={styles.note}>출생 시간이 미상인 분의 시주는 분석에서 제외하고 연·월·일주 중심으로 풀이했습니다.</p>
        )}
      </div>

      <CompatibilityBasis reading={reading} strengths={strengths} />
    </article>
  );
}

function CompatibilityBasis({ reading, strengths }) {
  const { names, analysis: { basis } } = reading;
  const availableStrengths = strengths.flatMap(({ stem, strength }, index) =>
    strength ? [`${names[index]}${stem ? `(${stem})` : ""} · ${strength}`] : []
  );
  return (
    <section className={styles.resultBasis}>
      <div className={styles.basisHeading}>
        <span className={styles.basisTag}>명리 분석 근거</span>
        <h4>두 분의 궁합은 이렇게 풀이했어요</h4>
      </div>
      {(basis || availableStrengths.length > 0) && (
        <dl className={styles.basisGrid}>
          {availableStrengths.length > 0 && (
            <div className={styles.basisItem}>
              <dt>각자의 일간 강점</dt>
              <dd>{availableStrengths.map((value, index) => <span key={index}>{value}</span>)}</dd>
            </div>
          )}
          {basis && (
            <>
              <div className={styles.basisItem}><dt>일지의 합·충</dt><dd>{basis.dayBranches}</dd></div>
              <div className={styles.basisItem}><dt>보완 오행</dt><dd>{basis.complementary}</dd></div>
              <div className={styles.basisItem}><dt>공통 부족 오행</dt><dd>{basis.sharedLow}</dd></div>
            </>
          )}
        </dl>
      )}
      {!basis && <p className={styles.basisEmpty}>이 기록에는 일지와 오행의 상세 근거가 별도로 저장되어 있지 않아요.</p>}
    </section>
  );
}

function CompatibilityHistory({ revision, page, setPage, draft, setDraft, expanded, setExpanded, onSave, guestReadings, setGuestReadings }) {
  const [history, setHistory] = useState(null);
  const [pending, setPending] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const heading = useRef(null);
  const deleteTrigger = useRef(null);

  useEffect(() => {
    setPending(null);
  }, [page]);

  useEffect(() => {
    if (guestReadings) return;
    const controller = new AbortController();
    fetch(`${compatibilityHistoryEndpoint}?page=${page}`, {
      signal: controller.signal, cache: "no-store",
    }).then(async response => {
      const data = await readCompatibilityResponse(response, "저장한 궁합을 불러오지 못했어요.");
      if (!Array.isArray(data?.records)) throw new Error("저장한 궁합 목록을 확인할 수 없어요.");
      if (!controller.signal.aborted) setHistory({ ...data, loadedPage: page });
    }).catch(error => {
      if (!controller.signal.aborted) setHistory({ error: error.message, loadedPage: page });
    });
    return () => controller.abort();
  }, [page, retry, revision, guestReadings]);

  function move(next) {
    setExpanded(null);
    setPending(null);
    setHistory(null);
    setPage(next);
  }

  async function removeReading() {
    if (deleting || !pending) return;
    setDeleting(true);
    setNotice("");
    try {
      if (guestReadings) {
        setGuestReadings(current => current.filter(record => record.id !== pending.id));
      } else {
        const response = await fetch(`${compatibilityHistoryEndpoint}?id=${encodeURIComponent(pending.id)}`, { method: "DELETE" });
        const result = await readCompatibilityResponse(response, "궁합 결과를 삭제하지 못했어요.");
        if (!result?.deleted) throw new Error("궁합 결과 삭제가 확인되지 않았어요.");
        if (history?.records?.length === 1 && page > 0) move(page - 1);
        else setRetry(value => value + 1);
      }
      setPending(null);
      if (draft?.reading.requestId === pending.reading.requestId) setDraft(null);
      if (expanded === (pending.reading.requestId ?? pending.id)) setExpanded(null);
      setNotice("선택한 궁합 결과를 삭제했어요.");
      heading.current?.focus();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setDeleting(false);
    }
  }

  const current = guestReadings ? { records: guestReadings, total: guestReadings.length, offset: 0 }
    : history?.loadedPage === page ? history : null;
  const records = current?.records ?? [];
  const showDraft = page === 0 && draft && !records.some(record => record.reading.requestId === draft.reading.requestId);
  const entries = showDraft ? [draft, ...records] : records;

  return (
    <section className={styles.openSection} aria-labelledby="saved-title">
      <div className={styles.panelHeading}>
        <div className={styles.panelTitleGroup}>
          <h2 id="saved-title" tabIndex={-1} ref={heading}>저장한 궁합</h2>
          {Number.isInteger(current?.total) && <span className={styles.countPill}>총 {current.total}건</span>}
        </div>
      </div>

      {!current && <p className={styles.basisText} role="status">저장한 궁합을 불러오는 중이에요…</p>}
      {current?.error && (
        <div className={styles.boardNotice}>
          <p role="status">{current.error}</p>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => { setHistory(null); setRetry(value => value + 1); }}
          >
            다시 불러오기
          </button>
        </div>
      )}
      {current?.records && !entries.length && (
        <div className={styles.empty}>
          <p>아직 저장한 궁합이 없어요. 위에서 두 사람을 선택해 궁합을 확인해 보세요.</p>
        </div>
      )}

      {pending && (
        <div className={styles.confirm} role="group" aria-label="궁합 기록 삭제 확인">
          <p><strong>{pairTitle(pending.reading.names)}</strong> 기록을 정말 삭제할까요?</p>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.secondary}
              autoFocus
              disabled={deleting}
              onClick={() => { setPending(null); setNotice(""); deleteTrigger.current?.focus(); }}
            >
              취소
            </button>
            <button type="button" className={styles.danger} disabled={deleting} onClick={removeReading}>
              {deleting ? "삭제 중…" : "삭제 확인"}
            </button>
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <div className={styles.historyList}>
          {entries.map((record, index) => {
            const key = record.reading.requestId ?? record.id;
            const open = expanded === key;
            const title = pairTitle(record.reading.names);
            const number = record.id ? (current?.total ?? 0) - (current?.offset ?? 0) - index + Number(Boolean(showDraft)) : "NEW";
            const relationText = record.reading.analysis.relationBadge;
            const tone = relationTone(relationText.replace(/ 궁합$/, ""));
            return (
              <div key={key} className={styles.historyCard} data-open={open}>
                <div className={styles.historyCardHeader}>
                  <button
                    id={`reading-button-${key}`}
                    type="button"
                    className={styles.historyToggle}
                    aria-expanded={open}
                    aria-controls={`reading-${key}`}
                    onClick={() => setExpanded(open ? null : key)}
                  >
                    <span className={styles.historyNumber}>{number}</span>
                    <span className={styles.historyInfo}>
                      <span className={styles.historyTitleRow}>
                        <strong className={styles.historyTitleText}>{title}</strong>
                        <span className={styles.historyBadges}>
                          <span className={styles.relationChip} data-tone={tone}>{relationText}</span>
                          <span className={styles.scoreChip}>{record.reading.analysis.score}점</span>
                        </span>
                      </span>
                      {record.created_at && (
                        <time className={styles.historyDate} dateTime={record.created_at}>
                          저장일 {dateFormat.format(new Date(record.created_at))}
                        </time>
                      )}
                    </span>
                    <span className={styles.historyViewBtn} data-open={open}>
                      {open ? "풀이 접기" : "풀이 보기"}
                    </span>
                  </button>
                  {record.id && (
                    <button
                      type="button"
                      className={styles.historyDeleteBtn}
                      disabled={deleting}
                      aria-label={`${title} 삭제`}
                      onClick={event => { deleteTrigger.current = event.currentTarget; setPending(record); setNotice(""); }}
                    >
                      삭제
                    </button>
                  )}
                </div>
                <div id={`reading-${key}`} aria-labelledby={`reading-button-${key}`} hidden={!open} className={styles.historyBody}>
                  {open && (
                    <CompatibilityResult
                      reading={record.reading}
                      saveStatus={record.id ? undefined : record.saveStatus}
                      onSave={record.id || !onSave ? undefined : onSave}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {current && !current.error && (page > 0 || current.hasMore) && (
        <div className={styles.pagination}>
          <button type="button" className={styles.secondary} disabled={page === 0 || deleting} onClick={() => move(page - 1)}>이전 목록</button>
          <button type="button" className={styles.secondary} disabled={!current.hasMore || deleting} onClick={() => move(page + 1)}>다음 목록</button>
        </div>
      )}
    </section>
  );
}

export default function CompatibilityPage() {
  const view = useCompatibilityView();
  const currentView = COMPATIBILITY_VIEWS.find(item => item.id === view);
  const [draft, setDraft] = useState(null);
  const [guestReadings, setGuestReadings] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [entries, setEntries] = useState([]);
  const [peopleStatus, setPeopleStatus] = useState({ state: "loading" });
  const [reloadPeople, setReloadPeople] = useState(0);
  const accountEpoch = useRef(0);
  const [selectedIds, setSelectedIds] = useState([]);
  const [editing, setEditing] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [formVersion, setFormVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [notice, setNotice] = useState("");
  const formSection = useRef(null);
  const deleteTriggerRef = useRef(null);
  const editTriggerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const epoch = accountEpoch.current;
    fetch(compatibilityPeopleEndpoint, { signal: controller.signal, cache: "no-store" })
      .then(response => readCompatibilityResponse(response, "사주 목록을 불러오지 못했어요."))
      .then(data => {
        if (controller.signal.aborted || epoch !== accountEpoch.current) return;
        if (!Array.isArray(data?.people)) {
          throw new Error("현재 궁합 저장 API가 사주 목록을 지원하지 않아요. 새 route.js를 적용해 주세요.");
        }
        setEntries(data.people);
        setPeopleStatus({ state: "ready" });
      }).catch(error => {
        if (controller.signal.aborted || epoch !== accountEpoch.current) return;
        setPeopleStatus(error.status === 401 ? { state: "guest" } : { state: "error", message: error.message });
      });
    return () => controller.abort();
  }, [reloadPeople]);

  useEffect(() => {
    const client = createClient();
    let owner;
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      const user = session?.user?.id ?? null;
      if (event === "INITIAL_SESSION") { owner = user; return; }
      if (!["SIGNED_OUT", "SIGNED_IN", "USER_UPDATED"].includes(event) || owner === user) return;
      owner = user;
      accountEpoch.current++;
      setEntries([]);
      setSelectedIds([]);
      setOutcome(null);
      setPendingDelete(null);
      setEditing(null);
      setBusy(false);
      setDraft(null);
      setGuestReadings([]);
      setExpanded(null);
      setHistoryPage(0);
      setNotice("");
      setFormVersion(version => version + 1);
      setPeopleStatus({ state: "loading" });
      setReloadPeople(value => value + 1);
    });
    return () => subscription.unsubscribe();
  }, []);

  const canEnter = peopleStatus.state === "ready" || peopleStatus.state === "guest";
  const self = entries.find(entry => entry.relation === "본인");
  const people = self ? [self, ...entries.filter(entry => entry.id !== self.id)] : entries;
  const pair = selectedIds.map(id => entries.find(entry => entry.id === id)).filter(Boolean);
  const [anchor, person] = pair[1]?.relation === "본인" ? [pair[1], pair[0]] : pair;
  const isGeneratingReading = busy && notice === readingLoadingMessage;

  async function saveEntry(entry) {
    const epoch = accountEpoch.current;
    const normalized = normalizeCompatibilityPerson({ ...entry, id: editing?.id ?? entry.id });
    if (!normalized) throw new Error("저장할 사주 정보를 확인해 주세요.");

    if (peopleStatus.state === "ready") {
      // 로그인 상태: 통합 사주 보관함(birth_profiles + saju_charts)에 전체 만세력으로 저장
      const [year, month, day] = entry.birth.date.split("-");
      const hourInput = entry.birth.unknownTime ? "" : entry.birth.time.replace(":", "");
      const enrichedChart = enrichDaeunSinsal(entry.rawSaju, entry.gender);
      const isSelf = entry.relation === "본인";
      const isChild = !isSelf && entry.relation === "자녀";
      const isLegacyEdit = editing?.source === "legacy";

      const stored = createStoredSajuChart(enrichedChart, {
        ...(editing && !isLegacyEdit ? { birthProfileId: editing.id } : {}),
        profileName: entry.name,
        relationship: isSelf ? "self" : "other",
        relationLabel: entry.relation,
        profileKind: isChild ? "child" : "person",
        isSelf,
        gender: entry.gender,
        calType: entry.birth.calType,
        year,
        month,
        day,
        hourInput,
        isLeap: entry.birth.isLeap,
        yajasi: entry.birth.yajasi,
      });

      const saved = await persistActiveSajuChart(stored, { makeActive: false });
      if (!saved.saved || !saved.birthProfileId) {
        throw new Error("로그인 상태를 확인하지 못했어요. 다시 로그인해 주세요.");
      }

      // 기존 궁합 전용(legacy) 인물을 수정 저장한 경우 통합 보관함으로 이관 후 구 레코드 정리
      if (isLegacyEdit && editing?.id) {
        await fetch(`${compatibilityPeopleEndpoint}&id=${encodeURIComponent(editing.id)}`, {
          method: "DELETE",
        }).catch(() => {});
      }

      if (epoch !== accountEpoch.current) return;

      const savedPerson = { ...normalized, id: saved.birthProfileId, source: "vault" };
      setEntries(items => {
        if (editing) {
          const withoutOld = items.filter(item => item.id !== editing.id && item.id !== savedPerson.id);
          return [...withoutOld, savedPerson];
        }
        const exists = items.some(item => item.id === savedPerson.id);
        return exists
          ? items.map(item => (item.id === savedPerson.id ? savedPerson : item))
          : [...items, savedPerson];
      });

      if (editing && editing.id !== savedPerson.id && selectedIds.includes(editing.id)) {
        setSelectedIds(ids => ids.map(id => (id === editing.id ? savedPerson.id : id)));
      }

      setNotice(
        editing
          ? saved.birthChanged
            ? `${entry.name}님의 출생정보를 통합 사주 보관함에 수정했어요.`
            : `${entry.name}님의 이름·관계 정보를 통합 사주 보관함에 수정했어요.`
          : `${entry.name}님의 사주를 통합 사주 보관함에 추가했어요. 만세력과 다른 운세 서비스에서도 바로 이용할 수 있어요.`,
      );
    } else {
      if (epoch !== accountEpoch.current) return;
      setEntries(items => editing
        ? items.map(item => item.id === editing.id ? normalized : item)
        : [...items, normalized]);
      setNotice(`${entry.name}님의 사주를 이 화면에만 추가했어요. 계속 보관하려면 로그인해 주세요.`);
    }

    if (editing && selectedIds.includes(editing.id)) setOutcome(null);
    setEditing(null);
    setFormVersion(version => version + 1);
  }

  function toggleSelect(entry) {
    setNotice("");
    if (selectedIds.includes(entry.id)) {
      setSelectedIds(ids => ids.filter(id => id !== entry.id));
    } else if (selectedIds.length < 2) {
      setSelectedIds(ids => [...ids, entry.id]);
    } else {
      setNotice("이미 두 명을 선택했어요. 다른 분으로 바꾸려면 선택된 분을 한 번 더 눌러 해제해 주세요.");
      return;
    }
    setOutcome(null);
  }

  function startEdit(entry, trigger) {
    editTriggerRef.current = trigger;
    setPendingDelete(null);
    setNotice("");
    setEditing(entry);
    formSection.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function requestDelete(entry, trigger) {
    deleteTriggerRef.current = trigger;
    setEditing(null);
    setNotice("");
    setPendingDelete(entry);
  }

  async function removeEntry() {
    const entry = pendingDelete;
    if (!entry || busy) return;
    const epoch = accountEpoch.current;
    setBusy(true);
    try {
      if (peopleStatus.state === "ready") {
        if (entry.source === "legacy") {
          const response = await fetch(`${compatibilityPeopleEndpoint}&id=${encodeURIComponent(entry.id)}`, { method: "DELETE" });
          const data = await readCompatibilityResponse(response, "사주를 삭제하지 못했어요.");
          if (!data?.deleted) throw new Error("사주 삭제가 확인되지 않았어요.");
        } else {
          const wasActive = readActiveSajuChart()?.birthProfileId === entry.id;
          const { nextChartId } = await deleteSajuProfile(entry.id);
          // 혹시 구 궁합 테이블에 같은 ID가 남아있다면 함께 정리
          await fetch(`${compatibilityPeopleEndpoint}&id=${encodeURIComponent(entry.id)}`, { method: "DELETE" }).catch(() => {});
          if (wasActive) {
            if (nextChartId) {
              await loadSajuChartById(nextChartId, { makeActive: true }).catch(() => clearActiveSajuChart());
            } else {
              clearActiveSajuChart();
            }
          }
        }
      }
    } catch (error) {
      if (epoch === accountEpoch.current) setNotice(error.message);
      return;
    } finally {
      if (epoch === accountEpoch.current) setBusy(false);
    }
    if (epoch !== accountEpoch.current) return;
    setEntries(items => items.filter(item => item.id !== entry.id));
    if (selectedIds.includes(entry.id)) {
      setSelectedIds(ids => ids.filter(id => id !== entry.id));
      setOutcome(null);
    }
    if (editing?.id === entry.id) {
      setEditing(null);
      setFormVersion(version => version + 1);
    }
    setPendingDelete(null);
    setNotice(`${entry.name}님의 사주를 삭제했습니다.`);
  }

  async function saveReading(reading) {
    const epoch = accountEpoch.current;
    setDraft(current => current?.reading === reading ? { ...current, saveStatus: { state: "saving" } } : current);
    let saveStatus;
    try {
      const payload = normalizeSavedCompatibility(reading);
      if (!payload) throw new Error("궁합 결과 형식이 올바르지 않아요.");
      const response = await fetch(compatibilityHistoryEndpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await readCompatibilityResponse(response, "궁합 결과를 저장하지 못했어요.");
      if (!data?.saved) throw new Error("궁합 결과가 저장되지 않았어요.");
      saveStatus = { state: "saved", message: "계정에 저장했어요. 저장한 궁합 목록에서 언제든 다시 볼 수 있어요." };
      if (epoch === accountEpoch.current) setHistoryRevision(value => value + 1);
    } catch (error) {
      if (epoch === accountEpoch.current && error.status === 409) {
        setDraft(current => current?.reading === reading ? null : current);
        window.alert(compatibilityDuplicateMessage);
        setHistoryRevision(value => value + 1);
        return false;
      }
      saveStatus = { state: "error", message: error.message };
    }
    setDraft(current => current?.reading === reading ? { ...current, saveStatus } : current);
    return true;
  }

  async function showCompatibility() {
    if (!anchor || !person || busy || draft?.saveStatus?.state === "saving") return;
    const epoch = accountEpoch.current;
    const personIds = normalizeCompatibilityPair([anchor.id, person.id]);
    if (!personIds) return;
    setBusy(true);
    setOutcome(null);
    try {
      const signedIn = peopleStatus.state === "ready";
      if (signedIn) {
        const response = await fetch(`${compatibilityHistoryEndpoint}?kind=pair`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ personIds }),
        });
        const result = await readCompatibilityResponse(response, "저장한 궁합이 있는지 확인하지 못했어요.");
        if (result?.available !== true) throw new Error("저장한 궁합을 확인할 수 없어요. 궁합 API를 확인해 주세요.");
      } else if (guestReadings.some(({ reading }) => reading.personIds.every((id, index) => id === personIds[index]))) {
        window.alert(compatibilityDuplicateMessage);
        return;
      }
      if (epoch !== accountEpoch.current) return;

      const names = [anchor.name, person.name];
      let analysis;
      if (signedIn) {
        setNotice(readingLoadingMessage);
        const response = await fetch(compatibilityReadingEndpoint, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ anchorId: anchor.id, personId: person.id }),
        });
        const data = await readCompatibilityResponse(response, "궁합 풀이를 만들지 못했어요.");
        if (!Array.isArray(data?.analysis?.sections)) throw new Error("궁합 풀이 형식을 확인하지 못했어요.");
        if (epoch !== accountEpoch.current) return;
        analysis = data.analysis;
      } else {
        analysis = analyzeCompatibility(anchor.chart, person.chart, {
          relationType: anchor.relation === "본인" ? person.relation : undefined,
          names,
        });
      }
      const reading = {
        requestId: crypto.randomUUID(), personIds, names, analysis,
        unknownTime: Boolean(anchor.chart.unknownTime || person.chart.unknownTime),
      };
      if (signedIn) {
        setDraft({ reading });
        if (!(await saveReading(reading))) return;
      } else {
        setGuestReadings(current => [{ id: reading.requestId, reading }, ...current]);
      }
      if (epoch !== accountEpoch.current) return;
      setExpanded(reading.requestId);
      setHistoryPage(0);
      requestAnimationFrame(() => {
        const row = document.getElementById(`reading-button-${reading.requestId}`);
        row?.focus({ preventScroll: true });
        row?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (cause) {
      if (epoch !== accountEpoch.current) return;
      if (cause?.status === 409) window.alert(compatibilityDuplicateMessage);
      else setOutcome({ error: cause instanceof Error ? cause.message : "궁합을 불러오지 못했습니다." });
    } finally {
      if (epoch === accountEpoch.current) {
        setBusy(false);
        setNotice(current => current === readingLoadingMessage ? "" : current);
      }
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.header}>
          <h1>궁합</h1>
          <p>만세력에 등록한 사주 보관함에서 두 사람을 골라, 서로에게 어떤 힘과 인연이 되는지 정통 명리로 살펴보세요.</p>
        </header>

        <nav id="compatibility-menu" className={styles.subnav} aria-label="궁합 메뉴">
          {COMPATIBILITY_VIEWS.map(item => (
            <a key={item.id} href={compatibilityHref(item.id)} aria-current={item.id === view ? "location" : undefined}>
              {item.label}
            </a>
          ))}
        </nav>

        {view !== "basic" && (
          <section className={styles.openSection} aria-labelledby="planned-title">
            <div className={styles.panelTitleGroup}>
              <h2 id="planned-title">{currentView.label}</h2>
              <span className={styles.badge}>준비 중</span>
            </div>
            <p className={styles.basisText}>{currentView.description}</p>
          </section>
        )}

        <div hidden={view !== "basic"}>
          {/* 사주 입력: 통합 사주 보관함과 공유 */}
          <section
            className={styles.inputPanel}
            aria-labelledby="birth-title"
            ref={formSection}
            data-editing={Boolean(editing)}
          >
            <div className={styles.panelHeading}>
              <div className={styles.panelTitleGroup}>
                <h2 id="birth-title">{editing ? `${editing.name}님 사주 수정` : "사주 입력"}</h2>
                {editing && <span className={styles.editingBadge}>수정 중</span>}
              </div>
            </div>
            {peopleStatus.state === "loading" && <p className={styles.saveStatus} role="status">사주 보관함을 불러오는 중이에요…</p>}
            {peopleStatus.state === "ready" && (
              <p className={styles.saveStatus}>
                여기서 추가·수정·삭제한 사주는 상단 만세력과 모든 운세 서비스(사주총평·오늘의 운세·자녀운)와 함께 공유됩니다.
              </p>
            )}
            {peopleStatus.state === "guest" && <p className={styles.saveStatus}>로그인하면 입력한 사주와 궁합 결과를 계정에 안전하게 보관할 수 있어요.</p>}
            {peopleStatus.state === "error" && (
              <div className={styles.boardNotice}>
                <p role="alert">{peopleStatus.message}</p>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => {
                    setPeopleStatus({ state: "loading" });
                    setReloadPeople(value => value + 1);
                  }}
                >
                  다시 불러오기
                </button>
              </div>
            )}
            <BirthForm
              key={editing?.id ?? formVersion}
              current={editing}
              onSave={saveEntry}
              onCancel={editing ? () => { setEditing(null); editTriggerRef.current?.focus(); } : undefined}
              selfExists={Boolean(self && self.id !== editing?.id)}
              busy={busy || !canEnter}
              setBusy={setBusy}
              accountEpoch={accountEpoch}
            />
          </section>

          {/* 궁합 볼 사람 선택 */}
          <section className={styles.openSection} aria-labelledby="choose-title">
            <div className={styles.panelHeading}>
              <div className={styles.panelTitleGroup}>
                <h2 id="choose-title">궁합 볼 사람 선택</h2>
                <span className={styles.countPill}>{people.length}명 등록됨</span>
              </div>
            </div>
            <p className={styles.instruction}>
              궁합을 볼 <strong>두 사람의 카드</strong>를 눌러 선택해 주세요. 만세력에서 등록한 사주도 여기에 자동으로 표시됩니다.
            </p>

            {pendingDelete && (
              <div className={styles.confirm} role="group" aria-label="사주 삭제 확인">
                <p>
                  <strong>{pendingDelete.name}</strong>님의 사주를 삭제할까요?
                  {pendingDelete.source !== "legacy" && " 만세력 및 다른 운세 서비스의 사주 목록에서도 함께 삭제됩니다."}
                </p>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.secondary}
                    autoFocus
                    onClick={() => { setPendingDelete(null); deleteTriggerRef.current?.focus(); }}
                  >
                    취소
                  </button>
                  <button type="button" className={styles.danger} disabled={busy} onClick={removeEntry}>
                    삭제 확인
                  </button>
                </div>
              </div>
            )}

            {people.length ? (
              <ol className={styles.people} aria-label="등록한 사람 목록">
                {people.map((entry, index) => {
                  const selectedOrder = selectedIds.indexOf(entry.id) + 1;
                  const selected = selectedOrder > 0;
                  const isBeingEdited = editing?.id === entry.id;
                  const female = entry.gender === "여";
                  const number = entry.relation === "본인" ? 1 : index + (self ? 1 : 2);
                  return (
                    <li
                      key={entry.id}
                      className={styles.personCard}
                      data-tone={relationTone(entry.relation)}
                      data-selected={selected}
                      data-editing={isBeingEdited}
                    >
                      <button
                        type="button"
                        className={styles.personSelect}
                        aria-pressed={selected}
                        disabled={busy || Boolean(editing) || Boolean(pendingDelete)}
                        onClick={() => toggleSelect(entry)}
                      >
                        <div className={styles.personCardTop}>
                          <span className={styles.number}>#{number}</span>
                          {selected && <span className={styles.selectedOrderBadge}>{selectedOrder}번째 선택</span>}
                          {!selected && isBeingEdited && <span className={styles.editingCardBadge}>수정 중</span>}
                        </div>
                        <div className={styles.personMain}>
                          <GenderIcon female={female} />
                          <span className={styles.personText}>
                            <strong className={styles.personName} title={entry.name}>{entry.name}</strong>
                            <span className={styles.personDate}>
                              {entry.birth.date.replaceAll("-", ".")} · {entry.birth.calType}{entry.birth.isLeap && " 윤달"}
                            </span>
                            <span className={styles.relationChip}>{entry.relation}</span>
                          </span>
                        </div>
                      </button>

                      <div className={styles.personCardActions}>
                        <button
                          type="button"
                          className={styles.cardActionEdit}
                          disabled={busy || Boolean(pendingDelete)}
                          onClick={event => startEdit(entry, event.currentTarget)}
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          className={styles.cardActionDelete}
                          disabled={busy || Boolean(editing) || Boolean(pendingDelete)}
                          onClick={event => requestDelete(entry, event.currentTarget)}
                        >
                          삭제
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div className={styles.empty}>
                <p>위에서 사주를 추가하면 여기에 사람 카드가 나타납니다.</p>
              </div>
            )}

            <div className={styles.view}>
              <div className={styles.selectedDock} aria-live="polite">
                <span className={styles.selectedCountLabel}>선택 {pair.length}/2</span>
                <div className={styles.pairSlots}>
                  {pair[0] ? (
                    <button
                      type="button"
                      className={styles.selectedChip}
                      aria-label={`${pair[0].name} 선택 해제`}
                      disabled={busy || Boolean(editing)}
                      onClick={() => toggleSelect(pair[0])}
                    >
                      <span>{pair[0].name}</span>
                      <span className={styles.chipRemove} aria-hidden="true">×</span>
                    </button>
                  ) : (
                    <span className={styles.slotPlaceholder}>첫 번째 사람 선택</span>
                  )}
                  <span className={styles.pairHeart} aria-hidden="true">♥</span>
                  {pair[1] ? (
                    <button
                      type="button"
                      className={styles.selectedChip}
                      aria-label={`${pair[1].name} 선택 해제`}
                      disabled={busy || Boolean(editing)}
                      onClick={() => toggleSelect(pair[1])}
                    >
                      <span>{pair[1].name}</span>
                      <span className={styles.chipRemove} aria-hidden="true">×</span>
                    </button>
                  ) : (
                    <span className={styles.slotPlaceholder}>두 번째 사람 선택</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                className={styles.ctaPrimary}
                disabled={!anchor || !person || Boolean(editing) || busy || draft?.saveStatus?.state === "saving"}
                onClick={showCompatibility}
              >
                {isGeneratingReading ? "궁합 풀이 작성 중…" : "궁합 보기 →"}
              </button>
            </div>

            {isGeneratingReading ? (
              <div className={styles.loadingBanner} role="status">
                <span className={styles.spinner} aria-hidden="true" />
                <div>
                  <strong>{readingLoadingMessage}</strong>
                  <p>두 분의 일간·일지·오행 조화를 정밀하게 분석하고 있어요. 잠시만 기다려 주세요.</p>
                </div>
              </div>
            ) : (
              notice && <p className={styles.notice} role="status">{notice}</p>
            )}
            {outcome?.error && <p className={styles.error} role="alert">{outcome.error}</p>}
          </section>

          {peopleStatus.state !== "loading" && (
            <CompatibilityHistory
              key={reloadPeople}
              revision={historyRevision}
              page={historyPage}
              setPage={setHistoryPage}
              draft={draft}
              setDraft={setDraft}
              expanded={expanded}
              setExpanded={setExpanded}
              guestReadings={peopleStatus.state === "guest" ? guestReadings : null}
              setGuestReadings={setGuestReadings}
              onSave={peopleStatus.state === "ready" ? saveReading : undefined}
            />
          )}
        </div>
      </div>
    </main>
  );
}