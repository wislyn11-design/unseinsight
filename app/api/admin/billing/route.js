import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import {
  createServiceRoleClient,
  extractErrorMessage,
  verifyAdminSession,
} from "@/app/lib/logging/supabase-admin";
import { recordServiceLog } from "@/app/lib/logging/service-logger";
import {
  COMPATIBILITY_COST_KRW,
  classifyAiService,
  computeFinanceLedger,
  estimateReadingCostKrw,
  formatPaymentMethod,
  getCurrentMonthKst,
  getTodayKst,
  monthlyFinanceToCsv,
  normalizeOrderStatus,
  paymentsToCsv,
  resolveOrderAmounts,
  toKstDate,
} from "@/app/lib/logging/finance-metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

async function safeQuery(fn, fallback = []) {
  try {
    const res = await fn();
    if (res?.error) return fallback;
    return res?.data ?? fallback;
  } catch {
    return fallback;
  }
}

function resolveRange(searchParams) {
  const todayKst = getTodayKst();
  const currentMonth = getCurrentMonthKst();
  const mode = (searchParams.get("mode") || "today").trim();
  const rawStart = (searchParams.get("startDate") || "").trim();
  const rawEnd = (searchParams.get("endDate") || "").trim();
  const rawMonth = (searchParams.get("month") || "").trim();

  if (DATE_RE.test(rawStart) && DATE_RE.test(rawEnd)) {
    const start = rawStart <= rawEnd ? rawStart : rawEnd;
    const end = rawStart <= rawEnd ? rawEnd : rawStart;
    return {
      mode: "custom",
      startDate: start,
      endDate: end,
      label: start === end ? start : `${start} ~ ${end}`,
    };
  }

  if (MONTH_RE.test(rawMonth)) {
    const [y, m] = rawMonth.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      mode: "month",
      startDate: `${rawMonth}-01`,
      endDate: `${rawMonth}-${String(lastDay).padStart(2, "0")}`,
      label: `${rawMonth} (월간)`,
    };
  }

  if (mode === "today") {
    return { mode: "today", startDate: todayKst, endDate: todayKst, label: `오늘 (${todayKst})` };
  }

  if (mode === "last_month") {
    const [y, m] = currentMonth.split("-").map(Number);
    const prev = new Date(Date.UTC(y, m - 2, 1));
    const py = prev.getUTCFullYear();
    const pm = String(prev.getUTCMonth() + 1).padStart(2, "0");
    const lastDay = new Date(Date.UTC(py, Number(pm), 0)).getUTCDate();
    const ym = `${py}-${pm}`;
    return {
      mode: "last_month",
      startDate: `${ym}-01`,
      endDate: `${ym}-${String(lastDay).padStart(2, "0")}`,
      label: `지난 달 (${ym})`,
    };
  }

  if (mode === "all") {
    return { mode: "all", startDate: "", endDate: "", label: "최근 12개월 전체" };
  }

  return {
    mode: "this_month",
    startDate: `${currentMonth}-01`,
    endDate: todayKst,
    label: `이번 달 (${currentMonth})`,
  };
}

export async function GET(request) {
  try {
    const sessionSupabase = await createClient();
    const auth = await verifyAdminSession(sessionSupabase);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const adminDb = createServiceRoleClient();
    const db = adminDb || sessionSupabase;
    const usedServiceRole = Boolean(adminDb);

    const { searchParams } = new URL(request.url);
    const range = resolveRange(searchParams);
    const statusFilter = (searchParams.get("status") || "all").trim();
    const sourceFilter = (searchParams.get("source") || "all").trim();
    const queryText = (searchParams.get("q") || "").trim().toLowerCase();
    const download = (searchParams.get("download") || "").trim();

    const yearAgoIso = new Date(Date.now() - 370 * 24 * 60 * 60 * 1000).toISOString();

    const [
      talismanOrders,
      couponTxs,
      aiReadings,
      compatReadings,
      profileRows,
      memberRows,
      authUsers,
    ] = await Promise.all([
      safeQuery(
        () =>
          db
            .from("talisman_orders")
            .select(
              "id, user_id, product_code, product_name, total_amount, coupon_used, cash_amount, payment_method, status, pg_provider, created_at, paid_at",
            )
            .gte("created_at", yearAgoIso)
            .order("created_at", { ascending: false })
            .limit(3000),
        [],
      ),
      safeQuery(
        () =>
          db
            .from("coupon_transactions")
            .select(
              "id, user_id, tx_type, paid_delta, bonus_delta, service_code, description, pg_provider, created_at",
            )
            .gte("created_at", yearAgoIso)
            .order("created_at", { ascending: false })
            .limit(3000),
        [],
      ),
      safeQuery(
        () =>
          db
            .from("saju_interpretations")
            .select("id, user_id, interpretation_type, period_key, model_name, created_at")
            .eq("generation_status", "completed")
            .gte("created_at", yearAgoIso)
            .order("created_at", { ascending: false })
            .limit(15000),
        [],
      ),
      safeQuery(
        () =>
          db
            .from("fortune_compatibility_readings")
            .select("id, user_id, created_at")
            .gte("created_at", yearAgoIso)
            .order("created_at", { ascending: false })
            .limit(5000),
        [],
      ),
      safeQuery(() => db.from("birth_profiles").select("user_id, profile_name").limit(3000), []),
      safeQuery(() => sessionSupabase.rpc("operations_members", { p_query: "", p_offset: 0 }), []),
      usedServiceRole
        ? (async () => {
            try {
              const { data } = await db.auth.admin.listUsers({ page: 1, perPage: 300 });
              return Array.isArray(data?.users) ? data.users : [];
            } catch {
              return [];
            }
          })()
        : Promise.resolve([]),
    ]);

    // 고객 이름·이메일 매핑
    const userInfoMap = new Map();
    const upsertUser = (uid, patch) => {
      if (!uid) return;
      const cur = userInfoMap.get(uid) || { name: "", email: "" };
      if (patch.name) {
        const isGeneric = patch.name === "내 사주" || patch.name === "다른 사람";
        if (!cur.name || (!isGeneric && (cur.name === "내 사주" || cur.name === "다른 사람"))) {
          cur.name = patch.name;
        }
      }
      if (patch.email && !cur.email) cur.email = patch.email;
      userInfoMap.set(uid, cur);
    };

    for (const p of Array.isArray(profileRows) ? profileRows : []) {
      if (p?.user_id && typeof p.profile_name === "string") {
        upsertUser(p.user_id, { name: p.profile_name.trim() });
      }
    }
    for (const m of Array.isArray(memberRows) ? memberRows : []) {
      const uid = m?.user_id || m?.id;
      if (uid) {
        upsertUser(uid, {
          name: String(m?.name || m?.display_name || m?.profile_name || "").trim(),
          email: String(m?.email || "").trim(),
        });
      }
    }
    for (const u of Array.isArray(authUsers) ? authUsers : []) {
      if (u?.id) {
        upsertUser(u.id, {
          name: String(
            u?.user_metadata?.display_name ||
              u?.user_metadata?.full_name ||
              u?.user_metadata?.name ||
              u?.user_metadata?.nickname ||
              "",
          ).trim(),
          email: String(u.email || "").trim(),
        });
      }
    }

    const resolveCustomer = (uid) => {
      const info = userInfoMap.get(uid);
      const name = info?.name && info.name !== "내 사주" ? info.name : "";
      const email = info?.email || "";
      if (name) return { displayName: name, email };
      if (email) return { displayName: email.split("@")[0], email };
      return { displayName: uid ? `회원 ${String(uid).slice(0, 8)}` : "미확인 회원", email: "" };
    };

    // 오늘·이번달·최근 12개월 전체 손익 집계
    const ledger = computeFinanceLedger({
      talismanOrders,
      couponTxs,
      aiReadings,
      compatReadings,
      monthsCount: 12,
    });

    const isInSelectedRange = (iso) => {
      if (!range.startDate || !range.endDate) return true;
      const day = toKstDate(iso);
      if (!day) return false;
      return day >= range.startDate && day <= range.endDate;
    };

    // 통합 결제·입금 내역 구성
    const allPayments = [];
    for (const o of Array.isArray(talismanOrders) ? talismanOrders : []) {
      const normStatus = normalizeOrderStatus(o.status);
      const { amount, cashAmount, couponUsed } = resolveOrderAmounts(o);
      const eventAt = normStatus === "paid" ? o.paid_at || o.created_at || "" : o.created_at || "";
      const { displayName, email } = resolveCustomer(o.user_id);

      allPayments.push({
        id: `order-${o.id}`,
        rawId: String(o.id),
        table: "talisman_orders",
        canManageStatus: true,
        sourceKey: "talisman",
        source: "부적·상품",
        userId: o.user_id || "",
        customerName: displayName,
        customerEmail: email,
        itemName: o.product_name || o.product_code || "부적 주문",
        method: formatPaymentMethod(o.payment_method, o.pg_provider),
        amount,
        cashAmount,
        couponUsed,
        status: normStatus,
        rawStatus: String(o.status || ""),
        createdAt: o.created_at || "",
        paidAt: o.paid_at || "",
        eventAt,
      });
    }

    for (const tx of Array.isArray(couponTxs) ? couponTxs : []) {
      const paidDelta = Number(tx.paid_delta ?? 0) || 0;
      const txType = String(tx.tx_type || "").toLowerCase();
      const isCharge =
        paidDelta > 0 && !txType.includes("refund") && !txType.includes("cancel");
      if (!isCharge) continue;

      const { displayName, email } = resolveCustomer(tx.user_id);
      allPayments.push({
        id: `tx-${tx.id}`,
        rawId: String(tx.id),
        table: "coupon_transactions",
        canManageStatus: false,
        sourceKey: "coupon",
        source: "쿠폰 충전",
        userId: tx.user_id || "",
        customerName: displayName,
        customerEmail: email,
        itemName: tx.description || tx.service_code || "운세 쿠폰 충전",
        method: formatPaymentMethod("", tx.pg_provider || "충전"),
        amount: paidDelta,
        cashAmount: paidDelta,
        couponUsed: 0,
        status: "paid",
        rawStatus: String(tx.tx_type || "charge"),
        createdAt: tx.created_at || "",
        paidAt: tx.created_at || "",
        eventAt: tx.created_at || "",
      });
    }

    allPayments.sort((a, b) => ((a.createdAt || "") < (b.createdAt || "") ? 1 : -1));

    // 선택 기간 집계
    let rangeRevenue = 0;
    let rangePaidCount = 0;
    let rangePendingCount = 0;
    let rangePendingAmount = 0;

    const rangePayments = allPayments.filter((p) => {
      // 입금 대기 건은 기간 필터가 전체가 아니더라도 상태 필터가 pending이면 항상 보이게 배려
      if (statusFilter === "pending" && p.status === "pending") return true;
      return isInSelectedRange(p.eventAt || p.createdAt);
    });

    for (const p of rangePayments) {
      if (p.status === "paid") {
        rangeRevenue += p.cashAmount;
        rangePaidCount += 1;
      } else if (p.status === "pending") {
        rangePendingCount += 1;
        rangePendingAmount += p.cashAmount;
      }
    }

    const filteredPayments = rangePayments.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (sourceFilter !== "all" && p.sourceKey !== sourceFilter) return false;
      if (!queryText) return true;
      return (
        String(p.customerName || "").toLowerCase().includes(queryText) ||
        String(p.customerEmail || "").toLowerCase().includes(queryText) ||
        String(p.itemName || "").toLowerCase().includes(queryText) ||
        String(p.method || "").toLowerCase().includes(queryText) ||
        String(p.rawId || "").toLowerCase().includes(queryText)
      );
    });

    // 선택 기간 서비스별 AI API 비용 집계
    const serviceCostMap = new Map();
    let rangeApiCost = 0;
    let rangeApiGenCount = 0;
    const addServiceCost = (service, costKrw) => {
      rangeApiCost += costKrw;
      rangeApiGenCount += 1;
      const cur = serviceCostMap.get(service) || { service, count: 0, costKrw: 0 };
      cur.count += 1;
      cur.costKrw += costKrw;
      serviceCostMap.set(service, cur);
    };

    for (const r of Array.isArray(aiReadings) ? aiReadings : []) {
      if (!isInSelectedRange(r.created_at)) continue;
      addServiceCost(
        classifyAiService(r.period_key, r.interpretation_type),
        estimateReadingCostKrw(r.period_key, r.model_name),
      );
    }
    for (const c of Array.isArray(compatReadings) ? compatReadings : []) {
      if (!isInSelectedRange(c.created_at)) continue;
      addServiceCost("궁합", COMPATIBILITY_COST_KRW);
    }

    const apiBreakdownByService = Array.from(serviceCostMap.values())
      .map((item) => ({
        ...item,
        sharePercent: rangeApiCost > 0 ? Math.round((item.costKrw / rangeApiCost) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.costKrw - a.costKrw);

    // 조회 기간 기준 월별 · 년별 손익 집계 (1번·2번·3번 모두 상단 조회 기간과 연동)
    const rangeMonthMap = new Map();
    const rangeYearMap = new Map();

    const ensureRangeMonth = (ym) => {
      if (!ym) return null;
      if (!rangeMonthMap.has(ym)) {
        rangeMonthMap.set(ym, {
          month: ym,
          revenue: 0,
          paidCount: 0,
          pendingCount: 0,
          pendingAmount: 0,
          apiCost: 0,
          apiGenCount: 0,
        });
      }
      return rangeMonthMap.get(ym);
    };

    const ensureRangeYear = (yyyy) => {
      if (!yyyy) return null;
      if (!rangeYearMap.has(yyyy)) {
        rangeYearMap.set(yyyy, {
          year: yyyy,
          revenue: 0,
          paidCount: 0,
          pendingCount: 0,
          pendingAmount: 0,
          apiCost: 0,
          apiGenCount: 0,
        });
      }
      return rangeYearMap.get(yyyy);
    };

    // 조회 기간에 해당하는 월/연도가 데이터가 0건이어도 최소 1행(조회 월/연도)은 표시
    if (range.startDate && range.endDate) {
      const startYm = range.startDate.slice(0, 7);
      const endYm = range.endDate.slice(0, 7);
      ensureRangeMonth(endYm);
      ensureRangeMonth(startYm);
      ensureRangeYear(endYm.slice(0, 4));
      ensureRangeYear(startYm.slice(0, 4));
    } else {
      for (const m of ledger.monthlyFinance) {
        ensureRangeMonth(m.month);
        ensureRangeYear(m.month.slice(0, 4));
      }
    }

    for (const p of rangePayments) {
      const day = toKstDate(p.eventAt || p.createdAt);
      if (!day) continue;
      const ym = day.slice(0, 7);
      const yyyy = day.slice(0, 4);
      const ms = ensureRangeMonth(ym);
      const ys = ensureRangeYear(yyyy);
      if (p.status === "paid") {
        if (ms) {
          ms.revenue += p.cashAmount;
          ms.paidCount += 1;
        }
        if (ys) {
          ys.revenue += p.cashAmount;
          ys.paidCount += 1;
        }
      } else if (p.status === "pending") {
        if (ms) {
          ms.pendingCount += 1;
          ms.pendingAmount += p.cashAmount;
        }
        if (ys) {
          ys.pendingCount += 1;
          ys.pendingAmount += p.cashAmount;
        }
      }
    }

    const addRangeAiToBuckets = (createdAt, costKrw) => {
      const day = toKstDate(createdAt);
      if (!day) return;
      const ym = day.slice(0, 7);
      const yyyy = day.slice(0, 4);
      const ms = ensureRangeMonth(ym);
      const ys = ensureRangeYear(yyyy);
      if (ms) {
        ms.apiCost += costKrw;
        ms.apiGenCount += 1;
      }
      if (ys) {
        ys.apiCost += costKrw;
        ys.apiGenCount += 1;
      }
    };

    for (const r of Array.isArray(aiReadings) ? aiReadings : []) {
      if (!isInSelectedRange(r.created_at)) continue;
      addRangeAiToBuckets(r.created_at, estimateReadingCostKrw(r.period_key, r.model_name));
    }
    for (const c of Array.isArray(compatReadings) ? compatReadings : []) {
      if (!isInSelectedRange(c.created_at)) continue;
      addRangeAiToBuckets(c.created_at, COMPATIBILITY_COST_KRW);
    }

    const finalizePeriodRows = (list) =>
      list.map((row) => {
        const netProfit = row.revenue - row.apiCost;
        const marginPercent =
          row.revenue > 0 ? Math.round((netProfit / row.revenue) * 1000) / 10 : null;
        return { ...row, netProfit, marginPercent };
      });

    const rangeMonthlyFinance = finalizePeriodRows(
      Array.from(rangeMonthMap.values()).sort((a, b) => (a.month < b.month ? 1 : -1)),
    );

    const rangeYearlyFinance = finalizePeriodRows(
      Array.from(rangeYearMap.values()).sort((a, b) => (a.year < b.year ? 1 : -1)),
    );

    const sumPeriodRows = (rows) => {
      const tot = rows.reduce(
        (acc, r) => {
          acc.paidCount += r.paidCount;
          acc.revenue += r.revenue;
          acc.pendingCount += r.pendingCount;
          acc.pendingAmount += r.pendingAmount;
          acc.apiGenCount += r.apiGenCount;
          acc.apiCost += r.apiCost;
          return acc;
        },
        { paidCount: 0, revenue: 0, pendingCount: 0, pendingAmount: 0, apiGenCount: 0, apiCost: 0 },
      );
      const netProfit = tot.revenue - tot.apiCost;
      const marginPercent =
        tot.revenue > 0 ? Math.round((netProfit / tot.revenue) * 1000) / 10 : null;
      return { ...tot, netProfit, marginPercent };
    };

    const rangeMonthlyTotals = sumPeriodRows(rangeMonthlyFinance);
    const rangeYearlyTotals = sumPeriodRows(rangeYearlyFinance);

    const filteredPaymentTotals = filteredPayments.reduce(
      (acc, p) => {
        acc.count += 1;
        acc.totalAmount += Number(p.amount) || 0;
        acc.cashAmount += Number(p.cashAmount) || 0;
        acc.couponUsed += Number(p.couponUsed) || 0;
        if (p.status === "paid") {
          acc.paidCount += 1;
          acc.paidCashAmount += Number(p.cashAmount) || 0;
        } else if (p.status === "pending") {
          acc.pendingCount += 1;
          acc.pendingCashAmount += Number(p.cashAmount) || 0;
        }
        return acc;
      },
      {
        count: 0,
        totalAmount: 0,
        cashAmount: 0,
        couponUsed: 0,
        paidCount: 0,
        paidCashAmount: 0,
        pendingCount: 0,
        pendingCashAmount: 0,
      },
    );

    // 엑셀(.csv) 다운로드 요청 처리
    const fileTag = range.startDate && range.endDate ? `${range.startDate}_to_${range.endDate}` : ledger.todayKst;
    if (download === "payments_csv") {
      const csv = paymentsToCsv(filteredPayments);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="unseinsight-payments-${fileTag}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    if (download === "monthly_csv") {
      const csv = monthlyFinanceToCsv(rangeMonthlyFinance);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="unseinsight-monthly-profit-${ledger.todayKst}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    return NextResponse.json(
      {
        success: true,
        usedServiceRole,
        todayKst: ledger.todayKst,
        currentMonthKst: ledger.currentMonthKst,
        range,
        summary: {
          todayRevenue: ledger.todayRevenue,
          todayPaidCount: ledger.todayPaidCount,
          todayApiCost: ledger.todayApiCost,
          todayApiGenCount: ledger.todayApiGenCount,
          todayNetProfit: ledger.todayNetProfit,
          monthRevenue: ledger.monthRevenue,
          monthPaidCount: ledger.monthPaidCount,
          monthApiCost: ledger.monthApiCost,
          monthApiGenCount: ledger.monthApiGenCount,
          monthNetProfit: ledger.monthNetProfit,
          monthMarginPercent: ledger.monthMarginPercent,
          pendingDepositCount: ledger.pendingDepositCount,
          pendingDepositAmount: ledger.pendingDepositAmount,
          rangeRevenue,
          rangePaidCount,
          rangePendingCount,
          rangePendingAmount,
          rangeApiCost,
          rangeApiGenCount,
          rangeNetProfit: rangeRevenue - rangeApiCost,
        },
        monthlyFinance: rangeMonthlyFinance,
        monthlyTotals: rangeMonthlyTotals,
        yearlyFinance: rangeYearlyFinance,
        yearlyTotals: rangeYearlyTotals,
        allMonthlyFinance: ledger.monthlyFinance,
        apiBreakdownByService,
        payments: filteredPayments.slice(0, 300),
        filteredPaymentTotals,
        totalFilteredPayments: filteredPayments.length,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: extractErrorMessage(error, "결제·매출 데이터를 불러오지 못했습니다."),
      },
      { status: 500 },
    );
  }
}

// 무통장 입금 확인 완료 / 취소·환불 / 대기 되돌리기 처리
export async function PATCH(request) {
  try {
    const sessionSupabase = await createClient();
    const auth = await verifyAdminSession(sessionSupabase);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => null);
    const orderId = String(body?.orderId || "").trim();
    const action = String(body?.action || "").trim().toLowerCase();

    const statusMap = {
      approve: "paid",
      paid: "paid",
      cancel: "cancelled",
      cancelled: "cancelled",
      pending: "pending",
    };
    const nextStatus = statusMap[action];
    if (!orderId || !nextStatus) {
      return NextResponse.json(
        { success: false, error: "처리할 주문 번호와 상태 값이 올바르지 않습니다." },
        { status: 400 },
      );
    }

    const adminDb = createServiceRoleClient();
    const nowIso = new Date().toISOString();
    let updatedRow = null;
    let lastError = null;

    // 1) Service Role 우선 직접 업데이트
    if (adminDb) {
      const updatePayload =
        nextStatus === "paid"
          ? { status: "paid", paid_at: nowIso }
          : nextStatus === "pending"
            ? { status: "pending", paid_at: null }
            : { status: "cancelled" };

      const { data, error } = await adminDb
        .from("talisman_orders")
        .update(updatePayload)
        .eq("id", orderId)
        .select()
        .maybeSingle();

      if (!error && data) {
        updatedRow = data;
      } else {
        lastError = error;
      }
    }

    // 2) Service Role 미설정 시 SECURITY DEFINER 관리자 RPC 시도
    if (!updatedRow) {
      const { data: rpcData, error: rpcErr } = await sessionSupabase.rpc(
        "admin_update_talisman_order_status",
        {
          p_order_id: orderId,
          p_new_status: nextStatus,
        },
      );
      if (!rpcErr && rpcData) {
        updatedRow = rpcData;
      } else {
        lastError = rpcErr || lastError;
      }
    }

    // 3) RPC 미설치 시 일반 관리자 세션 직접 업데이트 폴백
    if (!updatedRow) {
      const updatePayload =
        nextStatus === "paid"
          ? { status: "paid", paid_at: nowIso }
          : nextStatus === "pending"
            ? { status: "pending", paid_at: null }
            : { status: "cancelled" };

      const { data, error } = await sessionSupabase
        .from("talisman_orders")
        .update(updatePayload)
        .eq("id", orderId)
        .select()
        .maybeSingle();

      if (!error && data) {
        updatedRow = data;
      } else {
        lastError = error || lastError;
      }
    }

    if (!updatedRow) {
      return NextResponse.json(
        {
          success: false,
          error:
            `주문 상태 변경 실패: ${extractErrorMessage(lastError, "권한 또는 주문 조회 오류")} — Supabase SQL Editor에서 supabase_admin_billing.sql을 실행하거나 SUPABASE_SERVICE_ROLE_KEY를 등록해 주세요.`,
        },
        { status: 403 },
      );
    }

    await recordServiceLog(request, {
      category: "admin",
      severity: "info",
      event: "admin.payment_status_updated",
      user: auth.user,
      path: "/api/admin/billing",
      meta: { orderId, nextStatus },
      supabaseClient: sessionSupabase,
    });

    return NextResponse.json({ success: true, order: updatedRow });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: extractErrorMessage(error, "결제 상태 변경 중 오류가 발생했습니다."),
      },
      { status: 500 },
    );
  }
}
