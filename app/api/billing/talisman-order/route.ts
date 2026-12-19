import { getAuthenticatedWalletContext } from "@/app/lib/billing/coupon-wallet";

export const dynamic = "force-dynamic";

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await getAuthenticatedWalletContext();
    if (!user) return json({ success: false, error: "로그인이 필요합니다." }, 401);

    const body = await request.json().catch(() => null);
    const action = String(body?.action ?? "create");

    // 1. 대기 중인 현금/복합 결제의 최종 승인 확정 (PG 콜백 또는 테스트 결제 확정)
    if (action === "confirm") {
      const orderId = String(body?.orderId ?? "").trim();
      if (!orderId) {
        return json({ success: false, error: "확정할 주문 번호가 없습니다." }, 400);
      }

      const pgProvider = String(body?.pgProvider ?? "test_cash_pg");
      const pgPaymentKey = String(
        body?.pgPaymentKey ?? `pay_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      );

      const { data, error } = await supabase.rpc("confirm_talisman_order", {
        p_order_id: orderId,
        p_pg_provider: pgProvider,
        p_pg_payment_key: pgPaymentKey,
      });

      if (error) throw error;
      if (!data?.ok) {
        return json(
          {
            success: false,
            error:
              data?.error_code === "INSUFFICIENT_BALANCE"
                ? "사용 가능한 쿠폰 잔액이 부족합니다. 잔액을 확인해 주세요."
                : "부적 결제를 확정하지 못했습니다.",
          },
          409,
        );
      }

      return json({ success: true, order: data });
    }

    // 2. 부적 주문 생성 (쿠폰 전액이면 즉시 완료, 현금/복합결제면 쿠폰 차감 없이 pending 생성)
    const productCode = String(body?.productCode ?? "talisman_custom").trim();
    const couponRequested = Math.max(0, Math.floor(Number(body?.couponToUse ?? 0)));

    const { data: priceRow, error: priceError } = await supabase
      .from("service_pricing")
      .select("service_code, label, price, is_active")
      .eq("service_code", productCode)
      .maybeSingle();

    if (priceError) throw priceError;
    if (!priceRow || !priceRow.is_active || priceRow.price <= 0) {
      return json({ success: false, error: "구매 가능한 부적 상품 가격을 확인하지 못했습니다." }, 400);
    }

    const productName = String(body?.productName ?? priceRow.label).trim() || priceRow.label;
    const { data, error } = await supabase.rpc("create_talisman_order", {
      p_product_code: priceRow.service_code,
      p_product_name: productName,
      p_total_amount: priceRow.price,
      p_coupon_requested: Math.min(couponRequested, priceRow.price),
      p_metadata: body?.metadata && typeof body.metadata === "object" ? body.metadata : {},
    });

    if (error) throw error;
    if (!data?.ok) {
      return json(
        {
          success: false,
          error:
            data?.error_code === "INSUFFICIENT_BALANCE"
              ? "입력한 쿠폰 금액이 보유 잔액보다 큽니다."
              : "부적 주문을 생성하지 못했습니다.",
        },
        400,
      );
    }

    return json({ success: true, order: data });
  } catch (error: any) {
    console.error("POST /api/billing/talisman-order 오류:", error);
    return json(
      { success: false, error: error?.message || "부적 결제 처리 중 오류가 발생했습니다." },
      500,
    );
  }
}