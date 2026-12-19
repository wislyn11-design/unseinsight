"use client";

import { useEffect, useMemo, useState } from "react";
import { notifyWalletUpdated } from "@/app/lib/billing/wallet-client";

type WalletSnapshot = {
  paidBalance: number;
  bonusBalance: number;
  totalBalance: number;
  welcomeGranted: boolean;
  updatedAt: string | null;
};

type ChargePackage = {
  code: string;
  label: string;
  paidAmount: number;
  bonusRate: number;
  bonusAmount: number;
  totalCredit: number;
  badge?: string;
};

type PricingRow = {
  service_code: string;
  label: string;
  category: "reading" | "talisman";
  price: number;
  is_active: boolean;
};

type CouponTx = {
  id: string;
  tx_type: "welcome" | "charge" | "spend" | "refund" | "talisman";
  paid_delta: number;
  bonus_delta: number;
  paid_balance_after: number;
  bonus_balance_after: number;
  service_code: string | null;
  description: string;
  created_at: string;
};

type PendingOrder = {
  order_id: string;
  status: string;
  payment_method: "coupon" | "cash" | "mixed";
  total_amount: number;
  coupon_used: number;
  cash_amount: number;
};

type TalismanOrderRow = {
  id: string;
  product_name: string;
  total_amount: number;
  coupon_used: number;
  cash_amount: number;
  payment_method: "coupon" | "cash" | "mixed";
  status: string;
  created_at: string;
  paid_at: string | null;
};

const won = (value: number) => `${Number(value || 0).toLocaleString("ko-KR")}원`;

const dateTimeFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const TX_BADGE: Record<CouponTx["tx_type"], { label: string; cls: string }> = {
  welcome: { label: "웰컴 쿠폰", cls: "bg-[#fef1cf] text-[#7a520d]" },
  charge: { label: "충전", cls: "bg-[#edf3ff] text-[#1843ad]" },
  spend: { label: "풀이 사용", cls: "bg-[#f2f4f8] text-[#45556e]" },
  refund: { label: "자동 복구", cls: "bg-[#e9faf4] text-[#0f766e]" },
  talisman: { label: "부적 결제", cls: "bg-[#fdeef2] text-[#9b2b48]" },
};

const METHOD_LABEL: Record<string, string> = {
  coupon: "충전금·쿠폰 전액",
  cash: "현금·카드 전액",
  mixed: "충전금·쿠폰 + 추가결제",
};

export default function CouponWalletPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [packages, setPackages] = useState<ChargePackage[]>([]);
  const [pricing, setPricing] = useState<PricingRow[]>([]);
  const [transactions, setTransactions] = useState<CouponTx[]>([]);
  const [orders, setOrders] = useState<TalismanOrderRow[]>([]);
  const [testMode, setTestMode] = useState(true);

  const [chargingCode, setChargingCode] = useState("");
  const [walletUseInput, setWalletUseInput] = useState(0);
  const [orderBusy, setOrderBusy] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(null);

  const loadWallet = async () => {
    try {
      setError("");
      const response = await fetch("/api/billing/wallet", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success !== true) {
        throw new Error(data?.error || "충전금·쿠폰 지갑 정보를 불러오지 못했습니다.");
      }
      setWallet(data.wallet);
      notifyWalletUpdated(data.wallet);
      setPackages(data.packages || []);
      setPricing(data.pricing || []);
      setTransactions(data.transactions || []);
      setOrders(data.talismanOrders || []);
      setTestMode(Boolean(data.testMode));

      const talisman = (data.pricing || []).find(
        (row: PricingRow) => row.service_code === "talisman_custom",
      );
      if (talisman) {
        setWalletUseInput(Math.min(Number(data.wallet?.totalBalance || 0), talisman.price));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "충전금·쿠폰 지갑을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWallet();
  }, []);

  const talismanProduct = useMemo(
    () => pricing.find((row) => row.service_code === "talisman_custom") || null,
    [pricing],
  );
  const readingPricing = useMemo(
    () => pricing.filter((row) => row.category === "reading"),
    [pricing],
  );

  const maxUsableBalance = Math.min(
    wallet?.totalBalance ?? 0,
    talismanProduct?.price ?? 0,
  );
  const safeWalletUse = Math.max(0, Math.min(walletUseInput, maxUsableBalance));
  // 보너스 쿠폰 먼저 사용 후 부족분 충전금액 차감 (서버 DB 계산 규칙과 동일)
  const usedBonusPreview = Math.min(wallet?.bonusBalance ?? 0, safeWalletUse);
  const usedPaidPreview = Math.max(0, safeWalletUse - usedBonusPreview);
  const cashDifference = Math.max(0, (talismanProduct?.price ?? 0) - safeWalletUse);

  const handleCharge = async (pkg: ChargePackage) => {
    if (chargingCode) return;
    setChargingCode(pkg.code);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/billing/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageCode: pkg.code }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success !== true) {
        throw new Error(data?.error || "충전에 실패했습니다.");
      }
      setNotice(
        pkg.bonusAmount > 0
          ? `${pkg.label} 충전이 완료되었어요! (충전금액 ${won(pkg.paidAmount)} + 보너스 쿠폰 ${won(pkg.bonusAmount)})`
          : `${pkg.label} 충전이 완료되었어요! (충전금액 ${won(pkg.paidAmount)})`,
      );
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : "충전에 실패했습니다.");
    } finally {
      setChargingCode("");
    }
  };

  const handleCreateTalismanOrder = async () => {
    if (!talismanProduct || orderBusy) return;
    setOrderBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/billing/talisman-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          productCode: talismanProduct.service_code,
          productName: talismanProduct.label,
          couponToUse: safeWalletUse,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success !== true) {
        throw new Error(data?.error || "부적 주문 생성에 실패했습니다.");
      }

      const order = data.order as PendingOrder;
      if (order.status === "paid") {
        setPendingOrder(null);
        setNotice(`보유 잔액(${won(order.coupon_used)})으로 부적 결제가 완료되었어요.`);
        await loadWallet();
      } else {
        setPendingOrder(order);
        setNotice(
          `주문이 생성되었어요. 현금 추가결제(${won(order.cash_amount)}) 승인 전까지는 충전금·쿠폰이 차감되지 않습니다.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "부적 주문 처리 중 오류가 발생했습니다.");
    } finally {
      setOrderBusy(false);
    }
  };

  const handleConfirmPendingOrder = async () => {
    if (!pendingOrder || orderBusy) return;
    setOrderBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/billing/talisman-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          orderId: pendingOrder.order_id,
          pgProvider: "test_cash_pg",
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success !== true) {
        throw new Error(data?.error || "결제 확정에 실패했습니다.");
      }
      setPendingOrder(null);
      setNotice(
        pendingOrder.coupon_used > 0
          ? `복합 결제가 완료되었어요! (충전금·쿠폰 ${won(pendingOrder.coupon_used)} + 추가결제 ${won(pendingOrder.cash_amount)})`
          : `현금·카드 결제가 완료되었어요! (${won(pendingOrder.cash_amount)})`,
      );
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : "결제 확정 중 오류가 발생했습니다.");
    } finally {
      setOrderBusy(false);
    }
  };

  if (loading) {
    return (
      <section className="grid min-h-[calc(100vh-74px)] place-items-center bg-white px-6 py-16">
        <div className="text-center">
          <span className="mx-auto block h-11 w-11 animate-spin rounded-full border-4 border-[#dbe6ff] border-t-[#2158dc]" />
          <p className="mt-5 text-[17px] font-bold text-[#233250]">
            충전금·쿠폰 지갑을 불러오고 있습니다
          </p>
        </div>
      </section>
    );
  }

  return (
    <div className="min-h-[calc(100vh-74px)] w-full bg-white text-[#10203e]">
      <div className="mx-auto w-full max-w-[1400px] px-4 pb-20 pt-8 sm:px-8 sm:pt-10 lg:px-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-[15px] font-extrabold text-[#2158dc]">운세인사이트 복채 지갑</span>
            <h1 className="mt-1.5 text-[30px] font-black tracking-tight text-[#10203e] sm:text-[40px]">
              충전금 · 쿠폰 관리
            </h1>
            <p className="mt-2 text-[16px] text-[#52627a] sm:text-[18px]">
              충전금액과 보너스 쿠폰은 합산되어 사주풀이·궁합·자녀운·부적 결제에 함께 사용됩니다. 한 번 열어본 풀이는 다시 볼 때 차감되지 않아요.
            </p>
          </div>
          {testMode && (
            <span className="rounded-full border border-[#f0d89d] bg-[#fdf5de] px-4 py-1.5 text-[14px] font-extrabold text-[#7a5414]">
              테스트 결제 모드 (실제 과금 없음)
            </span>
          )}
        </header>

        {error && (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-[#f0c2cf] bg-[#fff3f6] px-5 py-4 text-[16px] font-bold text-[#8f1d38]"
          >
            {error}
          </p>
        )}

        {notice && (
          <p
            role="status"
            className="mt-6 rounded-2xl border border-[#cfe0fa] bg-[#f0f6ff] px-5 py-4 text-[16px] font-bold text-[#1843ad]"
          >
            {notice}
          </p>
        )}

        {/* 1. 보유 충전금액 + 보너스 쿠폰 합산 요약 배너 */}
        {wallet && (
          <section className="mt-7 grid gap-4 rounded-2xl bg-gradient-to-br from-[#142754] via-[#1d3d85] to-[#2656c2] p-6 text-white shadow-lg sm:grid-cols-[1.35fr_1fr_1fr] sm:items-center sm:p-8">
            <div>
              <p className="text-[15px] font-bold text-white/80">
                총 사용 가능 잔액 (충전금액 + 보너스 쿠폰)
              </p>
              <p className="mt-2 text-[36px] font-black tracking-tight sm:text-[44px]">
                {won(wallet.totalBalance)}
              </p>
              <p className="mt-2 text-[14px] text-white/75">
                결제 시 보너스 쿠폰이 먼저 사용되고, 부족한 금액만큼 충전금액에서 이어서 차감됩니다.
              </p>
            </div>
            <div className="rounded-2xl border border-white/20 bg-white/10 p-5">
              <p className="text-[14px] font-bold text-white/80">충전금액</p>
              <p className="mt-1.5 text-[26px] font-extrabold">{won(wallet.paidBalance)}</p>
              <p className="mt-1 text-[13px] text-white/70">직접 충전한 금액 (미사용분 환불 가능)</p>
            </div>
            <div className="rounded-2xl border border-white/20 bg-white/10 p-5">
              <p className="text-[14px] font-bold text-[#ffebb3]">보너스 쿠폰</p>
              <p className="mt-1.5 text-[26px] font-extrabold text-[#ffebb3]">
                {won(wallet.bonusBalance)}
              </p>
              <p className="mt-1 text-[13px] text-white/70">신규 웰컴 · 충전 추가 지급 쿠폰</p>
            </div>
          </section>
        )}

        {/* 2. 금액 충전하기 (1만 ~ 10만원) */}
        <section className="mt-12" aria-labelledby="charge-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="charge-title"
              className="flex items-center gap-2.5 text-[24px] font-extrabold text-[#10203e]"
            >
              <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
              금액 충전하기
            </h2>
            <p className="text-[15px] text-[#52627a]">
              충전 금액이 클수록 무료 보너스 쿠폰이 자동으로 함께 적립됩니다.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {packages.map((pkg) => {
              const isBusy = chargingCode === pkg.code;
              const featured = pkg.code === "pack_50000" || pkg.code === "pack_100000";
              return (
                <article
                  key={pkg.code}
                  className={[
                    "flex flex-col justify-between rounded-2xl border-2 p-5 transition",
                    featured
                      ? "border-[#2158dc] bg-[#f5f9ff] shadow-md shadow-[#2158dc]/10"
                      : "border-[#dce5f2] bg-white hover:border-[#9eb7e0]",
                  ].join(" ")}
                >
                  <div>
                    <div className="flex min-h-[28px] items-center justify-between gap-2">
                      <span className="text-[16px] font-extrabold text-[#25344d]">{pkg.label}</span>
                      {pkg.badge && (
                        <span className="rounded-full bg-[#2158dc] px-2.5 py-0.5 text-[12px] font-extrabold text-white">
                          {pkg.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-3 text-[26px] font-black tracking-tight text-[#10203e]">
                      {won(pkg.paidAmount)}
                    </p>
                    <p className="mt-1.5 text-[14px] font-semibold text-[#1843ad]">
                      {pkg.bonusAmount > 0
                        ? `충전 ${won(pkg.paidAmount)} + 쿠폰 ${won(pkg.bonusAmount)}`
                        : `충전금액 ${won(pkg.paidAmount)} 적립`}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(chargingCode)}
                    onClick={() => void handleCharge(pkg)}
                    className={[
                      "mt-5 min-h-[48px] w-full rounded-xl text-[16px] font-extrabold transition disabled:opacity-50",
                      featured
                        ? "bg-[#2158dc] text-white hover:bg-[#1843ad]"
                        : "border border-[#bfd3f4] bg-white text-[#1843ad] hover:bg-[#edf3ff]",
                    ].join(" ")}
                  >
                    {isBusy ? "충전 중…" : testMode ? "테스트 충전" : "충전하기"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* 3. 부적 결제 (충전금액 + 보너스 쿠폰 합산 및 추가 현금 결제) */}
        {talismanProduct && wallet && (
          <section
            className="mt-12 rounded-2xl border border-[#dce5f2] bg-[#fafcff] p-6 sm:p-7"
            aria-labelledby="talisman-pay-title"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="talisman-pay-title"
                className="flex items-center gap-2.5 text-[22px] font-extrabold text-[#10203e]"
              >
                <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                부적 결제 (충전금액 · 보너스 쿠폰 · 추가결제)
              </h2>
              <span className="rounded-full bg-[#edf3ff] px-3.5 py-1 text-[14px] font-bold text-[#1843ad]">
                상품가 {won(talismanProduct.price)}
              </span>
            </div>
            <p className="mt-2 text-[15px] text-[#52627a]">
              보유한 <strong>충전금액({won(wallet.paidBalance)})</strong>과{" "}
              <strong>보너스 쿠폰({won(wallet.bonusBalance)})</strong>을 합산해 부적 금액을 결제하고, 부족한 차액만 현금·카드로 추가 결제할 수 있어요.
            </p>

            <div className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
              <div className="rounded-2xl border border-[#dce5f2] bg-white p-5">
                {/* 현재 보유 충전금액 / 보너스 쿠폰 한눈에 표시 */}
                <div className="mb-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#f5f8fe] p-3.5 text-[14px]">
                  <div>
                    <span className="text-[#52627a]">보유 충전금액</span>
                    <strong className="mt-0.5 block text-[17px] font-extrabold text-[#10203e]">
                      {won(wallet.paidBalance)}
                    </strong>
                  </div>
                  <div className="border-l border-[#dce6f7] pl-3.5">
                    <span className="text-[#52627a]">보유 보너스 쿠폰</span>
                    <strong className="mt-0.5 block text-[17px] font-extrabold text-[#1843ad]">
                      {won(wallet.bonusBalance)}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="wallet-use-input" className="text-[16px] font-bold text-[#10203e]">
                    사용할 금액 (충전금액 + 쿠폰 합산)
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setWalletUseInput(maxUsableBalance)}
                      className="rounded-lg border border-[#c6d6f0] bg-[#f5f8fe] px-3 py-1 text-[13px] font-bold text-[#1843ad]"
                    >
                      최대 사용 ({won(maxUsableBalance)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setWalletUseInput(0)}
                      className="rounded-lg border border-[#d6deeb] bg-white px-3 py-1 text-[13px] font-bold text-[#52627a]"
                    >
                      사용 안 함
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <input
                    id="wallet-use-input"
                    type="number"
                    min={0}
                    max={maxUsableBalance}
                    step={500}
                    value={safeWalletUse}
                    onChange={(e) =>
                      setWalletUseInput(
                        Math.max(0, Math.min(maxUsableBalance, Number(e.target.value) || 0)),
                      )
                    }
                    className="h-12 flex-1 rounded-xl border border-[#cbd6e6] px-4 text-[18px] font-extrabold text-[#10203e] outline-none focus:border-[#2158dc]"
                  />
                  <span className="text-[16px] font-bold text-[#52627a]">원</span>
                </div>

                {/* 입력한 금액에서 보너스 쿠폰 + 충전금액이 어떻게 합산 차감되는지 상세 내역 */}
                <p className="mt-2.5 text-[14px] font-medium text-[#465773]">
                  차감 구성: 보너스 쿠폰{" "}
                  <strong className="text-[#1843ad]">{won(usedBonusPreview)}</strong> + 충전금액{" "}
                  <strong className="text-[#10203e]">{won(usedPaidPreview)}</strong> = 총{" "}
                  <strong className="text-[#10203e]">{won(safeWalletUse)}</strong>
                </p>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#cfe0fa] bg-[#f2f7ff] p-5">
                <dl className="space-y-2 text-[16px]">
                  <div className="flex justify-between">
                    <dt className="text-[#52627a]">부적 상품 금액</dt>
                    <dd className="font-bold text-[#10203e]">{won(talismanProduct.price)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#52627a]">보너스 쿠폰 차감</dt>
                    <dd className="font-bold text-[#1843ad]">- {won(usedBonusPreview)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#52627a]">충전금액 차감</dt>
                    <dd className="font-bold text-[#1843ad]">- {won(usedPaidPreview)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-[#d4e2f7] pt-2.5 text-[18px]">
                    <dt className="font-extrabold text-[#10203e]">추가 현금·카드 결제</dt>
                    <dd className="font-black text-[#2158dc]">{won(cashDifference)}</dd>
                  </div>
                </dl>

                {!pendingOrder ? (
                  <button
                    type="button"
                    disabled={orderBusy}
                    onClick={() => void handleCreateTalismanOrder()}
                    className="mt-4 min-h-[50px] w-full rounded-xl bg-[#2158dc] text-[16px] font-extrabold text-white transition hover:bg-[#1843ad] disabled:opacity-50"
                  >
                    {orderBusy
                      ? "처리 중…"
                      : cashDifference === 0
                        ? `충전금·쿠폰 ${won(safeWalletUse)}으로 바로 결제`
                        : safeWalletUse === 0
                          ? `${won(cashDifference)} 현금·카드 결제 진행`
                          : `잔액 ${won(safeWalletUse)} + 추가 ${won(cashDifference)} 결제`}
                  </button>
                ) : (
                  <div className="mt-4 space-y-2.5 rounded-xl border border-[#bcd3f8] bg-white p-3.5">
                    <p className="text-[14px] font-bold text-[#1843ad]">
                      추가 결제 {won(pendingOrder.cash_amount)} 승인 대기 중 (승인 시 잔액 {won(pendingOrder.coupon_used)} 동시 차감)
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={orderBusy}
                        onClick={() => void handleConfirmPendingOrder()}
                        className="min-h-11 flex-1 rounded-lg bg-[#2158dc] text-[15px] font-extrabold text-white"
                      >
                        {orderBusy ? "확정 중…" : "테스트 결제 승인 완료"}
                      </button>
                      <button
                        type="button"
                        disabled={orderBusy}
                        onClick={() => setPendingOrder(null)}
                        className="min-h-11 rounded-lg border border-[#cbd6e6] px-4 text-[14px] font-bold text-[#45556e]"
                      >
                        취소
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 4. 서비스별 안내표 + 최근 이용 내역 */}
        <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_1.4fr]">
          <section aria-labelledby="pricing-title">
            <h2
              id="pricing-title"
              className="flex items-center gap-2.5 text-[22px] font-extrabold text-[#10203e]"
            >
              <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
              서비스별 차감 안내
            </h2>
            <p className="mt-2 text-[15px] text-[#52627a]">
              만세력 등록·수정·삭제는 무료이며, 아래 금액은 관리자 설정에 따라 변경될 수 있어요.
            </p>
            <div className="mt-4 overflow-hidden rounded-2xl border border-[#dce5f2]">
              <table className="w-full border-collapse text-left text-[15.5px]">
                <thead className="bg-[#f5f8fe] text-[#52627a]">
                  <tr>
                    <th className="px-4 py-3 font-bold">서비스</th>
                    <th className="px-4 py-3 text-right font-bold">1회 열람 차감</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8eef7]">
                  {readingPricing.map((row) => (
                    <tr key={row.service_code} className="bg-white">
                      <td className="px-4 py-3 font-bold text-[#10203e]">{row.label}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-[#1843ad]">
                        {row.price === 0 ? "무료 (가격 준비 중)" : won(row.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="ledger-title">
            <h2
              id="ledger-title"
              className="flex items-center gap-2.5 text-[22px] font-extrabold text-[#10203e]"
            >
              <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
              최근 충전 · 사용 내역
            </h2>
            {transactions.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f6f8fc] px-5 py-8 text-center text-[16px] text-[#52627a]">
                아직 충전 및 이용 내역이 없어요.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#e6ecf5] rounded-2xl border border-[#dce5f2] bg-white">
                {transactions.map((tx) => {
                  const totalDelta = tx.paid_delta + tx.bonus_delta;
                  const badge = TX_BADGE[tx.tx_type] || {
                    label: tx.tx_type,
                    cls: "bg-[#f2f4f8] text-[#45556e]",
                  };
                  return (
                    <li
                      key={tx.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-extrabold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <strong className="text-[16px] font-bold text-[#10203e]">
                            {tx.description}
                          </strong>
                        </div>
                        <p className="mt-1 text-[13.5px] text-[#66768f]">
                          {dateTimeFormat.format(new Date(tx.created_at))} · 잔액{" "}
                          {won(tx.paid_balance_after + tx.bonus_balance_after)}
                        </p>
                      </div>
                      <span
                        className={[
                          "text-[18px] font-black tabular-nums",
                          totalDelta >= 0 ? "text-[#1843ad]" : "text-[#a62b46]",
                        ].join(" ")}
                      >
                        {totalDelta >= 0 ? `+${won(totalDelta)}` : `-${won(Math.abs(totalDelta))}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {orders.length > 0 && (
              <div className="mt-6">
                <h3 className="text-[17px] font-extrabold text-[#10203e]">최근 부적 결제 내역</h3>
                <ul className="mt-3 divide-y divide-[#e6ecf5] rounded-2xl border border-[#dce5f2] bg-white">
                  {orders.slice(0, 5).map((order) => (
                    <li
                      key={order.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[15px]"
                    >
                      <div>
                        <strong className="font-bold text-[#10203e]">{order.product_name}</strong>
                        <span className="ml-2 rounded-full bg-[#f0f5ff] px-2.5 py-0.5 text-[12.5px] font-bold text-[#1843ad]">
                          {METHOD_LABEL[order.payment_method] || order.payment_method}
                        </span>
                        <p className="mt-0.5 text-[13px] text-[#66768f]">
                          충전금·쿠폰 {won(order.coupon_used)} · 추가결제 {won(order.cash_amount)} · 상태:{" "}
                          {order.status === "paid" ? "결제 완료" : order.status}
                        </p>
                      </div>
                      <strong className="text-[16px] font-extrabold text-[#10203e]">
                        {won(order.total_amount)}
                      </strong>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}