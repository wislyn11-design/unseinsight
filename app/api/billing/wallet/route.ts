import {
  COUPON_CHARGE_PACKAGES,
  ensureAndGetWallet,
  getAuthenticatedWalletContext,
} from "@/app/lib/billing/coupon-wallet";

export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function billingDbError(error: any, fallback: string) {
  if (["42P01", "42883", "PGRST202", "PGRST205"].includes(error?.code)) {
    return json(
      {
        success: false,
        error: "쿠폰 지갑 DB 설정이 필요합니다. Supabase SQL Editor에서 2단계 SQL을 먼저 실행해 주세요.",
      },
      503,
    );
  }
  return json({ success: false, error: error?.message || fallback }, 500);
}

export async function GET(request: Request) {
  try {
    const { supabase, user } = await getAuthenticatedWalletContext();
    if (!user) return json({ success: false, error: "로그인이 필요합니다." }, 401);

    const wallet = await ensureAndGetWallet(supabase);
    const summaryOnly = new URL(request.url).searchParams.get("summary") === "1";

    // 헤더·사이드바 잔액 표시는 잔액만 빠르게 반환
    if (summaryOnly) {
      return json({ success: true, wallet });
    }

    const [txResult, pricingResult, ordersResult] = await Promise.all([
      supabase
        .from("coupon_transactions")
        .select(
          "id, tx_type, paid_delta, bonus_delta, paid_balance_after, bonus_balance_after, service_code, description, pg_provider, created_at",
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("service_pricing")
        .select("service_code, label, category, price, is_active")
        .order("category", { ascending: true })
        .order("service_code", { ascending: true }),
      supabase
        .from("talisman_orders")
        .select(
          "id, product_code, product_name, total_amount, coupon_used, cash_amount, payment_method, status, pg_provider, created_at, paid_at",
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (txResult.error) throw txResult.error;
    if (pricingResult.error) throw pricingResult.error;
    if (ordersResult.error) throw ordersResult.error;

    return json({
      success: true,
      wallet,
      packages: COUPON_CHARGE_PACKAGES,
      pricing: pricingResult.data || [],
      transactions: txResult.data || [],
      talismanOrders: ordersResult.data || [],
      testMode: process.env.NEXT_PUBLIC_BILLING_PG_ENABLED !== "true",
    });
  } catch (error) {
    console.error("GET /api/billing/wallet 오류:", error);
    return billingDbError(error, "쿠폰 지갑 정보를 불러오지 못했습니다.");
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await getAuthenticatedWalletContext();
    if (!user) return json({ success: false, error: "로그인이 필요합니다." }, 401);

    const body = await request.json().catch(() => null);
    const packageCode = String(body?.packageCode ?? "").trim();
    const pkg = COUPON_CHARGE_PACKAGES.find((item) => item.code === packageCode);

    if (!pkg) {
      return json({ success: false, error: "올바른 충전 금액을 선택해 주세요." }, 400);
    }

    const pgProvider =
      process.env.NEXT_PUBLIC_BILLING_PG_ENABLED === "true"
        ? String(body?.pgProvider || "pg")
        : "test_charge";
    const pgOrderId = `order_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const { data, error } = await supabase.rpc("charge_coupon_wallet", {
      p_package_code: pkg.code,
      p_paid_amount: pkg.paidAmount,
      p_bonus_amount: pkg.bonusAmount,
      p_pg_provider: pgProvider,
      p_pg_order_id: pgOrderId,
    });

    if (error) throw error;

    return json({
      success: true,
      transactionId: data.transaction_id,
      chargedPackage: pkg,
      wallet: {
        paidBalance: Number(data.paid_balance),
        bonusBalance: Number(data.bonus_balance),
        totalBalance: Number(data.total_balance),
      },
    });
  } catch (error) {
    console.error("POST /api/billing/wallet 충전 오류:", error);
    return billingDbError(error, "쿠폰 충전에 실패했습니다.");
  }
}