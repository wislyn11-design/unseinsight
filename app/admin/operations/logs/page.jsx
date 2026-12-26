"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";

const DAY_OPTIONS = [
  { key: "1", label: "최근 24시간" },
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
  const [activeTab, setActiveTab] = useState("live");
  const [days, setDays] = useState("7");
  const [category, setCategory] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [queryText, setQueryText] = useState("");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);

  const [archiving, setArchiving] = useState(false);
  const [archiveRetentionDays, setArchiveRetentionDays] = useState("90");
  const [archiveNotice, setArchiveNotice] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        days,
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
  }, [days, category, severity, queryText]);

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
      days,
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
    setActiveTab("live");
  };

  const maxViews = Math.max(1, ...(data?.serviceStats || []).map((s) => s.views || 0));

  return (
    <OperationsShell section="stats" title="접속 로그 · 이동 동선 · 보안 감사" access={access}>
      <div style={{ maxWidth: "1440px", margin: "0 auto", padding: "8px 12px 64px", color: "#132240" }}>
        {/* 상단 헤더 + 기간 선택 */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "14px",
            marginBottom: "20px",
          }}
        >
          <div>
            <p style={{ margin: 0, fontSize: "16.5px", color: "#52607a" }}>
              <strong>접속 시간 · 접속 아이디(이메일/이름) · 접속 IP · 체류시간 · 이동 동선</strong>을 실시간으로
              확인하고, 90일 지난 로그는 매일 새벽 3시 <code>.jsonl.gz</code>로 자동 압축 보관합니다.
            </p>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <Link
              href="/admin/operations/stats"
              style={{
                padding: "10px 16px",
                borderRadius: "10px",
                border: "1px solid #cdd8ec",
                backgroundColor: "#ffffff",
                color: "#245bc3",
                fontWeight: 700,
                fontSize: "15.5px",
                textDecoration: "none",
              }}
            >
              ← AI 풀이 통계
            </Link>
            {DAY_OPTIONS.map((opt) => {
              const active = days === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDays(opt.key)}
                  style={{
                    padding: "10px 16px",
                    borderRadius: "10px",
                    border: active ? "1px solid #245bc3" : "1px solid #d5dfef",
                    backgroundColor: active ? "#245bc3" : "#ffffff",
                    color: active ? "#ffffff" : "#2b3b5c",
                    fontWeight: 700,
                    fontSize: "15.5px",
                    cursor: "pointer",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => void loadLogs()}
              disabled={loading}
              style={{
                padding: "10px 16px",
                borderRadius: "10px",
                border: "1px solid #cdd8ec",
                backgroundColor: "#f4f7fc",
                color: "#132240",
                fontWeight: 700,
                fontSize: "15.5px",
                cursor: "pointer",
              }}
            >
              {loading ? "불러오는 중..." : "새로고침"}
            </button>
          </div>
        </div>

        {archiveNotice && (
          <div
            role="status"
            style={{
              marginBottom: "16px",
              padding: "14px 18px",
              borderRadius: "12px",
              border: "1px solid #abefc6",
              backgroundColor: "#ecfdf3",
              color: "#067647",
              fontSize: "15.5px",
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
              marginBottom: "18px",
              padding: "18px 22px",
              borderRadius: "14px",
              border: "1px solid #fecaca",
              backgroundColor: "#fef2f2",
              color: "#991b1b",
              fontSize: "16px",
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontWeight: 800 }}>{error}</div>
            {needsSqlSetup && (
              <p style={{ margin: "6px 0 0", fontSize: "15px" }}>
                Supabase Dashboard → SQL Editor에서 <code>supabase_service_logs.sql</code>을 한 번 실행한 뒤
                새로고침해 주세요.
              </p>
            )}
          </div>
        )}

        {data?.serviceRoleWarning && (
          <div
            style={{
              marginBottom: "14px",
              padding: "13px 18px",
              borderRadius: "12px",
              border: "1px solid #fed7aa",
              backgroundColor: "#fff7ed",
              color: "#9a3412",
              fontSize: "14.5px",
              fontWeight: 600,
            }}
          >
            {data.serviceRoleWarning}
          </div>
        )}

        {data && !data.cronConfigured && (
          <div
            style={{
              marginBottom: "18px",
              padding: "14px 18px",
              borderRadius: "12px",
              border: "1px solid #f5d38e",
              backgroundColor: "#fffaf0",
              color: "#7a4b00",
              fontSize: "15px",
              lineHeight: 1.6,
            }}
          >
            <strong>새벽 3시 자동 백업 활성화 안내:</strong> 접속 로그 조회·수동 보관·다운로드는 지금 바로 작동합니다.
            매일 새벽 3시 자동 실행까지 켜시려면 Vercel 프로젝트 환경변수(Settings → Environment Variables)에{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code>와 <code>CRON_SECRET</code>(임의 비밀번호 문자열)을 등록해 주세요.
          </div>
        )}

        {/* 핵심 요약 카드 */}
        {data?.summary && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: "14px",
              marginBottom: "22px",
            }}
          >
            {[
              {
                label: `페이지 조회 (${days}일)`,
                value: `${data.summary.totalPageViews.toLocaleString("ko-KR")}회`,
                sub: `방문자 ${data.summary.uniqueVisitors}명 · 세션 ${data.summary.uniqueSessions}회`,
                accent: "#132240",
              },
              {
                label: "평균 체류시간",
                value: formatDuration(data.summary.avgDwellSec),
                sub: "페이지당 실제 머문 시간",
                accent: "#245bc3",
              },
              {
                label: "보안·오류 경고",
                value: `${data.summary.securityAlertCount.toLocaleString("ko-KR")}건`,
                sub: "주의·위험·차단 이벤트",
                accent: data.summary.securityAlertCount > 0 ? "#b42318" : "#067647",
              },
              {
                label: "현재 DB 로그 용량",
                value: `${data.summary.estimatedDbMb} MB`,
                sub: `DB ${data.summary.totalDbRows.toLocaleString("ko-KR")}건 · 압축파일 ${data.archives.length}개`,
                accent: "#475467",
              },
            ].map((card) => (
              <div
                key={card.label}
                style={{
                  padding: "18px 20px",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f4",
                  backgroundColor: "#ffffff",
                }}
              >
                <div style={{ fontSize: "15.5px", fontWeight: 700, color: "#52607a" }}>{card.label}</div>
                <div style={{ marginTop: "8px", fontSize: "30px", fontWeight: 800, color: card.accent }}>
                  {card.value}
                </div>
                <div style={{ marginTop: "5px", fontSize: "14.5px", color: "#667085" }}>{card.sub}</div>
              </div>
            ))}
          </div>
        )}

        {/* 4개 기능 탭 (접속 기록이 1번 기본 화면) */}
        <div
          role="tablist"
          style={{
            display: "flex",
            gap: "8px",
            flexWrap: "wrap",
            borderBottom: "2px solid #e2e8f4",
            paddingBottom: "12px",
            marginBottom: "22px",
          }}
        >
          {[
            { key: "live", label: "1. 접속 기록 (아이디 · IP · 시간)" },
            { key: "journey", label: "2. 체류시간 · 이동 동선 통계" },
            {
              key: "security",
              label: `3. 보안 · 접속 IP 감사 (${data?.summary?.securityAlertCount ?? 0})`,
            },
            {
              key: "archives",
              label: `4. 자동 보관 파일 (.jsonl.gz / 엑셀 CSV · ${data?.archives?.length ?? 0})`,
            },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                style={{
                  padding: "11px 18px",
                  borderRadius: "10px",
                  border: active ? "1.5px solid #245bc3" : "1px solid #d5dfef",
                  backgroundColor: active ? "#245bc3" : "#ffffff",
                  color: active ? "#ffffff" : "#344054",
                  fontSize: "16px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ==================== TAB 1: 실시간 접속 기록 (접속 시간 · 접속 아이디 · 접속 IP) ==================== */}
        {data && activeTab === "live" && (
          <section
            style={{
              padding: "22px 24px",
              borderRadius: "16px",
              border: "1px solid #e2e8f4",
              backgroundColor: "#ffffff",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                marginBottom: "16px",
              }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setQueryText(searchInput.trim());
                }}
                style={{ display: "flex", gap: "8px", flexWrap: "wrap", flex: "1 1 360px" }}
              >
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="접속 아이디(이메일) · 이름 · 회원ID · 접속 IP · 서비스명 검색"
                  style={{
                    flex: "1 1 250px",
                    height: "42px",
                    padding: "0 13px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15px",
                  }}
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  style={{
                    height: "42px",
                    padding: "0 12px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15px",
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
                  onChange={(e) => setSeverity(e.target.value)}
                  style={{
                    height: "42px",
                    padding: "0 12px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15px",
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
                    height: "42px",
                    padding: "0 18px",
                    borderRadius: "10px",
                    border: 0,
                    backgroundColor: "#132240",
                    color: "#ffffff",
                    fontWeight: 700,
                    fontSize: "15px",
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
                    }}
                    style={{
                      height: "42px",
                      padding: "0 14px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontWeight: 700,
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
                    height: "42px",
                    padding: "0 15px",
                    borderRadius: "10px",
                    backgroundColor: "#067647",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "14.5px",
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
                    height: "42px",
                    padding: "0 15px",
                    borderRadius: "10px",
                    border: "1px solid #245bc3",
                    backgroundColor: "#edf3ff",
                    color: "#1843ad",
                    fontWeight: 800,
                    fontSize: "14.5px",
                    textDecoration: "none",
                  }}
                >
                  원본 압축 (.jsonl.gz)
                </a>
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "15px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "12px 8px", whiteSpace: "nowrap" }}>접속 시간 (KST)</th>
                    <th style={{ padding: "12px 8px" }}>접속 아이디 · 이름</th>
                    <th style={{ padding: "12px 8px" }}>접속 IP · 기기</th>
                    <th style={{ padding: "12px 8px" }}>등급 · 행동</th>
                    <th style={{ padding: "12px 8px" }}>이용 서비스 · 이동 동선</th>
                    <th style={{ padding: "12px 8px", textAlign: "right", whiteSpace: "nowrap" }}>체류시간</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.recentLogs || []).map((row) => {
                    const badge = severityBadge(row.severity);
                    const browser = detectBrowserName(row.user_agent);
                    const loginIdDisplay = row.user_email || (row.user_id ? `ID:${String(row.user_id).slice(0, 8)}` : "비회원");
                    const filterAccountKey = row.user_email || row.user_name || row.session_id || "";
                    return (
                      <tr key={row.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td
                          style={{
                            padding: "11px 8px",
                            whiteSpace: "nowrap",
                            fontFamily: "monospace",
                            fontSize: "14px",
                            color: "#344054",
                            fontWeight: 600,
                          }}
                        >
                          {formatDateTimeFull(row.created_at)}
                        </td>
                        <td style={{ padding: "11px 8px", minWidth: "190px" }}>
                          <button
                            type="button"
                            onClick={() => filterByKeyword(filterAccountKey)}
                            title="클릭하면 이 사용자의 접속 기록만 모아봅니다"
                            style={{
                              border: 0,
                              background: "transparent",
                              padding: 0,
                              color: "#1843ad",
                              fontWeight: 800,
                              fontSize: "14.5px",
                              textDecoration: "underline",
                              cursor: "pointer",
                              textAlign: "left",
                            }}
                          >
                            {loginIdDisplay}
                          </button>
                          <div style={{ fontSize: "13px", color: "#52607a", marginTop: "2px" }}>
                            <strong>{row.user_name || "비회원"}</strong>
                            {row.user_id
                              ? ` · UID ${String(row.user_id).slice(0, 8)}`
                              : row.session_id
                                ? ` · ${String(row.session_id).slice(0, 12)}`
                                : ""}
                          </div>
                        </td>
                        <td style={{ padding: "11px 8px", whiteSpace: "nowrap" }}>
                          <button
                            type="button"
                            onClick={() => filterByKeyword(row.ip_address)}
                            title="클릭하면 이 IP의 전체 접속 기록만 모아봅니다"
                            style={{
                              border: 0,
                              background: "transparent",
                              padding: 0,
                              color: "#132240",
                              fontFamily: "monospace",
                              fontWeight: 800,
                              fontSize: "14px",
                              textDecoration: "underline",
                              cursor: "pointer",
                            }}
                          >
                            {row.ip_address || "unknown"}
                          </button>
                          <div style={{ fontSize: "12.5px", color: "#667085", marginTop: "2px" }}>
                            {deviceLabel(row.device_type)}
                            {browser ? ` · ${browser}` : ""}
                          </div>
                        </td>
                        <td style={{ padding: "11px 8px", whiteSpace: "nowrap" }}>
                          <span
                            style={{
                              display: "inline-block",
                              marginRight: "6px",
                              padding: "2px 8px",
                              borderRadius: "999px",
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              fontSize: "12.5px",
                              fontWeight: 800,
                            }}
                          >
                            {badge.label}
                          </span>
                          <span style={{ fontWeight: 700 }}>{eventLabel(row.event)}</span>
                        </td>
                        <td style={{ padding: "11px 8px" }}>
                          <div style={{ fontWeight: 700, color: "#132240" }}>
                            {row.prevServiceName ? `${row.prevServiceName} → ` : ""}
                            {row.serviceName}
                          </div>
                          <div style={{ fontSize: "12.5px", color: "#667085", fontFamily: "monospace" }}>
                            {row.path || "-"}
                          </div>
                        </td>
                        <td style={{ padding: "11px 8px", textAlign: "right", whiteSpace: "nowrap", fontWeight: 700 }}>
                          {row.dwell_ms ? formatDuration(row.dwell_ms / 1000) : "-"}
                        </td>
                      </tr>
                    );
                  })}
                  {(data.recentLogs || []).length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ padding: "36px", textAlign: "center", color: "#667085" }}>
                        조건에 해당하는 접속 로그가 아직 없습니다. 운세 메뉴를 몇 번 이동한 뒤 새로고침해 보세요.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==================== TAB 2: 체류시간 · 이동 동선 통계 ==================== */}
        {data && activeTab === "journey" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
            <section
              style={{
                padding: "22px 24px",
                borderRadius: "16px",
                border: "1px solid #e2e8f4",
                backgroundColor: "#ffffff",
              }}
            >
              <h2 style={{ margin: "0 0 14px", fontSize: "21px", fontWeight: 800 }}>
                서비스별 방문 · 평균 체류시간
              </h2>
              {(data.serviceStats || []).length === 0 ? (
                <p style={{ color: "#667085", fontSize: "16px" }}>아직 수집된 방문 로그가 없습니다.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {data.serviceStats.map((row) => (
                    <div key={row.service}>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          gap: "8px",
                          fontSize: "16.5px",
                          marginBottom: "5px",
                        }}
                      >
                        <strong>{row.service}</strong>
                        <span style={{ color: "#344054" }}>
                          조회 <strong>{row.views}회</strong> · 방문 <strong>{row.uniqueVisitors}명</strong> · 평균 체류{" "}
                          <strong style={{ color: "#245bc3" }}>{formatDuration(row.avgDwellSec)}</strong>
                        </span>
                      </div>
                      <div
                        style={{
                          height: "12px",
                          borderRadius: "999px",
                          backgroundColor: "#eef2f8",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.max(3, Math.round((row.views / maxViews) * 100))}%`,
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
            </section>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
                gap: "20px",
              }}
            >
              {/* 이동 동선 TOP */}
              <section
                style={{
                  padding: "22px 24px",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f4",
                  backgroundColor: "#ffffff",
                }}
              >
                <h2 style={{ margin: "0 0 6px", fontSize: "21px", fontWeight: 800 }}>
                  서비스 → 서비스 이동 동선 TOP 15
                </h2>
                <p style={{ margin: "0 0 14px", fontSize: "15px", color: "#52607a" }}>
                  고객이 어떤 운세를 보고 다음 어떤 서비스로 넘어가는지 보여줍니다.
                </p>
                {(data.transitions || []).length === 0 ? (
                  <p style={{ color: "#667085", fontSize: "15.5px" }}>아직 이동 동선 데이터가 없습니다.</p>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "16px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                        <th style={{ padding: "10px 8px" }}>이동 경로</th>
                        <th style={{ padding: "10px 8px", textAlign: "right" }}>이동 횟수</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.transitions.map((t) => (
                        <tr key={t.routeFlow} style={{ borderBottom: "1px solid #f0f3f8" }}>
                          <td style={{ padding: "11px 8px", fontWeight: 700 }}>{t.routeFlow}</td>
                          <td style={{ padding: "11px 8px", textAlign: "right", fontWeight: 800, color: "#245bc3" }}>
                            {t.count}회
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              {/* 고객별 체류·활동 요약 */}
              <section
                style={{
                  padding: "22px 24px",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f4",
                  backgroundColor: "#ffffff",
                }}
              >
                <h2 style={{ margin: "0 0 6px", fontSize: "21px", fontWeight: 800 }}>
                  고객별 체류 · 주요 이용 서비스
                </h2>
                <p style={{ margin: "0 0 14px", fontSize: "15px", color: "#52607a" }}>
                  접속 아이디를 누르면 해당 고객의 시간순 전체 접속·이동 기록을 바로 볼 수 있습니다.
                </p>
                {(data.userJourneySummary || []).length === 0 ? (
                  <p style={{ color: "#667085", fontSize: "15.5px" }}>고객 활동 기록이 아직 없습니다.</p>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "15px" }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                          <th style={{ padding: "10px 8px" }}>접속 아이디 · 이름 · IP</th>
                          <th style={{ padding: "10px 8px" }}>주요 머문 곳</th>
                          <th style={{ padding: "10px 8px", textAlign: "right" }}>총 체류</th>
                          <th style={{ padding: "10px 8px" }}>최근 접속 시간</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.userJourneySummary.map((u) => (
                          <tr key={u.userKey} style={{ borderBottom: "1px solid #f0f3f8" }}>
                            <td style={{ padding: "10px 8px" }}>
                              <button
                                type="button"
                                onClick={() => filterByKeyword(u.userEmail || u.userName)}
                                style={{
                                  border: 0,
                                  background: "transparent",
                                  padding: 0,
                                  color: "#1843ad",
                                  fontWeight: 800,
                                  fontSize: "14.5px",
                                  textDecoration: "underline",
                                  cursor: "pointer",
                                  textAlign: "left",
                                }}
                              >
                                {u.userEmail || u.userName}
                              </button>
                              <div style={{ fontSize: "12.5px", color: "#667085" }}>
                                {u.userName} · {u.lastIp} · {deviceLabel(u.deviceType)}
                              </div>
                            </td>
                            <td style={{ padding: "10px 8px", fontWeight: 700 }}>
                              {u.topService} ({u.pageViews}회)
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, whiteSpace: "nowrap" }}>
                              {formatDuration(u.totalDwellSec)}
                            </td>
                            <td style={{ padding: "10px 8px", fontFamily: "monospace", fontSize: "13px", color: "#52607a", whiteSpace: "nowrap" }}>
                              {formatDateTimeFull(u.lastSeen)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: 보안 · 접속 IP 감사 ==================== */}
        {data && activeTab === "security" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <section
              style={{
                padding: "22px 24px",
                borderRadius: "16px",
                border: "1px solid #e2e8f4",
                backgroundColor: "#ffffff",
              }}
            >
              <h2 style={{ margin: "0 0 6px", fontSize: "21px", fontWeight: 800 }}>
                접속 IP별 요청 집중도 TOP 15
              </h2>
              <p style={{ margin: "0 0 14px", fontSize: "15px", color: "#52607a" }}>
                특정 IP에서 비정상적으로 많은 요청이나 여러 아이디 접속이 발생하는지 바로 식별합니다.
              </p>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "15px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "10px 8px" }}>접속 IP</th>
                      <th style={{ padding: "10px 8px" }}>연결된 접속 아이디 · 이름</th>
                      <th style={{ padding: "10px 8px", textAlign: "right" }}>총 요청</th>
                      <th style={{ padding: "10px 8px", textAlign: "right" }}>경고/차단</th>
                      <th style={{ padding: "10px 8px" }}>최근 접속 시간</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.topIps || []).map((item) => (
                      <tr key={item.ip} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "10px 8px", fontFamily: "monospace", fontWeight: 800 }}>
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
                              fontSize: "15px",
                            }}
                          >
                            {item.ip}
                          </button>
                        </td>
                        <td style={{ padding: "10px 8px" }}>
                          <div style={{ fontWeight: 700 }}>
                            {(item.userEmails && item.userEmails.length > 0
                              ? item.userEmails.join(", ")
                              : item.userNames.join(", ")) || "비회원"}
                          </div>
                          {item.userEmails && item.userEmails.length > 0 && item.userNames.length > 0 && (
                            <div style={{ fontSize: "12.5px", color: "#667085" }}>
                              이름: {item.userNames.join(", ")}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700 }}>
                          {item.count.toLocaleString("ko-KR")}회
                        </td>
                        <td
                          style={{
                            padding: "10px 8px",
                            textAlign: "right",
                            fontWeight: 800,
                            color: item.warnCount > 0 ? "#b42318" : "#667085",
                          }}
                        >
                          {item.warnCount}건
                        </td>
                        <td style={{ padding: "10px 8px", fontFamily: "monospace", fontSize: "13.5px", color: "#475467", whiteSpace: "nowrap" }}>
                          {formatDateTimeFull(item.lastSeen)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section
              style={{
                padding: "22px 24px",
                borderRadius: "16px",
                border: "1px solid #e2e8f4",
                backgroundColor: "#ffffff",
              }}
            >
              <h2 style={{ margin: "0 0 12px", fontSize: "21px", fontWeight: 800 }}>
                보안 경고 · 비정상 접근 · 오류 이력
              </h2>
              {(data.securityAlerts || []).length === 0 ? (
                <div
                  style={{
                    padding: "28px",
                    textAlign: "center",
                    borderRadius: "12px",
                    backgroundColor: "#f8fafd",
                    color: "#067647",
                    fontWeight: 700,
                    fontSize: "16px",
                  }}
                >
                  선택한 기간 내에 감지된 보안 경고나 해킹 의심 이벤트가 없습니다.
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "15px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                        <th style={{ padding: "10px 8px" }}>접속 시간 (KST)</th>
                        <th style={{ padding: "10px 8px" }}>등급</th>
                        <th style={{ padding: "10px 8px" }}>접속 아이디 · 이름</th>
                        <th style={{ padding: "10px 8px" }}>접속 IP</th>
                        <th style={{ padding: "10px 8px" }}>이벤트 · 상세</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.securityAlerts.map((row) => {
                        const badge = severityBadge(row.severity);
                        return (
                          <tr key={row.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                            <td style={{ padding: "10px 8px", fontFamily: "monospace", fontSize: "13.5px", whiteSpace: "nowrap" }}>
                              {formatDateTimeFull(row.created_at)}
                            </td>
                            <td style={{ padding: "10px 8px" }}>
                              <span
                                style={{
                                  padding: "3px 9px",
                                  borderRadius: "999px",
                                  backgroundColor: badge.bg,
                                  color: badge.color,
                                  border: `1px solid ${badge.border}`,
                                  fontWeight: 800,
                                  fontSize: "13px",
                                }}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td style={{ padding: "10px 8px" }}>
                              <strong>{row.user_email || row.user_name || "비회원"}</strong>
                              <div style={{ fontSize: "12.5px", color: "#667085" }}>{row.user_name || "비회원"}</div>
                            </td>
                            <td style={{ padding: "10px 8px", fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap" }}>
                              {row.ip_address || "unknown"}
                            </td>
                            <td style={{ padding: "10px 8px" }}>
                              <div style={{ fontWeight: 700 }}>{eventLabel(row.event)}</div>
                              <div style={{ fontSize: "13px", color: "#667085", fontFamily: "monospace" }}>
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
            </section>
          </div>
        )}

        {/* ==================== TAB 4: 자동 보관 로그 파일 (.jsonl.gz / CSV 변환) ==================== */}
        {data && activeTab === "archives" && (
          <section
            style={{
              padding: "22px 24px",
              borderRadius: "16px",
              border: "1px solid #e2e8f4",
              backgroundColor: "#ffffff",
            }}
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
              <div>
                <h2 style={{ margin: 0, fontSize: "21px", fontWeight: 800 }}>
                  자동 압축 보관된 로그 파일 (비공개 Storage)
                </h2>
                <p style={{ margin: "5px 0 0", fontSize: "15px", color: "#52607a" }}>
                  매일 새벽 3시(KST) 90일 지난 로그를 <code>.jsonl.gz</code>로 자동 압축 저장 후 DB를 비웁니다.
                  언제든 <strong>원본(.jsonl.gz)</strong> 또는 <strong>엑셀(.csv)</strong>로 내려받을 수 있습니다.
                </p>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <select
                  value={archiveRetentionDays}
                  onChange={(e) => setArchiveRetentionDays(e.target.value)}
                  aria-label="수동 보관 기준 일수"
                  style={{
                    height: "42px",
                    padding: "0 12px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "14.5px",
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
                    height: "42px",
                    padding: "0 18px",
                    borderRadius: "10px",
                    border: 0,
                    backgroundColor: "#245bc3",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "15px",
                    cursor: "pointer",
                  }}
                >
                  {archiving ? "압축 보관 중..." : "지금 바로 압축 보관 실행"}
                </button>
              </div>
            </div>

            {(data.archives || []).length === 0 ? (
              <div
                style={{
                  padding: "36px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  color: "#52607a",
                  fontSize: "16px",
                  lineHeight: 1.7,
                }}
              >
                아직 자동 압축 보관된 과거 로그 파일이 없습니다.
                <br />
                90일이 지나면 매일 새벽 3시에 자동으로 쌓이며, 위에서{" "}
                <strong>‘전체 로그 즉시 테스트 보관’</strong>을 선택해 지금 바로 동작을 시험해 보실 수 있습니다.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "15.5px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "11px 8px" }}>로그 날짜 (KST)</th>
                      <th style={{ padding: "11px 8px" }}>보관 파일 경로</th>
                      <th style={{ padding: "11px 8px", textAlign: "right" }}>로그 건수</th>
                      <th style={{ padding: "11px 8px", textAlign: "right" }}>용량 (압축 절감)</th>
                      <th style={{ padding: "11px 8px" }}>보관 방식</th>
                      <th style={{ padding: "11px 8px", textAlign: "right" }}>다운로드</th>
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
                          <td style={{ padding: "12px 8px", fontWeight: 800, whiteSpace: "nowrap" }}>
                            {file.log_date}
                          </td>
                          <td style={{ padding: "12px 8px", fontFamily: "monospace", fontSize: "13.5px", color: "#344054" }}>
                            {file.storage_path}
                          </td>
                          <td style={{ padding: "12px 8px", textAlign: "right", fontWeight: 700 }}>
                            {Number(file.row_count).toLocaleString("ko-KR")}건
                          </td>
                          <td style={{ padding: "12px 8px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <strong>{formatBytes(file.gzip_bytes)}</strong>{" "}
                            <span style={{ fontSize: "13px", color: "#067647", fontWeight: 700 }}>
                              (-{savedPct}%)
                            </span>
                          </td>
                          <td style={{ padding: "12px 8px", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                padding: "3px 9px",
                                borderRadius: "999px",
                                backgroundColor: file.archived_by === "cron" ? "#edf3ff" : "#f2f4f7",
                                color: file.archived_by === "cron" ? "#1843ad" : "#475467",
                                fontSize: "13px",
                                fontWeight: 700,
                              }}
                            >
                              {file.archived_by === "cron" ? "자동(Cron)" : "수동 실행"}
                            </span>
                          </td>
                          <td style={{ padding: "12px 8px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <a
                                href={archiveDownloadHref(file.storage_path, "csv")}
                                style={{
                                  padding: "7px 12px",
                                  borderRadius: "8px",
                                  backgroundColor: "#067647",
                                  color: "#ffffff",
                                  fontWeight: 800,
                                  fontSize: "13.5px",
                                  textDecoration: "none",
                                }}
                              >
                                엑셀 (.csv)
                              </a>
                              <a
                                href={archiveDownloadHref(file.storage_path, "jsonl.gz")}
                                style={{
                                  padding: "7px 12px",
                                  borderRadius: "8px",
                                  border: "1px solid #245bc3",
                                  backgroundColor: "#edf3ff",
                                  color: "#1843ad",
                                  fontWeight: 800,
                                  fontSize: "13.5px",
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
          </section>
        )}
      </div>
    </OperationsShell>
  );
}
