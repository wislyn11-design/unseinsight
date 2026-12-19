"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/app/components/layout/site-header";
import { notifyWalletUpdated } from "@/app/lib/billing/wallet-client";

const won = (v) => `${Number(v || 0).toLocaleString("ko-KR")}원`;

function getDiscountPercent(regular, sale) {
  if (!regular || regular <= sale) return 0;
  return Math.round(((regular - sale) / regular) * 100);
}

function formatCopy(template, vars) {
  return (template || "")
    .replaceAll("{name}", vars.name?.trim() || "당신")
    .replaceAll("{month}", String(vars.month ?? "이달"))
    .replaceAll("{element}", vars.element || "부족한 오행")
    .replaceAll("{hanja}", vars.hanja || "榮")
    .replaceAll("{days}", String(vars.days ?? 30));
}

export default function TalismanStoreDetailPage() {
  const params = useParams();
  const router = useRouter();
  const productId = typeof params?.id === "string" ? params.id : "";

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [slideIdx, setSlideIdx] = useState(0); // 0: 부적 원본, 1: 잠금화면 예시
  const [heroImg, setHeroImg] = useState("");
  const [heroLoading, setHeroLoading] = useState(false);

  const [activeTab, setActiveTab] = useState("info"); // info | reviews | qna
  const [shareToast, setShareToast] = useState("");

  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [walletState, setWalletState] = useState("loading");
  const [wallet, setWallet] = useState(null);
  const [walletUseInput, setWalletUseInput] = useState(0);
  const [editingWalletUse, setEditingWalletUse] = useState(false);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState("");
  const [payNotice, setPayNotice] = useState("");
  const [purchasedInfo, setPurchasedInfo] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const loadProduct = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/fortune/talisman/products?page=shop", {
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error("상품 정보를 불러오지 못했습니다.");
      }
      const found = (json.products || []).find(
        (p) => String(p.id) === productId || String(p.code) === productId,
      );
      if (!found) {
        throw new Error("해당 부적 상품을 찾을 수 없거나 판매가 종료되었습니다.");
      }
      setProduct(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : "상품 조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [productId]);

  const loadWallet = useCallback(async (targetPrice = 0) => {
    setWalletState("loading");
    try {
      const res = await fetch("/api/billing/wallet", { cache: "no-store" });
      if (res.status === 401) {
        setWalletState("guest");
        setWallet(null);
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        setWalletState("guest");
        return;
      }
      setWallet(json.wallet);
      notifyWalletUpdated(json.wallet);
      setWalletState("authed");
      if (targetPrice > 0) {
        setWalletUseInput(Math.min(Number(json.wallet?.totalBalance || 0), targetPrice));
      }
    } catch {
      setWalletState("guest");
    }
  }, []);

  useEffect(() => {
    void loadProduct();
  }, [loadProduct]);

  useEffect(() => {
    if (product) {
      void loadWallet(Number(product.sale_price || 0));
    }
  }, [product, loadWallet]);

  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    let objectUrl = "";

    const renderTalisman = async () => {
      setHeroLoading(true);
      try {
        const now = new Date();
        const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const bgUrl = product.background_url || product.image_url || "";
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId,
            hanja: product.default_hanja || "榮",
            allowTextGlyph: true,
            variant: purchasedInfo ? "download" : "preview",
            ...(bgUrl && !product.use_random_bg
              ? { backgroundUrl: bgUrl, theme: "custom" }
              : { theme: product.template_theme || "bg-talisman1" }),
            ...(!product.auto_hanja && product.hanja_image_url
              ? { hanjaImageUrl: product.hanja_image_url }
              : {}),
            ...(product.seal_enabled && product.seal_url
              ? {
                  sealUrl: product.seal_url,
                  sealX: product.seal_x ?? 50,
                  sealY: product.seal_y ?? 84,
                  sealSize: product.seal_size ?? 110,
                }
              : {}),
          }),
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setHeroImg(objectUrl);
      } catch {
        if (!cancelled) {
          setHeroImg(
            product.background_url ||
              product.image_url ||
              `/talisman/${product.template_theme || "bg-talisman1"}.png`,
          );
        }
      } finally {
        if (!cancelled) setHeroLoading(false);
      }
    };

    void renderTalisman();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [product, purchasedInfo]);

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${product?.name || "맞춤 부적"} | 운세인사이트`,
          text: product?.subtitle || "운세인사이트 살아있는 수호 부적을 확인해 보세요.",
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareToast("상품 링크가 클립보드에 복사되었습니다.");
      window.setTimeout(() => setShareToast(""), 2400);
    } catch {
      // 공유 취소 시 무시
    }
  };

  const completePurchase = async (orderId) => {
    let livingTalismanId = null;

    if (product?.is_living_talisman && orderId) {
      try {
        const now = new Date();
        const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const actRes = await fetch("/api/fortune/talisman/activate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId,
            recipientName: recipientName.trim() || "나",
            monthId,
            hanja: (product.default_hanja || "榮").slice(0, 1),
            theme: product.template_theme || "bg-talisman1",
            cautionTitle: product.name,
            cautionDetail: product.ai_theme_prompt || product.subtitle || product.description,
            sajuSummary: `${recipientName.trim() || "고객"}님 쇼핑몰 발급`,
          }),
        });
        const actJson = await actRes.json().catch(() => null);
        if (actRes.ok && actJson?.talismanId) {
          livingTalismanId = actJson.talismanId;
        }
      } catch {
        // 30일 활성화 실패해도 고화질 저장은 계속 진행
      }
    }

    setPurchasedInfo({ orderId, livingTalismanId });
    setPendingOrder(null);
    setPayNotice("결제가 완료되었습니다! 지금 바로 고화질 부적을 저장해 보세요.");
    await loadWallet(0);
  };

  const handleCreateOrder = async () => {
    if (!product || busy) return;
    setBusy(true);
    setPayError("");
    setPayNotice("");
    try {
      const price = Number(product.sale_price || 0);
      const maxUsable = Math.min(Number(wallet?.totalBalance || 0), price);
      const couponToUse = Math.max(0, Math.min(walletUseInput, maxUsable));

      const res = await fetch("/api/billing/talisman-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          productCode: product.code || "talisman_shop",
          productName: product.name,
          couponToUse,
          overrideAmount: price,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error(json?.error || "결제 요청을 처리하지 못했습니다.");
      }

      if (json.order?.status === "paid") {
        await completePurchase(json.order.order_id);
      } else {
        setPendingOrder(json.order);
        setPayNotice(
          `추가 결제 금액 ${won(json.order.cash_amount)}을 승인하시면 즉시 부적이 발급됩니다.`,
        );
      }
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "결제 처리 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPendingOrder = async () => {
    if (!pendingOrder || busy) return;
    setBusy(true);
    setPayError("");
    try {
      const res = await fetch("/api/billing/talisman-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          orderId: pendingOrder.order_id,
          pgProvider: "test_cash_pg",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error(json?.error || "결제 확정에 실패했습니다.");
      }
      await completePurchase(pendingOrder.order_id);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "결제 확정 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadHighRes = async () => {
    if (!product || downloading) return;
    setDownloading(true);
    setPayError("");
    try {
      const now = new Date();
      const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const bgUrl = product.background_url || product.image_url || "";
      const res = await fetch("/api/fortune/talisman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthId,
          hanja: product.default_hanja || "榮",
          allowTextGlyph: true,
          variant: "download",
          ...(bgUrl && !product.use_random_bg
            ? { backgroundUrl: bgUrl, theme: "custom" }
            : { theme: product.template_theme || "bg-talisman1" }),
          ...(!product.auto_hanja && product.hanja_image_url
            ? { hanjaImageUrl: product.hanja_image_url }
            : {}),
          ...(product.seal_enabled && product.seal_url
            ? {
                sealUrl: product.seal_url,
                sealX: product.seal_x ?? 50,
                sealY: product.seal_y ?? 84,
                sealSize: product.seal_size ?? 110,
              }
            : {}),
        }),
      });
      if (!res.ok) throw new Error("고화질 부적을 저장하지 못했습니다.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `운세인사이트_${product.name}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "이미지 저장에 실패했습니다.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <>
        <SiteHeader />
        <main className="min-h-screen bg-[#070b14] px-4 py-24 text-center text-[17px] font-bold text-[#c5cbd8]">
          맞춤 부적 상세 정보를 불러오고 있습니다…
        </main>
      </>
    );
  }

  if (!product) {
    return (
      <>
        <SiteHeader />
        <main className="min-h-screen bg-[#070b14] px-4 py-24 text-center text-[#f8f5ee]">
          <div className="mx-auto max-w-[460px] rounded-2xl border border-white/10 bg-[#0f1628] p-8 shadow-xl">
            <h1 className="text-[21px] font-extrabold">부적을 찾을 수 없습니다</h1>
            <p className="mt-2 text-[15px] text-[#8b95ad]">{error}</p>
            <Link
              href="/store"
              className="mt-6 inline-block rounded-xl bg-gradient-to-r from-[#e7c675] to-[#c89432] px-6 py-3 text-[15px] font-extrabold text-[#121622]"
            >
              쇼핑몰 목록으로 돌아가기
            </Link>
          </div>
        </main>
      </>
    );
  }

  const discount = getDiscountPercent(product.regular_price, product.sale_price);
  const price = Number(product.sale_price || 0);
  const totalBalance = Number(wallet?.totalBalance || 0);
  const safeWalletUse = Math.max(0, Math.min(walletUseInput, Math.min(totalBalance, price)));
  const cashDiff = Math.max(0, price - safeWalletUse);

  const formattedHeadline = formatCopy(
    product.modal_headline || "오직 {name}님의 소원을 담아 빚은\n{days}일 살아있는 맞춤 부적",
    { name: recipientName || "당신", days: product.duration_days || 30, hanja: product.default_hanja || "榮" },
  );
  const formattedDesc = formatCopy(
    product.description || product.subtitle || "스마트폰 잠금화면 고화질 원본과 매일 아침 바뀌는 마음 처방이 함께 제공됩니다.",
    {
      name: recipientName || "당신",
      month: new Date().getMonth() + 1,
      element: "부족한 오행",
      hanja: product.default_hanja || "榮",
      days: product.duration_days || 30,
    },
  );

  const renderCheckoutBox = () => (
    <div className="space-y-4">
      {payError && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-[14px] font-bold text-rose-300">
          {payError}
        </p>
      )}
      {payNotice && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-[14px] font-bold text-emerald-300">
          {payNotice}
        </p>
      )}

      {purchasedInfo ? (
        <div className="grid gap-3">
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadHighRes()}
            className="w-full rounded-xl bg-gradient-to-r from-[#e7c675] to-[#c89432] py-4 text-[16px] font-extrabold text-[#121622] shadow-lg transition hover:brightness-105"
          >
            {downloading ? "고화질 이미지 저장 중…" : "고화질 부적 이미지 저장하기 (PNG)"}
          </button>
          {purchasedInfo.livingTalismanId && (
            <Link
              href={`/fortune/talisman/${purchasedInfo.livingTalismanId}`}
              className="flex items-center justify-center rounded-xl border border-[#e6c26b]/40 bg-white/5 py-3.5 text-[15px] font-extrabold text-[#e6c26b]"
            >
              30일 매일 마음 처방 열기 →
            </Link>
          )}
        </div>
      ) : walletState === "guest" ? (
        <div className="space-y-3">
          <p className="text-[14.5px] leading-relaxed text-[#c5cbd8]">
            로그인하시면 보유 잔액으로 바로 결제하고 마이페이지에서 언제든 고화질 부적을 다시 저장할 수 있습니다.
          </p>
          <Link
            href="/mypage#wallet"
            className="flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#e7c675] to-[#c89432] py-4 text-[16px] font-extrabold text-[#121622]"
          >
            로그인하고 부적 발급받기
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label htmlFor="store-detail-recipient" className="block text-[13.5px] font-bold text-[#c5cbd8]">
              부적을 받으실 분 이름 (선택)
            </label>
            <input
              id="store-detail-recipient"
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="예: 홍길동 (비우면 본인 기준으로 발급)"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-[15px] text-white outline-none focus:border-[#e6c26b]"
            />
          </div>

          <div className="rounded-xl border border-white/10 bg-[#172038] p-4 text-[14.5px]">
            <div className="flex justify-between">
              <span className="text-[#c5cbd8]">결제 상품 금액</span>
              <strong className="text-white">{won(price)}</strong>
            </div>
            <div className="mt-2 flex justify-between">
              <span className="text-[#c5cbd8]">내 보유 잔액</span>
              <strong className="text-[#60a5fa]">
                {walletState === "loading" ? "조회 중…" : won(totalBalance)}
              </strong>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2.5 text-[13.5px] text-[#c5cbd8]">
              <span>
                {cashDiff === 0
                  ? `잔액 전액 결제 (결제 후 ${won(totalBalance - safeWalletUse)})`
                  : `잔액 ${won(safeWalletUse)} + 추가 결제 ${won(cashDiff)}`}
              </span>
              {totalBalance > 0 && (
                <button
                  type="button"
                  onClick={() => setEditingWalletUse((v) => !v)}
                  className="font-bold text-[#e6c26b] underline"
                >
                  금액 변경
                </button>
              )}
            </div>
            {editingWalletUse && (
              <input
                type="number"
                min={0}
                max={Math.min(totalBalance, price)}
                step={100}
                value={walletUseInput}
                onChange={(e) => setWalletUseInput(Math.max(0, Number(e.target.value) || 0))}
                className="mt-2 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-[14px] text-white"
              />
            )}
          </div>

          {!pendingOrder ? (
            <button
              type="button"
              disabled={busy || walletState === "loading"}
              onClick={() => void handleCreateOrder()}
              className="w-full rounded-xl bg-gradient-to-r from-[#e7c675] to-[#c89432] py-4 text-[16.5px] font-extrabold text-[#121622] shadow-lg transition hover:brightness-105"
            >
              {busy
                ? "결제 처리 중…"
                : cashDiff === 0
                  ? `${won(price)} 결제하고 부적 받기`
                  : `잔액 ${won(safeWalletUse)} + 추가 ${won(cashDiff)} 결제`}
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmPendingOrder()}
                className="flex-1 rounded-xl bg-gradient-to-r from-[#e7c675] to-[#c89432] py-4 text-[15.5px] font-extrabold text-[#121622]"
              >
                {busy ? "발급 중…" : "추가 결제 승인 및 발급"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingOrder(null)}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-4 text-[14.5px] font-bold text-[#c5cbd8]"
              >
                취소
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <SiteHeader />

      <main className="min-h-screen bg-[#070b14] pb-32 text-[#f8f5ee] lg:pb-16">
        {/* 상단 경로 내비게이션 바 */}
        <div className="border-b border-white/10 bg-[#0e1424]">
          <div className="mx-auto flex max-w-[1320px] items-center justify-between px-4 py-3.5 sm:px-8">
            <button
              type="button"
              onClick={() => router.push("/store")}
              className="inline-flex items-center gap-1.5 text-[15px] font-extrabold text-[#f8f5ee] hover:text-[#e6c26b]"
            >
              <span>←</span>
              <span>쇼핑몰 목록으로</span>
            </button>

            <div className="flex items-center gap-4 text-[14px] font-bold text-[#c5cbd8]">
              <Link href="/home" className="hover:text-white">운세인사이트 홈</Link>
              <Link href="/mypage" className="hover:text-white">내 부적함</Link>
            </div>
          </div>
        </div>

        {/* 메인 콘텐츠 (PC 2컬럼 / 모바일 1컬럼) */}
        <div className="mx-auto max-w-[1320px] px-4 pt-6 sm:px-8 sm:pt-8">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_420px]">
            {/* 왼쪽: 쇼케이스 + 상세 정보 탭 */}
            <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0f1628] shadow-2xl">
              <section
                className="relative overflow-hidden px-6 py-10 sm:py-12"
                style={{
                  background:
                    "radial-gradient(circle at 50% 42%, rgba(218, 169, 64, 0.22) 0%, #101b38 58%, #090f20 100%)",
                }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-20"
                >
                  <div className="h-[360px] w-[360px] rounded-full border-[14px] border-[#e8c984]" />
                </div>

                <div className="relative z-10 flex flex-col items-center">
                  {slideIdx === 0 ? (
                    <div className="aspect-[9/16] w-[225px] overflow-hidden rounded-xl border-2 border-[#d4af37] bg-[#151412] shadow-[0_22px_48px_rgba(0,0,0,0.65)] sm:w-[260px]">
                      {heroLoading || !heroImg ? (
                        <div className="flex h-full items-center justify-center text-[14px] font-bold text-[#f3d48b]">
                          부적 합성 중…
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={heroImg} alt={product.name} className="h-full w-full object-cover" />
                      )}
                    </div>
                  ) : (
                    <div className="relative aspect-[9/16] w-[225px] overflow-hidden rounded-[30px] border-[6px] border-[#181e2c] bg-[#151412] shadow-[0_22px_48px_rgba(0,0,0,0.65)] sm:w-[260px]">
                      {heroImg && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={heroImg} alt="잠금화면 예시" className="h-full w-full object-cover" />
                      )}
                      <div className="pointer-events-none absolute inset-x-0 top-6 text-center text-white drop-shadow">
                        <div className="text-[11px] font-semibold opacity-90">12월 17일 목요일</div>
                        <div className="text-[38px] font-bold leading-none tracking-tight">09:00</div>
                      </div>
                      <div className="pointer-events-none absolute inset-x-3 bottom-5 rounded-lg border border-amber-300/30 bg-black/60 px-3 py-2 text-center text-[11px] leading-snug text-[#fff7e8] backdrop-blur-sm">
                        매일 아침 나만의 AI 마음 처방이 새겨집니다
                      </div>
                    </div>
                  )}

                  <div className="mt-6 flex items-center gap-2">
                    {[
                      { idx: 0, label: "부적 원본 보기" },
                      { idx: 1, label: "잠금화면 예시" },
                    ].map((dot) => (
                      <button
                        key={dot.idx}
                        type="button"
                        onClick={() => setSlideIdx(dot.idx)}
                        className={`rounded-full px-4 py-1.5 text-[13px] font-extrabold transition ${
                          slideIdx === dot.idx
                            ? "bg-gradient-to-r from-[#e7c675] to-[#c89432] text-[#121622]"
                            : "bg-white/15 text-white hover:bg-white/25"
                        }`}
                      >
                        {dot.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* 모바일용 상품 타이틀/가격 헤더 */}
              <section className="border-b border-white/10 px-5 py-6 sm:px-8 lg:hidden">
                <div className="flex flex-wrap items-center gap-2">
                  {product.badge_text && (
                    <span className="rounded-full bg-gradient-to-r from-[#ebd083] to-[#c99535] px-2.5 py-0.5 text-[12px] font-extrabold text-[#121622]">
                      {product.badge_text}
                    </span>
                  )}
                  {product.is_living_talisman && (
                    <span className="rounded-full border border-[#e6c26b]/40 bg-[#e6c26b]/10 px-2.5 py-0.5 text-[12px] font-bold text-[#e6c26b]">
                      {product.duration_days || 30}일 매일 AI 마음 처방
                    </span>
                  )}
                </div>
                <h1 className="mt-3 text-[22px] font-black leading-snug text-white">
                  {product.name}
                </h1>
                {product.subtitle && (
                  <p className="mt-1.5 text-[15px] text-[#c5cbd8]">{product.subtitle}</p>
                )}
                <div className="mt-4 flex items-center justify-between">
                  <div className="flex items-baseline gap-2">
                    {discount > 0 && (
                      <span className="text-[22px] font-black text-rose-400">{discount}%</span>
                    )}
                    <strong className="text-[25px] font-black text-[#e6c26b]">{won(price)}</strong>
                    {product.regular_price > price && (
                      <span className="text-[15px] text-[#8b95ad] line-through">
                        {won(product.regular_price)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    className="rounded-full border border-white/15 px-3.5 py-2 text-[13.5px] font-bold text-[#c5cbd8]"
                  >
                    공유하기
                  </button>
                </div>
                {shareToast && (
                  <p className="mt-3 rounded-lg bg-white/10 px-3 py-2 text-[13px] font-bold text-[#e6c26b]">
                    {shareToast}
                  </p>
                )}
              </section>

              {/* 3단 고정 탭: 상품정보 / 후기 / 문의 */}
              <div className="sticky top-[74px] z-20 flex border-b border-white/10 bg-[#0f1628] px-5 sm:px-8">
                {[
                  { key: "info", label: "상품정보" },
                  { key: "reviews", label: "후기" },
                  { key: "qna", label: "문의" },
                ].map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`relative mr-8 py-4 text-[16px] transition ${
                        active ? "font-extrabold text-[#e6c26b]" : "font-semibold text-[#8b95ad]"
                      }`}
                    >
                      {tab.label}
                      {active && (
                        <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#e6c26b]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 탭 본문 */}
              <div className="px-5 py-7 sm:px-8">
                {activeTab === "info" && (
                  <div className="space-y-6">
                    <div className="rounded-2xl border border-[#e6c26b]/30 bg-[#141d33] p-6 sm:p-7">
                      <p className="text-[12.5px] font-extrabold tracking-widest text-[#e6c26b]">
                        UNSEINSIGHT SPECIAL TALISMAN
                      </p>
                      <h2 className="mt-2 whitespace-pre-line text-[21px] font-black leading-snug text-white">
                        {formattedHeadline}
                      </h2>
                      <p className="mt-3 text-[15.5px] leading-relaxed text-[#c5cbd8]">
                        {formattedDesc}
                      </p>

                      <div className="mt-6 grid gap-3.5 sm:grid-cols-3">
                        {[
                          ["01. 고화질 원본", "스마트폰 잠금화면에 딱 맞는 1080×1920 PNG 제공"],
                          ["02. 공식 인장 날인", "운세인사이트 정품 낙관이 선명하게 합성되어 발급"],
                          ["03. 매일 AI 처방", `${product.duration_days || 30}일간 매일 아침 오늘의 마음 처방 갱신`],
                        ].map(([t, d]) => (
                          <div key={t} className="rounded-xl border border-white/10 bg-[#0e1424] p-4">
                            <div className="text-[14.5px] font-extrabold text-[#e6c26b]">{t}</div>
                            <p className="mt-1 text-[13.5px] leading-relaxed text-[#c5cbd8]">{d}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-[#141d33] p-5">
                      <h3 className="text-[16px] font-extrabold text-white">발급 및 이용 안내</h3>
                      <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14.5px] leading-relaxed text-[#c5cbd8]">
                        <li><strong>결제하고 부적 받기</strong>를 누르면 보유 잔액 또는 결제가 즉시 처리됩니다.</li>
                        <li>결제 직후 워터마크 없는 <strong>1080×1920 고화질 부적 이미지</strong>를 다운로드할 수 있습니다.</li>
                        <li>스마트폰 잠금화면으로 설정하시고, 마이페이지 내 부적함에서 매일 새로운 마음 처방을 확인하세요.</li>
                      </ol>
                    </div>
                  </div>
                )}

                {activeTab === "reviews" && (
                  <div className="rounded-2xl border border-white/10 bg-[#141d33] px-6 py-14 text-center">
                    <p className="text-[16px] font-extrabold text-white">
                      아직 등록된 구매 후기가 없습니다.
                    </p>
                    <p className="mt-1.5 text-[14px] text-[#8b95ad]">
                      부적을 발급받으신 고객님의 소중한 첫 후기를 기다리고 있습니다.
                    </p>
                  </div>
                )}

                {activeTab === "qna" && (
                  <div className="space-y-3">
                    {[
                      [
                        "결제 후 부적은 어디서 다시 저장할 수 있나요?",
                        "결제 직후 화면에서 바로 다운로드할 수 있으며, 로그인하신 계정의 마이페이지에서도 언제든 다시 확인하고 저장하실 수 있습니다.",
                      ],
                      [
                        "30일 살아있는 처방 글귀는 어떻게 보나요?",
                        "발급 완료 후 제공되는 전용 부적 페이지 또는 마이페이지 내 부적함에서 매일 아침 새롭게 갱신되는 처방 글귀를 확인하실 수 있습니다.",
                      ],
                      [
                        "1:1로 내 사주에 딱 맞춘 별도 부적도 의뢰할 수 있나요?",
                        "네, 도사 1:1 상담을 통해 개인 사주와 고민에 맞춘 전용 부적을 별도로 제작·발송받으실 수 있습니다.",
                      ],
                    ].map(([q, a]) => (
                      <div key={q} className="rounded-xl border border-white/10 bg-[#141d33] p-4">
                        <p className="text-[15px] font-extrabold text-[#e6c26b]">Q. {q}</p>
                        <p className="mt-1.5 text-[14px] leading-relaxed text-[#c5cbd8]">{a}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 오른쪽(데스크톱): 고정 구매 카드 */}
            <aside className="hidden lg:sticky lg:top-[96px] lg:block">
              <div className="rounded-3xl border border-[#e6c26b]/25 bg-[#0f1628] p-6 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {product.badge_text && (
                      <span className="rounded-full bg-gradient-to-r from-[#ebd083] to-[#c99535] px-2.5 py-0.5 text-[12px] font-extrabold text-[#121622]">
                        {product.badge_text}
                      </span>
                    )}
                    {product.is_living_talisman && (
                      <span className="rounded-full border border-[#e6c26b]/40 bg-[#e6c26b]/10 px-2.5 py-0.5 text-[12px] font-bold text-[#e6c26b]">
                        {product.duration_days || 30}일 매일 AI 처방
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    className="rounded-full border border-white/15 px-3 py-1 text-[12.5px] font-bold text-[#c5cbd8] hover:bg-white/10"
                  >
                    공유
                  </button>
                </div>

                <h1 className="mt-3.5 text-[22px] font-black leading-snug text-white">
                  {product.name}
                </h1>
                {product.subtitle && (
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#c5cbd8]">
                    {product.subtitle}
                  </p>
                )}

                <div className="mt-5 flex items-baseline gap-2 border-b border-white/10 pb-5">
                  {discount > 0 && (
                    <span className="text-[22px] font-black text-rose-400">{discount}%</span>
                  )}
                  <strong className="text-[26px] font-black text-[#e6c26b]">{won(price)}</strong>
                  {product.regular_price > price && (
                    <span className="text-[15px] text-[#8b95ad] line-through">
                      {won(product.regular_price)}
                    </span>
                  )}
                </div>

                {shareToast && (
                  <p className="mt-3 rounded-lg bg-white/10 px-3 py-2 text-[13px] font-bold text-[#e6c26b]">
                    {shareToast}
                  </p>
                )}

                <div className="mt-5">{renderCheckoutBox()}</div>
              </div>
            </aside>
          </div>
        </div>

        {/* 모바일 전용 하단 고정 구매 바 */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-[#0e1424]/95 backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-[760px] items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-[12px] font-semibold text-[#8b95ad]">결제 금액</div>
              <strong className="text-[20px] font-black text-[#e6c26b]">{won(price)}</strong>
            </div>
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="flex-1 max-w-[320px] rounded-xl bg-gradient-to-r from-[#e7c675] to-[#c89432] py-3.5 text-[16px] font-extrabold text-[#121622] shadow-sm"
            >
              {purchasedInfo ? "고화질 부적 다시 저장하기" : `${won(price)} 부적 발급받기`}
            </button>
          </div>
        </div>

        {/* 모바일 전용 결제 바텀시트 */}
        {mobileSheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setMobileSheetOpen(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 lg:hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[540px] rounded-t-3xl border-t border-[#e6c26b]/30 bg-[#101729] p-6 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3.5">
                <h2 className="text-[18px] font-extrabold text-white">
                  {purchasedInfo ? "맞춤 부적 발급 완료" : "부적 발급 · 결제 확인"}
                </h2>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-[13.5px] font-bold text-[#c5cbd8]"
                >
                  닫기
                </button>
              </div>
              {renderCheckoutBox()}
            </div>
          </div>
        )}
      </main>
    </>
  );
}