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

function getMonthStartKstString() {
  return getTodayKstString().slice(0, 7) + "-01";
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

  const [mode, setMode] = useState("this_month");
  const [selectedMonth, setSelectedMonth] = useState("");
  const [draftStartDate, setDraftStartDate] = useState(() => getMonthStartKstString());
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
    monthly: false,
    apiBreakdown: false,
  });

  // URL 쿼리(?status=pending 등)가 있으면 초기 필터 및 리스트 자동 펼침 반영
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
    setMode(nextMode);
    setSelectedMonth("");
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
    setMode("month");
    setSelectedMonth(ym);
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
  const monthlyFinance = data?.monthlyFinance || [];
  const apiBreakdown = data?.apiBreakdownByService || [];

  const totalPages = Math.max(1, Math.ceil(payments.length / PAGE_SIZE));
  const safePage = Math.min(pageIdx, totalPages - 1);
  const pagedPayments = payments.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const paymentsCsvHref = `/api/admin/billing?${buildQueryParams({ download: "payments_csv" }).toString()}`;
  const monthlyCsvHref = `/api/admin/billing?${buildQueryParams({ download: "monthly_csv" }).toString()}`;

  const todayNet = summary?.todayNetProfit ?? 0;
  const monthNet = summary?.monthNetProfit ?? 0;
  const rangeNet = summary?.rangeNetProfit ?? 0;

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
        {/* 상단 기간 선택 + 엑셀 정산 바 */}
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
              조회 기준:{" "}
              <strong style={{ color: "#132240" }}>{data?.range?.label || "이번 달"}</strong> · 무통장 입금 확인
              승인, 취소·환불, 월별 순수익(입금 − AI API 비용) 정산을 한곳에서 관리합니다.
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
            등록하면 전체 회원의 입금·AI 비용이 누락 없이 합산됩니다. (무통장 입금 승인·취소 버튼은{" "}
            <code>supabase_admin_billing.sql</code> 1회 실행으로 바로 작동합니다.)
          </div>
        )}

        {/* 핵심 손익 요약 카드 4개 */}
        {summary && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: "16px",
            }}
          >
            {/* 1. 오늘 수익 */}
            <div
              style={{
                padding: "22px 24px",
                borderRadius: "18px",
                border: todayNet >= 0 ? "1.5px solid #abefc6" : "1.5px solid #fecaca",
                backgroundColor: todayNet >= 0 ? "#f4fbf7" : "#fef2f2",
              }}
            >
              <div style={{ fontSize: "18px", fontWeight: 800, color: todayNet >= 0 ? "#067647" : "#b42318" }}>
                오늘 수익 (입금 − API 비용)
              </div>
              <div style={{ marginTop: "8px", fontSize: "36px", fontWeight: 800, color: todayNet >= 0 ? "#067647" : "#b42318", lineHeight: 1.2 }}>
                {formatSignedWon(todayNet)}
              </div>
              <div style={{ marginTop: "8px", fontSize: "15.5px", color: "#475467", fontWeight: 600 }}>
                입금 {formatWon(summary.todayRevenue)} ({summary.todayPaidCount}건) − API 약 {formatWon(summary.todayApiCost)}
              </div>
            </div>

            {/* 2. 이번 달 수익 */}
            <div
              style={{
                padding: "22px 24px",
                borderRadius: "18px",
                border: monthNet >= 0 ? "2px solid #067647" : "2px solid #b42318",
                backgroundColor: monthNet >= 0 ? "#ecfdf3" : "#fef2f2",
              }}
            >
              <div style={{ fontSize: "18px", fontWeight: 800, color: monthNet >= 0 ? "#067647" : "#b42318" }}>
                월별 수익 ({data.currentMonthKst} 누적)
              </div>
              <div style={{ marginTop: "8px", fontSize: "36px", fontWeight: 800, color: monthNet >= 0 ? "#067647" : "#b42318", lineHeight: 1.2 }}>
                {formatSignedWon(monthNet)}
              </div>
              <div style={{ marginTop: "8px", fontSize: "15.5px", color: "#344054", fontWeight: 600 }}>
                입금 {formatWon(summary.monthRevenue)} − API 약 {formatWon(summary.monthApiCost)}
                {summary.monthMarginPercent !== null && summary.monthMarginPercent !== undefined
                  ? ` · 수익률 ${summary.monthMarginPercent}%`
                  : ""}
              </div>
            </div>

            {/* 3. 입금 확인 대기 (클릭 시 대기 건만 즉시 필터) */}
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
                padding: "22px 24px",
                borderRadius: "18px",
                border: summary.pendingDepositCount > 0 ? "2px solid #f59e0b" : "1px solid #dce5f3",
                backgroundColor: summary.pendingDepositCount > 0 ? "#fffbeb" : "#ffffff",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "18px", fontWeight: 800, color: summary.pendingDepositCount > 0 ? "#c2410c" : "#52607a" }}>
                <span>입금 확인 대기</span>
                {summary.pendingDepositCount > 0 && (
                  <span style={{ padding: "3px 10px", borderRadius: "999px", backgroundColor: "#c2410c", color: "#ffffff", fontSize: "13.5px" }}>
                    승인 필요
                  </span>
                )}
              </div>
              <div style={{ marginTop: "8px", fontSize: "36px", fontWeight: 800, color: summary.pendingDepositCount > 0 ? "#c2410c" : "#132240", lineHeight: 1.2 }}>
                {numberFormat.format(summary.pendingDepositCount)}건
              </div>
              <div style={{ marginTop: "8px", fontSize: "15.5px", color: "#475467", fontWeight: 600 }}>
                대기 금액 총 {formatWon(summary.pendingDepositAmount)} · 클릭해 바로 승인
              </div>
            </button>

            {/* 4. 월별 누적 API 총비용 & 선택 기간 손익 */}
            <div
              style={{
                padding: "22px 24px",
                borderRadius: "18px",
                border: "1px solid #fed7aa",
                backgroundColor: "#fffaf5",
              }}
            >
              <div style={{ fontSize: "18px", fontWeight: 800, color: "#9a3412" }}>
                월별 누적 API 총비용 ({data.currentMonthKst})
              </div>
              <div style={{ marginTop: "8px", fontSize: "36px", fontWeight: 800, color: "#c2410c", lineHeight: 1.2 }}>
                약 {formatWon(summary.monthApiCost)}
              </div>
              <div style={{ marginTop: "8px", fontSize: "15.5px", color: "#52607a", fontWeight: 600 }}>
                이번 달 {numberFormat.format(summary.monthApiGenCount)}건 · 오늘 약 {formatWon(summary.todayApiCost)}
              </div>
            </div>
          </div>
        )}

        {/* 1. 입금 확인 · 결제 내역 관리 */}
        {data && (
          <CollapsibleSection
            id="billing-payments"
            title="1. 입금 확인 · 결제 내역 관리"
            description={`선택 기간(${data.range.label}) 입금 ${formatWon(summary.rangeRevenue)} · API 비용 약 ${formatWon(summary.rangeApiCost)} · 기간 순수익 ${formatSignedWon(rangeNet)}`}
            badges={[
              { text: `총 ${payments.length}건`, tone: "blue" },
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
                  padding: "36px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  color: "#667085",
                  fontSize: "18px",
                }}
              >
                선택한 기간과 조건에 해당하는 결제·입금 내역이 없습니다.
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

        {/* 2. 월별 수익 · API 비용 손익표 (최근 12개월) */}
        {data && (
          <CollapsibleSection
            id="billing-monthly"
            title="2. 월별 수익 · API 비용 손익표 (최근 12개월)"
            description="월 이름을 클릭하면 위 1번 결제 내역이 해당 월로 자동 필터링됩니다."
            badges={[
              {
                text: `이번 달 순수익 ${formatSignedWon(monthNet)}`,
                tone: monthNet >= 0 ? "green" : "danger",
              },
            ]}
            open={openSections.monthly}
            onToggle={() => toggleSection("monthly")}
          >
            <div style={{ overflowX: "auto", width: "100%" }}>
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
                          backgroundColor: isCurrent ? "#f4f8ff" : "transparent",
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
                        <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: "#132240" }}>
                          {formatWon(m.revenue)}
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "right", color: m.pendingCount > 0 ? "#c2410c" : "#98a2b3", fontWeight: m.pendingCount > 0 ? 700 : 500 }}>
                          {m.pendingCount > 0 ? `${m.pendingCount}건 (${formatWon(m.pendingAmount)})` : "-"}
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "right", color: "#475467" }}>
                          {numberFormat.format(m.apiGenCount)}건
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: "#c2410c" }}>
                          약 {formatWon(m.apiCost)}
                        </td>
                        <td
                          style={{
                            padding: "14px 10px",
                            textAlign: "right",
                            fontWeight: 800,
                            color: m.netProfit >= 0 ? "#067647" : "#b42318",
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
        )}

        {/* 3. 서비스별 AI API 비용 상세 내역 */}
        {data && (
          <CollapsibleSection
            id="billing-api-breakdown"
            title="3. 서비스별 AI API 비용 상세 내역"
            description={`선택 기간(${data.range.label}) 내 어느 운세 메뉴에서 AI API 원가가 가장 많이 발생했는지 확인합니다.`}
            badges={[
              { text: `기간 총 약 ${formatWon(summary.rangeApiCost)}`, tone: "warn" },
              { text: `신규 ${numberFormat.format(summary.rangeApiGenCount)}건`, tone: "muted" },
            ]}
            open={openSections.apiBreakdown}
            onToggle={() => toggleSection("apiBreakdown")}
          >
            {apiBreakdown.length === 0 ? (
              <p style={{ margin: 0, fontSize: "18px", color: "#667085" }}>
                선택한 기간에 생성된 AI API 비용 기록이 없습니다.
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
                        <strong style={{ color: "#c2410c" }}>약 {formatWon(item.costKrw)}</strong> ({item.sharePercent}%)
                      </span>
                    </div>
                    <div
                      style={{
                        width: "100%",
                        height: "14px",
                        borderRadius: "999px",
                        backgroundColor: "#f3ece7",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(4, item.sharePercent)}%`,
                          height: "100%",
                          borderRadius: "999px",
                          backgroundColor: "#c2410c",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CollapsibleSection>
        )}
      </div>
    </OperationsShell>
  );
}
