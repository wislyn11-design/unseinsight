"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import OperationsShell, { OperationsIcon, useOperator } from "./OperationsShell";
import styles from "./Operations.module.css";

const RANGES = [7, 30, 90];
const CHART_TABS = [
  { key: "visitors", label: "방문자 수", unit: "명", color: "#245bc3", fill: "rgba(36, 91, 195, 0.12)" },
  { key: "fortune_views", label: "운세 조회", unit: "회", color: "#0f9d78", fill: "rgba(15, 157, 120, 0.12)" },
  { key: "revenue", label: "결제·입금", unit: "원", color: "#8c2d45", fill: "rgba(140, 45, 69, 0.12)" },
];

const PAYMENT_FILTERS = [
  { key: "all", label: "전체" },
  { key: "pending", label: "입금 대기" },
  { key: "paid", label: "결제 완료" },
  { key: "cancelled", label: "취소·환불" },
];

const numberFormat = new Intl.NumberFormat("ko-KR");

function formatWon(n) {
  return numberFormat.format(Number(n) || 0) + "원";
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
  const maxVal = Math.max(0, ...values);
  const rawStep = maxVal === 0 ? 1 : maxVal / 4;
  const step =
    metricKey === "revenue"
      ? Math.max(1000, Math.ceil(rawStep / 1000) * 1000)
      : Math.max(1, Math.ceil(rawStep));
  const maxAxis = step * 4;

  const points = rows.map((row, index) => ({
    x: (index / Math.max(1, rows.length - 1)) * 800,
    y: 160 - ((Number(row[metricKey]) || 0) / maxAxis) * 160,
  }));

  const labelCount = Math.min(7, rows.length);
  const labels = Array.from({ length: labelCount }, (_, index) => {
    const idx = Math.round((index * (rows.length - 1)) / Math.max(1, labelCount - 1));
    return String(rows[idx]?.day || "").slice(5).replace("-", ".");
  });

  const line = points.map(({ x, y }) => x + "," + y).join(" ");

  return (
    <div className={styles.chart} aria-label="일별 운영 추이 그래프">
      <div
        className={styles.axis}
        aria-hidden="true"
        style={{ fontSize: "15px", minWidth: metricKey === "revenue" ? "76px" : "40px" }}
      >
        {[4, 3, 2, 1, 0].map((idx) => (
          <span key={idx}>
            {metricKey === "revenue" && step * idx >= 10000
              ? Math.round((step * idx) / 10000) + "만"
              : numberFormat.format(step * idx)}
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
          <polygon points={"0,160 " + line + " 800,160"} fill={fill} />
          <polyline
            points={line}
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className={styles.dates} aria-hidden="true" style={{ fontSize: "15px" }}>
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
  };

  const totalPendingTasks =
    pendingCounts.deposit + pendingCounts.consult + pendingCounts.talisman + pendingCounts.prescription;

  return (
    <OperationsShell section="overview" title="운영 현황" access={access}>
      <div style={{ display: "flex", flexDirection: "column", gap: "22px", color: "#132240" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <p style={{ margin: 0, fontSize: "18px", color: "#475467", fontWeight: 500 }}>
            오늘({data?.todayKst || "KST 기준"}) 방문자 · 입금 결제 · 처리 대기 항목을 한눈에 확인합니다.
          </p>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
            <Link
              href="/admin/operations/logs"
              style={{
                padding: "11px 20px",
                borderRadius: "10px",
                border: "1px solid #245bc3",
                backgroundColor: "#edf3ff",
                color: "#1843ad",
                fontSize: "16px",
                fontWeight: 800,
                textDecoration: "none",
              }}
            >
              접속 로그 · 동선 · 보안 감사 →
            </Link>
            <button
              type="button"
              onClick={() => void loadOverview(days)}
              disabled={loading}
              style={{
                padding: "11px 20px",
                borderRadius: "10px",
                border: "1px solid #cdd8ec",
                backgroundColor: "#ffffff",
                color: "#132240",
                fontSize: "16px",
                fontWeight: 700,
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
              fontSize: "16px",
              lineHeight: 1.65,
            }}
          >
            <strong>전체 회원 조회 안내:</strong> 현재 서버 환경변수에{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code>가 등록되지 않아 로그인 회원 이메일·결제 내역이
            현재 계정 범위만 표시될 수 있습니다. 전체 회원 접속·결제 현황을 보려면 Vercel 및{" "}
            <code>.env.local</code>에 <code>SUPABASE_SERVICE_ROLE_KEY</code>를 추가해 주세요.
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
              fontSize: "17px",
              fontWeight: 600,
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
                padding: "9px 16px",
                borderRadius: "8px",
                border: "1px solid #f87171",
                backgroundColor: "#ffffff",
                color: "#991b1b",
                fontWeight: 700,
                fontSize: "15px",
                cursor: "pointer",
              }}
            >
              다시 시도
            </button>
          </div>
        )}

        {/* 1. 상단 핵심 요약 카드 (6개) */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: "16px",
          }}
        >
          {[
            {
              key: "visitors",
              icon: "members",
              label: "오늘 방문자",
              value: summary ? numberFormat.format(summary.visitors) + "명" : "—",
              sub: summary
                ? "로그인 확인 " + summary.loggedInToday + "명 · 비회원 추정 " + summary.guestEstimatedToday + "명"
                : "집계 중",
            },
            {
              key: "signups",
              icon: "signup",
              label: "오늘 신규 가입",
              value: summary ? numberFormat.format(summary.signups) + "명" : "—",
              sub: "오늘 새로 가입한 회원",
            },
            {
              key: "views",
              icon: "spark",
              label: "오늘 운세 조회",
              value: summary ? numberFormat.format(summary.fortuneViews) + "회" : "—",
              sub: "사주·토정·재물·직업 풀이 합산",
            },
            {
              key: "revenue",
              icon: "overview",
              label: "오늘 결제·입금",
              value: summary ? formatWon(summary.todayRevenue) : "—",
              sub: summary
                ? "완료 " + summary.todayPaidCount + "건 · 입금 대기 " + summary.pendingDepositCount + "건"
                : "결제 집계 중",
              accent: "#8c2d45",
            },
            {
              key: "consult",
              icon: "consult",
              label: "상담 대기",
              value: summary ? numberFormat.format(summary.consultPending) + "건" : "—",
              sub: "답변을 기다리는 상담",
              accent: pendingCounts.consult > 0 ? "#c2410c" : undefined,
            },
            {
              key: "todo",
              icon: "overview",
              label: "처리 필요 총건수",
              value: summary ? numberFormat.format(totalPendingTasks) + "건" : "—",
              sub: "입금·상담·부적 발송·처방 검수",
              accent: totalPendingTasks > 0 ? "#245bc3" : undefined,
            },
          ].map((card) => (
            <section
              key={card.key}
              className={styles.panel}
              style={{
                padding: "22px 24px",
                borderRadius: "16px",
                backgroundColor: "#ffffff",
                border: "1px solid #e2e8f4",
              }}
            >
              <div
                className={styles.metricLabel}
                style={{ fontSize: "17px", fontWeight: 700, color: "#475467", gap: "8px" }}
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
              <div style={{ marginTop: "8px", fontSize: "15px", color: "#667085" }}>{card.sub}</div>
            </section>
          ))}
        </div>

        {/* 2. 지금 바로 처리할 일 */}
        <section
          className={styles.panel}
          style={{
            padding: "22px 24px",
            borderRadius: "16px",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f4",
          }}
        >
          <h2 style={{ margin: "0 0 16px", fontSize: "22px", fontWeight: 800, color: "#132240" }}>
            지금 바로 처리할 일
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "12px",
            }}
          >
            {[
              {
                label: "입금 확인 대기",
                count: pendingCounts.deposit,
                href: "#recent-payments",
                cta: "결제 내역 보기",
                highlight: pendingCounts.deposit > 0,
              },
              {
                label: "상담 대기",
                count: pendingCounts.consult,
                href: consultLink || "/admin/operations/consult",
                cta: "상담 관리 이동",
                highlight: pendingCounts.consult > 0,
              },
              {
                label: "부적 제작·발송 대기",
                count: pendingCounts.talisman,
                href: "/admin/operations/talisman",
                cta: "부적 관리 이동",
                highlight: pendingCounts.talisman > 0,
              },
              {
                label: "30일 처방 검수 대기",
                count: pendingCounts.prescription,
                href: "/admin/operations/talisman",
                cta: "처방 검수 이동",
                highlight: pendingCounts.prescription > 0,
              },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={(e) => {
                  if (item.href === "#recent-payments") {
                    e.preventDefault();
                    setPaymentFilter("pending");
                    document.getElementById("recent-payments")?.scrollIntoView({ behavior: "smooth" });
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "16px 18px",
                  borderRadius: "12px",
                  border: item.highlight ? "1.5px solid #f59e0b" : "1px solid #e2e8f4",
                  backgroundColor: item.highlight ? "#fffbeb" : "#f8fafd",
                  textDecoration: "none",
                  color: "#132240",
                }}
              >
                <div>
                  <div style={{ fontSize: "16px", fontWeight: 700, color: "#344054" }}>{item.label}</div>
                  <div
                    style={{
                      marginTop: "4px",
                      fontSize: "24px",
                      fontWeight: 800,
                      color: item.highlight ? "#c2410c" : "#132240",
                    }}
                  >
                    {numberFormat.format(item.count)}건
                  </div>
                </div>
                <span style={{ fontSize: "15px", fontWeight: 700, color: "#245bc3" }}>
                  {item.cta} ›
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 3. 일별 운영 추이 그래프 */}
        <section
          className={styles.panel}
          style={{
            padding: "24px",
            borderRadius: "16px",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f4",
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
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "#132240" }}>
                일별 추이
              </h2>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} role="tablist">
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
                        padding: "8px 15px",
                        borderRadius: "999px",
                        border: active ? "1px solid " + tab.color : "1px solid #d5dfef",
                        backgroundColor: active ? tab.color : "#ffffff",
                        color: active ? "#ffffff" : "#344054",
                        fontSize: "16px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.range} role="group" aria-label="그래프 기간">
              {RANGES.map((range) => (
                <button
                  key={range}
                  type="button"
                  aria-pressed={range === days}
                  onClick={() => setDays(range)}
                  style={{ fontSize: "16px", padding: "9px 16px" }}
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
            <div className={styles.placeholder} style={{ fontSize: "17px" }}>
              <p role="status">
                {loading ? "운영 추이 그래프를 불러오는 중입니다." : "표시할 기간 데이터가 없습니다."}
              </p>
            </div>
          )}
        </section>

        {/* 4. 최근 입금·결제 내역 */}
        <section
          id="recent-payments"
          className={styles.panel}
          style={{
            padding: "24px",
            borderRadius: "16px",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f4",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "#132240" }}>
                최근 입금 · 결제 내역
              </h2>
              <p style={{ margin: "6px 0 0", fontSize: "16px", color: "#52607a" }}>
                부적 주문과 쿠폰 충전 내역을 최신순으로 보여줍니다.
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {PAYMENT_FILTERS.map((f) => {
                const active = paymentFilter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setPaymentFilter(f.key)}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "10px",
                      border: active ? "1px solid #245bc3" : "1px solid #d5dfef",
                      backgroundColor: active ? "#245bc3" : "#ffffff",
                      color: active ? "#ffffff" : "#344054",
                      fontSize: "16px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredPayments.length > 0 ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "12px 10px" }}>일시 (KST)</th>
                    <th style={{ padding: "12px 10px" }}>고객</th>
                    <th style={{ padding: "12px 10px" }}>구분 · 상품명</th>
                    <th style={{ padding: "12px 10px" }}>결제 수단</th>
                    <th style={{ padding: "12px 10px", textAlign: "right" }}>금액</th>
                    <th style={{ padding: "12px 10px", textAlign: "center" }}>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p) => {
                    const badge = statusBadgeStyle(p.status);
                    return (
                      <tr key={p.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "14px 10px", whiteSpace: "nowrap", color: "#475467" }}>
                          {formatDateTime(p.paidAt || p.createdAt)}
                        </td>
                        <td style={{ padding: "14px 10px" }}>
                          <div style={{ fontWeight: 700, color: "#132240" }}>{p.customerName}</div>
                          {p.customerEmail && (
                            <div style={{ fontSize: "14px", color: "#667085" }}>{p.customerEmail}</div>
                          )}
                        </td>
                        <td style={{ padding: "14px 10px" }}>
                          <span
                            style={{
                              display: "inline-block",
                              marginRight: "8px",
                              padding: "3px 9px",
                              borderRadius: "6px",
                              backgroundColor: "#eef2f8",
                              color: "#344054",
                              fontSize: "14px",
                              fontWeight: 700,
                            }}
                          >
                            {p.source}
                          </span>
                          <span style={{ fontWeight: 600 }}>{p.itemName}</span>
                        </td>
                        <td style={{ padding: "14px 10px", color: "#344054" }}>{p.method}</td>
                        <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800 }}>
                          <div>{formatWon(p.amount)}</div>
                          {p.couponUsed > 0 && (
                            <div style={{ fontSize: "13.5px", color: "#667085", fontWeight: 500 }}>
                              쿠폰 {formatWon(p.couponUsed)} · 현금 {formatWon(p.cashAmount)}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "center" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "5px 12px",
                              borderRadius: "999px",
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: "1px solid " + badge.border,
                              fontSize: "15px",
                              fontWeight: 700,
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
                fontSize: "17px",
              }}
            >
              {paymentFilter === "all"
                ? "아직 기록된 입금·결제 내역이 없습니다."
                : "선택한 상태에 해당하는 결제 내역이 없습니다."}
            </div>
          )}
        </section>

        {/* 5. 최근 접속·활동 회원 */}
        <section
          className={styles.panel}
          style={{
            padding: "24px",
            borderRadius: "16px",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f4",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "#132240" }}>
                최근 접속 · 활동 회원
              </h2>
              <p style={{ margin: "6px 0 0", fontSize: "16px", color: "#52607a" }}>
                {summary
                  ? "오늘 전체 방문자 " +
                    summary.visitors +
                    "명 중 로그인 확인 회원 " +
                    summary.loggedInToday +
                    "명 · 비회원(추정) " +
                    summary.guestEstimatedToday +
                    "명 (로그인 회원 기준으로 최근 접속순 표시)"
                  : "로그인 회원의 최근 접속 및 이용 메뉴를 확인합니다."}
              </p>
            </div>
            <Link
              href="/admin/operations/members"
              className={styles.button}
              style={{ fontSize: "16px", padding: "10px 18px" }}
            >
              전체 회원 관리 ›
            </Link>
          </div>

          {data?.recentVisitors && data.recentVisitors.length > 0 ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "12px 10px" }}>회원</th>
                    <th style={{ padding: "12px 10px" }}>구분</th>
                    <th style={{ padding: "12px 10px" }}>최근 접속 · 활동</th>
                    <th style={{ padding: "12px 10px" }}>이용한 서비스</th>
                    <th style={{ padding: "12px 10px", textAlign: "right" }}>최근 7일 조회</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentVisitors.map((v) => (
                    <tr key={v.userId} style={{ borderBottom: "1px solid #f0f3f8" }}>
                      <td style={{ padding: "14px 10px" }}>
                        <div style={{ fontWeight: 700, color: "#132240" }}>{v.displayName}</div>
                        <div style={{ fontSize: "14px", color: "#667085" }}>
                          {v.email || String(v.userId).slice(0, 12) + "..."}
                        </div>
                      </td>
                      <td style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>
                        {v.isNewToday ? (
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: "#ecfdf3",
                              color: "#067647",
                              fontSize: "14.5px",
                              fontWeight: 700,
                            }}
                          >
                            오늘 신규
                          </span>
                        ) : v.visitedToday ? (
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: "#edf3ff",
                              color: "#245bc3",
                              fontSize: "14.5px",
                              fontWeight: 700,
                            }}
                          >
                            오늘 접속
                          </span>
                        ) : (
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: "#f2f4f7",
                              color: "#475467",
                              fontSize: "14.5px",
                              fontWeight: 600,
                            }}
                          >
                            기존 회원
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "14px 10px", whiteSpace: "nowrap", color: "#344054" }}>
                        {formatDateTime(v.lastSeenAt)}
                      </td>
                      <td style={{ padding: "14px 10px" }}>
                        {v.services && v.services.length > 0 ? (
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            {v.services.map((svc) => (
                              <span
                                key={svc}
                                style={{
                                  padding: "4px 10px",
                                  borderRadius: "8px",
                                  backgroundColor: "#f4f7fc",
                                  border: "1px solid #d9e3f5",
                                  color: "#1e3a8a",
                                  fontSize: "15px",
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
                      <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 700 }}>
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
                fontSize: "17px",
              }}
            >
              최근 접속한 로그인 회원 기록이 없습니다.
            </div>
          )}
        </section>
      </div>
    </OperationsShell>
  );
}