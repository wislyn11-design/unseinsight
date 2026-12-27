"use client";

import { useCallback, useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";
import CollapsibleSection from "../CollapsibleSection";

const MODE_OPTIONS = [
  { key: "today", label: "오늘" },
  { key: "this_month", label: "이번 달" },
  { key: "last_month", label: "지난 달" },
  { key: "all", label: "최근 12개월 전체" },
];

const STATUS_OPTIONS = [
  { key: "all", label: "전체 상태" },
  { key: "pending", label: "입금 대기" },
  { key: "paid", label: "결제 완료" },
  { key: "cancelled", label: "취소·환불" },
];

const SOURCE_OPTIONS = [
  { key: "all", label: "전체 구분" },
  { key: "talisman", label: "부적·상품" },
  { key: "coupon", label: "쿠폰 충전" },
];

const PAGE_SIZE = 15;
const numberFormat = new Intl.NumberFormat("ko-KR");

function getTodayKstString() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getPresetDateBounds(modeKey) {
  const today = getTodayKstString();
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  if (modeKey === "today") {
    return { start: today, end: today };
  }
  if (modeKey === "this_month") {
    return { start: `${today.slice(0, 7)}-01`, end: today };
  }
  if (modeKey === "last_month") {
    const prev = new Date(Date.UTC(y, m - 2, 1));
    const py = prev.getUTCFullYear();
    const pm = String(prev.getUTCMonth() + 1).padStart(2, "0");
    const lastDay = new Date(Date.UTC(py, Number(pm), 0)).getUTCDate();
    return { start: `${py}-${pm}-01`, end: `${py}-${pm}-${String(lastDay).padStart(2, "0")}` };
  }
  const yearAgo = new Date(Date.UTC(y - 1, m - 1, 1)).toISOString().slice(0, 10);
  return { start: yearAgo, end: today };
}

function formatWon(n) {
  return numberFormat.format(Math.round(Number(n) || 0)) + "원";
}

function formatSignedWon(n) {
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
    border: emphasize ? "2px solid #cbd5e1" : "1px solid #dce5f3",
    backgroundColor: "#ffffff",
    titleColor: "#475467",
    valueColor: "#132240",
  };
}

function formatDateTimeFull(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().replace("T", " ").slice(0, 19);
}

function statusBadge(status) {
  if (status === "paid") {
    return { bg: "#ecfdf3", color: "#067647", border: "#abefc6", label: "결제 완료" };
  }
  if (status === "pending") {
    return { bg: "#fff7ed", color: "#c2410c", border: "#fed7aa", label: "입금 대기" };
  }
  return { bg: "#fef2f2", color: "#b42318", border: "#fecaca", label: "취소·환불" };
}

export default function AdminBillingPage() {
  const access = useOperator();

  // 기본 조회 기간: 오늘 날짜
  const [mode, setMode] = useState("today");
  const [selectedMonth, setSelectedMonth] = useState("");
  const [draftStartDate, setDraftStartDate] = useState(() => getTodayKstString());
  const [draftEndDate, setDraftEndDate] = useState(() => getTodayKstString());
  const [appliedStartDate, setAppliedStartDate] = useState("");
  const [appliedEndDate, setAppliedEndDate] = useState("");

  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [queryText, setQueryText] = useState("");
  const [pageIdx, setPageIdx] = useState(0);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionBusyId, setActionBusyId] = useState("");

  const [openSections, setOpenSections] = useState({
    payments: true,
    monthly: true,
    apiBreakdown: false,
  });

  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      const initStatus = qs.get("status");
      if (initStatus && ["pending", "paid", "cancelled"].includes(initStatus)) {
        setStatusFilter(initStatus);
        setOpenSections((prev) => ({ ...prev, payments: true }));
      }
    } catch {
      // 무시
    }
  }, []);

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllSections = (nextOpen) => {
    setOpenSections({ payments: nextOpen, monthly: nextOpen, apiBreakdown: nextOpen });
  };

  const buildQueryParams = useCallback(
    (extra = {}) => {
      const qs = new URLSearchParams();
      if (mode === "custom" && appliedStartDate && appliedEndDate) {
        qs.set("startDate", appliedStartDate);
        qs.set("endDate", appliedEndDate);
      } else if (mode === "month" && selectedMonth) {
        qs.set("month", selectedMonth);
      } else {
        qs.set("mode", mode);
      }
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (sourceFilter !== "all") qs.set("source", sourceFilter);
      if (queryText) qs.set("q", queryText);
      for (const [k, v] of Object.entries(extra)) {
        if (v) qs.set(k, v);
      }
      return qs;
    },
    [mode, selectedMonth, appliedStartDate, appliedEndDate, statusFilter, sourceFilter, queryText],
  );

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = buildQueryParams();
      const res = await fetch(`/api/admin/billing?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "결제·매출 데이터를 불러오지 못했습니다.");
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "결제·매출 조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    if (access.status !== "ready") return;
    void loadBilling();
  }, [access.status, loadBilling]);

  const applyMode = (nextMode) => {
    const bounds = getPresetDateBounds(nextMode);
    setMode(nextMode);
    setSelectedMonth("");
    setDraftStartDate(bounds.start);
    setDraftEndDate(bounds.end);
    setAppliedStartDate("");
    setAppliedEndDate("");
    setPageIdx(0);
  };

  const handleApplyCustomDates = (e) => {
    e.preventDefault();
    if (!draftStartDate || !draftEndDate) return;
    const start = draftStartDate <= draftEndDate ? draftStartDate : draftEndDate;
    const end = draftStartDate <= draftEndDate ? draftEndDate : draftStartDate;
    setMode("custom");
    setSelectedMonth("");
    setDraftStartDate(start);
    setDraftEndDate(end);
    setAppliedStartDate(start);
    setAppliedEndDate(end);
    setPageIdx(0);
  };

  const handleSelectMonthRow = (ym) => {
    const [y, m] = ym.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    setMode("month");
    setSelectedMonth(ym);
    setDraftStartDate(`${ym}-01`);
    setDraftEndDate(`${ym}-${String(lastDay).padStart(2, "0")}`);
    setAppliedStartDate("");
    setAppliedEndDate("");
    setStatusFilter("all");
    setPageIdx(0);
    setOpenSections((prev) => ({ ...prev, payments: true }));
    window.setTimeout(() => {
      document.getElementById("billing-payments")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handleOrderAction = async (payment, action) => {
    if (actionBusyId) return;
    const labelMap = {
      approve: "입금 확인 완료(결제 완료)",
      cancel: "취소·환불",
      pending: "입금 대기 복구",
    };
    const msg = `${payment.customerName}님의 [${payment.itemName}] (${formatWon(payment.amount)}) 주문을 "${labelMap[action]}" 처리하시겠습니까?`;
    if (!window.confirm(msg)) return;

    setActionBusyId(`${payment.rawId}:${action}`);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/admin/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: payment.rawId, action }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "주문 상태 변경에 실패했습니다.");
      }
      setNotice(`처리 완료: ${payment.customerName}님 주문(${payment.itemName})을 ${labelMap[action]} 상태로 변경했습니다.`);
      await loadBilling();
    } catch (err) {
      setError(err instanceof Error ? err.message : "주문 상태 변경 중 오류가 발생했습니다.");
    } finally {
      setActionBusyId("");
    }
  };

  const summary = data?.summary || null;
  const payments = data?.payments || [];
  const paymentTotals = data?.filteredPaymentTotals || {
    count: 0,
    totalAmount: 0,
    cashAmount: 0,
    couponUsed: 0,
    paidCount: 0,
    paidCashAmount: 0,
    pendingCount: 0,
    pendingCashAmount: 0,
  };
  const monthlyFinance = data?.monthlyFinance || [];
  const monthlyTotals = data?.monthlyTotals || {
    paidCount: 0,
    revenue: 0,
    pendingCount: 0,
    pendingAmount: 0,
    apiGenCount: 0,
    apiCost: 0,
    netProfit: 0,
    marginPercent: null,
  };
  const yearlyFinance = data?.yearlyFinance || [];
  const yearlyTotals = data?.yearlyTotals || monthlyTotals;
  const apiBreakdown = data?.apiBreakdownByService || [];

  const totalPages = Math.max(1, Math.ceil(payments.length / PAGE_SIZE));
  const safePage = Math.min(pageIdx, totalPages - 1);
  const pagedPayments = payments.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const paymentsCsvHref = `/api/admin/billing?${buildQueryParams({ download: "payments_csv" }).toString()}`;
  const monthlyCsvHref = `/api/admin/billing?${buildQueryParams({ download: "monthly_csv" }).toString()}`;

  const rangeLabel = data?.range?.label || `오늘 (${getTodayKstString()})`;
  const todayRevenue = summary?.todayRevenue ?? 0;
  const monthRevenue = summary?.monthRevenue ?? 0;
  const rangeNet = summary?.rangeNetProfit ?? 0;

  const todayCardTheme = profitCardStyle(todayRevenue, false);
  const monthCardTheme = profitCardStyle(monthRevenue, false);

  return (
    <OperationsShell section="billing" title="결제 · 매출 관리" access={access}>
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
        {/* 상단 조회 날짜 입력 + 기간 선택 바 */}
        <section
          style={{
            width: "100%",
            boxSizing: "border-box",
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
              조회 기간: <strong style={{ color: "#132240" }}>{rangeLabel}</strong> · 수익(+)은{" "}
              <strong style={{ color: "#dc2626" }}>빨간색</strong>, 손실(-)은{" "}
              <strong style={{ color: "#1d4ed8" }}>파란색</strong>으로 표시됩니다.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <a
                href={paymentsCsvHref}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "10px 16px",
                  borderRadius: "10px",
                  backgroundColor: "#067647",
                  color: "#ffffff",
                  fontSize: "16px",
                  fontWeight: 800,
                  textDecoration: "none",
                }}
              >
                결제 내역 엑셀 (.csv)
              </a>
              <a
                href={monthlyCsvHref}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #067647",
                  backgroundColor: "#ecfdf3",
                  color: "#067647",
                  fontSize: "16px",
                  fontWeight: 800,
                  textDecoration: "none",
                }}
              >
                월별 손익 엑셀 (.csv)
              </a>
              <button
                type="button"
                onClick={() => setAllSections(true)}
                style={{
                  padding: "10px 15px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#f7f9fd",
                  color: "#1e355e",
                  fontSize: "16px",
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
                  padding: "10px 15px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#ffffff",
                  color: "#475467",
                  fontSize: "16px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                모두 접기
              </button>
              <button
                type="button"
                onClick={() => void loadBilling()}
                disabled={loading}
                style={{
                  padding: "10px 18px",
                  borderRadius: "10px",
                  border: "1px solid #245bc3",
                  backgroundColor: "#245bc3",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "16px",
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
              {MODE_OPTIONS.map((opt) => {
                const active = mode === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => applyMode(opt.key)}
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
              <span style={{ fontSize: "17px", fontWeight: 700, color: "#344054" }}>조회 날짜</span>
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

        {notice && (
          <div
            role="status"
            style={{
              padding: "16px 20px",
              borderRadius: "14px",
              border: "1px solid #abefc6",
              backgroundColor: "#ecfdf3",
              color: "#067647",
              fontSize: "17.5px",
              fontWeight: 800,
            }}
          >
            {notice}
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
              lineHeight: 1.6,
            }}
          >
            {error}
          </div>
        )}

        {data && !data.usedServiceRole && (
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
            <strong>전체 회원 매출 집계 안내:</strong> Vercel 환경변수에 <code>SUPABASE_SERVICE_ROLE_KEY</code>를
            등록하면 전체 회원의 입금·AI 비용이 누락 없이 합산됩니다.
          </div>
        )}

        {/* 핵심 요약 카드 5개: 오늘 수익 / 월별 수익 / 오늘 API 비용 / 월별 API 비용 / 입금 확인 대기 */}
        {summary && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "14px",
            }}
          >
            {/* 1. 오늘 수익 (입금 총금액) */}
            <div
              style={{
                padding: "20px 22px",
                borderRadius: "18px",
                border: todayCardTheme.border,
                backgroundColor: todayCardTheme.backgroundColor,
              }}
            >
              <div style={{ fontSize: "17.5px", fontWeight: 800, color: todayCardTheme.titleColor }}>
                오늘 수익
              </div>
              <div
                style={{
                  marginTop: "10px",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: todayCardTheme.valueColor,
                  lineHeight: 1.2,
                }}
              >
                {formatSignedWon(todayRevenue)}
              </div>
              <div style={{ marginTop: "7px", fontSize: "14.5px", color: "#52607a", fontWeight: 600 }}>
                오늘 결제 완료 {numberFormat.format(summary.todayPaidCount)}건
              </div>
            </div>

            {/* 2. 월별 수익 (이번 달 입금 총금액) */}
            <div
              style={{
                padding: "20px 22px",
                borderRadius: "18px",
                border: monthCardTheme.border,
                backgroundColor: monthCardTheme.backgroundColor,
              }}
            >
              <div style={{ fontSize: "17.5px", fontWeight: 800, color: monthCardTheme.titleColor }}>
                월별 수익 ({data.currentMonthKst})
              </div>
              <div
                style={{
                  marginTop: "10px",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: monthCardTheme.valueColor,
                  lineHeight: 1.2,
                }}
              >
                {formatSignedWon(monthRevenue)}
              </div>
              <div style={{ marginTop: "7px", fontSize: "14.5px", color: "#52607a", fontWeight: 600 }}>
                이번 달 결제 완료 {numberFormat.format(summary.monthPaidCount)}건
              </div>
            </div>

            {/* 3. 오늘 API 비용 (파란색, - 부호 없이 표시) */}
            <div
              style={{
                padding: "20px 22px",
                borderRadius: "18px",
                border: "1.5px solid #93c5fd",
                backgroundColor: "#f8fbff",
              }}
            >
              <div style={{ fontSize: "17.5px", fontWeight: 800, color: "#1e40af" }}>
                오늘 API 비용
              </div>
              <div
                style={{
                  marginTop: "10px",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: summary.todayApiCost > 0 ? "#1d4ed8" : "#132240",
                  lineHeight: 1.2,
                }}
              >
                {summary.todayApiCost > 0 ? `약 ${formatWon(summary.todayApiCost)}` : "0원"}
              </div>
              <div style={{ marginTop: "7px", fontSize: "14.5px", color: "#52607a", fontWeight: 600 }}>
                오늘 AI 생성 {numberFormat.format(summary.todayApiGenCount)}건
              </div>
            </div>

            {/* 4. 월별 API 비용 (파란색, - 부호 없이 표시) */}
            <div
              style={{
                padding: "20px 22px",
                borderRadius: "18px",
                border: "1.5px solid #93c5fd",
                backgroundColor: "#f8fbff",
              }}
            >
              <div style={{ fontSize: "17.5px", fontWeight: 800, color: "#1e40af" }}>
                월별 API 비용 ({data.currentMonthKst})
              </div>
              <div
                style={{
                  marginTop: "10px",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: summary.monthApiCost > 0 ? "#1d4ed8" : "#132240",
                  lineHeight: 1.2,
                }}
              >
                {summary.monthApiCost > 0 ? `약 ${formatWon(summary.monthApiCost)}` : "0원"}
              </div>
              <div style={{ marginTop: "7px", fontSize: "14.5px", color: "#52607a", fontWeight: 600 }}>
                이번 달 AI 생성 {numberFormat.format(summary.monthApiGenCount)}건
              </div>
            </div>

            {/* 5. 입금 확인 대기 */}
            <button
              type="button"
              onClick={() => {
                setStatusFilter("pending");
                setPageIdx(0);
                setOpenSections((prev) => ({ ...prev, payments: true }));
                window.setTimeout(() => {
                  document.getElementById("billing-payments")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 60);
              }}
              style={{
                textAlign: "left",
                padding: "20px 22px",
                borderRadius: "18px",
                border: summary.pendingDepositCount > 0 ? "2px solid #f59e0b" : "1px solid #dce5f3",
                backgroundColor: summary.pendingDepositCount > 0 ? "#fffbeb" : "#ffffff",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "17.5px", fontWeight: 800, color: summary.pendingDepositCount > 0 ? "#c2410c" : "#52607a" }}>
                <span>입금 확인 대기</span>
                {summary.pendingDepositCount > 0 && (
                  <span style={{ padding: "3px 9px", borderRadius: "999px", backgroundColor: "#c2410c", color: "#ffffff", fontSize: "13px" }}>
                    승인 필요
                  </span>
                )}
              </div>
              <div style={{ marginTop: "10px", fontSize: "34px", fontWeight: 800, color: summary.pendingDepositCount > 0 ? "#c2410c" : "#132240", lineHeight: 1.2 }}>
                {numberFormat.format(summary.pendingDepositCount)}건
              </div>
              <div style={{ marginTop: "7px", fontSize: "14.5px", color: "#52607a", fontWeight: 600 }}>
                대기 금액 {formatWon(summary.pendingDepositAmount)}
              </div>
            </button>
          </div>
        )}

        {/* 1. 입금 확인 · 결제 내역 관리 (조회기간 + 하단 합계 금액) */}
        {data && (
          <CollapsibleSection
            id="billing-payments"
            title="1. 입금 확인 · 결제 내역 관리"
            description={`조회기간(${rangeLabel}) 결제·입금 내역 및 기간 합계`}
            badges={[
              { text: `조회기간: ${rangeLabel}`, tone: "blue" },
              { text: `총 ${payments.length}건`, tone: "muted" },
              ...(summary.pendingDepositCount > 0
                ? [{ text: `입금 대기 ${summary.pendingDepositCount}건`, tone: "warn" }]
                : []),
            ]}
            open={openSections.payments}
            onToggle={() => toggleSection("payments")}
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
                  setPageIdx(0);
                  setQueryText(searchInput.trim());
                }}
                style={{ display: "flex", gap: "8px", flexWrap: "wrap", flex: "1 1 360px" }}
              >
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="고객명 · 이메일 · 상품명 · 주문번호 검색"
                  style={{
                    flex: "1 1 240px",
                    height: "48px",
                    padding: "0 15px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "17px",
                  }}
                />
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPageIdx(0);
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
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <select
                  value={sourceFilter}
                  onChange={(e) => {
                    setSourceFilter(e.target.value);
                    setPageIdx(0);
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
                  {SOURCE_OPTIONS.map((o) => (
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
                {(queryText || statusFilter !== "all" || sourceFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setQueryText("");
                      setStatusFilter("all");
                      setSourceFilter("all");
                      setPageIdx(0);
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
            </div>

            {pagedPayments.length === 0 ? (
              <div
                style={{
                  padding: "32px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  color: "#667085",
                  fontSize: "18px",
                }}
              >
                조회기간({rangeLabel})에 해당하는 결제·입금 내역이 없습니다.
              </div>
            ) : (
              <div style={{ overflowX: "auto", width: "100%" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17.5px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "13px 8px", textAlign: "center", width: "52px" }}>순번</th>
                      <th style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>주문/결제 일시 (KST)</th>
                      <th style={{ padding: "13px 10px" }}>고객</th>
                      <th style={{ padding: "13px 10px" }}>구분 · 상품명</th>
                      <th style={{ padding: "13px 10px" }}>결제 수단</th>
                      <th style={{ padding: "13px 10px", textAlign: "right" }}>금액</th>
                      <th style={{ padding: "13px 10px", textAlign: "center" }}>상태</th>
                      <th style={{ padding: "13px 10px", textAlign: "center", minWidth: "185px" }}>입금·취소 처리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedPayments.map((p, idx) => {
                      const badge = statusBadge(p.status);
                      const busy = Boolean(actionBusyId);
                      return (
                        <tr
                          key={p.id}
                          style={{
                            borderBottom: "1px solid #f0f3f8",
                            backgroundColor: p.status === "pending" ? "#fffdf5" : "transparent",
                          }}
                        >
                          <td style={{ padding: "14px 8px", textAlign: "center", fontWeight: 700, color: "#52607a" }}>
                            {safePage * PAGE_SIZE + idx + 1}
                          </td>
                          <td style={{ padding: "14px 10px", whiteSpace: "nowrap", fontFamily: "monospace", fontSize: "15.5px", color: "#344054" }}>
                            <div>{formatDateTimeFull(p.createdAt)}</div>
                            {p.paidAt && p.paidAt !== p.createdAt && (
                              <div style={{ fontSize: "13.5px", color: "#067647", fontWeight: 700 }}>
                                완료 {formatDateTimeFull(p.paidAt)}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "14px 10px" }}>
                            <div style={{ fontWeight: 800, color: "#132240" }}>{p.customerName}</div>
                            {p.customerEmail && (
                              <div style={{ fontSize: "14.5px", color: "#667085" }}>{p.customerEmail}</div>
                            )}
                          </td>
                          <td style={{ padding: "14px 10px" }}>
                            <span
                              style={{
                                display: "inline-block",
                                marginRight: "7px",
                                padding: "3px 9px",
                                borderRadius: "6px",
                                backgroundColor: p.sourceKey === "coupon" ? "#edf3ff" : "#f4f0ff",
                                color: p.sourceKey === "coupon" ? "#1843ad" : "#6d28d9",
                                fontSize: "14px",
                                fontWeight: 800,
                              }}
                            >
                              {p.source}
                            </span>
                            <span style={{ fontWeight: 700 }}>{p.itemName}</span>
                          </td>
                          <td style={{ padding: "14px 10px", color: "#344054" }}>{p.method}</td>
                          <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, whiteSpace: "nowrap" }}>
                            <div>{formatWon(p.amount)}</div>
                            {p.couponUsed > 0 && (
                              <div style={{ fontSize: "14px", color: "#667085", fontWeight: 500 }}>
                                현금 {formatWon(p.cashAmount)} · 쿠폰 {formatWon(p.couponUsed)}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "14px 10px", textAlign: "center", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "5px 12px",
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
                          </td>
                          <td style={{ padding: "14px 10px", textAlign: "center", whiteSpace: "nowrap" }}>
                            {p.canManageStatus ? (
                              <div style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap", justifyContent: "center" }}>
                                {p.status === "pending" && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleOrderAction(p, "approve")}
                                      style={{
                                        padding: "7px 12px",
                                        borderRadius: "8px",
                                        border: 0,
                                        backgroundColor: "#067647",
                                        color: "#ffffff",
                                        fontSize: "14.5px",
                                        fontWeight: 800,
                                        cursor: busy ? "wait" : "pointer",
                                      }}
                                    >
                                      입금 완료
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleOrderAction(p, "cancel")}
                                      style={{
                                        padding: "7px 11px",
                                        borderRadius: "8px",
                                        border: "1px solid #fecaca",
                                        backgroundColor: "#ffffff",
                                        color: "#b42318",
                                        fontSize: "14.5px",
                                        fontWeight: 800,
                                        cursor: busy ? "wait" : "pointer",
                                      }}
                                    >
                                      취소
                                    </button>
                                  </>
                                )}
                                {p.status === "paid" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleOrderAction(p, "cancel")}
                                    style={{
                                      padding: "7px 12px",
                                      borderRadius: "8px",
                                      border: "1px solid #fecaca",
                                      backgroundColor: "#fef2f2",
                                      color: "#b42318",
                                      fontSize: "14.5px",
                                      fontWeight: 800,
                                      cursor: busy ? "wait" : "pointer",
                                    }}
                                  >
                                    취소·환불
                                  </button>
                                )}
                                {p.status === "cancelled" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleOrderAction(p, "pending")}
                                    style={{
                                      padding: "7px 12px",
                                      borderRadius: "8px",
                                      border: "1px solid #cdd8ec",
                                      backgroundColor: "#ffffff",
                                      color: "#344054",
                                      fontSize: "14.5px",
                                      fontWeight: 700,
                                      cursor: busy ? "wait" : "pointer",
                                    }}
                                  >
                                    대기 복구
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span style={{ fontSize: "14px", color: "#98a2b3" }}>자동 정산</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* 1번 하단 합계 금액 요약 바 (0건일 때도 항상 표시) */}
            <div
              style={{
                marginTop: "16px",
                padding: "16px 20px",
                borderRadius: "14px",
                backgroundColor: "#f4f8ff",
                border: "1.5px solid #c7dafc",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                fontSize: "17px",
                fontWeight: 800,
              }}
            >
              <div style={{ color: "#132240" }}>
                조회기간({rangeLabel}) 합계 · 총 {numberFormat.format(paymentTotals.count)}건 (결제 완료{" "}
                {numberFormat.format(paymentTotals.paidCount)}건)
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "18px", alignItems: "center" }}>
                <span>
                  입금액 합계:{" "}
                  <strong style={{ color: paymentTotals.paidCashAmount > 0 ? "#dc2626" : "#132240" }}>
                    {formatWon(paymentTotals.paidCashAmount)}
                  </strong>
                </span>
                <span style={{ color: "#52607a", fontWeight: 700 }}>
                  쿠폰 사용: {formatWon(paymentTotals.couponUsed)}
                </span>
                <span>
                  기간 API 비용:{" "}
                  <strong style={{ color: summary.rangeApiCost > 0 ? "#1d4ed8" : "#132240" }}>
                    {summary.rangeApiCost > 0 ? `약 ${formatWon(summary.rangeApiCost)}` : "0원"}
                  </strong>
                </span>
                <span>
                  기간 순수익:{" "}
                  <strong style={{ color: profitColor(rangeNet), fontSize: "19px" }}>
                    {formatSignedWon(rangeNet)}
                  </strong>
                </span>
              </div>
            </div>

            {payments.length > PAGE_SIZE && (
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
                <span style={{ fontSize: "16px", color: "#52607a", fontWeight: 600 }}>
                  총 {payments.length}건 중 {safePage * PAGE_SIZE + 1}–
                  {Math.min((safePage + 1) * PAGE_SIZE, payments.length)} 표시
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <button
                    type="button"
                    disabled={safePage === 0}
                    onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontSize: "16px",
                      fontWeight: 700,
                      cursor: safePage === 0 ? "not-allowed" : "pointer",
                      opacity: safePage === 0 ? 0.5 : 1,
                    }}
                  >
                    이전
                  </button>
                  <span style={{ fontSize: "17px", fontWeight: 800 }}>
                    {safePage + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage + 1 >= totalPages}
                    onClick={() => setPageIdx((p) => p + 1)}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontSize: "16px",
                      fontWeight: 700,
                      cursor: safePage + 1 >= totalPages ? "not-allowed" : "pointer",
                      opacity: safePage + 1 >= totalPages ? 0.5 : 1,
                    }}
                  >
                    다음
                  </button>
                </div>
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* 2. 월별 · 년별 수익 · API 비용 손익표 (조회기간 연동 + 월별/년별 합계) */}
        {data && (
          <CollapsibleSection
            id="billing-monthly"
            title="2. 월별 · 년별 수익 · API 비용 손익표"
            description="상단 조회기간 기준으로 월별 합계와 년별 합계를 함께 집계합니다. 월 이름을 클릭하면 해당 월 내역으로 필터링됩니다."
            badges={[
              { text: `조회기간: ${rangeLabel}`, tone: "blue" },
              {
                text: `기간 순수익 ${formatSignedWon(monthlyTotals.netProfit)}`,
                tone: monthlyTotals.netProfit > 0 ? "danger" : monthlyTotals.netProfit < 0 ? "blue" : "muted",
              },
            ]}
            open={openSections.monthly}
            onToggle={() => toggleSection("monthly")}
          >
            {/* A) 월별 손익표 + 월별 합계 */}
            <h3 style={{ margin: "0 0 12px", fontSize: "19.5px", fontWeight: 800, color: "#132240" }}>
              월별 집계 ({rangeLabel})
            </h3>
            <div style={{ overflowX: "auto", width: "100%", marginBottom: "28px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "13px 10px" }}>월 (클릭 필터)</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>완료 건수</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>월별 입금액(수익)</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>입금 대기</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>AI 생성</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>월별 API 비용</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>월별 순수익 (입금−비용)</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>수익률</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyFinance.map((m) => {
                    const isCurrent = m.month === data.currentMonthKst;
                    return (
                      <tr
                        key={m.month}
                        style={{
                          borderBottom: "1px solid #f0f3f8",
                          backgroundColor: isCurrent ? "#f8fafd" : "transparent",
                        }}
                      >
                        <td style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>
                          <button
                            type="button"
                            onClick={() => handleSelectMonthRow(m.month)}
                            style={{
                              border: 0,
                              background: "transparent",
                              padding: 0,
                              color: "#1843ad",
                              fontWeight: 800,
                              fontSize: "18px",
                              textDecoration: "underline",
                              cursor: "pointer",
                            }}
                          >
                            {m.month}
                          </button>
                          {isCurrent && (
                            <span
                              style={{
                                marginLeft: "8px",
                                padding: "2px 8px",
                                borderRadius: "999px",
                                backgroundColor: "#2158dc",
                                color: "#ffffff",
                                fontSize: "12.5px",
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
                        <td style={{ padding: "14px 10px", textAlign: "right", color: m.pendingCount > 0 ? "#c2410c" : "#98a2b3", fontWeight: m.pendingCount > 0 ? 700 : 500 }}>
                          {m.pendingCount > 0 ? `${m.pendingCount}건 (${formatWon(m.pendingAmount)})` : "-"}
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "right", color: "#475467" }}>
                          {numberFormat.format(m.apiGenCount)}건
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: m.apiCost > 0 ? "#1d4ed8" : "#132240" }}>
                          {m.apiCost > 0 ? `약 ${formatWon(m.apiCost)}` : "0원"}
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
                <tfoot>
                  <tr
                    style={{
                      borderTop: "2.5px solid #bdd1f4",
                      backgroundColor: "#f4f8ff",
                      fontWeight: 800,
                    }}
                  >
                    <td style={{ padding: "14px 10px", color: "#1843ad" }}>월별 합계</td>
                    <td style={{ padding: "14px 10px", textAlign: "right" }}>
                      {numberFormat.format(monthlyTotals.paidCount)}건
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: monthlyTotals.revenue > 0 ? "#dc2626" : "#132240" }}>
                      {formatWon(monthlyTotals.revenue)}
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: monthlyTotals.pendingCount > 0 ? "#c2410c" : "#667085" }}>
                      {monthlyTotals.pendingCount > 0
                        ? `${monthlyTotals.pendingCount}건 (${formatWon(monthlyTotals.pendingAmount)})`
                        : "-"}
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right" }}>
                      {numberFormat.format(monthlyTotals.apiGenCount)}건
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: monthlyTotals.apiCost > 0 ? "#1d4ed8" : "#132240" }}>
                      {monthlyTotals.apiCost > 0 ? `약 ${formatWon(monthlyTotals.apiCost)}` : "0원"}
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: profitColor(monthlyTotals.netProfit), fontSize: "19px" }}>
                      {formatSignedWon(monthlyTotals.netProfit)}
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: "#475467" }}>
                      {monthlyTotals.marginPercent !== null && monthlyTotals.marginPercent !== undefined
                        ? `${monthlyTotals.marginPercent}%`
                        : "-"}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* B) 년별 손익표 + 년별 합계 */}
            <h3 style={{ margin: "0 0 12px", fontSize: "19.5px", fontWeight: 800, color: "#132240" }}>
              년별 집계 ({rangeLabel})
            </h3>
            <div style={{ overflowX: "auto", width: "100%" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "13px 10px" }}>연도 (YYYY)</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>완료 건수</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>년별 입금액(수익)</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>입금 대기</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>AI 생성</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>년별 API 비용</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>년별 순수익 (입금−비용)</th>
                    <th style={{ padding: "13px 10px", textAlign: "right" }}>수익률</th>
                  </tr>
                </thead>
                <tbody>
                  {yearlyFinance.map((y) => (
                    <tr key={y.year} style={{ borderBottom: "1px solid #f0f3f8" }}>
                      <td style={{ padding: "14px 10px", fontWeight: 800 }}>{y.year}년</td>
                      <td style={{ padding: "14px 10px", textAlign: "right", color: "#475467" }}>
                        {numberFormat.format(y.paidCount)}건
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: y.revenue > 0 ? "#dc2626" : "#132240" }}>
                        {formatWon(y.revenue)}
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", color: y.pendingCount > 0 ? "#c2410c" : "#98a2b3", fontWeight: y.pendingCount > 0 ? 700 : 500 }}>
                        {y.pendingCount > 0 ? `${y.pendingCount}건 (${formatWon(y.pendingAmount)})` : "-"}
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", color: "#475467" }}>
                        {numberFormat.format(y.apiGenCount)}건
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: y.apiCost > 0 ? "#1d4ed8" : "#132240" }}>
                        {y.apiCost > 0 ? `약 ${formatWon(y.apiCost)}` : "0원"}
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: profitColor(y.netProfit) }}>
                        {formatSignedWon(y.netProfit)}
                      </td>
                      <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 700, color: "#475467" }}>
                        {y.marginPercent !== null && y.marginPercent !== undefined ? `${y.marginPercent}%` : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr
                    style={{
                      borderTop: "2.5px solid #bdd1f4",
                      backgroundColor: "#f4f8ff",
                      fontWeight: 800,
                    }}
                  >
                    <td style={{ padding: "14px 10px", color: "#1843ad" }}>년별 합계</td>
                    <td style={{ padding: "14px 10px", textAlign: "right" }}>
                      {numberFormat.format(yearlyTotals.paidCount)}건
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: yearlyTotals.revenue > 0 ? "#dc2626" : "#132240" }}>
                      {formatWon(yearlyTotals.revenue)}
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: yearlyTotals.pendingCount > 0 ? "#c2410c" : "#667085" }}>
                      {yearlyTotals.pendingCount > 0
                        ? `${yearlyTotals.pendingCount}건 (${formatWon(yearlyTotals.pendingAmount)})`
                        : "-"}
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right" }}>
                      {numberFormat.format(yearlyTotals.apiGenCount)}건
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: yearlyTotals.apiCost > 0 ? "#1d4ed8" : "#132240" }}>
                      {yearlyTotals.apiCost > 0 ? `약 ${formatWon(yearlyTotals.apiCost)}` : "0원"}
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: profitColor(yearlyTotals.netProfit), fontSize: "19px" }}>
                      {formatSignedWon(yearlyTotals.netProfit)}
                    </td>
                    <td style={{ padding: "14px 10px", textAlign: "right", color: "#475467" }}>
                      {yearlyTotals.marginPercent !== null && yearlyTotals.marginPercent !== undefined
                        ? `${yearlyTotals.marginPercent}%`
                        : "-"}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </CollapsibleSection>
        )}

        {/* 3. 서비스별 AI API 비용 상세 내역 (조회기간 연동 + 합계) */}
        {data && (
          <CollapsibleSection
            id="billing-api-breakdown"
            title="3. 서비스별 AI API 비용 상세 내역"
            description={`조회기간(${rangeLabel}) 내 어느 운세 메뉴에서 AI API 원가가 가장 많이 발생했는지 확인합니다.`}
            badges={[
              { text: `조회기간: ${rangeLabel}`, tone: "blue" },
              {
                text: `기간 총 ${summary.rangeApiCost > 0 ? `약 ${formatWon(summary.rangeApiCost)}` : "0원"} (${numberFormat.format(summary.rangeApiGenCount)}건)`,
                tone: "muted",
              },
            ]}
            open={openSections.apiBreakdown}
            onToggle={() => toggleSection("apiBreakdown")}
          >
            {apiBreakdown.length === 0 ? (
              <p style={{ margin: 0, fontSize: "18px", color: "#667085" }}>
                조회기간({rangeLabel})에 생성된 AI API 비용 기록이 없습니다.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                {apiBreakdown.map((item) => (
                  <div key={item.service}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "8px",
                        fontSize: "19px",
                        marginBottom: "6px",
                      }}
                    >
                      <strong style={{ color: "#132240" }}>{item.service}</strong>
                      <span style={{ color: "#344054", fontWeight: 600 }}>
                        신규 <strong>{numberFormat.format(item.count)}건</strong> ·{" "}
                        <strong style={{ color: "#1d4ed8" }}>약 {formatWon(item.costKrw)}</strong> ({item.sharePercent}%)
                      </span>
                    </div>
                    <div
                      style={{
                        width: "100%",
                        height: "14px",
                        borderRadius: "999px",
                        backgroundColor: "#e8f0ff",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(4, item.sharePercent)}%`,
                          height: "100%",
                          borderRadius: "999px",
                          backgroundColor: "#1d4ed8",
                        }}
                      />
                    </div>
                  </div>
                ))}
                <div
                  style={{
                    marginTop: "6px",
                    paddingTop: "12px",
                    borderTop: "2px solid #e2e8f4",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "18.5px",
                    fontWeight: 800,
                  }}
                >
                  <span style={{ color: "#132240" }}>조회기간({rangeLabel}) API 비용 합계</span>
                  <span style={{ color: "#1d4ed8" }}>
                    신규 {numberFormat.format(summary.rangeApiGenCount)}건 · 약 {formatWon(summary.rangeApiCost)}
                  </span>
                </div>
              </div>
            )}
          </CollapsibleSection>
        )}
      </div>
    </OperationsShell>
  );
}
