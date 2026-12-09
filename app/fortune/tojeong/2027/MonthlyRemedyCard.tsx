"use client";

import Image from "next/image";
import { Fragment, useEffect, useId, useRef, useState, type PointerEvent } from "react";
import styles from "./MonthlyRemedyCard.module.css";
import holo from "./TalismanHologram.module.css";

const prices = [
  { months: 1, regular: 5000, event: 2900 },
  { months: 12, regular: 60000, event: 34800 },
] as const;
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
  if (!theme || !/^bg-talisman[1-5]$/.test(theme)) {
    throw new Error("Talisman background unavailable");
  }
  return { blob: await response.blob(), theme };
}

export default function MonthlyRemedyCard({ data }: { data: MonthlyRemedyData }) {
  const titleId = useId();
  const headingId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [image, setImage] = useState<{ key: string; url: string; theme: string } | { key: string; error: true }>();
  const { remedy, elementCounts, lackingElement, primaryCaution } = data;
  const month = Number(data.monthId.slice(-2));
  const max = Math.max(1, ...Object.values(elementCounts));
  const talismanLabel = `${remedy.hanja}(${remedy.hanjaReading})`;
  const missionSteps =remedy.freeMission.trim().split(/(?<=[.!?。！？])\s+/u);
  const missionTitle = missionTitles[primaryCaution?.code ?? ""];
  const request = {
    monthId: data.monthId,
    hanja: remedy.hanja,
  };
  const payload = JSON.stringify({ ...request, variant: "preview" });
  const imageKey = `${attempt}:${payload}`;
  const currentImage = image?.key === imageKey && "url" in image ? image : undefined;
  const previewError = image?.key === imageKey && "error" in image;

  useEffect(() => {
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
  }, [imageKey, payload]);

  async function download() {
    if (!currentImage) return;
    const theme = currentImage.theme;
    setDownloading(true);
    setDownloadError(false);
    try {
      const result = await fetchTalisman(JSON.stringify({ ...request, theme, variant: "download" }));
      if (result.theme !== theme) throw new Error("Talisman background changed during download");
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
    const tilt = Math.max(-28, Math.min(28, (position - .5) * 56));
    art.style.setProperty("--talisman-tilt", `${tilt}%`);
    art.dataset.input = "live";
  }

  function resumeLight(event: PointerEvent<HTMLSpanElement>) {
    delete event.currentTarget.dataset.input;
    event.currentTarget.style.removeProperty("--talisman-tilt");
  }

  function preview(large: boolean) {
    const sizeClass = large ? holo.fullSize : holo.thumbnailSize;
    if (currentImage?.url) return <span
      className={`${holo.art} ${sizeClass}`}
      onPointerMove={large ? reflectLight : undefined}
      onPointerLeave={large ? resumeLight : undefined}
      onPointerCancel={large ? resumeLight : undefined}
    >
      <Image
        src={currentImage.url}
        alt={large ? `${remedy.hanja} 부적 미리보기` : ""}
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
      ) : <span className={holo.shimmer} aria-hidden="true" />}
    </span>;
    return <span
      className={`${holo.art} ${sizeClass} ${holo.placeholder}`}
      role={large ? "status" : undefined}
    >
      {previewError ? "미리보기를 불러오지 못했어요." : "부적을 준비하는 중이에요."}
    </span>;
  }

  return <section className={styles.section} aria-labelledby={headingId}>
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
            {elements.map(element => <li key={element} data-low={element === lackingElement}>
              <strong>{elementCounts[element]}</strong>
              <span className={styles.track} data-zero={elementCounts[element] === 0} aria-hidden="true">
                <span style={{ height: `${elementCounts[element] / max * 100}%` }} />
              </span>
              <span>{elementNames[element]}</span>
            </li>)}
          </ul>
          <p className={styles.note}>당신의 사주로 본 {month}월의 부족한 오행은 {elementNames[lackingElement]} 기운으로, 현재 {elementCounts[lackingElement]}개입니다.</p>
        </div>
        <div className={`${styles.panel} ${styles.mission}`}>
          <div className={styles.panelHeading}>
            <h4>이달의 실천 미션</h4>
            {primaryCaution && <span className={styles.caution}>{primaryCaution.label}</span>}
          </div>
          {missionTitle && <p className={styles.missionTitle}>{missionTitle}</p>}
          <ul className={styles.missionSteps}>{missionSteps.map((step, index) => <li key={index}>{step}</li>)}</ul>
        </div>
      </div>
      <section className={`${styles.basis} ${holo.recommendation}`}>
        <h4>이달 당신을 지켜줄 맞춤 부적 글자</h4>
        <p>{remedy.basisSummary.split(talismanLabel).map((part, index) => <Fragment key={index}>
          {index > 0 && <strong>{talismanLabel}</strong>}{part}
        </Fragment>)}</p>
        <div className={`${styles.banner} ${holo.banner}`}>
          <div>
            <p className={styles.bannerLabel} style={{ fontSize: "clamp(1.125rem, 2.5vw, 1.375rem)" }}>{month}월 맞춤 부적</p>
            <h3>{remedy.paidTalismanCopy}</h3>
            <p className={styles.description}><strong>{remedy.hanja}({remedy.hanjaReading})</strong> · {remedy.hanjaMeaning}</p>
            <ul className={holo.benefits}><li>잠금화면 9:16</li><li>한자 아트</li></ul>
            <button type="button" className={`${styles.button} ${styles.previewButton} ${holo.previewButton}`} onClick={() => dialog.current?.showModal()}>
              내 폰에 적용된 모습 미리보기 <span aria-hidden="true">→</span>
            </button>
          </div>
          <button type="button" className={styles.thumbnail} aria-label="수호부적 미리보기"
            onClick={() => dialog.current?.showModal()}>
            {preview(false)}
          </button>
          <dialog ref={dialog} className={`${styles.dialog} ${holo.gallery}`} aria-labelledby={titleId}>
            <div className={holo.header}>
              <h3 id={titleId}>이달의 수호 부적</h3>
              <button type="button" className={styles.button} onClick={() => dialog.current?.close()}>닫기</button>
            </div>
            <div className={holo.layout}>
              <div className={holo.stage}>{preview(true)}</div>
              <div className={holo.info}>
                <h4>지갑 속에 넣어두는 부적보다,<br />하루에도 여러 번 마주하는 나만의 한자</h4>
                <p className={holo.story}>
                  내 사주와 이달의 흐름에서 보완이 필요한 <strong>{elementNames[lackingElement]} 기운</strong>을 상징하는
                  <strong> {remedy.hanja}({remedy.hanjaReading})</strong> 한 글자를 붓글씨로 담았습니다.
                  스마트폰 잠금화면에 두고, 마음이 흔들릴 때마다 이달의 마음가짐을 떠올려 보세요.
                </p>
                <div className={holo.priceBox}>
                  <div className={holo.pricePlans}>
                    {prices.map(({ months, regular, event }) => <div key={months} className={holo.pricePlan}>
                      <h5>{months}개월</h5>
                      <dl>
                        <div className={holo.priceRow}>
                          <dt>정가</dt>
                          <dd>{won.format(regular)}원</dd>
                        </div>
                        <div className={holo.priceRow}>
                          <dt>오픈 이벤트가</dt>
                          <dd><strong>{won.format(event)}원</strong></dd>
                        </div>
                      </dl>
                    </div>)}
                  </div>
                  <p>잠금화면용 고화질 PNG 1장 · 1080 × 1920</p>
                </div>
                {currentImage?.url && <button className={holo.download} type="button"
                  disabled={downloading} onClick={() => void download()}>
                  {downloading ? "다운로드 준비 중" : "다운로드"}
                </button>}
                {currentImage?.url && <p className={holo.downloadNote}>현재는 결제 없이 다운로드할 수 있습니다.</p>}
                {downloadError && <p role="status">다운로드하지 못했어요. 다시 눌러 주세요.</p>}
                {previewError && <button type="button" className={styles.button}
                  onClick={() => setAttempt(value => value + 1)}>다시 시도</button>}
              </div>
            </div>
          </dialog>
        </div>
      </section>
    </div>
  </section>;
}
