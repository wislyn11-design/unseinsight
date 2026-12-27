"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import OperationsShell, { OperationsIcon, useOperator } from "./OperationsShell";
import CollapsibleSection from "./CollapsibleSection";
import styles from "./Operations.module.css";

const RANGES = [7, 30, 90];
const CHART_TABS = [
  { key: "visitors", label: "방문자 수", unit: "명", color: "#245bc3", fill: "rgba(36, 91, 195, 0.12)" },
  { key: "fortune_views", label: "운세 풀이", unit: "건", color: "#0f9d78", fill: "rgba(15, 157, 120, 0.12)" },
  { key: "revenue", label: "입금액(수익)", unit: "원", color: "#8c2d45", fill: "rgba(140, 45, 69, 0.12)" },
  { key: "api_cost", label: "API 비용", unit: "원", color: "#c2410c", fill: "rgba(194, 65, 12, 0.12)" },
  { key: "net_profit", label: "순수익", unit: "원", color: "#067647", fill: "rgba(6, 118, 71, 0.12)" },
];

const PAYMENT_FILTERS = [
  { key: "all", label: "전체" },
  { key: "pending", label: "입금 대기" },
  { key: "paid", label: "결제 완료" },
  { key: "cancelled", label: "취소·환불" },
];

const numberFormat = new Intl.NumberFormat("ko-KR");

function formatWon(n) {
  return numberFormat.format(Math.round(Number(n) || 0)) + "원";
}

function getTodayKstString() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function formatSignedWon(n) {
  const v = Math.round(Number(n) || 0);
  if (v > 0) return "+" + numberFormat.format(v) + "원";
  if (v < 0) return "-" + numberFormat.format(Math.abs(v)) + "원";
  return "0원";
}

function formatRevenueWon(n) {
  const v = Math.round(Number(n) || 0);
  if (v > 0) return "+" + numberFormat.format(v) + "원";
  if (v < 0) return "-" + numberFormat.format(Math.abs(v)) + "원";
  return "0원";
}

// 수익(+) 빨간색 · 손실(-) 파란색 · 0원 기본색
function profitColor(n) {
  const v = Math.round(Number(n) || 0);
  if (v > 0) return "#dc2626";
  if (v < 0) return "#1d4ed8";
  return "#132240";
}

function profitCardStyle(n, emphasize = false) {
  const v = Math.round(Number(n) || 0);
  if (v > 0) {
    return {
      border: emphasize ? "2px solid #dc2626" : "1.5px solid #fca5a5",
      backgroundColor: "#fef2f2",
      titleColor: "#b91c1c",
      valueColor: "#dc2626",
    };
  }
  if (v < 0) {
    return {
      border: emphasize ? "2px solid #1d4ed8" : "1.5px solid #93c5fd",
      backgroundColor: "#eff6ff",
      titleColor: "#1e40af",
      valueColor: "#1d4ed8",
    };
  }
  return {
    border: emphasize ? "1.5px solid #cbd5e1" : "1px solid #dce5f3",
    backgroundColor: "#ffffff",
    titleColor: "#344054",
    valueColor: "#132240",
  };
}

function formatDateTime(iso) {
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

function statusBadgeStyle(status) {
  if (status === "paid") {
    return { bg: "#ecfdf3", color: "#067647", border: "#abefc6", label: "결제 완료" };
  }
  if (status === "pending") {
    return { bg: "#fff7ed", color: "#c2410c", border: "#fed7aa", label: "입금 대기" };
  }
  return { bg: "#fef2f2", color: "#b42318", border: "#fecaca", label: "취소·환불" };
}

function TrendChart({ rows, metricKey, unit, color, fill }) {
  const values = rows.map((row) => Number(row[metricKey]) || 0);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const span = Math.max(1, rawMax - rawMin);
  const isMoney = ["revenue", "api_cost", "net_profit"].includes(metricKey);
  const unitSnap = isMoney ? (span >= 10000 ? 1000 : 10) : 1;
  const step = Math.max(unitSnap, Math.ceil((span / 4) / unitSnap) * unitSnap);

  const minAxis = rawMin < 0 ? -Math.ceil(Math.abs(rawMin) / step) * step : 0;
  const maxAxis = Math.max(minAxis + step * 4, Math.ceil(rawMax / step) * step);
  const axisRange = Math.max(1, maxAxis - minAxis);
  const zeroY = 160 - ((0 - minAxis) / axisRange) * 160;

  const points = rows.map((row, index) => ({
    x: (index / Math.max(1, rows.length - 1)) * 800,
    y: 160 - (((Number(row[metricKey]) || 0) - minAxis) / axisRange) * 160,
  }));

  const labelCount = Math.min(7, rows.length);
  const labels = Array.from({ length: labelCount }, (_, index) => {
    const idx = Math.round((index * (rows.length - 1)) / Math.max(1, labelCount - 1));
    return String(rows[idx]?.day || "").slice(5).replace("-", ".");
  });

  const line = points.map(({ x, y }) => x + "," + y).join(" ");
  const tickValues = [4, 3, 2, 1, 0].map((idx) => Math.round(minAxis + (axisRange * idx) / 4));

  return (
    <div className={styles.chart} aria-label="일별 운영 추이 그래프">
      <div
        className={styles.axis}
        aria-hidden="true"
        style={{ fontSize: "16px", minWidth: isMoney ? "88px" : "46px" }}
      >
        {tickValues.map((val, idx) => (
          <span key={idx}>
            {isMoney && Math.abs(val) >= 10000
              ? (val < 0 ? "-" : "") + Math.round(Math.abs(val) / 10000) + "만"
              : numberFormat.format(val)}
          </span>
        ))}
      </div>
      <div className={styles.plot}>
        <svg
          viewBox="0 0 800 160"
          preserveAspectRatio="none"
          role="img"
          aria-label={rows
            .map((r) => r.day + " " + numberFormat.format(Number(r[metricKey]) || 0) + unit)
            .join(", ")}
        >
          {[0, 40, 80, 120, 160].map((y) => (
            <line key={y} x1="0" x2="800" y1={y} y2={y} stroke="#dbe3f0" vectorEffect="non-scaling-stroke" />
          ))}
          {minAxis < 0 && (
            <line
              x1="0"
              x2="800"
              y1={zeroY}
              y2={zeroY}
              stroke="#64748b"
              strokeDasharray="6 4"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <polygon points={`0,${zeroY} ${line} 800,${zeroY}`} fill={fill} />
          <polyline
            points={line}
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className={styles.dates} aria-hidden="true" style={{ fontSize: "16px" }}>
          {labels.map((label, idx) => (
            <span key={label + "-" + idx}>{label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function OperationsPage() {
  const access = useOperator();
  const { status, consultLink } = access;

  const [days, setDays] = useState(7);
  const [chartTab, setChartTab] = useState("visitors");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 마우스 드래그 없이 한 화면에 요약만 보고 필요한 리스트만 펼쳐 보는 접이식 상태
  const [openSections, setOpenSections] = useState({
    monthly: false,
    trend: false,
    payments: false,
    visitors: false,
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllSections = (nextOpen) => {
    setOpenSections({
      monthly: nextOpen,
      trend: nextOpen,
      payments: nextOpen,
      visitors: nextOpen,
    });
  };

  const loadOverview = useCallback(async (selectedDays) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/operations/overview?days=" + encodeURIComponent(selectedDays), {
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "운영 현황을 불러오지 못했습니다.");
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "운영 현황 조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    void loadOverview(days);
  }, [status, days, loadOverview]);

  const activeTabMeta = CHART_TABS.find((t) => t.key === chartTab) || CHART_TABS[0];
  const summary = data?.summary || null;
  const series = data?.series || [];
  const monthlyFinance = data?.monthlyFinance || [];

  const filteredPayments = useMemo(() => {
    const list = data?.recentPayments || [];
    if (paymentFilter === "all") return list;
    return list.filter((p) => p.status === paymentFilter);
  }, [data, paymentFilter]);

  const pendingCounts = {
    deposit: summary?.pendingDepositCount || 0,
    consult: summary?.consultPending || 0,
    talisman: summary?.pendingTalismanWork || 0,
    prescription: summary?.pendingPrescriptions || 0,
    withdrawal: summary?.pendingWithdrawals || 0,
  };

  const totalPendingTasks =
    pendingCounts.deposit +
    pendingCounts.consult +
    pendingCounts.talisman +
    pendingCounts.prescription +
    pendingCounts.withdrawal;

  const todayVisitedMembers = (data?.recentVisitors || []).filter((v) => v.visitedToday).length;
  const securityAlertsToday = summary?.securityAlertsToday || 0;

  const todayDisplayDate = data?.todayKst || getTodayKstString();
  const todayRevenue = summary?.todayRevenue ?? 0;
  const monthRevenue = summary?.monthRevenue ?? 0;
  const todayApiCost = summary?.todayApiCost ?? 0;
  const monthApiCost = summary?.monthApiCost ?? 0;
  const monthNetProfit = summary?.monthNetProfit ?? 0;
  const todayRevenueTheme = profitCardStyle(todayRevenue, false);
  const monthRevenueTheme = profitCardStyle(monthRevenue, false);

  return (
    <OperationsShell section="overview" title="운영 현황" access={access}>
      <div
        style={{
          width: "100%",
          maxWidth: "1460px",
          minWidth: 0,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: "22px",
          color: "#132240",
          fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', sans-serif",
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
          <p style={{ margin: 0, fontSize: "19px", color: "#475467", fontWeight: 600 }}>
            오늘({data?.todayKst || "KST 기준"}) 실측 방문자 · 입금·API 비용·순수익 · 처리 대기 업무를 한눈에 점검합니다.
          </p>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <Link
              href="/admin/operations/billing"
              style={{
                padding: "11px 18px",
                borderRadius: "10px",
                border: "1px solid #8c2d45",
                backgroundColor: "#fdf2f5",
                color: "#8c2d45",
                fontSize: "16.5px",
                fontWeight: 800,
                textDecoration: "none",
              }}
            >
              결제 · 매출 관리 →
            </Link>
            <button
              type="button"
              onClick={() => setAllSections(true)}
              style={{
                padding: "11px 16px",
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
                padding: "11px 16px",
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
              onClick={() => void loadOverview(days)}
              disabled={loading}
              style={{
                padding: "11px 20px",
                borderRadius: "10px",
                border: "1px solid #245bc3",
                backgroundColor: "#245bc3",
                color: "#ffffff",
                fontSize: "17px",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              {loading ? "불러오는 중..." : "새로고침"}
            </button>
          </div>
        </div>

        {data && !data.usedServiceRole && (
          <div
            style={{
              padding: "16px 20px",
              borderRadius: "14px",
              border: "1px solid #f5d38e",
              backgroundColor: "#fffaf0",
              color: "#7a4b00",
              fontSize: "17px",
              lineHeight: 1.65,
            }}
          >
            <strong>전체 회원 조회 안내:</strong> Vercel 환경변수에 <code>SUPABASE_SERVICE_ROLE_KEY</code>가
            없어 결제·AI API 비용 내역 일부가 관리자 계정 범위로 보일 수 있습니다. (방문자 수는{" "}
            <code>service_logs</code> 실측 기준이 적용됩니다.)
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
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadOverview(days)}
              style={{
                padding: "10px 16px",
                borderRadius: "8px",
                border: "1px solid #f87171",
                backgroundColor: "#ffffff",
                color: "#991b1b",
                fontWeight: 700,
                fontSize: "16px",
                cursor: "pointer",
              }}
            >
              다시 시도
            </button>
          </div>
        )}

        {/* 1. 오늘 운영 현황 핵심 카드 (6개 — 항상 표시) */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(225px, 1fr))",
            gap: "14px",
          }}
        >
          {[
            {
              key: "visitors",
              icon: "members",
              label: "오늘 방문자",
              value: summary ? numberFormat.format(summary.visitors) + "명" : "—",
              sub: summary
                ? (data?.visitorSource === "service_logs" ? "실측 로그 · " : "") +
                  "회원 " +
                  summary.loggedInToday +
                  "명 · 비회원 " +
                  summary.guestEstimatedToday +
                  "명"
                : "집계 중",
              href: "/admin/operations/logs",
            },
            {
              key: "signups",
              icon: "signup",
              label: "오늘 신규 가입",
              value: summary ? numberFormat.format(summary.signups) + "명" : "—",
              sub: "오늘(KST) 새로 가입한 회원",
              href: "/admin/operations/members",
            },
            {
              key: "views",
              icon: "spark",
              label: "오늘 운세 풀이",
              value: summary ? numberFormat.format(summary.fortuneViews) + "건" : "—",
              sub: "사주·토정·재물·직업 AI 풀이",
              href: "/admin/operations/stats",
            },
            {
              key: "revenue",
              icon: "coin",
              label: "오늘 결제·입금",
              value: summary ? formatWon(summary.todayRevenue) : "—",
              sub: summary
                ? "완료 " + summary.todayPaidCount + "건 · 입금 대기 " + summary.pendingDepositCount + "건"
                : "결제 집계 중",
              accent: "#8c2d45",
              href: "/admin/operations/billing",
            },
            {
              key: "todo",
              icon: "consult",
              label: "처리 필요 총건수",
              value: summary ? numberFormat.format(totalPendingTasks) + "건" : "—",
              sub: "입금·상담·부적·처방·탈퇴 합산",
              accent: totalPendingTasks > 0 ? "#c2410c" : "#132240",
            },
            {
              key: "security",
              icon: "overview",
              label: "오늘 보안 경고",
              value: summary ? numberFormat.format(securityAlertsToday) + "건" : "—",
              sub: securityAlertsToday > 0 ? "보안 감사 로그 확인 필요 ›" : "이상 징후 없음 (정상)",
              accent: securityAlertsToday > 0 ? "#b42318" : "#067647",
              href: "/admin/operations/logs",
            },
          ].map((card) => {
            const inner = (
              <>
                <div
                  className={styles.metricLabel}
                  style={{ fontSize: "17.5px", fontWeight: 700, color: "#475467", gap: "8px" }}
                >
                  <OperationsIcon name={card.icon} />
                  <span>{card.label}</span>
                </div>
                <strong
                  style={{
                    display: "block",
                    marginTop: "10px",
                    fontSize: "34px",
                    fontWeight: 800,
                    color: card.accent || "#132240",
                    lineHeight: 1.2,
                  }}
                >
                  {card.value}
                </strong>
                <div style={{ marginTop: "8px", fontSize: "15.5px", color: "#52607a", fontWeight: 500 }}>
                  {card.sub}
                </div>
              </>
            );
            const cardStyle = {
              display: "block",
              padding: "20px 22px",
              borderRadius: "16px",
              backgroundColor: "#ffffff",
              border: "1px solid #dce5f3",
              textDecoration: "none",
              color: "inherit",
            };
            return card.href ? (
              <Link key={card.key} href={card.href} className={styles.panel} style={cardStyle}>
                {inner}
              </Link>
            ) : (
              <section key={card.key} className={styles.panel} style={cardStyle}>
                {inner}
              </section>
            );
          })}
        </div>

        {/* 2. 수익 및 비용 현황 (오늘 날짜 기준 · 수익 먼저, 비용 다음) */}
        <section
          className={styles.panel}
          style={{
            padding: "22px 24px",
            borderRadius: "18px",
            backgroundColor: "#ffffff",
            border: "1.5px solid #cfdcf2",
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
            <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "#132240" }}>
              수익 및 비용 현황 ({todayDisplayDate})
            </h2>
            <Link
              href="/admin/operations/billing"
              style={{
                padding: "9px 16px",
                borderRadius: "10px",
                border: "1px solid #cdd8ec",
                backgroundColor: "#f7f9fd",
                color: "#1843ad",
                fontSize: "16px",
                fontWeight: 800,
                textDecoration: "none",
              }}
            >
              결제·매출 상세 및 엑셀 정산 ›
            </Link>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "14px",
            }}
          >
            {/* 1. 오늘 수익 (입금 합계) */}
            <Link
              href="/admin/operations/billing"
              style={{
                display: "block",
                padding: "20px 22px",
                borderRadius: "16px",
                border: todayRevenueTheme.border,
                backgroundColor: todayRevenueTheme.backgroundColor,
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <div style={{ fontSize: "17px", fontWeight: 800, color: todayRevenueTheme.titleColor }}>
                오늘 수익
              </div>
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: todayRevenueTheme.valueColor,
                  lineHeight: 1.2,
                }}
              >
                {summary ? formatRevenueWon(todayRevenue) : "—"}
              </div>
              <div style={{ marginTop: "7px", fontSize: "15px", color: "#52607a", fontWeight: 600 }}>
                {summary ? `오늘 결제 완료 ${numberFormat.format(summary.todayPaidCount)}건` : "집계 중"}
              </div>
            </Link>

            {/* 2. 월별 수익 (이번 달 입금 합계) */}
            <Link
              href="/admin/operations/billing"
              style={{
                display: "block",
                padding: "20px 22px",
                borderRadius: "16px",
                border: monthRevenueTheme.border,
                backgroundColor: monthRevenueTheme.backgroundColor,
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <div style={{ fontSize: "17px", fontWeight: 800, color: monthRevenueTheme.titleColor }}>
                월별 수익
              </div>
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: monthRevenueTheme.valueColor,
                  lineHeight: 1.2,
                }}
              >
                {summary ? formatRevenueWon(monthRevenue) : "—"}
              </div>
              <div style={{ marginTop: "7px", fontSize: "15px", color: "#52607a", fontWeight: 600 }}>
                {summary
                  ? `${data?.currentMonthKst || "이번 달"} 결제 완료 ${numberFormat.format(summary.monthPaidCount)}건`
                  : "집계 중"}
              </div>
            </Link>

            {/* 3. 오늘 API 비용 (파란색, - 부호 없이 표시) */}
            <Link
              href="/admin/operations/logs"
              style={{
                display: "block",
                padding: "20px 22px",
                borderRadius: "16px",
                border: "1.5px solid #93c5fd",
                backgroundColor: "#f8fbff",
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <div style={{ fontSize: "17px", fontWeight: 800, color: "#1e40af" }}>
                오늘 API 비용
              </div>
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: todayApiCost > 0 ? "#1d4ed8" : "#132240",
                  lineHeight: 1.2,
                }}
              >
                {summary ? (todayApiCost > 0 ? "약 " + formatWon(todayApiCost) : "0원") : "—"}
              </div>
              <div style={{ marginTop: "7px", fontSize: "15px", color: "#52607a", fontWeight: 600 }}>
                {summary ? `오늘 AI 신규 생성 ${numberFormat.format(summary.todayApiGenCount)}건` : "집계 중"}
              </div>
            </Link>

            {/* 4. 월별 API 비용 (파란색, - 부호 없이 표시) */}
            <Link
              href="/admin/operations/billing"
              style={{
                display: "block",
                padding: "20px 22px",
                borderRadius: "16px",
                border: "1.5px solid #93c5fd",
                backgroundColor: "#f8fbff",
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <div style={{ fontSize: "17px", fontWeight: 800, color: "#1e40af" }}>
                월별 API 비용 ({data?.currentMonthKst || "이번 달"})
              </div>
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: monthApiCost > 0 ? "#1d4ed8" : "#132240",
                  lineHeight: 1.2,
                }}
              >
                {summary ? (monthApiCost > 0 ? "약 " + formatWon(monthApiCost) : "0원") : "—"}
              </div>
              <div style={{ marginTop: "7px", fontSize: "15px", color: "#52607a", fontWeight: 600 }}>
                {summary ? `이번 달 AI 신규 생성 ${numberFormat.format(summary.monthApiGenCount)}건` : "집계 중"}
              </div>
            </Link>
          </div>
        </section>

        {/* 3. 지금 바로 처리할 일 (항상 표시) */}
        <section
          className={styles.panel}
          style={{
            padding: "22px 24px",
            borderRadius: "18px",
            backgroundColor: "#ffffff",
            border: "1px solid #dce5f3",
          }}
        >
          <h2 style={{ margin: "0 0 16px", fontSize: "22px", fontWeight: 800, color: "#132240" }}>
            지금 바로 처리할 일
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(225px, 1fr))",
              gap: "12px",
            }}
          >
            {[
              {
                label: "입금 확인 대기",
                count: pendingCounts.deposit,
                href: "/admin/operations/billing?status=pending",
                cta: "입금 승인 이동",
                highlight: pendingCounts.deposit > 0,
              },
              {
                label: "1:1 상담 대기",
                count: pendingCounts.consult,
                href: consultLink || "/admin/operations/consult",
                cta: "상담 이동",
                highlight: pendingCounts.consult > 0,
              },
              {
                label: "부적 제작·발송 대기",
                count: pendingCounts.talisman,
                href: "/admin/operations/talisman",
                cta: "부적 이동",
                highlight: pendingCounts.talisman > 0,
              },
              {
                label: "30일 처방 검수 대기",
                count: pendingCounts.prescription,
                href: "/admin/operations/talisman?tab=prescriptions",
                cta: "처방 이동",
                highlight: pendingCounts.prescription > 0,
              },
              {
                label: "회원 탈퇴 요청 대기",
                count: pendingCounts.withdrawal,
                href: "/admin/operations/members",
                cta: "회원 이동",
                highlight: pendingCounts.withdrawal > 0,
              },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "17px 20px",
                  borderRadius: "14px",
                  border: item.highlight ? "1.5px solid #f59e0b" : "1px solid #e2e8f4",
                  backgroundColor: item.highlight ? "#fffbeb" : "#f8fafd",
                  textDecoration: "none",
                  color: "#132240",
                }}
              >
                <div>
                  <div style={{ fontSize: "17.5px", fontWeight: 700, color: "#344054" }}>{item.label}</div>
                  <div
                    style={{
                      marginTop: "4px",
                      fontSize: "26px",
                      fontWeight: 800,
                      color: item.highlight ? "#c2410c" : "#132240",
                    }}
                  >
                    {numberFormat.format(item.count)}건
                  </div>
                </div>
                <span style={{ fontSize: "16.5px", fontWeight: 800, color: "#245bc3", whiteSpace: "nowrap" }}>
                  {item.cta} ›
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 4. 접이식 리스트 1: 월별 수익 · API 비용 손익표 (최근 12개월) */}
        <CollapsibleSection
          id="monthly-profit"
          title="월별 수익 · API 비용 손익표 (최근 12개월)"
          description="매월 입금액(수익)에서 AI API 누적 총비용을 뺀 월별 순수익을 한눈에 비교합니다."
          badges={[
            {
              text: `이번 달 순수익 ${formatSignedWon(monthNetProfit)}`,
              tone: monthNetProfit > 0 ? "danger" : monthNetProfit < 0 ? "blue" : "muted",
            },
            { text: `이번 달 API 약 ${formatWon(summary?.monthApiCost || 0)}`, tone: "warn" },
          ]}
          open={openSections.monthly}
          onToggle={() => toggleSection("monthly")}
        >
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginBottom: "14px", flexWrap: "wrap" }}>
            <a
              href="/api/admin/billing?download=monthly_csv"
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "10px 18px",
                borderRadius: "10px",
                backgroundColor: "#067647",
                color: "#ffffff",
                fontSize: "16.5px",
                fontWeight: 800,
                textDecoration: "none",
              }}
            >
              월별 손익 엑셀 (.csv)
            </a>
            <Link
              href="/admin/operations/billing"
              className={styles.button}
              style={{ fontSize: "16.5px", padding: "10px 18px" }}
            >
              결제 · 매출 관리로 이동 ›
            </Link>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                  <th style={{ padding: "13px 10px" }}>월 (YYYY-MM)</th>
                  <th style={{ padding: "13px 10px", textAlign: "right" }}>결제 완료</th>
                  <th style={{ padding: "13px 10px", textAlign: "right" }}>월별 입금액(수익)</th>
                  <th style={{ padding: "13px 10px", textAlign: "right" }}>AI 생성</th>
                  <th style={{ padding: "13px 10px", textAlign: "right" }}>월별 API 비용</th>
                  <th style={{ padding: "13px 10px", textAlign: "right" }}>월별 순수익 (입금−비용)</th>
                  <th style={{ padding: "13px 10px", textAlign: "right" }}>수익률</th>
                </tr>
              </thead>
              <tbody>
                {monthlyFinance.map((m) => {
                  const isCurrent = m.month === data?.currentMonthKst;
                  return (
                    <tr
                      key={m.month}
                      style={{
                        borderBottom: "1px solid #f0f3f8",
                        backgroundColor: isCurrent ? "#f4f8ff" : "transparent",
                      }}
                    >
                      <td style={{ padding: "14px 10px", fontWeight: 800, whiteSpace: "nowrap" }}>
                        {m.month}
                        {isCurrent && (
                          <span
                            style={{
                              marginLeft: "8px",
                              padding: "2px 8px",
                              borderRadius: "999px",
                              backgroundColor: "#2158dc",
                              color: "#ffffff",
                              fontSize: "13px",
                              fontWeight: 800,
                            }}
                          >
                            이번 달
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", color: "#475467" }}>
                        {numberFormat.format(m.paidCount)}건
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: m.revenue > 0 ? "#dc2626" : "#132240" }}>
                        {formatWon(m.revenue)}
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", color: "#475467" }}>
                        {numberFormat.format(m.apiGenCount)}건
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: m.apiCost > 0 ? "#1d4ed8" : "#132240" }}>
                        {m.apiCost > 0 ? "약 " + formatWon(m.apiCost) : "0원"}
                      </td>
                      <td
                        style={{
                          padding: "14px 10px",
                          textAlign: "right",
                          fontWeight: 800,
                          color: profitColor(m.netProfit),
                        }}
                      >
                        {formatSignedWon(m.netProfit)}
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 700, color: "#475467" }}>
                        {m.marginPercent !== null && m.marginPercent !== undefined ? `${m.marginPercent}%` : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CollapsibleSection>

        {/* 5. 접이식 리스트 2: 일별 운영 추이 그래프 */}
        <CollapsibleSection
          id="daily-trend"
          title="일별 운영 추이 그래프"
          description="최근 7일 · 30일 · 90일 방문자 수 · 운세 풀이 · 입금액 · API 비용 · 순수익 변화"
          badges={[{ text: `최근 ${days}일`, tone: "blue" }]}
          open={openSections.trend}
          onToggle={() => toggleSection("trend")}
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
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }} role="tablist">
              {CHART_TABS.map((tab) => {
                const active = chartTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setChartTab(tab.key)}
                    style={{
                      padding: "10px 18px",
                      borderRadius: "999px",
                      border: active ? "1px solid " + tab.color : "1px solid #d5dfef",
                      backgroundColor: active ? tab.color : "#ffffff",
                      color: active ? "#ffffff" : "#344054",
                      fontSize: "17px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className={styles.range} role="group" aria-label="그래프 기간">
              {RANGES.map((range) => (
                <button
                  key={range}
                  type="button"
                  aria-pressed={range === days}
                  onClick={() => setDays(range)}
                  style={{ fontSize: "17px", padding: "10px 18px" }}
                >
                  최근 {range}일
                </button>
              ))}
            </div>
          </div>

          {series.length > 0 ? (
            <TrendChart
              rows={series}
              metricKey={activeTabMeta.key}
              unit={activeTabMeta.unit}
              color={activeTabMeta.color}
              fill={activeTabMeta.fill}
            />
          ) : (
            <div className={styles.placeholder} style={{ fontSize: "18px" }}>
              <p role="status">
                {loading ? "운영 추이 그래프를 불러오는 중입니다." : "표시할 기간 데이터가 없습니다."}
              </p>
            </div>
          )}
        </CollapsibleSection>

        {/* 6. 접이식 리스트 3: 최근 입금·결제 내역 */}
        <CollapsibleSection
          id="recent-payments"
          title="최근 입금 · 결제 내역 (요약)"
          description="부적 주문과 쿠폰 충전 내역을 최신순으로 확인합니다. 입금 승인·취소는 결제·매출 관리에서 처리합니다."
          badges={[
            { text: `전체 ${(data?.recentPayments || []).length}건`, tone: "muted" },
            ...(pendingCounts.deposit > 0
              ? [{ text: `입금 대기 ${pendingCounts.deposit}건`, tone: "warn" }]
              : []),
          ]}
          open={openSections.payments}
          onToggle={() => toggleSection("payments")}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "18px" }}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {PAYMENT_FILTERS.map((f) => {
                const active = paymentFilter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setPaymentFilter(f.key)}
                    style={{
                      padding: "10px 18px",
                      borderRadius: "10px",
                      border: active ? "1px solid #245bc3" : "1px solid #d5dfef",
                      backgroundColor: active ? "#245bc3" : "#ffffff",
                      color: active ? "#ffffff" : "#344054",
                      fontSize: "17px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <Link
              href="/admin/operations/billing"
              className={styles.button}
              style={{ fontSize: "16.5px", padding: "10px 18px" }}
            >
              입금 승인·취소 관리로 이동 ›
            </Link>
          </div>

          {filteredPayments.length > 0 ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18.5px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "14px 10px" }}>일시 (KST)</th>
                    <th style={{ padding: "14px 10px" }}>고객</th>
                    <th style={{ padding: "14px 10px" }}>구분 · 상품명</th>
                    <th style={{ padding: "14px 10px" }}>결제 수단</th>
                    <th style={{ padding: "14px 10px", textAlign: "right" }}>금액</th>
                    <th style={{ padding: "14px 10px", textAlign: "center" }}>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p) => {
                    const badge = statusBadgeStyle(p.status);
                    return (
                      <tr key={p.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "15px 10px", whiteSpace: "nowrap", color: "#475467" }}>
                          {formatDateTime(p.paidAt || p.createdAt)}
                        </td>
                        <td style={{ padding: "15px 10px" }}>
                          <div style={{ fontWeight: 700, color: "#132240" }}>{p.customerName}</div>
                          {p.customerEmail && (
                            <div style={{ fontSize: "15.5px", color: "#667085" }}>{p.customerEmail}</div>
                          )}
                        </td>
                        <td style={{ padding: "15px 10px" }}>
                          <span
                            style={{
                              display: "inline-block",
                              marginRight: "8px",
                              padding: "4px 10px",
                              borderRadius: "6px",
                              backgroundColor: "#eef2f8",
                              color: "#344054",
                              fontSize: "15.5px",
                              fontWeight: 700,
                            }}
                          >
                            {p.source}
                          </span>
                          <span style={{ fontWeight: 600 }}>{p.itemName}</span>
                        </td>
                        <td style={{ padding: "15px 10px", color: "#344054" }}>{p.method}</td>
                        <td style={{ padding: "15px 10px", textAlign: "right", fontWeight: 800 }}>
                          <div>{formatWon(p.amount)}</div>
                          {p.couponUsed > 0 && (
                            <div style={{ fontSize: "15px", color: "#667085", fontWeight: 500 }}>
                              쿠폰 {formatWon(p.couponUsed)} · 현금 {formatWon(p.cashAmount)}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "15px 10px", textAlign: "center" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "6px 13px",
                              borderRadius: "999px",
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: "1px solid " + badge.border,
                              fontSize: "16px",
                              fontWeight: 800,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              style={{
                padding: "32px 20px",
                textAlign: "center",
                borderRadius: "12px",
                backgroundColor: "#f8fafd",
                color: "#667085",
                fontSize: "18.5px",
              }}
            >
              {paymentFilter === "all"
                ? "아직 기록된 입금·결제 내역이 없습니다."
                : "선택한 상태에 해당하는 결제 내역이 없습니다."}
            </div>
          )}
        </CollapsibleSection>

        {/* 7. 접이식 리스트 4: 최근 접속·활동 회원 */}
        <CollapsibleSection
          id="recent-visitors"
          title="최근 접속 · 활동 회원"
          description="로그인 회원의 최근 접속 일시와 이용 메뉴를 확인합니다."
          badges={[
            { text: `오늘 접속 ${todayVisitedMembers}명`, tone: "blue" },
            { text: `목록 ${(data?.recentVisitors || []).length}명`, tone: "muted" },
          ]}
          open={openSections.visitors}
          onToggle={() => toggleSection("visitors")}
        >
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginBottom: "14px", flexWrap: "wrap" }}>
            <Link
              href="/admin/operations/logs"
              className={styles.button}
              style={{ fontSize: "17px", padding: "10px 18px" }}
            >
              비회원 포함 전체 로그 보기 ›
            </Link>
            <Link
              href="/admin/operations/members"
              className={styles.button}
              style={{ fontSize: "17px", padding: "10px 18px" }}
            >
              전체 회원 관리 ›
            </Link>
          </div>

          {data?.recentVisitors && data.recentVisitors.length > 0 ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18.5px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "14px 10px" }}>회원</th>
                    <th style={{ padding: "14px 10px" }}>구분</th>
                    <th style={{ padding: "14px 10px" }}>최근 접속 · 활동</th>
                    <th style={{ padding: "14px 10px" }}>이용한 서비스</th>
                    <th style={{ padding: "14px 10px", textAlign: "right" }}>최근 7일 풀이</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentVisitors.map((v) => (
                    <tr key={v.userId} style={{ borderBottom: "1px solid #f0f3f8" }}>
                      <td style={{ padding: "15px 10px" }}>
                        <div style={{ fontWeight: 700, color: "#132240" }}>{v.displayName}</div>
                        <div style={{ fontSize: "15.5px", color: "#667085" }}>
                          {v.email || String(v.userId).slice(0, 12) + "..."}
                        </div>
                      </td>
                      <td style={{ padding: "15px 10px", whiteSpace: "nowrap" }}>
                        {v.isNewToday ? (
                          <span
                            style={{
                              padding: "5px 12px",
                              borderRadius: "999px",
                              backgroundColor: "#ecfdf3",
                              color: "#067647",
                              fontSize: "15.5px",
                              fontWeight: 800,
                            }}
                          >
                            오늘 신규
                          </span>
                        ) : v.visitedToday ? (
                          <span
                            style={{
                              padding: "5px 12px",
                              borderRadius: "999px",
                              backgroundColor: "#edf3ff",
                              color: "#245bc3",
                              fontSize: "15.5px",
                              fontWeight: 800,
                            }}
                          >
                            오늘 접속
                          </span>
                        ) : (
                          <span
                            style={{
                              padding: "5px 12px",
                              borderRadius: "999px",
                              backgroundColor: "#f2f4f7",
                              color: "#475467",
                              fontSize: "15.5px",
                              fontWeight: 700,
                            }}
                          >
                            기존 회원
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "15px 10px", whiteSpace: "nowrap", color: "#344054" }}>
                        {formatDateTime(v.lastSeenAt)}
                      </td>
                      <td style={{ padding: "15px 10px" }}>
                        {v.services && v.services.length > 0 ? (
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            {v.services.map((svc) => (
                              <span
                                key={svc}
                                style={{
                                  padding: "5px 12px",
                                  borderRadius: "8px",
                                  backgroundColor: "#f4f7fc",
                                  border: "1px solid #d9e3f5",
                                  color: "#1e3a8a",
                                  fontSize: "16px",
                                  fontWeight: 700,
                                }}
                              >
                                {svc}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: "#98a2b3" }}>접속 기록만 있음</span>
                        )}
                      </td>
                      <td style={{ padding: "15px 10px", textAlign: "right", fontWeight: 700 }}>
                        {numberFormat.format(v.recent7dReadings)}건
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              style={{
                padding: "32px 20px",
                textAlign: "center",
                borderRadius: "12px",
                backgroundColor: "#f8fafd",
                color: "#667085",
                fontSize: "18.5px",
              }}
            >
              최근 접속한 로그인 회원 기록이 없습니다.
            </div>
          )}
        </CollapsibleSection>
      </div>
    </OperationsShell>
  );
}
