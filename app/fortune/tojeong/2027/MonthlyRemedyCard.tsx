"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { notifyWalletUpdated } from "@/app/lib/billing/wallet-client";
import { readActiveSajuChart } from "@/app/lib/saju/chart-storage";
import styles from "./MonthlyRemedyCard.module.css";
import holo from "./TalismanHologram.module.css";
import { formatPersonalizedCopy, getServiceCopyTemplate } from "@/app/lib/talisman/service-copy";


const won = new Intl.NumberFormat("ko-KR");

const elements = ["목", "화", "토", "금", "수"] as const;
const elementNames = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };
const missionTitles: Partial<Record<string, string>> = {
  COST: "큰 지출은 하루 뒤에 결정하기",
  LOSS: "큰 지출은 하루 뒤에 결정하기",
  SPEECH: "민감한 말은 보내기 전에 한 번 읽기",
  CHANGE: "달라진 약속은 글로 확인하기",
  MOVE: "이동 전 경로와 시간 확인하기",
};
type Element = (typeof elements)[number];

export type MonthlyRemedyData = {
  monthId: string;
  elementCounts: Record<Element, number>;
  lackingElement: Element;
  primaryCaution: { code?: string; label: string } | null;
  remedy: {
    hanja: string;
    hanjaReading: string;
    hanjaMeaning: string;
    palette: { bg: string; accent: string; text: string };
    freeMission: string;
    paidTalismanCopy: string;
    basisSummary: string;
  };
};

type AdminTalismanProduct = {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  description: string;
  image_mode: string;
  template_theme: string;
  default_hanja: string;
  auto_hanja: boolean;
  image_url: string;
  background_url: string;
  hanja_image_url: string;
  use_random_bg: boolean;
  regular_price: number;
  sale_price: number;
  duration_days: number;
  is_living_talisman: boolean;
  ai_theme_prompt: string;

  modal_headline?: string;
  seal_enabled?: boolean;
  seal_url?: string;
  seal_x?: number;
  seal_y?: number;
  seal_size?: number;

};

type WalletSnapshot = {
  paidBalance: number;
  bonusBalance: number;
  totalBalance: number;
};

type PendingOrder = {
  order_id: string;
  status: string;
  payment_method: "coupon" | "cash" | "mixed";
  total_amount: number;
  coupon_used: number;
  cash_amount: number;
};

async function fetchTalisman(payload: string, signal?: AbortSignal) {
  const response = await fetch("/api/fortune/talisman", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: payload,
  });
  if (!response.ok || !response.headers.get("Content-Type")?.startsWith("image/png")) {
    throw new Error("PNG response unavailable");
  }
  const theme = response.headers.get("X-Talisman-Template");
  if (!theme || !/^(bg-talisman[1-5]|custom)$/.test(theme)) {
    throw new Error("Talisman background unavailable");
  }
  return { blob: await response.blob(), theme };
}

export default function MonthlyRemedyCard({ data }: { data: MonthlyRemedyData }) {
  const router = useRouter();
  const titleId = useId();
  const headingId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [image, setImage] = useState<{ key: string; url: string; theme: string } | { key: string; error: true }>();

  // 관리자 페이지에서 등록한 토정비결 부적 상품 정보
  const [adminProduct, setAdminProduct] = useState<AdminTalismanProduct | null>(null);
  const [productLoaded, setProductLoaded] = useState(false);

  // 부적 결제 및 살아있는 부적 활성화 상태
  const [walletState, setWalletState] = useState<"idle" | "loading" | "authed" | "guest">("idle");
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [productCode, setProductCode] = useState("talisman_custom");
  const [productPrice, setProductPrice] = useState(2900);
  const [walletUseInput, setWalletUseInput] = useState(0);
  const [showCustomSplit, setShowCustomSplit] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(null);
  const [payError, setPayError] = useState("");
  const [payNotice, setPayNotice] = useState("");
  const [activatedUrl, setActivatedUrl] = useState("");

  const { remedy, elementCounts, lackingElement, primaryCaution } = data;
  const month = Number(data.monthId.slice(-2));
  const max = Math.max(1, ...Object.values(elementCounts));
  const talismanLabel = `${remedy.hanja}(${remedy.hanjaReading})`;
  const missionSteps = remedy.freeMission.trim().split(/(?<=[.!?。！？])\s+/u);
  const missionTitle = missionTitles[primaryCaution?.code ?? ""];

  
// 1. 관리자가 설정한 '토정비결 자동 부적 규칙' 최우선 조회 (미설정 시 상품 DB 폴백)
useEffect(() => {
  let active = true;
  async function loadAdminTalisman() {
    try {
      const autoRes = await fetch(
        `/api/fortune/talisman/auto-rule?service=tojeong&element=${encodeURIComponent(lackingElement)}`,
        { cache: "no-store" },
      );
      const autoJson = await autoRes.json().catch(() => null);
      if (active && autoRes.ok && autoJson?.success === true && autoJson.rule) {
        setAdminProduct(autoJson.rule);
        return;
      }

      const res = await fetch("/api/fortune/talisman/products?page=tojeong", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (active && res.ok && json?.success === true && Array.isArray(json.products) && json.products.length > 0) {
        setAdminProduct(json.products[0]);
      }
    } finally {
      if (active) setProductLoaded(true);
    }
  }
  void loadAdminTalisman();
  return () => {
    active = false;
  };
}, [lackingElement]);



  // 관리자가 등록한 설정에 맞춰 배경/한자 요청 객체 구성
  const request = useMemo(() => {
    const autoHanja = adminProduct ? adminProduct.auto_hanja : true;
    const hanja = autoHanja ? remedy.hanja : adminProduct?.default_hanja || remedy.hanja;
    const bgUrl = adminProduct ? (adminProduct.background_url || adminProduct.image_url || "") : "";
    const hanjaImgUrl = !autoHanja && adminProduct?.hanja_image_url ? adminProduct.hanja_image_url : "";
    const useRandomBg = adminProduct ? Boolean(adminProduct.use_random_bg) : true;

    return {
      monthId: data.monthId,
      hanja,
      ...(bgUrl && !useRandomBg
        ? { backgroundUrl: bgUrl, theme: "custom" }
        : !useRandomBg && adminProduct?.template_theme
          ? { theme: adminProduct.template_theme }
          : {}),
      ...(hanjaImgUrl ? { hanjaImageUrl: hanjaImgUrl } : {}),
    };
  }, [adminProduct, data.monthId, remedy.hanja]);

  const payload = useMemo(() => JSON.stringify({ ...request, variant: "preview" }), [request]);
  const imageKey = `${attempt}:${payload}`;
  const currentImage = image?.key === imageKey && "url" in image ? image : undefined;
  const previewError = image?.key === imageKey && "error" in image;

  useEffect(() => {
    if (!productLoaded) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    async function loadImage() {
      try {
        const { blob, theme } = await fetchTalisman(payload, controller.signal);
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setImage({ key: imageKey, url: objectUrl, theme });
      } catch {
        if (!controller.signal.aborted) setImage({ key: imageKey, error: true });
      }
    }
    void loadImage();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [productLoaded, imageKey, payload]);

  // 미리보기 창을 열 때 지갑 잔액과 결제 단가 조회
  const loadWalletSnapshot = useCallback(async () => {
    setWalletState("loading");
    setPayError("");
    try {
      const res = await fetch("/api/billing/wallet", { cache: "no-store" });
      if (res.status === 401) {
        setWalletState("guest");
        setWallet(null);
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== true) {
        throw new Error(json?.error || "잔액 정보를 불러오지 못했습니다.");
      }

      const w: WalletSnapshot = json.wallet;
      setWallet(w);
      notifyWalletUpdated(w);
      setWalletState("authed");

      const row = (json.pricing || []).find(
        (item: { service_code?: string }) => item.service_code === "talisman_custom",
      );
      const price =
        adminProduct && Number(adminProduct.sale_price) > 0
          ? Number(adminProduct.sale_price)
          : row && Number(row.price) > 0
            ? Number(row.price)
            : 2900;
      if (row?.service_code) setProductCode(row.service_code);
      setProductPrice(price);
      setWalletUseInput(Math.min(Number(w?.totalBalance || 0), price));
    } catch {
      setWalletState("guest");
    }
  }, [adminProduct]);

  function openPreviewDialog() {
    setPayError("");
    setPayNotice("");
    setShowCustomSplit(false);
    dialog.current?.showModal();
    void loadWalletSnapshot();
  }

  // 결제 완료 후 30일 살아있는 부적 생성
  async function activateLivingTalisman(orderId: string) {
    const activeChart = readActiveSajuChart();
    const recipientName = activeChart?.birthProfile?.profileName?.trim() || "회원";
    const cautionTitle = primaryCaution
      ? `${month}월 ${primaryCaution.label} 방어 · ${request.hanja}(${remedy.hanjaReading})`
      : `${month}월 ${elementNames[lackingElement]} 보충 · ${request.hanja}(${remedy.hanjaReading})`;

    const activateRes = await fetch("/api/fortune/talisman/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId,
        sajuChartId: activeChart?.chartId || null,
        recipientName,
        monthId: data.monthId,
        hanja: request.hanja,
        theme: currentImage?.theme === "custom" ? "bg-talisman1" : currentImage?.theme || "bg-talisman1",
        cautionTitle,
        cautionDetail: [remedy.basisSummary, adminProduct?.ai_theme_prompt].filter(Boolean).join("\n"),
        sajuSummary: `${month}월 부족 오행: ${elementNames[lackingElement]} (${elementCounts[lackingElement]}개), 주의 흐름: ${primaryCaution?.label || "균형 유지"}`,
      }),
    });

    const activated = await activateRes.json().catch(() => null);
    if (!activateRes.ok || activated?.success !== true) {
      throw new Error(activated?.error || "부적 발급 처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.");
    }

    setActivatedUrl(activated.url || `/fortune/talisman/${activated.talismanId}`);
    setPayNotice(`${adminProduct?.duration_days || 30}일 살아있는 맞춤 부적이 준비되었습니다.`);
    await loadWalletSnapshot();
  }

  const totalBalance = wallet?.totalBalance ?? 0;
  const maxUsableBalance = Math.min(totalBalance, productPrice);
  const safeWalletUse = Math.max(0, Math.min(walletUseInput, maxUsableBalance));
  const cashDifference = Math.max(0, productPrice - safeWalletUse);
  const remainingAfterPay = Math.max(0, totalBalance - safeWalletUse);

  async function handleOrderTalisman() {
    if (orderBusy) return;
    setOrderBusy(true);
    setPayError("");
    setPayNotice("");
    try {
      const response = await fetch("/api/billing/talisman-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          productCode,
          productName: adminProduct?.name || `${month}월 ${request.hanja}(${remedy.hanjaReading}) 살아있는 부적`,
          couponToUse: safeWalletUse,
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || json?.success !== true) {
        throw new Error(json?.error || "부적 주문을 처리하지 못했습니다.");
      }

      const order = json.order as PendingOrder;
      if (order.status === "paid") {
        setPendingOrder(null);
        await activateLivingTalisman(order.order_id);
      } else {
        setPendingOrder(order);
        setPayNotice(
          `부족한 ${won.format(order.cash_amount)}원의 추가 결제를 승인하시면 살아있는 부적이 바로 발급됩니다.`,
        );
      }
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "결제 처리 중 오류가 발생했습니다.");
    } finally {
      setOrderBusy(false);
    }
  }

  async function handleConfirmOrder() {
    if (!pendingOrder || orderBusy) return;
    setOrderBusy(true);
    setPayError("");
    setPayNotice("");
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
      const json = await response.json().catch(() => null);
      if (!response.ok || json?.success !== true) {
        throw new Error(json?.error || "추가 결제 확정에 실패했습니다.");
      }
      const paidOrderId = pendingOrder.order_id;
      setPendingOrder(null);
      await activateLivingTalisman(paidOrderId);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "결제 확정 중 오류가 발생했습니다.");
    } finally {
      setOrderBusy(false);
    }
  }

  async function download() {
    if (!currentImage) return;
    const theme = currentImage.theme;
    setDownloading(true);
    setDownloadError(false);
    try {
      const result = await fetchTalisman(JSON.stringify({ ...request, theme, variant: "download" }));
      const { blob } = result;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `unseinsight-${request.monthId}-${request.hanja}.png`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  }

  function reflectLight(event: PointerEvent<HTMLSpanElement>) {
    if (event.pointerType !== "mouse") return;
    const art = event.currentTarget;
    const { left, width } = art.getBoundingClientRect();
    if (width === 0) return;
    const position = (event.clientX - left) / width;
    const tilt = Math.max(-28, Math.min(28, (position - 0.5) * 56));
    art.style.setProperty("--talisman-tilt", `${tilt}%`);
    art.dataset.input = "live";
  }

  function resumeLight(event: PointerEvent<HTMLSpanElement>) {
    delete event.currentTarget.dataset.input;
    event.currentTarget.style.removeProperty("--talisman-tilt");
  }

  function preview(large: boolean) {
    const sizeClass = large ? holo.fullSize : holo.thumbnailSize;
    if (currentImage?.url) {
      return (
        <span
          className={`${holo.art} ${sizeClass}`}
          onPointerMove={large ? reflectLight : undefined}
          onPointerLeave={large ? resumeLight : undefined}
          onPointerCancel={large ? resumeLight : undefined}
        >
          <Image
            src={currentImage.url}
            alt={large ? `${request.hanja} 부적 미리보기` : ""}
            width={432}
            height={768}
            unoptimized
          />
          {large ? (
            <span className={holo.previewLight} aria-hidden="true">
              <span className={holo.prism} />
              <span className={holo.glint} />
              <span className={holo.glint} />
              <span className={holo.glint} />
            </span>
          ) : (
            <span className={holo.shimmer} aria-hidden="true" />
          )}
        </span>
      );
    }
    return (
      <span
        className={`${holo.art} ${sizeClass} ${holo.placeholder}`}
        role={large ? "status" : undefined}
      >
        {previewError ? "미리보기를 불러오지 못했어요." : "부적을 준비하는 중이에요."}
      </span>
    );
  }

  const displayTitle = adminProduct?.name || `${month}월 수호 부적 · 30일 이용권`;
  const displaySubtitle =
    adminProduct?.subtitle || `잠금화면 고화질(1080×1920) + ${adminProduct?.duration_days || 30}일 매일 처방 글귀`;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.intro}>
        <div>
          <p className={styles.month}>{data.monthId.slice(0, 4)}년 {month}월 · 열두 달의 흐름</p>
          <h3 id={headingId}>이달의 기운과 개운 가이드</h3>
        </div>
        <p className={styles.meta}>사주 원국과 이달의 운세 흐름 종합 분석</p>
      </div>
      <div>
        <div className={styles.grid}>
          <div className={styles.panel}>
            <div className={styles.panelHeading}>
              <h4>이달의 오행 분포</h4>
              <span className={styles.elementBadge}>{elementNames[lackingElement]} 보충</span>
            </div>
            <ul className={styles.bars} aria-label="오행별 간지 수">
              {elements.map((element) => (
                <li key={element} data-low={element === lackingElement}>
                  <strong>{elementCounts[element]}</strong>
                  <span className={styles.track} data-zero={elementCounts[element] === 0} aria-hidden="true">
                    <span style={{ height: `${(elementCounts[element] / max) * 100}%` }} />
                  </span>
                  <span>{elementNames[element]}</span>
                </li>
              ))}
            </ul>
            <p className={styles.note}>
              당신의 사주로 본 {month}월의 부족한 오행은 {elementNames[lackingElement]} 기운으로, 현재 {elementCounts[lackingElement]}개입니다.
            </p>
          </div>
          <div className={`${styles.panel} ${styles.mission}`}>
            <div className={styles.panelHeading}>
              <h4>이달의 실천 미션</h4>
              {primaryCaution && <span className={styles.caution}>{primaryCaution.label}</span>}
            </div>
            {missionTitle && <p className={styles.missionTitle}>{missionTitle}</p>}
            <ul className={styles.missionSteps}>
              {missionSteps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ul>
          </div>
        </div>
        <section className={`${styles.basis} ${holo.recommendation}`}>
          <h4>이달 당신을 지켜줄 맞춤 부적 글자</h4>
          <p>
            {remedy.basisSummary.split(talismanLabel).map((part, index) => (
              <Fragment key={index}>
                {index > 0 && <strong>{talismanLabel}</strong>}
                {part}
              </Fragment>
            ))}
          </p>
          <div className={`${styles.banner} ${holo.banner}`}>
            <div>
              <p className={styles.bannerLabel} style={{ fontSize: "clamp(1.125rem, 2.5vw, 1.375rem)" }}>
                {adminProduct?.name || `${month}월 맞춤 살아있는 부적`}
              </p>
              <h3>{remedy.paidTalismanCopy}</h3>
              <p className={styles.description}>
                <strong>{request.hanja}({remedy.hanjaReading})</strong> · {remedy.hanjaMeaning}
              </p>
              <ul className={holo.benefits}>
                <li>잠금화면 9:16</li>
                <li>{adminProduct?.duration_days || 30}일 매일 처방 글귀</li>
              </ul>
              <button
                type="button"
                className={`${styles.button} ${styles.previewButton} ${holo.previewButton}`}
                onClick={openPreviewDialog}
              >
                내 폰에 적용된 모습 미리보기 · 발급 <span aria-hidden="true">→</span>
              </button>
            </div>
            <button
              type="button"
              className={styles.thumbnail}
              aria-label="수호부적 미리보기"
              onClick={openPreviewDialog}
            >
              {preview(false)}
            </button>
            <dialog ref={dialog} className={`${styles.dialog} ${holo.gallery}`} aria-labelledby={titleId}>
              <div className={holo.header}>
                <h3 id={titleId} style={{ fontSize: 19, fontWeight: 800, color: "#1a2420" }}>
                  이달의 살아있는 수호 부적
                </h3>
                <button
                  type="button"
                  className={styles.button}
                  style={{ fontSize: 15, fontWeight: 700, padding: "8px 16px" }}
                  onClick={() => dialog.current?.close()}
                >
                  닫기
                </button>
              </div>
              <div className={holo.layout}>
                <div className={holo.stage}>{preview(true)}</div>
                <div className={holo.info}>
                  <h4 style={{ fontSize: 24, lineHeight: 1.4, color: "#15211d", margin: 0 }}>
                    한 번 저장하고 잊는 그림이 아니라,
                    <br />
                    {adminProduct?.duration_days || 30}일간 매일 아침 마음 처방이 바뀌는 부적
                  </h4>
                  <p style={{ fontSize: 16, lineHeight: 1.7, color: "#3d4742", marginTop: 14, marginBottom: 0 }}>
                    {adminProduct?.description ||
                      `${month}월에 보완이 필요한 ${elementNames[lackingElement]} 기운을 담은 ${request.hanja}(${remedy.hanjaReading}) 부적입니다. 발급하면 이달의 액운과 일진에 맞춘 한 줄 처방이 매일 아침 부적에 새겨집니다.`}
                  </p>

                  {/* 심플한 단일 결제 카드 */}
                  <div
                    style={{
                      marginTop: 22,
                      padding: "22px 24px",
                      borderRadius: 16,
                      border: "1px solid #dfd8ca",
                      background: "#ffffff",
                      color: "#1a2420",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        justifyContent: "space-between",
                        gap: 12,
                        paddingBottom: 16,
                        borderBottom: "1px solid #ece7dc",
                      }}
                    >
                      <div>
                        <p style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#15211d" }}>
                          {displayTitle}
                        </p>
                        <p style={{ margin: "4px 0 0", fontSize: 15, color: "#55605a" }}>
                          {displaySubtitle}
                        </p>
                      </div>
                      <strong
                        style={{
                          fontSize: 22,
                          fontWeight: 900,
                          color: "#152c25",
                          whiteSpace: "nowrap",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {won.format(productPrice)}원
                      </strong>
                    </div>

                    <div style={{ marginTop: 16 }}>
                      {walletState === "loading" ? (
                        <p style={{ margin: 0, fontSize: 16, color: "#4e5953" }}>
                          보유 잔액을 확인하고 있습니다…
                        </p>
                      ) : walletState === "guest" ? (
                        <div>
                          <p style={{ margin: "0 0 14px", fontSize: 16, lineHeight: 1.6, color: "#3d4742" }}>
                            로그인하시면 보유 충전금·쿠폰으로 바로 부적을 발급받으실 수 있습니다.
                          </p>
                          <Link
                            href="/mypage#wallet"
                            className={holo.download}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              minHeight: 54,
                              fontSize: 17,
                              fontWeight: 800,
                              textDecoration: "none",
                            }}
                          >
                            로그인 후 부적 받기
                          </Link>
                        </div>
                      ) : activatedUrl ? (
                        <div>
                          <p
                            style={{
                              margin: "0 0 14px",
                              padding: "12px 14px",
                              borderRadius: 12,
                              background: "#eef7f3",
                              border: "1px solid #bfe0d1",
                              fontSize: 16,
                              fontWeight: 700,
                              color: "#14533e",
                              lineHeight: 1.55,
                            }}
                          >
                            {payNotice}
                          </p>
                          <button
                            type="button"
                            className={holo.download}
                            style={{ minHeight: 54, fontSize: 17, fontWeight: 800 }}
                            onClick={() => {
                              dialog.current?.close();
                              router.push(activatedUrl);
                            }}
                          >
                            내 살아있는 부적 바로 열기 →
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 12,
                              fontSize: 16,
                            }}
                          >
                            <span style={{ fontWeight: 600, color: "#49544e" }}>내 보유 잔액</span>
                            <strong
                              style={{
                                fontSize: 18,
                                fontWeight: 800,
                                color: "#152c25",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {won.format(totalBalance)}원
                            </strong>
                          </div>

                          <div
                            style={{
                              marginTop: 8,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 12,
                              fontSize: 15,
                              color: "#55605a",
                            }}
                          >
                            {cashDifference === 0 ? (
                              <span>
                                잔액으로 전액 결제됩니다 (결제 후 잔액{" "}
                                <strong style={{ color: "#1a2420" }}>{won.format(remainingAfterPay)}원</strong>)
                              </span>
                            ) : (
                              <span>
                                잔액 {won.format(safeWalletUse)}원 사용 · 추가 결제{" "}
                                <strong style={{ color: "#152c25" }}>{won.format(cashDifference)}원</strong>
                              </span>
                            )}

                            {maxUsableBalance > 0 && (
                              <button
                                type="button"
                                onClick={() => setShowCustomSplit((prev) => !prev)}
                                style={{
                                  border: 0,
                                  background: "transparent",
                                  padding: 0,
                                  fontSize: 15,
                                  fontWeight: 700,
                                  color: "#2b594b",
                                  textDecoration: "underline",
                                  textUnderlineOffset: 4,
                                  cursor: "pointer",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {showCustomSplit ? "닫기" : "금액 변경"}
                              </button>
                            )}
                          </div>

                          {showCustomSplit && (
                            <div
                              style={{
                                marginTop: 12,
                                padding: 12,
                                borderRadius: 12,
                                background: "#f7f5ef",
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                              }}
                            >
                              <label
                                htmlFor="remedy-wallet-use"
                                style={{ fontSize: 15, fontWeight: 700, color: "#1a2420", whiteSpace: "nowrap" }}
                              >
                                사용할 잔액
                              </label>
                              <input
                                id="remedy-wallet-use"
                                type="number"
                                min={0}
                                max={maxUsableBalance}
                                step={100}
                                value={safeWalletUse}
                                onChange={(e) =>
                                  setWalletUseInput(
                                    Math.max(0, Math.min(maxUsableBalance, Number(e.target.value) || 0)),
                                  )
                                }
                                style={{
                                  flex: 1,
                                  minWidth: 0,
                                  height: 44,
                                  borderRadius: 10,
                                  border: "1px solid #cfc7b7",
                                  background: "#ffffff",
                                  color: "#15211d",
                                  padding: "0 12px",
                                  fontSize: 17,
                                  fontWeight: 800,
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => setWalletUseInput(maxUsableBalance)}
                                style={{
                                  height: 44,
                                  padding: "0 14px",
                                  borderRadius: 10,
                                  border: "1px solid #cfc7b7",
                                  background: "#ffffff",
                                  color: "#15211d",
                                  fontSize: 15,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                전액
                              </button>
                            </div>
                          )}

                          {!pendingOrder ? (
                            <button
                              type="button"
                              disabled={orderBusy || !currentImage?.url}
                              className={holo.download}
                              style={{
                                marginTop: 18,
                                minHeight: 54,
                                fontSize: 17,
                                fontWeight: 800,
                              }}
                              onClick={() => void handleOrderTalisman()}
                            >
                              {orderBusy
                                ? "맞춤 부적을 준비하고 있습니다…"
                                : cashDifference === 0
                                  ? `${won.format(productPrice)}원 결제하고 부적 받기`
                                  : `잔액 ${won.format(safeWalletUse)}원 + 추가 ${won.format(cashDifference)}원 결제`}
                            </button>
                          ) : (
                            <div
                              style={{
                                marginTop: 16,
                                padding: 14,
                                borderRadius: 12,
                                background: "#f7f5ef",
                                border: "1px solid #dfd8ca",
                              }}
                            >
                              <p style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 700, color: "#1f2e28", lineHeight: 1.55 }}>
                                {payNotice}
                              </p>
                              <div style={{ display: "flex", gap: 8 }}>
                                <button
                                  type="button"
                                  disabled={orderBusy}
                                  className={holo.download}
                                  style={{ minHeight: 50, fontSize: 16, fontWeight: 800, flex: 1 }}
                                  onClick={() => void handleConfirmOrder()}
                                >
                                  {orderBusy ? "부적 발급 중…" : "추가 결제 승인 및 발급"}
                                </button>
                                <button
                                  type="button"
                                  disabled={orderBusy}
                                  onClick={() => setPendingOrder(null)}
                                  style={{
                                    minHeight: 50,
                                    padding: "0 18px",
                                    borderRadius: 12,
                                    border: "1px solid #cfc7b7",
                                    background: "#ffffff",
                                    color: "#3d4742",
                                    fontSize: 15,
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                >
                                  취소
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {payError && (
                        <p
                          role="alert"
                          style={{
                            margin: "14px 0 0",
                            padding: "12px 14px",
                            borderRadius: 10,
                            background: "#fef3f2",
                            border: "1px solid #fecdca",
                            fontSize: 15,
                            fontWeight: 700,
                            color: "#b42318",
                            lineHeight: 1.5,
                          }}
                        >
                          {payError}
                        </p>
                      )}
                    </div>
                  </div>

                  {currentImage?.url && (
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={() => void download()}
                      style={{
                        marginTop: 12,
                        width: "100%",
                        minHeight: 46,
                        borderRadius: 12,
                        border: "1px solid #d7d0c2",
                        background: "#ffffff",
                        color: "#36403b",
                        fontSize: 15,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {downloading ? "이미지 저장 준비 중…" : "글귀 없는 기본 부적 이미지 먼저 저장"}
                    </button>
                  )}
                  {downloadError && (
                    <p role="status" style={{ marginTop: 8, fontSize: 15, color: "#b42318", fontWeight: 700 }}>
                      이미지를 저장하지 못했습니다. 다시 눌러 주세요.
                    </p>
                  )}
                  {previewError && (
                    <button
                      type="button"
                      className={styles.button}
                      style={{ marginTop: 10, fontSize: 15 }}
                      onClick={() => setAttempt((value) => value + 1)}
                    >
                      미리보기 다시 시도
                    </button>
                  )}
                </div>
              </div>
            </dialog>
          </div>
        </section>
      </div>
    </section>
  );
}