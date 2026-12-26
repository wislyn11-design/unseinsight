/**
 * 운세인사이트 결제·입금·AI API 추정 원가·월별 손익(순수익) 공용 계산 유틸
 * - 운영 현황, 로그 정보, 결제·매출 관리 화면이 모두 동일한 기준과 공식을 사용합니다.
 */

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function toKstDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return new Date(d.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function toKstMonth(iso) {
  const day = toKstDate(iso);
  return day ? day.slice(0, 7) : "";
}

export function getTodayKst() {
  return toKstDate(new Date().toISOString());
}

export function getCurrentMonthKst() {
  return getTodayKst().slice(0, 7);
}

export function formatKstDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return new Date(d.getTime() + KST_OFFSET_MS).toISOString().replace("T", " ").slice(0, 19);
}

export function classifyAiService(periodKey, interpretationType) {
  const pk = String(periodKey || "").trim();
  const type = String(interpretationType || "").trim();
  if (pk.startsWith("wealth")) return "재물운";
  if (pk.startsWith("career")) return "직업운";
  if (pk.startsWith("yearly:tojeong")) return "토정비결";
  if (pk.includes("children")) return "자녀운";
  if (pk.startsWith("today") || pk.startsWith("daily") || type === "daily") return "오늘의 운세";
  if (pk.includes("compat")) return "궁합";
  return "사주총평";
}

export function estimateReadingCostKrw(periodKey, modelName) {
  const model = String(modelName || "").toLowerCase();
  if (model.includes("pro")) return 50;
  const pk = String(periodKey || "").toLowerCase();
  if (pk.includes("summary")) return 8;
  if (pk.startsWith("today") || pk.startsWith("daily")) return 7;
  if (pk.startsWith("wealth") || pk.startsWith("yearly:tojeong") || pk.includes("children")) return 19;
  return 15;
}

export const COMPATIBILITY_COST_KRW = 13;

export function resolveOrderAmounts(order) {
  const totalAmount = Math.max(0, Number(order?.total_amount ?? order?.cash_amount ?? 0) || 0);
  const couponUsed = Math.max(0, Number(order?.coupon_used ?? 0) || 0);
  const method = String(order?.payment_method || "").trim().toLowerCase();
  const provider = String(order?.pg_provider || "").trim().toLowerCase();
  const isCouponOnly =
    method === "coupon" ||
    provider === "coupon_only" ||
    (totalAmount > 0 && couponUsed >= totalAmount);

  if (isCouponOnly) {
    return { amount: totalAmount, cashAmount: 0, couponUsed: couponUsed > 0 ? couponUsed : totalAmount };
  }

  const rawCash =
    order?.cash_amount !== null && order?.cash_amount !== undefined && order?.cash_amount !== ""
      ? Number(order.cash_amount)
      : NaN;

  if (Number.isFinite(rawCash) && rawCash >= 0) {
    return { amount: totalAmount || rawCash, cashAmount: rawCash, couponUsed };
  }

  const derivedCash = Math.max(0, totalAmount - couponUsed);
  return { amount: totalAmount, cashAmount: derivedCash, couponUsed };
}

export function normalizeOrderStatus(rawStatus) {
  const s = String(rawStatus || "").trim().toLowerCase();
  if (["paid", "completed", "confirmed", "done", "success", "active", "issued", "delivered"].includes(s)) {
    return "paid";
  }
  if (["pending", "waiting", "unpaid", "ready", "requested", "deposit_waiting"].includes(s)) {
    return "pending";
  }
  if (["cancelled", "canceled", "refunded", "failed", "expired"].includes(s)) {
    return "cancelled";
  }
  return s || "pending";
}

export function formatPaymentMethod(method, provider) {
  const m = String(method || "").trim().toLowerCase();
  const p = String(provider || "").trim();
  const map = {
    bank: "무통장 입금",
    bank_transfer: "무통장 입금",
    transfer: "계좌이체",
    virtual_account: "가상계좌",
    vbank: "가상계좌",
    card: "신용/체크카드",
    kakaopay: "카카오페이",
    naverpay: "네이버페이",
    tosspay: "토스페이",
    coupon: "쿠폰 결제",
    mixed: "쿠폰+현금",
  };
  const label = map[m] || (method ? String(method) : "");
  if (label && p && !label.toLowerCase().includes(p.toLowerCase())) {
    return `${label} (${p})`;
  }
  return label || p || "일반 결제";
}

export function buildRecentMonthKeys(count = 12) {
  const nowKst = new Date(Date.now() + KST_OFFSET_MS);
  const year = nowKst.getUTCFullYear();
  const month = nowKst.getUTCMonth(); // 0..11
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(Date.UTC(year, month - i, 1));
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    list.push(`${yyyy}-${mm}`);
  }
  return list;
}

export function computeFinanceLedger({
  talismanOrders = [],
  couponTxs = [],
  aiReadings = [],
  compatReadings = [],
  monthsCount = 12,
} = {}) {
  const todayKst = getTodayKst();
  const currentMonthKst = getCurrentMonthKst();
  const monthKeys = buildRecentMonthKeys(monthsCount);
  const monthMap = new Map();

  const ensureMonth = (ym) => {
    if (!ym) return null;
    if (!monthMap.has(ym)) {
      monthMap.set(ym, {
        month: ym,
        revenue: 0,
        paidCount: 0,
        pendingCount: 0,
        pendingAmount: 0,
        cancelledCount: 0,
        apiCost: 0,
        apiGenCount: 0,
      });
    }
    return monthMap.get(ym);
  };

  for (const ym of monthKeys) ensureMonth(ym);

  const dailyRevenueMap = new Map();
  const dailyApiCostMap = new Map();
  const dailyApiGenMap = new Map();

  let todayRevenue = 0;
  let todayPaidCount = 0;
  let pendingDepositCount = 0;
  let pendingDepositAmount = 0;

  for (const o of Array.isArray(talismanOrders) ? talismanOrders : []) {
    const normStatus = normalizeOrderStatus(o.status);
    const { cashAmount: revAmount } = resolveOrderAmounts(o);
    const eventAt = normStatus === "paid" ? o.paid_at || o.created_at || "" : o.created_at || "";
    const eventDay = toKstDate(eventAt);
    const eventMonth = eventDay ? eventDay.slice(0, 7) : "";
    const mStat = ensureMonth(eventMonth);

    if (normStatus === "pending") {
      pendingDepositCount += 1;
      pendingDepositAmount += revAmount;
      if (mStat) {
        mStat.pendingCount += 1;
        mStat.pendingAmount += revAmount;
      }
    } else if (normStatus === "paid") {
      if (eventDay) {
        dailyRevenueMap.set(eventDay, (dailyRevenueMap.get(eventDay) || 0) + revAmount);
      }
      if (eventDay === todayKst) {
        todayRevenue += revAmount;
        todayPaidCount += 1;
      }
      if (mStat) {
        mStat.revenue += revAmount;
        mStat.paidCount += 1;
      }
    } else if (mStat) {
      mStat.cancelledCount += 1;
    }
  }

  for (const tx of Array.isArray(couponTxs) ? couponTxs : []) {
    const paidDelta = Number(tx.paid_delta ?? 0) || 0;
    const txType = String(tx.tx_type || "").toLowerCase();
    const isCharge =
      paidDelta > 0 && !txType.includes("refund") && !txType.includes("cancel");
    if (!isCharge) continue;

    const eventDay = toKstDate(tx.created_at);
    const eventMonth = eventDay ? eventDay.slice(0, 7) : "";
    const mStat = ensureMonth(eventMonth);

    if (eventDay) {
      dailyRevenueMap.set(eventDay, (dailyRevenueMap.get(eventDay) || 0) + paidDelta);
    }
    if (eventDay === todayKst) {
      todayRevenue += paidDelta;
      todayPaidCount += 1;
    }
    if (mStat) {
      mStat.revenue += paidDelta;
      mStat.paidCount += 1;
    }
  }

  let todayApiCost = 0;
  let todayApiGenCount = 0;

  const recordAiCost = (createdAt, costKrw) => {
    const day = toKstDate(createdAt);
    if (!day) return;
    const ym = day.slice(0, 7);
    dailyApiCostMap.set(day, (dailyApiCostMap.get(day) || 0) + costKrw);
    dailyApiGenMap.set(day, (dailyApiGenMap.get(day) || 0) + 1);
    if (day === todayKst) {
      todayApiCost += costKrw;
      todayApiGenCount += 1;
    }
    const mStat = ensureMonth(ym);
    if (mStat) {
      mStat.apiCost += costKrw;
      mStat.apiGenCount += 1;
    }
  };

  for (const r of Array.isArray(aiReadings) ? aiReadings : []) {
    recordAiCost(r.created_at, estimateReadingCostKrw(r.period_key, r.model_name));
  }
  for (const c of Array.isArray(compatReadings) ? compatReadings : []) {
    recordAiCost(c.created_at, COMPATIBILITY_COST_KRW);
  }

  const monthlyFinance = Array.from(monthMap.values())
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
    .slice(0, monthsCount)
    .map((m) => {
      const netProfit = m.revenue - m.apiCost;
      const marginPercent =
        m.revenue > 0 ? Math.round((netProfit / m.revenue) * 1000) / 10 : null;
      return {
        ...m,
        netProfit,
        marginPercent,
      };
    });

  const currentMonthStat = monthlyFinance.find((m) => m.month === currentMonthKst) || {
    month: currentMonthKst,
    revenue: 0,
    paidCount: 0,
    pendingCount: 0,
    pendingAmount: 0,
    cancelledCount: 0,
    apiCost: 0,
    apiGenCount: 0,
    netProfit: 0,
    marginPercent: null,
  };

  const todayNetProfit = todayRevenue - todayApiCost;

  return {
    todayKst,
    currentMonthKst,
    todayRevenue,
    todayPaidCount,
    todayApiCost,
    todayApiGenCount,
    todayNetProfit,
    monthRevenue: currentMonthStat.revenue,
    monthPaidCount: currentMonthStat.paidCount,
    monthApiCost: currentMonthStat.apiCost,
    monthApiGenCount: currentMonthStat.apiGenCount,
    monthNetProfit: currentMonthStat.netProfit,
    monthMarginPercent: currentMonthStat.marginPercent,
    pendingDepositCount,
    pendingDepositAmount,
    dailyRevenueMap,
    dailyApiCostMap,
    dailyApiGenMap,
    monthlyFinance,
  };
}

function escapeCsvCell(raw) {
  if (raw === null || raw === undefined) return "";
  let str = typeof raw === "object" ? JSON.stringify(raw) : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function paymentsToCsv(payments) {
  const headers = [
    "주문번호",
    "일시(KST)",
    "구분",
    "고객명",
    "고객이메일",
    "상품명",
    "결제수단",
    "총금액(원)",
    "현금결제(원)",
    "쿠폰사용(원)",
    "상태",
    "결제완료일시(KST)",
  ];
  const statusLabel = { paid: "결제 완료", pending: "입금 대기", cancelled: "취소·환불" };
  const lines = [headers.join(",")];
  for (const p of payments || []) {
    const values = [
      p.rawId || p.id || "",
      formatKstDateTime(p.createdAt),
      p.source || "",
      p.customerName || "",
      p.customerEmail || "",
      p.itemName || "",
      p.method || "",
      Number(p.amount) || 0,
      Number(p.cashAmount) || 0,
      Number(p.couponUsed) || 0,
      statusLabel[p.status] || p.status || "",
      formatKstDateTime(p.paidAt),
    ];
    lines.push(values.map(escapeCsvCell).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}

export function monthlyFinanceToCsv(rows) {
  const headers = [
    "월(YYYY-MM)",
    "입금완료건수",
    "입금액(수익_원)",
    "입금대기건수",
    "입금대기금액(원)",
    "AI생성건수",
    "API추정비용(원)",
    "월별순수익(입금-API_원)",
    "수익률(%)",
  ];
  const lines = [headers.join(",")];
  for (const m of rows || []) {
    const values = [
      m.month,
      m.paidCount,
      m.revenue,
      m.pendingCount,
      m.pendingAmount,
      m.apiGenCount,
      m.apiCost,
      m.netProfit,
      m.marginPercent !== null && m.marginPercent !== undefined ? m.marginPercent : "",
    ];
    lines.push(values.map(escapeCsvCell).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}
