"use client";

import { useCallback, useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";
import CollapsibleSection from "../CollapsibleSection";

const PRESET_OPTIONS = [
  { key: "today", label: "오늘" },
  { key: "7", label: "최근 7일" },
  { key: "30", label: "최근 30일" },
  { key: "90", label: "최근 90일" },
];

const CATEGORY_OPTIONS = [
  { key: "all", label: "전체 구분" },
  { key: "activity", label: "고객 활동·동선" },
  { key: "security", label: "보안·해킹 감사" },
  { key: "ai_billing", label: "AI·과금" },
  { key: "error", label: "서버 오류" },
  { key: "admin", label: "관리자 활동" },
];

const SEVERITY_OPTIONS = [
  { key: "all", label: "전체 등급" },
  { key: "info", label: "일반(info)" },
  { key: "warn", label: "주의(warn)" },
  { key: "critical", label: "위험(critical)" },
];

const LIVE_PAGE_SIZE = 15;

function getTodayKstString() {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function getDaysAgoKstString(daysBack) {
  const kst = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000 + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function formatDateTimeFull(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().replace("T", " ").slice(0, 19);
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s}초`;
  const min = Math.floor(s / 60);
  const rem = s % 60;
  if (min < 60) return rem > 0 ? `${min}분 ${rem}초` : `${min}분`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return `${hr}시간 ${remMin}분`;
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function detectBrowserName(ua) {
  const s = String(ua || "");
  if (!s) return "";
  if (s.includes("KAKAOTALK")) return "카카오톡";
  if (s.includes("NAVER")) return "네이버앱";
  if (s.includes("SamsungBrowser")) return "삼성인터넷";
  if (s.includes("Edg/")) return "Edge";
  if (s.includes("Whale/")) return "웨일";
  if (s.includes("Chrome/") && !s.includes("Chromium")) return "Chrome";
  if (s.includes("Safari/") && !s.includes("Chrome/")) return "Safari";
  if (s.includes("Firefox/")) return "Firefox";
  return "기타 브라우저";
}

function deviceLabel(deviceType) {
  if (deviceType === "mobile") return "모바일";
  if (deviceType === "pc") return "PC";
  return "기타";
}

function severityBadge(sev) {
  if (sev === "critical") {
    return { bg: "#fef2f2", color: "#b42318", border: "#fecaca", label: "위험" };
  }
  if (sev === "warn") {
    return { bg: "#fff7ed", color: "#c2410c", border: "#fed7aa", label: "주의" };
  }
  return { bg: "#edf3ff", color: "#1843ad", border: "#c7dafc", label: "일반" };
}

function eventLabel(ev) {
  const map = {
    page_enter: "페이지 진입",
    page_leave: "페이지 이탈(체류)",
    service_click: "기능 클릭",
    cta_click: "버튼 이동",
    "security.rate_limit_exceeded": "과다 요청 차단(봇·공격 의심)",
    "auth.unauthorized": "비인가 접근 차단",
    "auth.login_success": "로그인 성공",
    "auth.login_fail": "로그인 실패",
  };
  return map[ev] || ev;
}

export default function AdminServiceLogsPage() {
  const access = useOperator();

  // 기본 조회 기간: 오늘 (운영 현황 '오늘 방문자'와 100% 동일 기준)
  const [preset, setPreset] = useState("today");
  const [draftStartDate, setDraftStartDate] = useState(() => getTodayKstString());
  const [draftEndDate, setDraftEndDate] = useState(() => getTodayKstString());
  const [appliedStartDate, setAppliedStartDate] = useState(() => getTodayKstString());
  const [appliedEndDate, setAppliedEndDate] = useState(() => getTodayKstString());

  const [category, setCategory] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [queryText, setQueryText] = useState("");
  const [livePage, setLivePage] = useState(0);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);

  const [archiving, setArchiving] = useState(false);
  const [archiveRetentionDays, setArchiveRetentionDays] = useState("90");
  const [archiveNotice, setArchiveNotice] = useState("");

  // 모든 리스트 기본 접힘 — 한 화면에서 요약·건수 확인 후 필요한 항목만 펼침
  // 순 방문자 수 박스 클릭 시 펼쳐지는 방문자별 상세 패널
  const [visitorDetailOpen, setVisitorDetailOpen] = useState(false);
  const [visitorTypeFilter, setVisitorTypeFilter] = useState("all"); // all | member | guest

  const [openSections, setOpenSections] = useState({
    live: false,
    services: false,
    transitions: false,
    users: false,
    security: false,
    archives: false,
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllSections = (nextOpen) => {
    setOpenSections({
      live: nextOpen,
      services: nextOpen,
      transitions: nextOpen,
      users: nextOpen,
      security: nextOpen,
      archives: nextOpen,
    });
  };

  const applyPreset = (key) => {
    const today = getTodayKstString();
    const start =
      key === "today"
        ? today
        : getDaysAgoKstString(Math.max(0, Number(key) - 1));
    setPreset(key);
    setDraftStartDate(start);
    setDraftEndDate(today);
    setAppliedStartDate(start);
    setAppliedEndDate(today);
    setLivePage(0);
  };

  const handleApplyCustomDates = (e) => {
    e.preventDefault();
    if (!draftStartDate || !draftEndDate) return;
    const start = draftStartDate <= draftEndDate ? draftStartDate : draftEndDate;
    const end = draftStartDate <= draftEndDate ? draftEndDate : draftStartDate;
    setPreset("custom");
    setDraftStartDate(start);
    setDraftEndDate(end);
    setAppliedStartDate(start);
    setAppliedEndDate(end);
    setLivePage(0);
  };

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        startDate: appliedStartDate,
        endDate: appliedEndDate,
        category,
        severity,
        q: queryText,
      });
      const res = await fetch(`/api/admin/logs?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        if (json?.needsSqlSetup) setNeedsSqlSetup(true);
        throw new Error(json?.error || "로그 데이터를 불러오지 못했습니다.");
      }
      setNeedsSqlSetup(false);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "로그 조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [appliedStartDate, appliedEndDate, category, severity, queryText]);

  useEffect(() => {
    if (access.status !== "ready") return;
    void loadLogs();
  }, [access.status, loadLogs]);

  const handleManualArchive = async () => {
    const d = Number(archiveRetentionDays);
    const confirmMsg =
      d === 0
        ? "현재 DB에 쌓인 모든 로그를 날짜별 .jsonl.gz 파일로 압축 보관하고 DB에서 비우시겠습니까?"
        : `${d}일 이전 로그를 날짜별 .jsonl.gz 파일로 압축 보관한 뒤 DB에서 정리하시겠습니까?`;
    if (!window.confirm(confirmMsg)) return;

    setArchiving(true);
    setArchiveNotice("");
    setError("");
    try {
      const res = await fetch("/api/admin/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retentionDays: d }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "로그 압축 보관에 실패했습니다.");
      }
      if (json.totalArchivedRows === 0) {
        setArchiveNotice(`${d}일 이전에 보관 대상 로그가 아직 없습니다.`);
      } else {
        setArchiveNotice(
          `완료: ${json.archivedFiles.length}개 날짜 파일(.jsonl.gz)에 총 ${json.totalArchivedRows.toLocaleString("ko-KR")}건을 압축 보관(${formatBytes(json.totalRawBytes)} → ${formatBytes(json.totalGzipBytes)})하고 DB를 정리했습니다.`,
        );
      }
      await loadLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "압축 보관 중 오류가 발생했습니다.");
    } finally {
      setArchiving(false);
    }
  };

  const liveDownloadHref = (format) => {
    const qs = new URLSearchParams({
      source: "live",
      format,
      startDate: appliedStartDate,
      endDate: appliedEndDate,
      category,
      severity,
      q: queryText,
    });
    return `/api/admin/logs/download?${qs.toString()}`;
  };

  const archiveDownloadHref = (storagePath, format) => {
    const qs = new URLSearchParams({
      source: "archive",
      format,
      path: storagePath,
    });
    return `/api/admin/logs/download?${qs.toString()}`;
  };

  const filterByKeyword = (keyword) => {
    const clean = String(keyword || "").trim();
    if (!clean) return;
    setSearchInput(clean);
    setQueryText(clean);
    setCategory("all");
    setSeverity("all");
    setLivePage(0);
    setOpenSections((prev) => ({ ...prev, live: true }));
    window.setTimeout(() => {
      document.getElementById("section-live-logs")?.scrollIntoView({ behavior: "smooth" });
    }, 80);
  };

  const allLogs = data?.recentLogs || [];
  const totalLivePages = Math.max(1, Math.ceil(allLogs.length / LIVE_PAGE_SIZE));
  const safeLivePage = Math.min(livePage, totalLivePages - 1);
  const pagedLogs = allLogs.slice(
    safeLivePage * LIVE_PAGE_SIZE,
    (safeLivePage + 1) * LIVE_PAGE_SIZE,
  );
  const maxVisitors = Math.max(1, ...(data?.serviceStats || []).map((s) => s.uniqueVisitors || 0));

  return (
    <OperationsShell section="stats" subSection="logs" title="서비스 통계 · 로그 정보" access={access}>
      <div
        style={{
          maxWidth: "1460px",
          margin: "0 auto",
          padding: "4px 6px 64px",
          color: "#132240",
          fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', sans-serif",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        {/* 상단 안내 + 기간 직접 검색 바 */}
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
            <p style={{ margin: 0, fontSize: "18.5px", color: "#475467", fontWeight: 600 }}>
              조회 기간:{" "}
              <strong style={{ color: "#132240" }}>
                {appliedStartDate === appliedEndDate
                  ? `${appliedStartDate} (당일)`
                  : `${appliedStartDate} ~ ${appliedEndDate}`}
              </strong>{" "}
              · 운영 현황 방문자 수와 동일한 실측 로그 기준입니다.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setAllSections(true)}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#f7f9fd",
                  color: "#1e355e",
                  fontSize: "16.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                모두 펼치기
              </button>
              <button
                type="button"
                onClick={() => setAllSections(false)}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#ffffff",
                  color: "#475467",
                  fontSize: "16.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                모두 접기
              </button>
              <button
                type="button"
                onClick={() => void loadLogs()}
                disabled={loading}
                style={{
                  padding: "10px 18px",
                  borderRadius: "10px",
                  border: "1px solid #245bc3",
                  backgroundColor: "#245bc3",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "16.5px",
                  cursor: "pointer",
                }}
              >
                {loading ? "불러오는 중..." : "새로고침"}
              </button>
            </div>
          </div>

          {/* 기간 단축 버튼 + 시작일~종료일 직접 지정 */}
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
                      padding: "11px 18px",
                      borderRadius: "10px",
                      border: active ? "1.5px solid #245bc3" : "1px solid #d5dfef",
                      backgroundColor: active ? "#245bc3" : "#ffffff",
                      color: active ? "#ffffff" : "#2b3b5c",
                      fontWeight: 800,
                      fontSize: "17px",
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
              <span style={{ fontSize: "17px", fontWeight: 700, color: "#344054" }}>기간 지정</span>
              <input
                type="date"
                aria-label="조회 시작일"
                value={draftStartDate}
                max={getTodayKstString()}
                onChange={(e) => setDraftStartDate(e.target.value)}
                style={{
                  height: "46px",
                  padding: "0 12px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "#132240",
                }}
              />
              <span style={{ fontSize: "18px", fontWeight: 700, color: "#667085" }}>~</span>
              <input
                type="date"
                aria-label="조회 종료일"
                value={draftEndDate}
                max={getTodayKstString()}
                onChange={(e) => setDraftEndDate(e.target.value)}
                style={{
                  height: "46px",
                  padding: "0 12px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "#132240",
                }}
              />
              <button
                type="submit"
                style={{
                  height: "46px",
                  padding: "0 20px",
                  borderRadius: "10px",
                  border: 0,
                  backgroundColor: "#132240",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "17px",
                  cursor: "pointer",
                }}
              >
                기간 조회
              </button>
            </form>
          </div>
        </section>

        {archiveNotice && (
          <div
            role="status"
            style={{
              padding: "16px 20px",
              borderRadius: "14px",
              border: "1px solid #abefc6",
              backgroundColor: "#ecfdf3",
              color: "#067647",
              fontSize: "17.5px",
              fontWeight: 700,
            }}
          >
            {archiveNotice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              padding: "18px 22px",
              borderRadius: "14px",
              border: "1px solid #fecaca",
              backgroundColor: "#fef2f2",
              color: "#991b1b",
              fontSize: "18px",
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontWeight: 800 }}>{error}</div>
            {needsSqlSetup && (
              <p style={{ margin: "6px 0 0", fontSize: "16.5px" }}>
                Supabase Dashboard → SQL Editor에서 <code>supabase_service_logs.sql</code> 및 권한 SQL을 실행해 주세요.
              </p>
            )}
          </div>
        )}

        {data?.serviceRoleWarning && (
          <div
            style={{
              padding: "14px 18px",
              borderRadius: "12px",
              border: "1px solid #fed7aa",
              backgroundColor: "#fff7ed",
              color: "#9a3412",
              fontSize: "16.5px",
              fontWeight: 600,
            }}
          >
            {data.serviceRoleWarning}
          </div>
        )}

        {data && !data.cronConfigured && (
          <div
            style={{
              padding: "15px 20px",
              borderRadius: "12px",
              border: "1px solid #f5d38e",
              backgroundColor: "#fffaf0",
              color: "#7a4b00",
              fontSize: "16.5px",
              lineHeight: 1.6,
            }}
          >
            <strong>새벽 3시 자동 백업 안내:</strong> 조회·수동 보관·다운로드는 지금 바로 작동합니다. 매일 새벽 3시
            자동 압축까지 켜려면 Vercel 환경변수에 <code>SUPABASE_SERVICE_ROLE_KEY</code>와{" "}
            <code>CRON_SECRET</code>을 등록해 주세요.
          </div>
        )}

        {/* 핵심 요약 카드 4개 — 1번 순 방문자 수 박스 클릭 시 방문자별 상세 패널 열림 */}
        {data?.summary && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "16px",
            }}
          >
            {/* 1번 카드: 클릭 가능한 순 방문자 수 박스 */}
            <button
              type="button"
              aria-expanded={visitorDetailOpen}
              onClick={() => setVisitorDetailOpen((prev) => !prev)}
              style={{
                textAlign: "left",
                padding: "22px 24px",
                borderRadius: "18px",
                border: visitorDetailOpen ? "2.5px solid #1843ad" : "2px solid #2158dc",
                backgroundColor: visitorDetailOpen ? "#e8f0ff" : "#f4f8ff",
                boxShadow: visitorDetailOpen
                  ? "0 10px 24px rgba(33, 88, 220, 0.18)"
                  : "0 4px 12px rgba(33, 88, 220, 0.10)",
                cursor: "pointer",
                transition: "all 0.16s ease",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  fontSize: "18px",
                  fontWeight: 800,
                  color: "#1843ad",
                }}
              >
                <span>순 방문자 수 (핵심)</span>
                <span
                  style={{
                    padding: "3px 10px",
                    borderRadius: "999px",
                    backgroundColor: "#2158dc",
                    color: "#ffffff",
                    fontSize: "14px",
                    fontWeight: 800,
                    whiteSpace: "nowrap",
                  }}
                >
                  {visitorDetailOpen ? "상세 닫기 ▴" : "상세 보기 ▾"}
                </span>
              </div>
              <div style={{ marginTop: "8px", fontSize: "38px", fontWeight: 800, color: "#2158dc", lineHeight: 1.15 }}>
                {data.summary.uniqueVisitors.toLocaleString("ko-KR")}명
              </div>
              <div style={{ marginTop: "8px", fontSize: "16.5px", color: "#344054", fontWeight: 600 }}>
                로그인 회원 {data.summary.loggedInVisitors}명 · 비회원 {data.summary.guestVisitors}명
              </div>
              <div style={{ marginTop: "6px", fontSize: "14.5px", color: "#1843ad", fontWeight: 700 }}>
                클릭하여 IP · 서비스별 체류 · API 비용 확인
              </div>
            </button>

            {[
              {
                label: "총 페이지 조회 · 세션",
                value: `${data.summary.totalPageViews.toLocaleString("ko-KR")}회`,
                sub: `세션 ${data.summary.uniqueSessions}회 · 인당 평균 ${data.summary.avgPagesPerVisitor}페이지`,
                accent: "#132240",
              },
              {
                label: "평균 체류시간",
                value: formatDuration(data.summary.avgDwellSec),
                sub: "페이지당 실제 머문 시간",
                accent: "#0f766e",
              },
              {
                label: "보안 경고 · DB 용량",
                value: `경고 ${data.summary.securityAlertCount.toLocaleString("ko-KR")}건`,
                sub: `DB ${data.summary.estimatedDbMb} MB (${data.summary.totalDbRows.toLocaleString("ko-KR")}건) · 파일 ${data.archives.length}개`,
                accent: data.summary.securityAlertCount > 0 ? "#b42318" : "#067647",
              },
            ].map((card) => (
              <div
                key={card.label}
                style={{
                  padding: "22px 24px",
                  borderRadius: "18px",
                  border: "1px solid #dce5f3",
                  backgroundColor: "#ffffff",
                }}
              >
                <div style={{ fontSize: "18px", fontWeight: 700, color: "#52607a" }}>
                  {card.label}
                </div>
                <div style={{ marginTop: "8px", fontSize: "38px", fontWeight: 800, color: card.accent, lineHeight: 1.15 }}>
                  {card.value}
                </div>
                <div style={{ marginTop: "8px", fontSize: "16.5px", color: "#475467", fontWeight: 600 }}>
                  {card.sub}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ==================== 순 방문자 상세 패널 (박스 클릭 시 열림) ==================== */}
        {data && visitorDetailOpen && (() => {
          const allVisitors = data.visitorDetails || [];
          const filteredVisitors = allVisitors.filter((v) => {
            if (visitorTypeFilter === "member") return v.isMember;
            if (visitorTypeFilter === "guest") return !v.isMember;
            return true;
          });
          const totalApiCost = data.summary?.totalVisitorApiCostKrw || 0;
          const totalApiGens = data.summary?.totalVisitorApiGenerations || 0;

          return (
            <section
              id="visitor-detail-panel"
              aria-label="순 방문자별 상세 내역"
              style={{
                borderRadius: "20px",
                border: "2px solid #2158dc",
                backgroundColor: "#ffffff",
                boxShadow: "0 12px 30px rgba(33, 88, 220, 0.12)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px 16px",
                  padding: "20px 24px",
                  backgroundColor: "#f0f5ff",
                  borderBottom: "1px solid #d4e2fc",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <h2 style={{ margin: 0, fontSize: "23px", fontWeight: 800, color: "#102650" }}>
                      순 방문자 {allVisitors.length}명 상세 내역
                    </h2>
                    <span
                      style={{
                        padding: "5px 13px",
                        borderRadius: "999px",
                        backgroundColor: "#ffffff",
                        border: "1px solid #c3d6fa",
                        color: "#8c2d45",
                        fontSize: "16px",
                        fontWeight: 800,
                      }}
                    >
                      접속 회원 추정 API 비용 합계: 약 {totalApiCost.toLocaleString("ko-KR")}원 ({totalApiGens}건 생성)
                    </span>
                  </div>
                  <p style={{ margin: "6px 0 0", fontSize: "16.5px", color: "#475467", fontWeight: 500 }}>
                    각 방문자의 접속 IP, 회원 이름, 본 서비스별 머무른 시간과 기간 내 추정 AI API 비용을 한눈에 확인합니다.
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  {[
                    { key: "all", label: `전체 (${allVisitors.length})` },
                    { key: "member", label: `회원 (${allVisitors.filter((v) => v.isMember).length})` },
                    { key: "guest", label: `비회원 (${allVisitors.filter((v) => !v.isMember).length})` },
                  ].map((f) => {
                    const active = visitorTypeFilter === f.key;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setVisitorTypeFilter(f.key)}
                        style={{
                          padding: "9px 15px",
                          borderRadius: "10px",
                          border: active ? "1.5px solid #2158dc" : "1px solid #cdd8ec",
                          backgroundColor: active ? "#2158dc" : "#ffffff",
                          color: active ? "#ffffff" : "#2b3b5c",
                          fontSize: "16px",
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setVisitorDetailOpen(false)}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      color: "#132240",
                      fontSize: "16px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    닫기 ×
                  </button>
                </div>
              </div>

              {!data.usedServiceRole && (
                <div
                  style={{
                    padding: "13px 24px",
                    backgroundColor: "#fffaf0",
                    borderBottom: "1px solid #f5d38e",
                    color: "#7a4b00",
                    fontSize: "15.5px",
                    fontWeight: 600,
                  }}
                >
                  참고: 현재 <code>SUPABASE_SERVICE_ROLE_KEY</code>가 미등록 상태라 다른 회원의 AI 풀이 생성 건수가
                  조회되지 않아 0원으로 보일 수 있습니다. 키 등록 후 전체 회원별 실제 API 비용이 자동 합산됩니다.
                </div>
              )}

              <div style={{ padding: "20px 24px", overflowX: "auto" }}>
                {filteredVisitors.length === 0 ? (
                  <p style={{ margin: "12px 0", textAlign: "center", fontSize: "18px", color: "#667085" }}>
                    선택한 조건에 해당하는 방문자가 없습니다.
                  </p>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17.5px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #dce5f3", textAlign: "left", color: "#52607a" }}>
                        <th style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>회원 이름 · 구분</th>
                        <th style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>접속 IP 주소 · 기기</th>
                        <th style={{ padding: "13px 10px" }}>이용 서비스 &amp; 서비스별 머무른 시간</th>
                        <th style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>총 체류</th>
                        <th style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>추정 API 비용</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredVisitors.map((v) => (
                        <tr key={v.userKey} style={{ borderBottom: "1px solid #eef2f8", verticalAlign: "top" }}>
                          <td style={{ padding: "15px 10px", minWidth: "200px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                              <span
                                style={{
                                  padding: "3px 10px",
                                  borderRadius: "999px",
                                  backgroundColor: v.isMember ? "#edf3ff" : "#f2f4f7",
                                  color: v.isMember ? "#1843ad" : "#475467",
                                  border: v.isMember ? "1px solid #c7dafc" : "1px solid #d8e0ec",
                                  fontSize: "14px",
                                  fontWeight: 800,
                                }}
                              >
                                {v.isMember ? "회원" : "비회원"}
                              </span>
                              <button
                                type="button"
                                onClick={() => filterByKeyword(v.userEmail || v.userName || v.lastIp)}
                                title="클릭하면 이 방문자의 전체 시간순 로그로 이동합니다"
                                style={{
                                  border: 0,
                                  background: "transparent",
                                  padding: 0,
                                  color: "#132240",
                                  fontWeight: 800,
                                  fontSize: "18.5px",
                                  textDecoration: "underline",
                                  cursor: "pointer",
                                }}
                              >
                                {v.userName}
                              </button>
                            </div>
                            {v.userEmail && (
                              <div style={{ marginTop: "4px", fontSize: "15px", color: "#52607a" }}>
                                {v.userEmail}
                              </div>
                            )}
                            <div style={{ marginTop: "3px", fontSize: "14.5px", color: "#667085", fontFamily: "monospace" }}>
                              최근 {formatDateTimeFull(v.lastSeen)}
                            </div>
                          </td>

                          <td style={{ padding: "15px 10px", whiteSpace: "nowrap" }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                              {(v.ipAddresses && v.ipAddresses.length > 0 ? v.ipAddresses : [v.lastIp]).map((ip) => (
                                <button
                                  key={ip}
                                  type="button"
                                  onClick={() => filterByKeyword(ip)}
                                  title="이 IP의 전체 접속 로그 보기"
                                  style={{
                                    border: 0,
                                    background: "transparent",
                                    padding: 0,
                                    textAlign: "left",
                                    fontFamily: "monospace",
                                    fontSize: "16.5px",
                                    fontWeight: 800,
                                    color: "#1843ad",
                                    textDecoration: "underline",
                                    cursor: "pointer",
                                  }}
                                >
                                  {ip}
                                </button>
                              ))}
                            </div>
                            <div style={{ marginTop: "4px", fontSize: "15px", color: "#667085" }}>
                              {deviceLabel(v.deviceType)} · 조회 {v.pageViews}회
                            </div>
                          </td>

                          <td style={{ padding: "15px 10px", minWidth: "280px" }}>
                            {(v.services || []).length === 0 ? (
                              <span style={{ color: "#98a2b3" }}>기록 없음</span>
                            ) : (
                              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                                {v.services.map((svc) => (
                                  <span
                                    key={svc.service}
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "6px",
                                      padding: "6px 12px",
                                      borderRadius: "10px",
                                      backgroundColor: "#f5f8fe",
                                      border: "1px solid #d5e2f7",
                                      fontSize: "16px",
                                      color: "#132240",
                                    }}
                                  >
                                    <strong style={{ color: "#1843ad" }}>{svc.service}</strong>
                                    <span style={{ color: "#52607a", fontWeight: 600 }}>
                                      {svc.views}회 ·{" "}
                                      <strong style={{ color: "#0f766e" }}>
                                        {svc.dwellSec > 0 ? formatDuration(svc.dwellSec) : "방문 중"}
                                      </strong>
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: "15px 10px", textAlign: "right", whiteSpace: "nowrap", fontWeight: 800, color: "#0f766e" }}>
                            {v.totalDwellSec > 0 ? formatDuration(v.totalDwellSec) : "-"}
                          </td>

                          <td style={{ padding: "15px 10px", textAlign: "right", minWidth: "180px" }}>
                            {v.estimatedApiCostKrw > 0 ? (
                              <>
                                <div style={{ fontSize: "20px", fontWeight: 800, color: "#8c2d45", whiteSpace: "nowrap" }}>
                                  약 {v.estimatedApiCostKrw.toLocaleString("ko-KR")}원
                                </div>
                                <div style={{ marginTop: "3px", fontSize: "14.5px", color: "#52607a" }}>
                                  신규 {v.apiGenerationCount}건 생성
                                </div>
                                {(v.apiBreakdown || []).length > 0 && (
                                  <div style={{ marginTop: "4px", fontSize: "13.5px", color: "#667085", lineHeight: 1.45 }}>
                                    {v.apiBreakdown
                                      .map((b) => `${b.service} ${b.count}건(${b.costKrw}원)`)
                                      .join(" · ")}
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <div style={{ fontSize: "18.5px", fontWeight: 800, color: "#667085" }}>0원</div>
                                <div style={{ marginTop: "3px", fontSize: "14px", color: "#98a2b3" }}>
                                  {v.isMember ? "캐시 조회 · 신규 호출 없음" : "비회원 · 과금 없음"}
                                </div>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          );
        })()}

        {/* ==================== 접이식 섹션 1: 실시간 접속 기록 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-live-logs"
            title="1. 실시간 접속 기록 (접속 시간 · 접속 아이디 · 접속 IP)"
            description="아이디·이름·IP로 검색하고 엑셀(.csv) 또는 원본 압축(.jsonl.gz)으로 내려받습니다."
            badges={[
              { text: `총 ${allLogs.length.toLocaleString("ko-KR")}건`, tone: "blue" },
              ...(queryText ? [{ text: `검색: ${queryText}`, tone: "warn" }] : []),
            ]}
            open={openSections.live}
            onToggle={() => toggleSection("live")}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "18px",
              }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setLivePage(0);
                  setQueryText(searchInput.trim());
                }}
                style={{ display: "flex", gap: "8px", flexWrap: "wrap", flex: "1 1 380px" }}
              >
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="접속 아이디(이메일) · 이름 · 접속 IP · 서비스명 검색"
                  style={{
                    flex: "1 1 260px",
                    height: "48px",
                    padding: "0 15px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "17px",
                  }}
                />
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setLivePage(0);
                  }}
                  style={{
                    height: "48px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "17px",
                    backgroundColor: "#ffffff",
                  }}
                >
                  {CATEGORY_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <select
                  value={severity}
                  onChange={(e) => {
                    setSeverity(e.target.value);
                    setLivePage(0);
                  }}
                  style={{
                    height: "48px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "17px",
                    backgroundColor: "#ffffff",
                  }}
                >
                  {SEVERITY_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  style={{
                    height: "48px",
                    padding: "0 20px",
                    borderRadius: "10px",
                    border: 0,
                    backgroundColor: "#132240",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "17px",
                    cursor: "pointer",
                  }}
                >
                  검색
                </button>
                {queryText && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setQueryText("");
                      setLivePage(0);
                    }}
                    style={{
                      height: "48px",
                      padding: "0 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontWeight: 700,
                      fontSize: "17px",
                      cursor: "pointer",
                    }}
                  >
                    초기화
                  </button>
                )}
              </form>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <a
                  href={liveDownloadHref("csv")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    height: "48px",
                    padding: "0 18px",
                    borderRadius: "10px",
                    backgroundColor: "#067647",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "16.5px",
                    textDecoration: "none",
                  }}
                >
                  엑셀 다운로드 (.csv)
                </a>
                <a
                  href={liveDownloadHref("jsonl.gz")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    height: "48px",
                    padding: "0 18px",
                    borderRadius: "10px",
                    border: "1px solid #245bc3",
                    backgroundColor: "#edf3ff",
                    color: "#1843ad",
                    fontWeight: 800,
                    fontSize: "16.5px",
                    textDecoration: "none",
                  }}
                >
                  원본 압축 (.jsonl.gz)
                </a>
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>접속 시간 (KST)</th>
                    <th style={{ padding: "14px 10px" }}>접속 아이디 · 이름</th>
                    <th style={{ padding: "14px 10px" }}>접속 IP · 기기</th>
                    <th style={{ padding: "14px 10px" }}>등급 · 행동</th>
                    <th style={{ padding: "14px 10px" }}>이용 서비스 · 이동 동선</th>
                    <th style={{ padding: "14px 10px", textAlign: "right", whiteSpace: "nowrap" }}>체류시간</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedLogs.map((row) => {
                    const badge = severityBadge(row.severity);
                    const browser = detectBrowserName(row.user_agent);
                    const loginIdDisplay =
                      row.user_email || (row.user_id ? `ID:${String(row.user_id).slice(0, 8)}` : "비회원");
                    const filterAccountKey = row.user_email || row.user_name || row.session_id || "";
                    return (
                      <tr key={row.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td
                          style={{
                            padding: "14px 10px",
                            whiteSpace: "nowrap",
                            fontFamily: "monospace",
                            fontSize: "16.5px",
                            color: "#344054",
                            fontWeight: 600,
                          }}
                        >
                          {formatDateTimeFull(row.created_at)}
                        </td>
                        <td style={{ padding: "14px 10px", minWidth: "210px" }}>
                          <button
                            type="button"
                            onClick={() => filterByKeyword(filterAccountKey)}
                            style={{
                              border: 0,
                              background: "transparent",
                              padding: 0,
                              color: "#1843ad",
                              fontWeight: 800,
                              fontSize: "17.5px",
                              textDecoration: "underline",
                              cursor: "pointer",
                              textAlign: "left",
                            }}
                          >
                            {loginIdDisplay}
                          </button>
                          <div style={{ fontSize: "15.5px", color: "#52607a", marginTop: "3px" }}>
                            <strong>{row.user_name || "비회원"}</strong>
                            {row.user_id ? ` · UID ${String(row.user_id).slice(0, 8)}` : ""}
                          </div>
                        </td>
                        <td style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>
                          <button
                            type="button"
                            onClick={() => filterByKeyword(row.ip_address)}
                            style={{
                              border: 0,
                              background: "transparent",
                              padding: 0,
                              color: "#132240",
                              fontFamily: "monospace",
                              fontWeight: 800,
                              fontSize: "16.5px",
                              textDecoration: "underline",
                              cursor: "pointer",
                            }}
                          >
                            {row.ip_address || "unknown"}
                          </button>
                          <div style={{ fontSize: "15px", color: "#667085", marginTop: "3px" }}>
                            {deviceLabel(row.device_type)}
                            {browser ? ` · ${browser}` : ""}
                          </div>
                        </td>
                        <td style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>
                          <span
                            style={{
                              display: "inline-block",
                              marginRight: "8px",
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              fontSize: "15px",
                              fontWeight: 800,
                            }}
                          >
                            {badge.label}
                          </span>
                          <span style={{ fontWeight: 700 }}>{eventLabel(row.event)}</span>
                        </td>
                        <td style={{ padding: "14px 10px" }}>
                          <div style={{ fontWeight: 700, color: "#132240" }}>
                            {row.prevServiceName ? `${row.prevServiceName} → ` : ""}
                            {row.serviceName}
                          </div>
                          <div style={{ fontSize: "15px", color: "#667085", fontFamily: "monospace" }}>
                            {row.path || "-"}
                          </div>
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "right", whiteSpace: "nowrap", fontWeight: 700 }}>
                          {row.dwell_ms ? formatDuration(row.dwell_ms / 1000) : "-"}
                        </td>
                      </tr>
                    );
                  })}
                  {pagedLogs.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ padding: "36px", textAlign: "center", color: "#667085", fontSize: "18px" }}>
                        선택한 기간과 조건에 해당하는 접속 로그가 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {allLogs.length > LIVE_PAGE_SIZE && (
              <div
                style={{
                  marginTop: "18px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                }}
              >
                <span style={{ fontSize: "16.5px", color: "#52607a", fontWeight: 600 }}>
                  총 {allLogs.length}건 중 {safeLivePage * LIVE_PAGE_SIZE + 1}–
                  {Math.min((safeLivePage + 1) * LIVE_PAGE_SIZE, allLogs.length)} 표시
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <button
                    type="button"
                    disabled={safeLivePage === 0}
                    onClick={() => setLivePage((p) => Math.max(0, p - 1))}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontSize: "16.5px",
                      fontWeight: 700,
                      cursor: safeLivePage === 0 ? "not-allowed" : "pointer",
                      opacity: safeLivePage === 0 ? 0.5 : 1,
                    }}
                  >
                    이전
                  </button>
                  <span style={{ fontSize: "17px", fontWeight: 800 }}>
                    {safeLivePage + 1} / {totalLivePages}
                  </span>
                  <button
                    type="button"
                    disabled={safeLivePage + 1 >= totalLivePages}
                    onClick={() => setLivePage((p) => p + 1)}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontSize: "16.5px",
                      fontWeight: 700,
                      cursor: safeLivePage + 1 >= totalLivePages ? "not-allowed" : "pointer",
                      opacity: safeLivePage + 1 >= totalLivePages ? 0.5 : 1,
                    }}
                  >
                    다음
                  </button>
                </div>
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 접이식 섹션 2: 서비스별 방문자 수 · 평균 체류시간 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-services"
            title="2. 서비스별 방문자 수 · 평균 체류시간"
            description="어느 운세 메뉴에 가장 많은 방문자가 들어오고 오래 머무는지 순위로 비교합니다."
            badges={[{ text: `${(data.serviceStats || []).length}개 서비스`, tone: "blue" }]}
            open={openSections.services}
            onToggle={() => toggleSection("services")}
          >
            {(data.serviceStats || []).length === 0 ? (
              <p style={{ color: "#667085", fontSize: "18px", margin: 0 }}>선택한 기간에 방문 로그가 없습니다.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {data.serviceStats.map((row) => (
                  <div key={row.service}>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        gap: "8px",
                        fontSize: "19px",
                        marginBottom: "7px",
                      }}
                    >
                      <strong style={{ color: "#132240" }}>{row.service}</strong>
                      <span style={{ color: "#344054" }}>
                        방문자 <strong style={{ color: "#2158dc" }}>{row.uniqueVisitors}명</strong> · 조회{" "}
                        <strong>{row.views}회</strong> · 평균 체류{" "}
                        <strong style={{ color: "#0f766e" }}>{formatDuration(row.avgDwellSec)}</strong>
                      </span>
                    </div>
                    <div
                      style={{
                        height: "14px",
                        borderRadius: "999px",
                        backgroundColor: "#eef2f8",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(4, Math.round((row.uniqueVisitors / maxVisitors) * 100))}%`,
                          height: "100%",
                          borderRadius: "999px",
                          backgroundColor: "#245bc3",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 접이식 섹션 3: 이동 동선 TOP 15 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-transitions"
            title="3. 서비스 → 서비스 이동 동선 TOP 15"
            description="고객이 어떤 운세를 본 뒤 다음 어떤 서비스로 넘어가는지 전환 흐름을 확인합니다."
            badges={[{ text: `${(data.transitions || []).length}개 경로`, tone: "blue" }]}
            open={openSections.transitions}
            onToggle={() => toggleSection("transitions")}
          >
            {(data.transitions || []).length === 0 ? (
              <p style={{ color: "#667085", fontSize: "18px", margin: 0 }}>선택한 기간에 이동 동선 데이터가 없습니다.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "19px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "14px 10px" }}>이동 경로 (이전 서비스 → 다음 서비스)</th>
                      <th style={{ padding: "14px 10px", textAlign: "right" }}>이동 횟수</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transitions.map((t) => (
                      <tr key={t.routeFlow} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "14px 10px", fontWeight: 700 }}>{t.routeFlow}</td>
                        <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: "#245bc3" }}>
                          {t.count}회
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 접이식 섹션 4: 고객별 체류 · 주요 이용 서비스 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-users"
            title="4. 고객별 체류 · 주요 이용 서비스"
            description="접속 아이디를 누르면 위 1번 실시간 접속 기록에서 해당 고객의 전체 동선을 바로 추적합니다."
            badges={[{ text: `${(data.userJourneySummary || []).length}명`, tone: "blue" }]}
            open={openSections.users}
            onToggle={() => toggleSection("users")}
          >
            {(data.userJourneySummary || []).length === 0 ? (
              <p style={{ color: "#667085", fontSize: "18px", margin: 0 }}>선택한 기간에 고객 활동 기록이 없습니다.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "14px 10px" }}>접속 아이디 · 이름 · IP</th>
                      <th style={{ padding: "14px 10px" }}>가장 많이 본 서비스</th>
                      <th style={{ padding: "14px 10px", textAlign: "right" }}>총 체류시간</th>
                      <th style={{ padding: "14px 10px" }}>최근 접속 시간 (KST)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.userJourneySummary.map((u) => (
                      <tr key={u.userKey} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "14px 10px" }}>
                          <button
                            type="button"
                            onClick={() => filterByKeyword(u.userEmail || u.userName)}
                            style={{
                              border: 0,
                              background: "transparent",
                              padding: 0,
                              color: "#1843ad",
                              fontWeight: 800,
                              fontSize: "18px",
                              textDecoration: "underline",
                              cursor: "pointer",
                              textAlign: "left",
                            }}
                          >
                            {u.userEmail || u.userName}
                          </button>
                          <div style={{ fontSize: "15.5px", color: "#667085", marginTop: "3px" }}>
                            {u.userName} · {u.lastIp} · {deviceLabel(u.deviceType)}
                          </div>
                        </td>
                        <td style={{ padding: "14px 10px", fontWeight: 700 }}>
                          {u.topService} ({u.pageViews}회)
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, whiteSpace: "nowrap" }}>
                          {formatDuration(u.totalDwellSec)}
                        </td>
                        <td style={{ padding: "14px 10px", fontFamily: "monospace", fontSize: "16px", color: "#475467", whiteSpace: "nowrap" }}>
                          {formatDateTimeFull(u.lastSeen)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 접이식 섹션 5: 보안 · 접속 IP 감사 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-security"
            title="5. 보안 · 접속 IP 집중도 및 경고 이력"
            description="특정 IP의 과다 요청, 여러 계정 동시 접속, 해킹·크롤링 차단 경고를 점검합니다."
            badges={[
              { text: `접속 IP ${(data.topIps || []).length}개`, tone: "muted" },
              {
                text: `경고 ${data.summary.securityAlertCount}건`,
                tone: data.summary.securityAlertCount > 0 ? "danger" : "green",
              },
            ]}
            open={openSections.security}
            onToggle={() => toggleSection("security")}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              <div>
                <h3 style={{ margin: "0 0 12px", fontSize: "20px", fontWeight: 800 }}>접속 IP별 요청 집중도 TOP 15</h3>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                        <th style={{ padding: "13px 10px" }}>접속 IP</th>
                        <th style={{ padding: "13px 10px" }}>연결된 접속 아이디 · 이름</th>
                        <th style={{ padding: "13px 10px", textAlign: "right" }}>총 요청</th>
                        <th style={{ padding: "13px 10px", textAlign: "right" }}>경고/차단</th>
                        <th style={{ padding: "13px 10px" }}>최근 접속 시간</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.topIps || []).map((item) => (
                        <tr key={item.ip} style={{ borderBottom: "1px solid #f0f3f8" }}>
                          <td style={{ padding: "13px 10px", fontFamily: "monospace", fontWeight: 800 }}>
                            <button
                              type="button"
                              onClick={() => filterByKeyword(item.ip)}
                              style={{
                                border: 0,
                                background: "transparent",
                                padding: 0,
                                color: "#1843ad",
                                fontWeight: 800,
                                textDecoration: "underline",
                                cursor: "pointer",
                                fontFamily: "monospace",
                                fontSize: "17.5px",
                              }}
                            >
                              {item.ip}
                            </button>
                          </td>
                          <td style={{ padding: "13px 10px" }}>
                            <div style={{ fontWeight: 700 }}>
                              {(item.userEmails && item.userEmails.length > 0
                                ? item.userEmails.join(", ")
                                : item.userNames.join(", ")) || "비회원"}
                            </div>
                            {item.userEmails && item.userEmails.length > 0 && item.userNames.length > 0 && (
                              <div style={{ fontSize: "15px", color: "#667085" }}>
                                이름: {item.userNames.join(", ")}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "right", fontWeight: 700 }}>
                            {item.count.toLocaleString("ko-KR")}회
                          </td>
                          <td
                            style={{
                              padding: "13px 10px",
                              textAlign: "right",
                              fontWeight: 800,
                              color: item.warnCount > 0 ? "#b42318" : "#667085",
                            }}
                          >
                            {item.warnCount}건
                          </td>
                          <td style={{ padding: "13px 10px", fontFamily: "monospace", fontSize: "16px", color: "#475467", whiteSpace: "nowrap" }}>
                            {formatDateTimeFull(item.lastSeen)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 style={{ margin: "0 0 12px", fontSize: "20px", fontWeight: 800 }}>보안 경고 · 비정상 접근 이력</h3>
                {(data.securityAlerts || []).length === 0 ? (
                  <div
                    style={{
                      padding: "24px",
                      textAlign: "center",
                      borderRadius: "12px",
                      backgroundColor: "#f4fbf7",
                      border: "1px solid #ccebd8",
                      color: "#067647",
                      fontWeight: 700,
                      fontSize: "18px",
                    }}
                  >
                    선택한 기간 내에 감지된 보안 경고나 해킹 의심 이벤트가 없습니다.
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17.5px" }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                          <th style={{ padding: "12px 10px" }}>접속 시간</th>
                          <th style={{ padding: "12px 10px" }}>등급</th>
                          <th style={{ padding: "12px 10px" }}>접속 아이디</th>
                          <th style={{ padding: "12px 10px" }}>접속 IP</th>
                          <th style={{ padding: "12px 10px" }}>이벤트 · 상세</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.securityAlerts.map((row) => {
                          const badge = severityBadge(row.severity);
                          return (
                            <tr key={row.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                              <td style={{ padding: "12px 10px", fontFamily: "monospace", fontSize: "16px", whiteSpace: "nowrap" }}>
                                {formatDateTimeFull(row.created_at)}
                              </td>
                              <td style={{ padding: "12px 10px" }}>
                                <span
                                  style={{
                                    padding: "4px 10px",
                                    borderRadius: "999px",
                                    backgroundColor: badge.bg,
                                    color: badge.color,
                                    border: `1px solid ${badge.border}`,
                                    fontWeight: 800,
                                    fontSize: "15px",
                                  }}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td style={{ padding: "12px 10px" }}>
                                <strong>{row.user_email || row.user_name || "비회원"}</strong>
                              </td>
                              <td style={{ padding: "12px 10px", fontFamily: "monospace", fontWeight: 700 }}>
                                {row.ip_address || "unknown"}
                              </td>
                              <td style={{ padding: "12px 10px" }}>
                                <div style={{ fontWeight: 700 }}>{eventLabel(row.event)}</div>
                                <div style={{ fontSize: "15px", color: "#667085", fontFamily: "monospace" }}>
                                  {row.path} · {JSON.stringify(row.meta || {})}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* ==================== 접이식 섹션 6: 자동 보관 파일 (.jsonl.gz / 엑셀 CSV) ==================== */}
        {data && (
          <CollapsibleSection
            id="section-archives"
            title="6. 자동 보관 파일 (.jsonl.gz / 엑셀 CSV 변환)"
            description="매일 새벽 3시(KST) 90일 지난 로그를 .jsonl.gz로 자동 압축 저장 후 DB를 비웁니다."
            badges={[{ text: `보관 파일 ${(data.archives || []).length}개`, tone: "blue" }]}
            open={openSections.archives}
            onToggle={() => toggleSection("archives")}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "10px", flexWrap: "wrap", marginBottom: "18px" }}>
              <select
                value={archiveRetentionDays}
                onChange={(e) => setArchiveRetentionDays(e.target.value)}
                aria-label="수동 보관 기준 일수"
                style={{
                  height: "48px",
                  padding: "0 14px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "17px",
                  backgroundColor: "#ffffff",
                }}
              >
                <option value="90">90일 이전 로그 보관</option>
                <option value="60">60일 이전 로그 보관</option>
                <option value="30">30일 이전 로그 보관</option>
                <option value="0">전체 로그 즉시 테스트 보관</option>
              </select>
              <button
                type="button"
                disabled={archiving}
                onClick={() => void handleManualArchive()}
                style={{
                  height: "48px",
                  padding: "0 20px",
                  borderRadius: "10px",
                  border: 0,
                  backgroundColor: "#245bc3",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "17px",
                  cursor: "pointer",
                }}
              >
                {archiving ? "압축 보관 중..." : "지금 바로 압축 보관 실행"}
              </button>
            </div>

            {(data.archives || []).length === 0 ? (
              <div
                style={{
                  padding: "32px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  color: "#52607a",
                  fontSize: "18px",
                  lineHeight: 1.7,
                }}
              >
                아직 자동 압축 보관된 과거 로그 파일이 없습니다.
                <br />
                90일이 지나면 매일 새벽 3시에 자동으로 쌓이며, 위에서{" "}
                <strong>‘전체 로그 즉시 테스트 보관’</strong>을 선택해 지금 바로 시험해 보실 수 있습니다.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "13px 10px" }}>로그 날짜</th>
                      <th style={{ padding: "13px 10px" }}>보관 파일 경로</th>
                      <th style={{ padding: "13px 10px", textAlign: "right" }}>로그 건수</th>
                      <th style={{ padding: "13px 10px", textAlign: "right" }}>용량 (절감)</th>
                      <th style={{ padding: "13px 10px" }}>방식</th>
                      <th style={{ padding: "13px 10px", textAlign: "right" }}>다운로드</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.archives.map((file) => {
                      const savedPct =
                        file.raw_bytes > 0
                          ? Math.max(0, Math.round((1 - file.gzip_bytes / file.raw_bytes) * 100))
                          : 0;
                      return (
                        <tr key={file.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                          <td style={{ padding: "13px 10px", fontWeight: 800, whiteSpace: "nowrap" }}>
                            {file.log_date}
                          </td>
                          <td style={{ padding: "13px 10px", fontFamily: "monospace", fontSize: "15.5px", color: "#344054" }}>
                            {file.storage_path}
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "right", fontWeight: 700 }}>
                            {Number(file.row_count).toLocaleString("ko-KR")}건
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <strong>{formatBytes(file.gzip_bytes)}</strong>{" "}
                            <span style={{ fontSize: "15px", color: "#067647", fontWeight: 700 }}>
                              (-{savedPct}%)
                            </span>
                          </td>
                          <td style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                padding: "4px 10px",
                                borderRadius: "999px",
                                backgroundColor: file.archived_by === "cron" ? "#edf3ff" : "#f2f4f7",
                                color: file.archived_by === "cron" ? "#1843ad" : "#475467",
                                fontSize: "15px",
                                fontWeight: 700,
                              }}
                            >
                              {file.archived_by === "cron" ? "자동(Cron)" : "수동 실행"}
                            </span>
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", gap: "8px" }}>
                              <a
                                href={archiveDownloadHref(file.storage_path, "csv")}
                                style={{
                                  padding: "9px 14px",
                                  borderRadius: "8px",
                                  backgroundColor: "#067647",
                                  color: "#ffffff",
                                  fontWeight: 800,
                                  fontSize: "15.5px",
                                  textDecoration: "none",
                                }}
                              >
                                엑셀 (.csv)
                              </a>
                              <a
                                href={archiveDownloadHref(file.storage_path, "jsonl.gz")}
                                style={{
                                  padding: "9px 14px",
                                  borderRadius: "8px",
                                  border: "1px solid #245bc3",
                                  backgroundColor: "#edf3ff",
                                  color: "#1843ad",
                                  fontWeight: 800,
                                  fontSize: "15.5px",
                                  textDecoration: "none",
                                }}
                              >
                                원본 (.jsonl.gz)
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CollapsibleSection>
        )}
      </div>
    </OperationsShell>
  );
}
