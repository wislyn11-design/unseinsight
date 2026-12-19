"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { notifyWalletUpdated } from "@/app/lib/billing/wallet-client";

const won = (v) => `${Number(v || 0).toLocaleString("ko-KR")}원`;

export default function PersonalTalismanOfferPage() {
  const params = useParams();
  const code = typeof params?.code === "string" ? params.code : "";

  const [offer, setOffer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [talismanImg, setTalismanImg] = useState("");
  const [imgLoading, setImgLoading] = useState(false);

  const [walletState, setWalletState] = useState("loading"); // loading | authed | guest
  const [wallet, setWallet] = useState(null);
  const [walletUseInput, setWalletUseInput] = useState(0);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const loadOffer = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/fortune/talisman/offer/${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error(json?.error || "도착한 맞춤 부적을 찾을 수 없습니다.");
      }
      setOffer(json.offer);
    } catch (err) {
      setError(err instanceof Error ? err.message : "부적 정보를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [code]);

  const loadWallet = useCallback(async (offerPrice) => {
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
      setWalletUseInput(Math.min(Number(json.wallet?.totalBalance || 0), Number(offerPrice || 0)));
    } catch {
      setWalletState("guest");
    }
  }, []);

  useEffect(() => {
    void loadOffer();
  }, [loadOffer]);

  useEffect(() => {
    if (offer) {
      void loadWallet(offer.price);
    }
  }, [offer, loadWallet]);

  const isUnlocked = Boolean(offer && offer.status === "paid");

  // 부적 이미지 합성 로드 (미결제 유료 부적은 워터마크 preview, 결제 완료 시 고화질 원본)
  useEffect(() => {
    if (!offer) return;
    let cancelled = false;
    let objectUrl = "";

    const renderImage = async () => {
      setImgLoading(true);
      try {
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId: "2027-01",
            hanja: offer.hanja_text || "吉",
            allowTextGlyph: true,
            variant: isUnlocked || offer.price === 0 ? "download" : "preview",
            dateLabel: offer.date_label || "",
            quote: offer.quote || "",
            ...(offer.background_url
              ? { backgroundUrl: offer.background_url, theme: "custom" }
              : { theme: offer.template_theme || "bg-talisman1" }),
            ...(offer.hanja_image_url ? { hanjaImageUrl: offer.hanja_image_url } : {}),
            ...(offer.seal_enabled && offer.seal_url
              ? {
                  sealUrl: offer.seal_url,
                  sealX: offer.seal_x,
                  sealY: offer.seal_y,
                  sealSize: offer.seal_size,
                }
              : {}),
          }),
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setTalismanImg(objectUrl);
      } catch {
        if (!cancelled) setTalismanImg("");
      } finally {
        if (!cancelled) setImgLoading(false);
      }
    };

    void renderImage();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [offer, isUnlocked]);

  const finalizeOffer = async (orderId = null) => {
    let livingTalismanId = null;

    // 살아있는 부적 옵션이 켜져 있고 유료 결제 주문이 있으면 30일 처방 활성화 시도
    if (offer.is_living_talisman && orderId) {
      try {
        const now = new Date();
        const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const actRes = await fetch("/api/fortune/talisman/activate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId,
            recipientName: offer.recipient_name,
            monthId,
            hanja: (offer.hanja_text || "榮").slice(0, 1),
            theme: offer.template_theme || "bg-talisman1",
            cautionTitle: offer.title,
            cautionDetail: offer.dosa_message || offer.quote || offer.subtitle,
            sajuSummary: `${offer.recipient_name}님 1:1 도사 맞춤 부적`,
          }),
        });
        const actJson = await actRes.json().catch(() => null);
        if (actRes.ok && actJson?.talismanId) {
          livingTalismanId = actJson.talismanId;
        }
      } catch {
        // 활성화 실패해도 1:1 부적 수령 및 고화질 저장은 정상 완료
      }
    }

    const doneRes = await fetch(`/api/fortune/talisman/offer/${encodeURIComponent(code)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, livingTalismanId }),
    });
    const doneJson = await doneRes.json().catch(() => null);
    if (!doneRes.ok || doneJson?.success !== true) {
      throw new Error(doneJson?.error || "부적 수령 완료 처리에 실패했습니다.");
    }

    setOffer(doneJson.offer);
    setPendingOrder(null);
    setNotice("맞춤 부적 수령이 완료되었습니다! 아래 버튼으로 고화질 부적을 스마트폰에 저장해 보세요.");
    await loadWallet(doneJson.offer.price);
  };

  const handlePayOrClaim = async () => {
    if (!offer || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      // 무료 증정 부적
      if (offer.price <= 0) {
        await finalizeOffer(null);
        return;
      }

      const maxUsable = Math.min(Number(wallet?.totalBalance || 0), offer.price);
      const couponToUse = Math.max(0, Math.min(walletUseInput, maxUsable));

      const res = await fetch("/api/billing/talisman-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          productCode: "talisman_custom",
          productName: `${offer.recipient_name}님 · ${offer.title}`,
          couponToUse,
          overrideAmount: offer.price,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error(json?.error || "결제 요청을 처리하지 못했습니다.");
      }

      if (json.order?.status === "paid") {
        await finalizeOffer(json.order.order_id);
      } else {
        setPendingOrder(json.order);
        setNotice(
          `추가 결제 금액 ${won(json.order.cash_amount)}을 승인하시면 즉시 고화질 부적이 열립니다.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "결제 처리 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPendingOrder = async () => {
    if (!pendingOrder || busy) return;
    setBusy(true);
    setError("");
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
      await finalizeOffer(pendingOrder.order_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "결제 확정 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadHighRes = async () => {
    if (!offer || downloading) return;
    setDownloading(true);
    setError("");
    try {
      const res = await fetch("/api/fortune/talisman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthId: "2027-01",
          hanja: offer.hanja_text || "吉",
          allowTextGlyph: true,
          variant: "download",
          dateLabel: offer.date_label || "",
          quote: offer.quote || "",
          ...(offer.background_url
            ? { backgroundUrl: offer.background_url, theme: "custom" }
            : { theme: offer.template_theme || "bg-talisman1" }),
          ...(offer.hanja_image_url ? { hanjaImageUrl: offer.hanja_image_url } : {}),
          ...(offer.seal_enabled && offer.seal_url
            ? {
                sealUrl: offer.seal_url,
                sealX: offer.seal_x,
                sealY: offer.seal_y,
                sealSize: offer.seal_size,
              }
            : {}),
        }),
      });
      if (!res.ok) throw new Error("고화질 부적을 저장하지 못했습니다.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `운세인사이트_${offer.recipient_name}_맞춤부적.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "이미지 저장에 실패했습니다.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <main style={{ minHeight: "100vh", background: "#f7f4ec", display: "grid", placeItems: "center", padding: 24 }}>
        <p style={{ fontSize: 18, fontWeight: 700, color: "#1c2b25" }}>도사님이 보내신 맞춤 부적을 열고 있습니다…</p>
      </main>
    );
  }

  if (!offer) {
    return (
      <main style={{ minHeight: "100vh", background: "#f7f4ec", display: "grid", placeItems: "center", padding: 24 }}>
        <div style={{ maxWidth: 460, width: "100%", padding: 28, borderRadius: 20, background: "#ffffff", border: "1px solid #e4dccd", textAlign: "center" }}>
          <h1 style={{ margin: "0 0 10px", fontSize: 22, fontWeight: 800, color: "#182621" }}>부적을 찾을 수 없습니다</h1>
          <p style={{ margin: "0 0 20px", fontSize: 16, color: "#505d57" }}>{error || "링크가 잘못되었거나 만료되었습니다."}</p>
          <Link href="/home" style={{ display: "inline-block", padding: "12px 22px", borderRadius: 12, background: "#152c25", color: "#ffffff", fontWeight: 700, textDecoration: "none" }}>
            운세인사이트 홈으로
          </Link>
        </div>
      </main>
    );
  }

  const totalBalance = Number(wallet?.totalBalance || 0);
  const safeUse = Math.max(0, Math.min(walletUseInput, Math.min(totalBalance, offer.price)));
  const cashDiff = Math.max(0, offer.price - safeUse);

  return (
    <main style={{ minHeight: "100vh", background: "#f6f2e8", color: "#15211d", padding: "28px 16px 60px" }}>
      <div style={{ maxWidth: 940, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
          <Link href="/home" style={{ fontSize: 16, fontWeight: 800, color: "#152c25", textDecoration: "none" }}>
            ☉ 운세인사이트
          </Link>
          <Link href="/mypage" style={{ fontSize: 15, fontWeight: 700, color: "#3d4f47", textDecoration: "underline" }}>
            마이페이지로 이동
          </Link>
        </div>

        <section
          style={{
            borderRadius: 24,
            background: "#faf7f0",
            border: "1px solid #e3dac8",
            padding: "26px 24px 32px",
            boxShadow: "0 18px 46px rgba(15, 25, 21, 0.08)",
          }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 28, alignItems: "center" }}>
            {/* 왼쪽: 9:16 부적 이미지 */}
            <div style={{ maxWidth: 340, width: "100%", margin: "0 auto" }}>
              <div
                style={{
                  aspectRatio: "9 / 16",
                  width: "100%",
                  borderRadius: 20,
                  overflow: "hidden",
                  background: "#141310",
                  border: "1px solid #d7cebd",
                  boxShadow: "0 16px 34px rgba(15, 22, 19, 0.2)",
                }}
              >
                {imgLoading || !talismanImg ? (
                  <div style={{ height: "100%", display: "grid", placeItems: "center", color: "#e8d4aa", fontWeight: 700 }}>
                    맞춤 부적 준비 중…
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={talismanImg} alt={offer.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                )}
              </div>
              {!isUnlocked && offer.price > 0 && (
                <p style={{ margin: "10px 0 0", textAlign: "center", fontSize: 14, color: "#5d6862" }}>
                  결제 완료 즉시 워터마크 없는 고화질 원본(1080×1920)이 열립니다.
                </p>
              )}
            </div>

            {/* 오른쪽: 도사님 메시지 + 결제 / 다운로드 카드 */}
            <div>
              <span
                style={{
                  display: "inline-block",
                  padding: "5px 12px",
                  borderRadius: 999,
                  background: isUnlocked ? "#e2f5ec" : "#efe7d6",
                  color: isUnlocked ? "#115e43" : "#6c4f1d",
                  fontSize: 14,
                  fontWeight: 800,
                }}
              >
                {isUnlocked ? "수령 완료 · 저장 가능" : `${offer.recipient_name}님께 도착한 1:1 맞춤 부적`}
              </span>

              <h1 style={{ margin: "14px 0 10px", fontSize: 26, fontWeight: 900, lineHeight: 1.38, color: "#15211d" }}>
                오직 {offer.recipient_name}님만을 위해 빚은
                <br />
                {offer.title}
              </h1>

              {offer.subtitle && (
                <p style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700, color: "#2d433a" }}>
                  {offer.subtitle}
                </p>
              )}

              {offer.dosa_message && (
                <div
                  style={{
                    margin: "14px 0",
                    padding: "14px 16px",
                    borderRadius: 14,
                    background: "#ffffff",
                    border: "1px solid #e6dece",
                    fontSize: 15.5,
                    lineHeight: 1.65,
                    color: "#36423d",
                    whiteSpace: "pre-line",
                  }}
                >
                  {offer.dosa_message}
                </div>
              )}

              {error && (
                <p style={{ margin: "12px 0", padding: "12px 14px", borderRadius: 12, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontWeight: 700, fontSize: 15 }}>
                  {error}
                </p>
              )}
              {notice && (
                <p style={{ margin: "12px 0", padding: "12px 14px", borderRadius: 12, background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", fontWeight: 700, fontSize: 15 }}>
                  {notice}
                </p>
              )}

              {/* 결제 / 수령 박스 */}
              <div style={{ marginTop: 18, padding: "20px 22px", borderRadius: 18, background: "#ffffff", border: "1px solid #dfd7c7" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, paddingBottom: 14, borderBottom: "1px solid #eee8dc" }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 800 }}>{offer.title}</div>
                    <div style={{ fontSize: 14.5, color: "#58645e", marginTop: 2 }}>
                      스마트폰 잠금화면 고화질 (1080×1920) · {offer.duration_days}일
                    </div>
                  </div>
                  <strong style={{ fontSize: 23, fontWeight: 900, color: "#152c25", whiteSpace: "nowrap" }}>
                    {offer.price > 0 ? won(offer.price) : "무료 증정"}
                  </strong>
                </div>

                {offer.status === "cancelled" || offer.status === "expired" ? (
                  <p style={{ margin: "16px 0 0", fontSize: 16, fontWeight: 700, color: "#991b1b" }}>
                    이 맞춤 부적은 취소되었거나 기한이 만료되었습니다.
                  </p>
                ) : isUnlocked ? (
                  <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={() => void handleDownloadHighRes()}
                      style={{
                        width: "100%",
                        minHeight: 54,
                        borderRadius: 12,
                        border: 0,
                        background: "#152c25",
                        color: "#ffffff",
                        fontSize: 17,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {downloading ? "고화질 이미지 준비 중…" : "고화질 맞춤 부적 저장하기 (PNG)"}
                    </button>
                    {offer.living_talisman_id && (
                      <Link
                        href={`/fortune/talisman/${offer.living_talisman_id}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          minHeight: 48,
                          borderRadius: 12,
                          border: "1px solid #cfc6b5",
                          background: "#faf7f0",
                          color: "#152c25",
                          fontSize: 16,
                          fontWeight: 800,
                          textDecoration: "none",
                        }}
                      >
                        30일 매일 처방 부적 열기 →
                      </Link>
                    )}
                  </div>
                ) : walletState === "loading" ? (
                  <p style={{ margin: "16px 0 0", fontSize: 15.5, color: "#55615b" }}>계정 및 잔액을 확인하고 있습니다…</p>
                ) : walletState === "guest" ? (
                  <div style={{ marginTop: 16 }}>
                    <p style={{ margin: "0 0 12px", fontSize: 15.5, color: "#3d4742", lineHeight: 1.55 }}>
                      로그인하시면 보유 잔액으로 바로 결제하고, 언제든 마이페이지에서 부적을 다시 저장하실 수 있습니다.
                    </p>
                    <Link
                      href="/mypage#wallet"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: "100%",
                        minHeight: 54,
                        borderRadius: 12,
                        background: "#152c25",
                        color: "#ffffff",
                        fontSize: 17,
                        fontWeight: 800,
                        textDecoration: "none",
                      }}
                    >
                      로그인하고 부적 받기
                    </Link>
                  </div>
                ) : (
                  <div style={{ marginTop: 16 }}>
                    {offer.price > 0 && (
                      <div style={{ display: "grid", gap: 6, marginBottom: 14, fontSize: 15.5 }}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <span style={{ color: "#4c5852", fontWeight: 600 }}>내 보유 잔액</span>
                          <strong style={{ fontSize: 18, color: "#152c25" }}>{won(totalBalance)}</strong>
                        </div>
                        <div style={{ color: "#55605a", fontSize: 14.5 }}>
                          {cashDiff === 0
                            ? `보유 잔액으로 전액 결제됩니다 (결제 후 잔액 ${won(totalBalance - safeUse)})`
                            : `보유 잔액 ${won(safeUse)} 사용 + 추가 결제 ${won(cashDiff)}`}
                        </div>
                      </div>
                    )}

                    {!pendingOrder ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePayOrClaim()}
                        style={{
                          width: "100%",
                          minHeight: 54,
                          borderRadius: 12,
                          border: 0,
                          background: "#152c25",
                          color: "#ffffff",
                          fontSize: 17,
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        {busy
                          ? "처리 중…"
                          : offer.price <= 0
                            ? "무료로 맞춤 부적 받기"
                            : cashDiff === 0
                              ? `${won(offer.price)} 결제하고 부적 받기`
                              : `잔액 ${won(safeUse)} + 추가 ${won(cashDiff)} 결제`}
                      </button>
                    ) : (
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmPendingOrder()}
                          style={{
                            flex: 1,
                            minHeight: 52,
                            borderRadius: 12,
                            border: 0,
                            background: "#152c25",
                            color: "#ffffff",
                            fontSize: 16,
                            fontWeight: 800,
                            cursor: "pointer",
                          }}
                        >
                          {busy ? "발급 중…" : "추가 결제 승인 및 부적 받기"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingOrder(null)}
                          style={{
                            minHeight: 52,
                            padding: "0 16px",
                            borderRadius: 12,
                            border: "1px solid #cfc6b5",
                            background: "#ffffff",
                            color: "#36403b",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          취소
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}