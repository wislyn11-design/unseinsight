import "server-only";

import { createClient } from "@/app/lib/supabase/server";

export const WELCOME_BONUS_AMOUNT = 2000;

export type ChargePackage = {
  code: string;
  label: string;
  paidAmount: number;
  bonusRate: number;
  bonusAmount: number;
  totalCredit: number;
  badge?: string;
};

export const COUPON_CHARGE_PACKAGES: ChargePackage[] = [
  {
    code: "pack_10000",
    label: "1만원권",
    paidAmount: 10000,
    bonusRate: 0,
    bonusAmount: 0,
    totalCredit: 10000,
  },
  {
    code: "pack_20000",
    label: "2만원권",
    paidAmount: 20000,
    bonusRate: 0,
    bonusAmount: 0,
    totalCredit: 20000,
  },
  {
    code: "pack_30000",
    label: "3만원권",
    paidAmount: 30000,
    bonusRate: 5,
    bonusAmount: 1500,
    totalCredit: 31500,
    badge: "+5% 보너스",
  },
  {
    code: "pack_50000",
    label: "5만원권",
    paidAmount: 50000,
    bonusRate: 10,
    bonusAmount: 5000,
    totalCredit: 55000,
    badge: "인기 · +10%",
  },
  {
    code: "pack_100000",
    label: "10만원권",
    paidAmount: 100000,
    bonusRate: 20,
    bonusAmount: 20000,
    totalCredit: 120000,
    badge: "최대 +20%",
  },
];

export type WalletSnapshot = {
  paidBalance: number;
  bonusBalance: number;
  totalBalance: number;
  welcomeGranted: boolean;
  updatedAt: string | null;
};

function mapWallet(raw: any): WalletSnapshot {
  const paidBalance = Number(raw?.paid_balance ?? 0);
  const bonusBalance = Number(raw?.bonus_balance ?? 0);
  return {
    paidBalance,
    bonusBalance,
    totalBalance: Number(raw?.total_balance ?? paidBalance + bonusBalance),
    welcomeGranted: Boolean(raw?.welcome_granted),
    updatedAt: raw?.updated_at ?? null,
  };
}

export async function getAuthenticatedWalletContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function ensureAndGetWallet(supabase: any): Promise<WalletSnapshot> {
  const { data, error } = await supabase.rpc("ensure_coupon_wallet", {
    p_welcome_bonus: WELCOME_BONUS_AMOUNT,
  });
  if (error) throw error;
  return mapWallet(data);
}

/**
 * AI 풀이 생성 직전에 호출:
 * - 이미 열어본 (serviceCode + targetKey)는 재열람 무료
 * - 가격이 0원이면 차감 없이 열람 기록만 저장
 * - 잔액 부족 시 ok: false 반환
 */
export async function unlockOrChargeService(
  supabase: any,
  params: {
    serviceCode: string;
    targetKey: string;
    description?: string;
  },
) {
  const { data, error } = await supabase.rpc("spend_coupon_for_service", {
    p_service_code: params.serviceCode,
    p_target_key: params.targetKey,
    p_description: params.description ?? null,
  });
  if (error) throw error;

  return {
    ok: Boolean(data?.ok),
    alreadyUnlocked: Boolean(data?.already_unlocked),
    charged: Number(data?.charged ?? 0),
    transactionId: (data?.transaction_id as string | null) ?? null,
    errorCode: (data?.error_code as string | null) ?? null,
    required: Number(data?.required ?? 0),
    available: Number(data?.available ?? data?.total_balance ?? 0),
    wallet: mapWallet(data),
  };
}

/** AI 생성 실패 시 차감한 쿠폰을 유료/무료 비율 그대로 자동 복구 */
export async function refundServiceCharge(
  supabase: any,
  transactionId: string | null | undefined,
  reason = "AI 풀이 생성 오류로 인한 쿠폰 자동 복구",
) {
  if (!transactionId) return null;
  const { data, error } = await supabase.rpc("refund_coupon_transaction", {
    p_transaction_id: transactionId,
    p_reason: reason,
  });
  if (error) {
    console.error("쿠폰 자동 복구 실패:", { transactionId, error });
    return null;
  }
  return mapWallet(data);
}