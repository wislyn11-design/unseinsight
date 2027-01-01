"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";

const PRESET_OPTIONS = [
  { key: "all", label: "전체 기간" },
  { key: "today", label: "오늘" },
  { key: "7", label: "최근 7일" },
  { key: "30", label: "최근 30일" },
  { key: "90", label: "최근 90일" },
];

const SERVICE_OPTIONS = [
  { key: "all", label: "전체 메뉴" },
  { key: "today", label: "오늘의 운세" },
  { key: "today_plan", label: "오늘 일정 점보기" },
  { key: "saju", label: "사주총평" },
  { key: "tojeong", label: "2027 토정비결" },
  { key: "wealth", label: "재물운" },
  { key: "career", label: "직업운" },
  { key: "children", label: "자녀운" },
  { key: "compatibility", label: "궁합" },
  { key: "oracle", label: "고민 점괘" },
  { key: "manseryeok", label: "만세력" },
  { key: "general", label: "일반 상담" },
];

const TIER_META = {
  gold: { label: "Gold (최우수 학습)", bg: "#fef7d6", color: "#8a5a00", border: "#f2d372" },
  silver: { label: "Silver (정제 학습)", bg: "#e8f2ff", color: "#1c4da1", border: "#bdd7ff" },
  review_needed: { label: "검수 필요", bg: "#fdeceb", color: "#b42318", border: "#f8c0ba" },
  admin_test: { label: "관리자 테스트", bg: "#f2f4f7", color: "#475467", border: "#d0d5dd" },
  excluded: { label: "제외(근거·일주 부족)", bg: "#f8f9fc", color: "#667085", border: "#e4e7ec" },
};

const SIGNAL_META = {
  confirmed: { label: "공감·적중", bg: "#e6f6ec", color: "#067647", border: "#abefc6" },
  outcome_report: { label: "실제 결과 보고", bg: "#e9e6ff", color: "#4e28b5", border: "#c8baff" },
  partial: { label: "부분 일치", bg: "#fff4e5", color: "#b54708", border: "#fedf89" },
  mismatch: { label: "성향 차이", bg: "#fdeceb", color: "#b42318", border: "#f8c0ba" },
  fact_correction: { label: "팩트 정정", bg: "#ffe4e6", color: "#9f1239", border: "#fda4af" },
  none: { label: "일반 대화", bg: "#f2f4f7", color: "#475467", border: "#e4e7ec" },
};

function getTodayKstString() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getDaysAgoKstString(daysBack) {
  return new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000 + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function formatKst(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return d.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Pill({ meta, fallback }) {
  const m = meta || { label: fallback || "-", bg: "#f2f4f7", color: "#475467", border: "#e4e7ec" };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "4px 10px",
        borderRadius: "999px",
        fontSize: "13px",
        fontWeight: 700,
        backgroundColor: m.bg,
        color: m.color,
        border: `1px solid ${m.border}`,
        whiteSpace: "nowrap",
      }}
    >
      {m.label}
    </span>
  );
}

function SectionCard({ title, subtitle, open, onToggle, rightNode, children }) {
  return (
    <section
      style={{
        borderRadius: "18px",
        border: "1px solid #dce5f3",
        backgroundColor: "#ffffff",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "18px 24px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          borderBottom: open ? "1px solid #edf2f9" : "none",
          backgroundColor: "#fbfdff",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 800, color: "#132240" }}>{title}</h2>
          {subtitle && (
            <p style={{ margin: 0, fontSize: "14.5px", color: "#5c6b84", fontWeight: 500 }}>
              {subtitle}
            </p>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          {rightNode}
          <button
            type="button"
            onClick={onToggle}
            style={{
              padding: "8px 14px",
              borderRadius: "10px",
              border: "1px solid #cdd8ec",
              backgroundColor: "#ffffff",
              color: "#1e355e",
              fontSize: "14.5px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {open ? "접기 ▲" : "펼치기 ▼"}
          </button>
        </div>
      </div>
      {open && <div style={{ padding: "20px 24px" }}>{children}</div>}
    </section>
  );
}

export default function AdminSeolhwaLearningPage() {
  const access = useOperator();

  const [preset, setPreset] = useState("all");
  const [draftStartDate, setDraftStartDate] = useState(() => getDaysAgoKstString(29));
  const [draftEndDate, setDraftEndDate] = useState(() => getTodayKstString());
  const [appliedRange, setAppliedRange] = useState({ days: "all", startDate: "", endDate: "" });

  const [excludeAdmin, setExcludeAdmin] = useState(false);
  const [serviceKey, setServiceKey] = useState("all");
  const [tier, setTier] = useState("all");
  const [signal, setSignal] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  const [openSections, setOpenSections] = useState({
    breakdown: true,
    chats: true,
    sessions: false,
  });

  const buildQueryParams = useCallback(
    (extra = {}) => {
      const qs = new URLSearchParams();
      if (appliedRange.startDate && appliedRange.endDate) {
        qs.set("startDate", appliedRange.startDate);
        qs.set("endDate", appliedRange.endDate);
      } else {
        qs.set("days", appliedRange.days || "all");
      }
      if (excludeAdmin) qs.set("excludeAdmin", "1");
      if (serviceKey !== "all") qs.set("serviceKey", serviceKey);
      if (tier !== "all") qs.set("tier", tier);
      if (signal !== "all") qs.set("signal", signal);
      if (appliedQuery) qs.set("q", appliedQuery);
      for (const [k, v] of Object.entries(extra)) {
        if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
      }
      return qs.toString();
    },
    [appliedRange, excludeAdmin, serviceKey, tier, signal, appliedQuery],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/seolhwa?" + buildQueryParams(), { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "설화 상담 데이터를 불러오지 못했습니다.");
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    if (access.status !== "ready") return;
    void loadData();
  }, [access.status, loadData]);

  const applyPreset = (key) => {
    setPreset(key);
    const today = getTodayKstString();
    if (key === "all") {
      setAppliedRange({ days: "all", startDate: "", endDate: "" });
      return;
    }
    const start = key === "today" ? today : getDaysAgoKstString(Math.max(0, Number(key) - 1));
    setDraftStartDate(start);
    setDraftEndDate(today);
    setAppliedRange({ days: key, startDate: start, endDate: today });
  };

  const handleApplyCustomDates = (e) => {
    e.preventDefault();
    if (!draftStartDate || !draftEndDate) return;
    const start = draftStartDate <= draftEndDate ? draftStartDate : draftEndDate;
    const end = draftStartDate <= draftEndDate ? draftEndDate : draftStartDate;
    setPreset("custom");
    setDraftStartDate(start);
    setDraftEndDate(end);
    setAppliedRange({ days: "custom", startDate: start, endDate: end });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setAppliedQuery(searchInput.trim());
  };

  const handleQuickReviewFilter = () => {
    if (signal === "review_needed") {
      setSignal("all");
      setTier("all");
    } else {
      setSignal("review_needed");
      setTier("all");
      setOpenSections((prev) => ({ ...prev, chats: true }));
    }
  };

  const handleDownload = (format, scope = "filtered") => {
    const qs = buildQueryParams({ format, scope });
    window.open("/api/admin/seolhwa?" + qs, "_blank", "noopener,noreferrer");
  };

  const summary = data?.summary;
  const gigo = summary?.gigo;
  const status = data?.status;
  const items = useMemo(() => data?.items || [], [data]);
  const sessions = useMemo(() => data?.sessions || [], [data]);

  const trainableCount = (summary?.tiers?.gold || 0) + (summary?.tiers?.silver || 0);
  const positiveSignalCount =
    (summary?.signals?.confirmed || 0) + (summary?.signals?.outcome_report || 0);
  const reviewNeededCount =
    (summary?.signals?.mismatch || 0) + (summary?.signals?.fact_correction || 0);

  return (
    <OperationsShell section="stats" subSection="seolhwa" title="설화 상담 · 학습 데이터" access={access}>
      <div
        style={{
          width: "100%",
          maxWidth: "1460px",
          minWidth: 0,
          margin: 0,
          padding: "4px 0 64px",
          boxSizing: "border-box",
          color: "#132240",
          fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', sans-serif",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        {/* 상단 컨트롤 바 */}
        <section
          style={{
            padding: "20px 24px",
            borderRadius: "18px",
            border: "1px solid #dce5f3",
            backgroundColor: "#ffffff",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <div>
              <p style={{ margin: 0, fontSize: "17.5px", color: "#344054", fontWeight: 700 }}>
                전 운세 서비스 통합 설화 대화, 자연 적중 반응, 맞춤 성향 기억과 GIGO 정제 학습셋을 한눈에 검수합니다.
              </p>
              {status && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "10px" }}>
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      backgroundColor: status.viewReady ? "#e6f6ec" : "#fff4e5",
                      color: status.viewReady ? "#067647" : "#b54708",
                      border: `1px solid ${status.viewReady ? "#abefc6" : "#fedf89"}`,
                    }}
                  >
                    {status.viewReady
                      ? "정제 뷰(seolhwa_training_pairs_v) 연결됨"
                      : "정제 뷰 미적용(폴백 조회 중 · v2 SQL 실행 권장)"}
                  </span>
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      backgroundColor: status.sajuContextReady ? "#e8f2ff" : "#fff4e5",
                      color: status.sajuContextReady ? "#1c4da1" : "#b54708",
                      border: `1px solid ${status.sajuContextReady ? "#bdd7ff" : "#fedf89"}`,
                    }}
                  >
                    {status.sajuContextReady
                      ? `원국 스냅샷(saju_context) 채움률 ${gigo?.sajuContextRate ?? 0}%`
                      : "saju_context 컬럼 미생성(v2 SQL 실행 필요)"}
                  </span>
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      backgroundColor: "#f7f9fd",
                      color: "#344054",
                      border: "1px solid #dce5f3",
                    }}
                  >
                    일주 채움률 {gigo?.dayPillarRate ?? 0}% · 명리근거 채움률 {gigo?.reasonRate ?? 0}% · 5자 미만 노이즈 {gigo?.shortNoiseCount ?? 0}건
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setExcludeAdmin((v) => !v)}
                style={{
                  padding: "10px 15px",
                  borderRadius: "10px",
                  border: excludeAdmin ? "1.5px solid #067647" : "1px solid #cdd8ec",
                  backgroundColor: excludeAdmin ? "#e6f6ec" : "#ffffff",
                  color: excludeAdmin ? "#067647" : "#1e355e",
                  fontSize: "15px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {excludeAdmin
                  ? `관리자 테스트 제외 중 (${summary?.adminTestPairs ?? 0}건 숨김)`
                  : `관리자 테스트 포함 중 (${summary?.adminTestPairs ?? 0}건)`}
              </button>

              <button
                type="button"
                onClick={handleQuickReviewFilter}
                style={{
                  padding: "10px 15px",
                  borderRadius: "10px",
                  border: signal === "review_needed" ? "1.5px solid #b42318" : "1px solid #f2b8b5",
                  backgroundColor: signal === "review_needed" ? "#b42318" : "#fff5f5",
                  color: signal === "review_needed" ? "#ffffff" : "#b42318",
                  fontSize: "15px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                검수 필요만 보기 ({reviewNeededCount})
              </button>

              <button
                type="button"
                onClick={() => handleDownload("jsonl", "trainable")}
                style={{
                  padding: "10px 15px",
                  borderRadius: "10px",
                  border: "1px solid #1c4da1",
                  backgroundColor: "#eef4ff",
                  color: "#1c4da1",
                  fontSize: "15px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                학습셋 JSONL
              </button>

              <button
                type="button"
                onClick={() => handleDownload("csv", "filtered")}
                style={{
                  padding: "10px 15px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#f7f9fd",
                  color: "#1e355e",
                  fontSize: "15px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                엑셀 CSV
              </button>

              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #245bc3",
                  backgroundColor: "#245bc3",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "15px",
                  cursor: "pointer",
                }}
              >
                {loading ? "불러오는 중..." : "새로고침"}
              </button>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              paddingTop: "14px",
              borderTop: "1px solid #edf2f9",
            }}
          >
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {PRESET_OPTIONS.map((opt) => {
                const active = preset === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => applyPreset(opt.key)}
                    style={{
                      padding: "9px 15px",
                      borderRadius: "10px",
                      border: active ? "1.5px solid #245bc3" : "1px solid #d5dfef",
                      backgroundColor: active ? "#245bc3" : "#ffffff",
                      color: active ? "#ffffff" : "#2b3b5c",
                      fontWeight: 800,
                      fontSize: "15px",
                      cursor: "pointer",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleApplyCustomDates}
              style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}
            >
              <input
                type="date"
                value={draftStartDate}
                onChange={(e) => setDraftStartDate(e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "15px",
                  color: "#132240",
                }}
              />
              <span style={{ fontWeight: 700, color: "#667085" }}>~</span>
              <input
                type="date"
                value={draftEndDate}
                onChange={(e) => setDraftEndDate(e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "15px",
                  color: "#132240",
                }}
              />
              <button
                type="submit"
                style={{
                  padding: "9px 15px",
                  borderRadius: "10px",
                  border: "1px solid #1e355e",
                  backgroundColor: "#1e355e",
                  color: "#ffffff",
                  fontSize: "15px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                기간 적용
              </button>
            </form>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            style={{
              padding: "16px 20px",
              borderRadius: "14px",
              border: "1px solid #f8c0ba",
              backgroundColor: "#fdeceb",
              color: "#b42318",
              fontSize: "16px",
              fontWeight: 700,
            }}
          >
            {error}
          </div>
        )}

        {/* 핵심 KPI 4카드 */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "16px",
          }}
        >
          <div
            style={{
              padding: "20px 22px",
              borderRadius: "16px",
              border: "1px solid #dce5f3",
              backgroundColor: "#ffffff",
            }}
          >
            <div style={{ fontSize: "15px", fontWeight: 700, color: "#5c6b84" }}>전체 상담 턴 (질문·답변 쌍)</div>
            <div style={{ fontSize: "32px", fontWeight: 900, color: "#132240", marginTop: "8px" }}>
              {(summary?.totalPairs ?? 0).toLocaleString("ko-KR")}건
            </div>
            <div style={{ fontSize: "14px", color: "#667085", marginTop: "6px" }}>
              실회원 {summary?.realPairs ?? 0}건 · 관리자 테스트 {summary?.adminTestPairs ?? 0}건 · 세션 {summary?.uniqueSessions ?? 0}개
            </div>
          </div>

          <div
            style={{
              padding: "20px 22px",
              borderRadius: "16px",
              border: "1px solid #bdd7ff",
              backgroundColor: "#f7fbff",
            }}
          >
            <div style={{ fontSize: "15px", fontWeight: 700, color: "#1c4da1" }}>학습 적격 데이터 (Gold + Silver)</div>
            <div style={{ fontSize: "32px", fontWeight: 900, color: "#1c4da1", marginTop: "8px" }}>
              {trainableCount.toLocaleString("ko-KR")}건
            </div>
            <div style={{ fontSize: "14px", color: "#475467", marginTop: "6px" }}>
              Gold {summary?.tiers?.gold ?? 0}건 · Silver {summary?.tiers?.silver ?? 0}건 · 제외 {summary?.tiers?.excluded ?? 0}건
            </div>
          </div>

          <div
            style={{
              padding: "20px 22px",
              borderRadius: "16px",
              border: "1px solid #abefc6",
              backgroundColor: "#f6fef9",
            }}
          >
            <div style={{ fontSize: "15px", fontWeight: 700, color: "#067647" }}>자연 적중 · 결과 보고 신호</div>
            <div style={{ fontSize: "32px", fontWeight: 900, color: "#067647", marginTop: "8px" }}>
              {positiveSignalCount.toLocaleString("ko-KR")}건
            </div>
            <div style={{ fontSize: "14px", color: "#475467", marginTop: "6px" }}>
              공감·적중 {summary?.signals?.confirmed ?? 0}건 · 실제 결과 {summary?.signals?.outcome_report ?? 0}건 · 성향 메모 {gigo?.traitMemoCount ?? 0}건
            </div>
          </div>

          <div
            style={{
              padding: "20px 22px",
              borderRadius: "16px",
              border: "1px solid #f8c0ba",
              backgroundColor: "#fff8f7",
            }}
          >
            <div style={{ fontSize: "15px", fontWeight: 700, color: "#b42318" }}>검수 필요 (성향 차이 · 팩트 정정)</div>
            <div style={{ fontSize: "32px", fontWeight: 900, color: "#b42318", marginTop: "8px" }}>
              {reviewNeededCount.toLocaleString("ko-KR")}건
            </div>
            <div style={{ fontSize: "14px", color: "#475467", marginTop: "6px" }}>
              성향 차이 {summary?.signals?.mismatch ?? 0}건 · 팩트 정정 {summary?.signals?.fact_correction ?? 0}건 · 부분 일치 {summary?.signals?.partial ?? 0}건
            </div>
          </div>
        </section>

        {/* 분포 요약 섹션 */}
        <SectionCard
          title="메뉴 · 주제 · 감정 · 일주 분포"
          subtitle="어느 운세 메뉴와 일주·고민 영역에서 상담과 적중 반응이 많이 나오는지 확인합니다."
          open={openSections.breakdown}
          onToggle={() => setOpenSections((p) => ({ ...p, breakdown: !p.breakdown }))}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "18px",
            }}
          >
            {[
              { title: "메뉴별 (service_key)", rows: data?.breakdowns?.byService || [] },
              { title: "고민 주제별 (topic_category)", rows: data?.breakdowns?.byTopic || [] },
              { title: "감정 상태별 (emotion_tag)", rows: data?.breakdowns?.byEmotion || [] },
              { title: "상위 일주별 (day_pillar)", rows: data?.breakdowns?.byDayPillar || [] },
            ].map((group) => {
              const maxVal = Math.max(1, ...group.rows.map((r) => r.total));
              return (
                <div
                  key={group.title}
                  style={{
                    padding: "16px",
                    borderRadius: "14px",
                    border: "1px solid #e6edf7",
                    backgroundColor: "#fbfdff",
                  }}
                >
                  <h3 style={{ margin: "0 0 12px", fontSize: "16px", fontWeight: 800, color: "#1e355e" }}>
                    {group.title}
                  </h3>
                  {group.rows.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "14px", color: "#667085" }}>집계된 데이터가 없습니다.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {group.rows.slice(0, 8).map((row) => (
                        <div key={row.key}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: "14px",
                              fontWeight: 700,
                              marginBottom: "4px",
                            }}
                          >
                            <span>{row.label}</span>
                            <span style={{ color: "#344054" }}>
                              {row.total}건
                              {row.confirmed > 0 ? ` · 공감 ${row.confirmed}` : ""}
                              {row.reviewNeeded > 0 ? ` · 검수 ${row.reviewNeeded}` : ""}
                            </span>
                          </div>
                          <div
                            style={{
                              height: "8px",
                              borderRadius: "999px",
                              backgroundColor: "#e6edf7",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.max(4, Math.round((row.total / maxVal) * 100))}%`,
                                height: "100%",
                                backgroundColor: "#245bc3",
                                borderRadius: "999px",
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>

        {/* 대화 원문 · 명리 근거 · 원국 스냅샷 검수 테이블 */}
        <SectionCard
          title={`설화 통합 대화 검수 (${summary?.filteredCount ?? 0}건)`}
          subtitle="행을 클릭하면 설화 답변 전문, 명리 근거, 고객 누적 성향 기억, 원국 스냅샷(saju_context)을 모두 확인할 수 있습니다."
          open={openSections.chats}
          onToggle={() => setOpenSections((p) => ({ ...p, chats: !p.chats }))}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
              marginBottom: "16px",
              alignItems: "center",
            }}
          >
            <select
              value={serviceKey}
              onChange={(e) => setServiceKey(e.target.value)}
              style={{
                padding: "9px 12px",
                borderRadius: "10px",
                border: "1px solid #cdd8ec",
                fontSize: "14.5px",
                fontWeight: 600,
              }}
            >
              {SERVICE_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>

            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              style={{
                padding: "9px 12px",
                borderRadius: "10px",
                border: "1px solid #cdd8ec",
                fontSize: "14.5px",
                fontWeight: 600,
              }}
            >
              <option value="all">전체 품질 등급</option>
              <option value="trainable">학습 적격 (Gold + Silver)</option>
              <option value="gold">Gold (최우수)</option>
              <option value="silver">Silver (정제)</option>
              <option value="review_needed">검수 필요</option>
              <option value="admin_test">관리자 테스트</option>
              <option value="excluded">제외 대상</option>
            </select>

            <select
              value={signal}
              onChange={(e) => setSignal(e.target.value)}
              style={{
                padding: "9px 12px",
                borderRadius: "10px",
                border: "1px solid #cdd8ec",
                fontSize: "14.5px",
                fontWeight: 600,
              }}
            >
              <option value="all">전체 반응 신호</option>
              <option value="review_needed">검수 필요 (차이 + 팩트정정)</option>
              <option value="confirmed">공감·적중 (confirmed)</option>
              <option value="outcome_report">실제 결과 (outcome_report)</option>
              <option value="partial">부분 일치 (partial)</option>
              <option value="mismatch">성향 차이 (mismatch)</option>
              <option value="fact_correction">팩트 정정 (fact_correction)</option>
              <option value="none">일반 대화 (none)</option>
            </select>

            <form onSubmit={handleSearchSubmit} style={{ display: "flex", gap: "8px", flex: "1 1 260px" }}>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="질문, 답변, 일주(예: 경진), 성향 메모 검색..."
                style={{
                  flex: 1,
                  minWidth: "180px",
                  padding: "9px 14px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "14.5px",
                }}
              />
              <button
                type="submit"
                style={{
                  padding: "9px 16px",
                  borderRadius: "10px",
                  border: "1px solid #245bc3",
                  backgroundColor: "#245bc3",
                  color: "#ffffff",
                  fontSize: "14.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                검색
              </button>
              {(appliedQuery || serviceKey !== "all" || tier !== "all" || signal !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setServiceKey("all");
                    setTier("all");
                    setSignal("all");
                    setSearchInput("");
                    setAppliedQuery("");
                  }}
                  style={{
                    padding: "9px 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    backgroundColor: "#ffffff",
                    color: "#475467",
                    fontSize: "14.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  초기화
                </button>
              )}
            </form>
          </div>

          {items.length === 0 ? (
            <div style={{ padding: "36px 16px", textAlign: "center", color: "#667085", fontSize: "16px" }}>
              조건에 맞는 설화 대화 기록이 없습니다.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: "14.5px",
                  minWidth: "980px",
                }}
              >
                <thead>
                  <tr style={{ backgroundColor: "#f7f9fd", borderBottom: "2px solid #dce5f3", textAlign: "left" }}>
                    <th style={{ padding: "12px 10px", width: "110px" }}>시각(KST)</th>
                    <th style={{ padding: "12px 10px", width: "130px" }}>등급 · 메뉴</th>
                    <th style={{ padding: "12px 10px", width: "135px" }}>사주 · 프로필</th>
                    <th style={{ padding: "12px 10px", width: "135px" }}>주제 · 감정</th>
                    <th style={{ padding: "12px 10px", width: "120px" }}>반응 신호</th>
                    <th style={{ padding: "12px 10px" }}>질문 · 추출 성향 메모</th>
                    <th style={{ padding: "12px 10px", width: "90px", textAlign: "center" }}>근거/원국</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const isOpen = expandedId === item.message_id;
                    const hasCtx = item.saju_context && Object.keys(item.saju_context).length > 0;
                    return (
                      <Fragment key={item.message_id}>
                        <tr
                          onClick={() => setExpandedId(isOpen ? null : item.message_id)}
                          style={{
                            borderBottom: "1px solid #edf2f9",
                            cursor: "pointer",
                            backgroundColor: isOpen ? "#f4f8ff" : "#ffffff",
                          }}
                        >
                          <td style={{ padding: "12px 10px", color: "#475467", whiteSpace: "nowrap" }}>
                            {formatKst(item.created_at)}
                          </td>
                          <td style={{ padding: "12px 10px" }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: "4px", alignItems: "flex-start" }}>
                              <Pill meta={TIER_META[item.quality_tier]} fallback={item.quality_tier} />
                              <span style={{ fontSize: "13px", color: "#475467", fontWeight: 700 }}>
                                {item.service_label}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "12px 10px", color: "#132240" }}>
                            <div style={{ fontWeight: 700 }}>{item.day_pillar || "미연결"}</div>
                            <div style={{ fontSize: "13px", color: "#667085" }}>
                              {item.age_group} · {item.gender}
                            </div>
                          </td>
                          <td style={{ padding: "12px 10px" }}>
                            <div style={{ fontWeight: 700 }}>{item.topic_category}</div>
                            <div style={{ fontSize: "13px", color: "#667085" }}>{item.emotion_tag}</div>
                          </td>
                          <td style={{ padding: "12px 10px" }}>
                            <Pill meta={SIGNAL_META[item.user_feedback_signal]} fallback={item.user_feedback_signal} />
                          </td>
                          <td style={{ padding: "12px 10px" }}>
                            <div style={{ fontWeight: 700, color: "#132240", lineHeight: 1.45 }}>
                              {item.question.length > 90 ? item.question.slice(0, 90) + "…" : item.question}
                            </div>
                            {item.extracted_trait_memo && (
                              <div style={{ fontSize: "13px", color: "#1c4da1", marginTop: "4px", fontWeight: 600 }}>
                                메모: {item.extracted_trait_memo}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "12px 10px", textAlign: "center", fontSize: "13px", fontWeight: 700 }}>
                            <span style={{ color: item.reason ? "#067647" : "#98a2b3" }}>
                              {item.reason ? "근거O" : "근거-"}
                            </span>
                            {" / "}
                            <span style={{ color: hasCtx ? "#1c4da1" : "#98a2b3" }}>
                              {hasCtx ? "원국O" : "원국-"}
                            </span>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr style={{ backgroundColor: "#f8fbff", borderBottom: "2px solid #cdd8ec" }}>
                            <td colSpan={7} style={{ padding: "18px 20px" }}>
                              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px" }}>
                                <div style={{ padding: "14px 16px", borderRadius: "12px", backgroundColor: "#ffffff", border: "1px solid #dce5f3" }}>
                                  <div style={{ fontSize: "13px", fontWeight: 800, color: "#1c4da1", marginBottom: "6px" }}>
                                    고객 질문 원문
                                  </div>
                                  <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#132240" }}>
                                    {item.question}
                                  </div>
                                  <div style={{ fontSize: "13px", fontWeight: 800, color: "#067647", marginTop: "14px", marginBottom: "6px" }}>
                                    설화 답변
                                  </div>
                                  {item.answer_headline && (
                                    <div style={{ fontWeight: 800, color: "#132240", marginBottom: "6px" }}>
                                      {item.answer_headline}
                                    </div>
                                  )}
                                  <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.65, color: "#344054" }}>
                                    {item.answer}
                                  </div>
                                </div>

                                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                  <div style={{ padding: "14px 16px", borderRadius: "12px", backgroundColor: "#ffffff", border: "1px solid #dce5f3" }}>
                                    <div style={{ fontSize: "13px", fontWeight: 800, color: "#4e28b5", marginBottom: "6px" }}>
                                      명리 근거 (reason)
                                    </div>
                                    <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#344054" }}>
                                      {item.reason || "(명리 근거 없음 — 일반 대화 또는 되묻기 턴)"}
                                    </div>
                                  </div>

                                  <div style={{ padding: "14px 16px", borderRadius: "12px", backgroundColor: "#ffffff", border: "1px solid #dce5f3" }}>
                                    <div style={{ fontSize: "13px", fontWeight: 800, color: "#8a5a00", marginBottom: "6px" }}>
                                      맞춤 성향 기억 (personal_memory)
                                    </div>
                                    <div style={{ lineHeight: 1.6, color: "#344054" }}>
                                      {item.personal_memory || "(누적된 맞춤 성향 기억 없음)"}
                                    </div>
                                  </div>

                                  <div style={{ padding: "14px 16px", borderRadius: "12px", backgroundColor: "#ffffff", border: "1px solid #dce5f3" }}>
                                    <div style={{ fontSize: "13px", fontWeight: 800, color: "#1e355e", marginBottom: "6px" }}>
                                      원국 구조 스냅샷 (saju_context)
                                    </div>
                                    {hasCtx ? (
                                      <div style={{ fontSize: "13.5px", lineHeight: 1.65, color: "#344054" }}>
                                        {item.saju_context.pillarsLabel && (
                                          <div><strong>원국:</strong> {item.saju_context.pillarsLabel}</div>
                                        )}
                                        {item.saju_context.elementCounts && (
                                          <div>
                                            <strong>오행:</strong>{" "}
                                            {Object.entries(item.saju_context.elementCounts)
                                              .map(([k, v]) => `${k} ${v}`)
                                              .join(" · ")}
                                          </div>
                                        )}
                                        {Array.isArray(item.saju_context.missingElements) &&
                                          item.saju_context.missingElements.length > 0 && (
                                            <div><strong>부족 오행:</strong> {item.saju_context.missingElements.join(", ")}</div>
                                          )}
                                        {Array.isArray(item.saju_context.excessElements) &&
                                          item.saju_context.excessElements.length > 0 && (
                                            <div><strong>강한 오행:</strong> {item.saju_context.excessElements.join(", ")}</div>
                                          )}
                                        {(item.saju_context.todayDate || item.saju_context.todayIljin) && (
                                          <div>
                                            <strong>상담일 일진:</strong> {item.saju_context.todayDate}{" "}
                                            {item.saju_context.todayIljin}
                                            {item.saju_context.todaySipseong ? ` (${item.saju_context.todaySipseong})` : ""}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <div style={{ color: "#667085", fontSize: "13.5px" }}>
                                        원국 스냅샷 미기록 (v2 적용 이전 대화 또는 만세력 미연결)
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        {/* 고객별 누적 성향 기억(personal_memory) 세션 목록 */}
        <SectionCard
          title={`세션별 맞춤 기억 · 재방문 안부 현황 (${sessions.length}개)`}
          subtitle="설화가 고객별로 기억해 둔 실제 성향·근황(personal_memory)과 마지막 3일+ 재방문 안부 시점을 확인합니다."
          open={openSections.sessions}
          onToggle={() => setOpenSections((p) => ({ ...p, sessions: !p.sessions }))}
        >
          {sessions.length === 0 ? (
            <p style={{ margin: 0, color: "#667085", fontSize: "15px" }}>저장된 설화 세션이 없습니다.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14.5px", minWidth: "820px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f7f9fd", borderBottom: "2px solid #dce5f3", textAlign: "left" }}>
                    <th style={{ padding: "10px" }}>최근 대화</th>
                    <th style={{ padding: "10px" }}>구분 · 메뉴</th>
                    <th style={{ padding: "10px", width: "85px" }}>대화수</th>
                    <th style={{ padding: "10px" }}>누적 맞춤 기억 (personal_memory)</th>
                    <th style={{ padding: "10px" }}>최근 고민 요약</th>
                    <th style={{ padding: "10px" }}>마지막 안부</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.id} style={{ borderBottom: "1px solid #edf2f9" }}>
                      <td style={{ padding: "10px", whiteSpace: "nowrap", color: "#475467" }}>
                        {formatKst(s.updated_at)}
                      </td>
                      <td style={{ padding: "10px" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", alignItems: "flex-start" }}>
                          <Pill
                            meta={
                              s.is_admin_test
                                ? TIER_META.admin_test
                                : { label: "일반 회원", bg: "#e8f2ff", color: "#1c4da1", border: "#bdd7ff" }
                            }
                          />
                          <span style={{ fontSize: "13px", color: "#475467", fontWeight: 700 }}>
                            {s.last_service_label}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: "10px", fontWeight: 800 }}>{s.message_count}건</td>
                      <td style={{ padding: "10px", lineHeight: 1.5, color: "#132240" }}>
                        {s.personal_memory || <span style={{ color: "#98a2b3" }}>-</span>}
                      </td>
                      <td style={{ padding: "10px", lineHeight: 1.5, color: "#475467" }}>
                        {s.rolling_summary || "-"}
                      </td>
                      <td style={{ padding: "10px", whiteSpace: "nowrap", color: "#667085" }}>
                        {s.last_checkin_at ? formatKst(s.last_checkin_at) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </OperationsShell>
  );
}
