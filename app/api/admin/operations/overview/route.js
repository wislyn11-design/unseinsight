import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/app/lib/supabase/server";
import {
  classifyAiService,
  computeFinanceLedger,
  formatPaymentMethod,
  getTodayKst,
  normalizeOrderStatus,
  toKstDate,
} from "@/app/lib/logging/finance-metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      supabase,
      error: Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 }),
    };
  }

  const { data: adminRow } = await supabase
    .from("consult_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRow) {
    return {
      supabase,
      error: Response.json({ success: false, error: "관리자 권한이 없습니다." }, { status: 403 }),
    };
  }

  return { supabase, user, error: null };
}

async function safeQuery(fn, fallback = []) {
  try {
    const res = await fn();
    if (res?.error) return fallback;
    return res?.data ?? fallback;
  } catch {
    return fallback;
  }
}

export async function GET(request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const daysRaw = Number(searchParams.get("days") || 7);
    const days = [7, 30, 90].includes(daysRaw) ? daysRaw : 7;

    const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    const usedServiceRole = Boolean(url && serviceKey);
    const db = usedServiceRole
      ? createSupabaseClient(url, serviceKey, { auth: { persistSession: false } })
      : supabase;

    const todayKst = getTodayKst();
    const logSinceIso = new Date(Date.now() - Math.max(days, 30) * 24 * 60 * 60 * 1000).toISOString();
    const yearSinceIso = new Date(Date.now() - 370 * 24 * 60 * 60 * 1000).toISOString();

    const fetchServiceLogs = async () => {
      const run = (client) =>
        client
          .from("service_logs")
          .select("created_at, category, severity, user_id, ip_address, session_id")
          .gte("created_at", logSinceIso)
          .order("created_at", { ascending: false })
          .limit(10000);

      let res = await run(db);
      if (res?.error && usedServiceRole) {
        res = await run(supabase);
      }
      if (res?.error) return { ok: false, rows: [] };
      return { ok: true, rows: Array.isArray(res?.data) ? res.data : [] };
    };

    const [
      summaryRows,
      memberRows,
      memberSummaryRows,
      readingsRows,
      compatRows,
      profileRows,
      talismanOrders,
      couponTxs,
      prescriptions,
      personalOffers,
      authUsers,
      serviceLogsResult,
    ] = await Promise.all([
      safeQuery(() => supabase.rpc("operations_summary", { p_days: days }), []),
      safeQuery(() => supabase.rpc("operations_members", { p_query: "", p_offset: 0 }), []),
      safeQuery(() => supabase.rpc("admin_member_summary"), []),
      safeQuery(
        () =>
          db
            .from("saju_interpretations")
            .select("id, user_id, interpretation_type, period_key, model_name, created_at")
            .eq("generation_status", "completed")
            .gte("created_at", yearSinceIso)
            .order("created_at", { ascending: false })
            .limit(12000),
        [],
      ),
      safeQuery(
        () =>
          db
            .from("fortune_compatibility_readings")
            .select("id, user_id, created_at")
            .gte("created_at", yearSinceIso)
            .order("created_at", { ascending: false })
            .limit(4000),
        [],
      ),
      safeQuery(() => db.from("birth_profiles").select("user_id, profile_name").limit(3000), []),
      safeQuery(
        () =>
          db
            .from("talisman_orders")
            .select(
              "id, user_id, product_code, product_name, total_amount, coupon_used, cash_amount, payment_method, status, pg_provider, created_at, paid_at",
            )
            .gte("created_at", yearSinceIso)
            .order("created_at", { ascending: false })
            .limit(2000),
        [],
      ),
      safeQuery(
        () =>
          db
            .from("coupon_transactions")
            .select(
              "id, user_id, tx_type, paid_delta, bonus_delta, service_code, description, pg_provider, created_at",
            )
            .gte("created_at", yearSinceIso)
            .order("created_at", { ascending: false })
            .limit(2000),
        [],
      ),
      safeQuery(
        () =>
          db
            .from("living_talisman_prescriptions")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(150),
        [],
      ),
      safeQuery(
        () =>
          db
            .from("personal_talisman_offers")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(150),
        [],
      ),
      usedServiceRole
        ? (async () => {
            try {
              const { data } = await db.auth.admin.listUsers({ page: 1, perPage: 200 });
              return Array.isArray(data?.users) ? data.users : [];
            } catch {
              return [];
            }
          })()
        : Promise.resolve([]),
      fetchServiceLogs(),
    ]);

    const memberSummaryRow = Array.isArray(memberSummaryRows)
      ? memberSummaryRows[0]
      : memberSummaryRows;
    const pendingWithdrawals = Number(memberSummaryRow?.pending_withdrawal_count || 0);

    // 오늘·월별 입금·API 비용·순수익 통합 집계
    const ledger = computeFinanceLedger({
      talismanOrders,
      couponTxs,
      aiReadings: readingsRows,
      compatReadings: compatRows,
      monthsCount: 12,
    });

    // service_logs 실측 집계 (로그 정보 화면과 100% 동일한 방문자 계산 기준)
    const dailyLogVisitors = new Map();
    const todayMemberSet = new Set();
    const todayGuestSet = new Set();
    let todaySecurityAlerts = 0;
    let earliestLogDay = "";

    const hasServiceLogs = serviceLogsResult.ok && serviceLogsResult.rows.length > 0;
    for (const log of serviceLogsResult.rows) {
      const day = toKstDate(log.created_at);
      if (!day) continue;
      if (!earliestLogDay || day < earliestLogDay) earliestLogDay = day;

      if (
        day === todayKst &&
        (log.category === "security" || log.category === "error" || log.severity !== "info")
      ) {
        todaySecurityAlerts += 1;
      }

      if (log.category === "admin") continue;

      const userKey = log.user_id || `guest:${log.ip_address || log.session_id || "unknown"}`;
      if (!dailyLogVisitors.has(day)) dailyLogVisitors.set(day, new Set());
      dailyLogVisitors.get(day).add(userKey);

      if (day === todayKst) {
        if (log.user_id) todayMemberSet.add(log.user_id);
        else todayGuestSet.add(userKey);
      }
    }

    const userInfoMap = new Map();
    const upsertUserInfo = (uid, patch) => {
      if (!uid) return;
      const cur = userInfoMap.get(uid) || {
        userId: uid,
        name: "",
        email: "",
        createdAt: "",
        lastSignInAt: "",
      };
      if (patch.name) {
        const isGeneric = patch.name === "내 사주" || patch.name === "다른 사람";
        if (!cur.name || (!isGeneric && (cur.name === "내 사주" || cur.name === "다른 사람"))) {
          cur.name = patch.name;
        }
      }
      if (patch.email && !cur.email) cur.email = patch.email;
      if (patch.createdAt && (!cur.createdAt || patch.createdAt < cur.createdAt)) {
        cur.createdAt = patch.createdAt;
      }
      if (patch.lastSignInAt && (!cur.lastSignInAt || patch.lastSignInAt > cur.lastSignInAt)) {
        cur.lastSignInAt = patch.lastSignInAt;
      }
      userInfoMap.set(uid, cur);
    };

    for (const p of Array.isArray(profileRows) ? profileRows : []) {
      const pname = typeof p?.profile_name === "string" ? p.profile_name.trim() : "";
      if (p?.user_id && pname) upsertUserInfo(p.user_id, { name: pname });
    }

    for (const m of Array.isArray(memberRows) ? memberRows : []) {
      const uid = m?.user_id || m?.id;
      if (!uid) continue;
      upsertUserInfo(uid, {
        name: String(m?.name || m?.display_name || m?.profile_name || "").trim(),
        email: String(m?.email || "").trim(),
        createdAt: m?.created_at || m?.joined_at || "",
        lastSignInAt: m?.last_sign_in_at || m?.last_seen_at || m?.last_active_at || "",
      });
    }

    for (const u of Array.isArray(authUsers) ? authUsers : []) {
      if (!u?.id) continue;
      const metaName =
        u?.user_metadata?.full_name ||
        u?.user_metadata?.name ||
        u?.user_metadata?.nickname ||
        "";
      upsertUserInfo(u.id, {
        name: String(metaName || "").trim(),
        email: String(u.email || "").trim(),
        createdAt: u.created_at || "",
        lastSignInAt: u.last_sign_in_at || "",
      });
    }

    const resolveUserLabel = (uid) => {
      const info = userInfoMap.get(uid);
      const name = info?.name && info.name !== "내 사주" ? info.name : "";
      const email = info?.email || "";
      if (name) return { displayName: name, email };
      if (email) return { displayName: email.split("@")[0], email };
      return { displayName: uid ? "회원 " + String(uid).slice(0, 8) : "미확인 회원", email: "" };
    };

    const dailyReadingsMap = new Map();
    const userActivityMap = new Map();
    const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

    for (const r of Array.isArray(readingsRows) ? readingsRows : []) {
      const day = toKstDate(r.created_at);
      if (day) {
        dailyReadingsMap.set(day, (dailyReadingsMap.get(day) || 0) + 1);
      }
      const uid = r.user_id;
      if (!uid) continue;
      const svc = classifyAiService(r.period_key, r.interpretation_type);
      const cur = userActivityMap.get(uid) || {
        lastActiveAt: "",
        todayServices: new Set(),
        recentServices: new Set(),
        recent7dCount: 0,
      };
      if (r.created_at && r.created_at > cur.lastActiveAt) {
        cur.lastActiveAt = r.created_at;
      }
      if (day === todayKst) {
        cur.todayServices.add(svc);
      }
      const ts = new Date(r.created_at).getTime();
      if (Number.isFinite(ts) && ts >= sevenDaysAgoMs) {
        cur.recent7dCount += 1;
        cur.recentServices.add(svc);
      }
      userActivityMap.set(uid, cur);
    }

    const payments = [];
    for (const o of Array.isArray(talismanOrders) ? talismanOrders : []) {
      const normStatus = normalizeOrderStatus(o.status);
      const amount = Number(o.total_amount ?? o.cash_amount ?? 0) || 0;
      const cashAmount = Number(o.cash_amount ?? amount) || 0;
      const couponUsed = Number(o.coupon_used ?? 0) || 0;
      const { displayName, email } = resolveUserLabel(o.user_id);
      payments.push({
        id: "order-" + o.id,
        rawId: String(o.id),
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
      });
    }

    for (const tx of Array.isArray(couponTxs) ? couponTxs : []) {
      const paidDelta = Number(tx.paid_delta ?? 0) || 0;
      const txType = String(tx.tx_type || "").toLowerCase();
      const isCharge =
        paidDelta > 0 && !txType.includes("refund") && !txType.includes("cancel");
      if (!isCharge) continue;

      const { displayName, email } = resolveUserLabel(tx.user_id);
      payments.push({
        id: "tx-" + tx.id,
        rawId: String(tx.id),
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
      });
    }

    payments.sort((a, b) => {
      const ta = a.createdAt || a.paidAt || "";
      const tb = b.createdAt || b.paidAt || "";
      return ta < tb ? 1 : ta > tb ? -1 : 0;
    });

    let pendingTalismanWork = 0;
    for (const offer of Array.isArray(personalOffers) ? personalOffers : []) {
      const st = String(offer?.status || "").toLowerCase();
      if (["requested", "pending", "paid", "preparing", "draft"].includes(st)) {
        pendingTalismanWork += 1;
      }
    }
    let pendingPrescriptions = 0;
    for (const pr of Array.isArray(prescriptions) ? prescriptions : []) {
      const st = String(pr?.review_status || pr?.status || "").toLowerCase();
      if (["pending", "draft", "waiting", "unreviewed", "needs_review"].includes(st)) {
        pendingPrescriptions += 1;
      }
    }

    const allKnownUids = new Set([
      ...userInfoMap.keys(),
      ...userActivityMap.keys(),
    ]);

    const recentVisitors = [];
    for (const uid of allKnownUids) {
      const info = userInfoMap.get(uid) || {};
      const act = userActivityMap.get(uid);
      const candidates = [info.lastSignInAt, act?.lastActiveAt, info.createdAt].filter(Boolean);
      candidates.sort();
      const lastSeenAt = candidates[candidates.length - 1] || "";
      if (!lastSeenAt) continue;

      const lastSeenDay = toKstDate(lastSeenAt);
      const joinedDay = toKstDate(info.createdAt);
      const { displayName, email } = resolveUserLabel(uid);

      const services =
        act && act.todayServices.size > 0
          ? Array.from(act.todayServices)
          : act && act.recentServices.size > 0
            ? Array.from(act.recentServices)
            : [];

      recentVisitors.push({
        userId: uid,
        displayName,
        email,
        isNewToday: Boolean(joinedDay && joinedDay === todayKst),
        visitedToday: Boolean((lastSeenDay && lastSeenDay === todayKst) || todayMemberSet.has(uid)),
        lastSeenAt,
        services: services.slice(0, 4),
        recent7dReadings: act?.recent7dCount || 0,
      });
    }

    recentVisitors.sort((a, b) => (a.lastSeenAt < b.lastSeenAt ? 1 : -1));
    const loggedInTodayFallback = recentVisitors.filter((v) => v.visitedToday).length;

    const series = (Array.isArray(summaryRows) ? summaryRows : []).map((row) => {
      const day = String(row.day || "");
      const rpcViews = Number(row.fortune_views) || 0;
      const dbViews = dailyReadingsMap.get(day) || 0;
      const useLogForDay = hasServiceLogs && earliestLogDay && day >= earliestLogDay;
      const dayRev = ledger.dailyRevenueMap.get(day) || 0;
      const dayApiCost = ledger.dailyApiCostMap.get(day) || 0;
      return {
        day,
        visitors: useLogForDay ? dailyLogVisitors.get(day)?.size || 0 : Number(row.visitors) || 0,
        signups: Number(row.signups) || 0,
        fortune_views: Math.max(rpcViews, dbViews),
        pending: Number(row.pending) || 0,
        revenue: dayRev,
        api_cost: dayApiCost,
        net_profit: dayRev - dayApiCost,
      };
    });

    const todayRow = series[series.length - 1] || null;
    const todayLogVisitorsTotal = dailyLogVisitors.get(todayKst)?.size || 0;
    const todayVisitors = hasServiceLogs
      ? todayLogVisitorsTotal
      : todayRow
        ? todayRow.visitors
        : loggedInTodayFallback;
    const loggedInToday = hasServiceLogs ? todayMemberSet.size : loggedInTodayFallback;
    const guestToday = hasServiceLogs
      ? todayGuestSet.size
      : Math.max(0, todayVisitors - loggedInToday);

    const todaySignupsFromAuth = recentVisitors.filter((v) => v.isNewToday).length;
    const todaySignups = Math.max(todayRow ? todayRow.signups : 0, todaySignupsFromAuth);
    const todayFortuneViews = Math.max(
      todayRow ? todayRow.fortune_views : 0,
      dailyReadingsMap.get(todayKst) || 0,
    );
    const consultPending = todayRow ? todayRow.pending : 0;

    return Response.json(
      {
        success: true,
        usedServiceRole,
        visitorSource: hasServiceLogs ? "service_logs" : "legacy",
        todayKst,
        currentMonthKst: ledger.currentMonthKst,
        days,
        summary: {
          visitors: todayVisitors,
          loggedInToday,
          guestEstimatedToday: guestToday,
          signups: todaySignups,
          fortuneViews: todayFortuneViews,
          consultPending,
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
          pendingTalismanWork,
          pendingPrescriptions,
          pendingWithdrawals,
          securityAlertsToday: todaySecurityAlerts,
        },
        series,
        monthlyFinance: ledger.monthlyFinance,
        recentPayments: payments.slice(0, 30),
        recentVisitors: recentVisitors.slice(0, 20),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("관리자 운영 현황 조회 오류:", err);
    return Response.json(
      { success: false, error: err?.message || "운영 현황 데이터를 불러오지 못했습니다." },
      { status: 500 },
    );
  }
}
