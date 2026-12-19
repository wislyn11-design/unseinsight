"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import styles from "../Operations.module.css";

const BUILTIN_BG_PRESETS = [
  ["bg-talisman1", "기본 1"],
  ["bg-talisman2", "기본 2"],
  ["bg-talisman3", "기본 3"],
  ["bg-talisman4", "기본 4"],
  ["bg-talisman5", "기본 5"],
];

const SEAL_POS_PRESETS = [
  { label: "하단 중앙", x: 50, y: 84 },
  { label: "우측 하단", x: 76, y: 84 },
  { label: "좌측 하단", x: 24, y: 84 },
  { label: "한자 우하단", x: 73, y: 63 },
];

const ELEMENT_OPTIONS = ["공통", "목", "화", "토", "금", "수"];

const OFFER_STATUS_MAP = {
  pending: { label: "결제 · 수령 대기", cls: styles.badgeWarn },
  paid: { label: "결제 · 수령 완료", cls: styles.badgeMint },
  cancelled: { label: "발송 취소", cls: styles.badgeDanger },
  expired: { label: "만료", cls: styles.badgeMuted },
};

const won = (v) => `${Number(v || 0).toLocaleString("ko-KR")}원`;

// 흰 배경이 있는 인장 이미지를 업로드 시 자동으로 투명 PNG로 변환
async function prepareTransparentSealFile(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const { data, width, height } = imageData;

        const corners = [
          0,
          (width - 1) * 4,
          (height - 1) * width * 4,
          ((height - 1) * width + (width - 1)) * 4,
        ];
        if (corners.filter((idx) => data[idx + 3] < 32).length >= 2) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          const diff = maxC - minC;
          if (minC >= 200 && diff <= 32) {
            data[i + 3] = 0;
          } else if (minC >= 165 && diff <= 55) {
            const alphaScale = Math.max(0, Math.min(1, (diff - 22) / 33));
            data[i + 3] = Math.round(data[i + 3] * alphaScale);
          }
        }
        ctx.putImageData(imageData, 0, 0);
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url);
          if (blob) {
            const baseName = file.name.replace(/\.[^.]+$/, "");
            resolve(new File([blob], `${baseName}.png`, { type: "image/png" }));
          } else {
            resolve(file);
          }
        }, "image/png");
      } catch {
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export default function DosaTalismanStudio() {
  const bgInputRef = useRef(null);
  const hanjaInputRef = useRef(null);
  const sealInputRef = useRef(null);
  const canvasRef = useRef(null);

  // 1. 소재 보관함 목록
  const [assets, setAssets] = useState([]);
  const [assetTab, setAssetTab] = useState("background"); // background | hanja | seal
  const [newAssetLabel, setNewAssetLabel] = useState("");
  const [newHanjaElement, setNewHanjaElement] = useState("공통");
  const [newHanjaChar, setNewHanjaChar] = useState("");
  const [newHanjaMeaning, setNewHanjaMeaning] = useState("");

  // 2. 현재 제작 중인 부적 캔버스 상태
  const [templateTheme, setTemplateTheme] = useState("bg-talisman1");
  const [bgUrl, setBgUrl] = useState("");
  const [glyphText, setGlyphText] = useState("榮");
  const [glyphImageUrl, setGlyphImageUrl] = useState("");
  const [dateLabel, setDateLabel] = useState("도사님 특별 수호 부적");
  const [quote, setQuote] = useState("막힌 운이 열리고 바라는 바가 순조롭게 이루어지기를 기원합니다.");

  const [sealEnabled, setSealEnabled] = useState(false);
  const [sealUrl, setSealUrl] = useState("");
  const [sealX, setSealX] = useState(50);
  const [sealY, setSealY] = useState(84);
  const [sealSize, setSealSize] = useState(115);
  const [draggingSeal, setDraggingSeal] = useState(false);

  // 3. 1:1 개인 맞춤 부적 발송 입력 상태
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [memberLookupState, setMemberLookupState] = useState("idle"); // idle | loading | found | notfound
  const [memberLookupLabel, setMemberLookupLabel] = useState("");
  const [offerTitle, setOfferTitle] = useState("도사님 1:1 맞춤 수호 부적");
  const [offerSubtitle, setOfferSubtitle] = useState("오직 고객님의 사주와 바람을 담아 직접 빚은 특별 부적");
  const [dosaMessage, setDosaMessage] = useState("");
  const [offerPrice, setOfferPrice] = useState(29000);
  const [offerDays, setOfferDays] = useState(30);
  const [isLivingTalisman, setIsLivingTalisman] = useState(true);
  const [lastCreatedOffer, setLastCreatedOffer] = useState(null);

  // 4. 최근 발송 내역
  const [offers, setOffers] = useState([]);
  const [loadingOffers, setLoadingOffers] = useState(true);

  // 공통 상태
  const [previewImg, setPreviewImg] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [uploading, setUploading] = useState("");
  const [sendingOffer, setSendingOffer] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const bgAssets = useMemo(() => assets.filter((a) => a.asset_type === "background"), [assets]);
  const hanjaAssets = useMemo(() => assets.filter((a) => a.asset_type === "hanja"), [assets]);
  const sealAssets = useMemo(() => assets.filter((a) => a.asset_type === "seal"), [assets]);

  const loadAssets = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/talisman/assets", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success === true) {
        const list = data.assets || [];
        setAssets(list);
        // 저장된 인장이 있고 아직 선택된 인장이 없으면 첫 번째 인장을 자동 대기
        const firstSeal = list.find((a) => a.asset_type === "seal");
        if (firstSeal && !sealUrl) {
          setSealUrl(firstSeal.image_url);
        }
      }
    } catch {
      // 초기 로드 실패 무시
    }
  }, [sealUrl]);

  const loadOffers = useCallback(async () => {
    setLoadingOffers(true);
    try {
      const res = await fetch("/api/admin/talisman/offers", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success === true) {
        setOffers(data.offers || []);
      }
    } finally {
      setLoadingOffers(false);
    }
  }, []);

  useEffect(() => {
    void loadAssets();
    void loadOffers();
  }, [loadAssets, loadOffers]);

  // 왼쪽 실시간 부적 합성
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    const timer = window.setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId: "2027-01",
            hanja: glyphText.trim() || "吉",
            allowTextGlyph: true,
            variant: "download",
            dateLabel: recipientName.trim() ? `${recipientName.trim()}님 · ${dateLabel}` : dateLabel,
            quote: quote.trim(),
            ...(bgUrl ? { backgroundUrl: bgUrl, theme: "custom" } : { theme: templateTheme }),
            ...(glyphImageUrl ? { hanjaImageUrl: glyphImageUrl } : {}),
          }),
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewImg(objectUrl);
      } catch {
        if (!cancelled) setPreviewImg(bgUrl || "");
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [templateTheme, bgUrl, glyphText, glyphImageUrl, recipientName, dateLabel, quote]);

  // 새 소재를 Storage + DB 소재 보관함에 영구 등록
  const handleRegisterAsset = async (event, assetType) => {
    const rawFile = event.target.files?.[0];
    if (!rawFile) return;
    setUploading(assetType);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const fileToUpload = assetType === "seal" ? await prepareTransparentSealFile(rawFile) : rawFile;
      const ext = (fileToUpload.name.split(".").pop() || "png").toLowerCase();
      const folder = assetType === "background" ? "backgrounds" : assetType === "hanja" ? "hanja" : "seals";
      const filePath = `assets/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from("talisman-images")
        .upload(filePath, fileToUpload, { cacheControl: "3600", upsert: false });
      if (upErr) throw new Error(upErr.message);

      const { data: pub } = supabase.storage.from("talisman-images").getPublicUrl(filePath);
      const imageUrl = pub.publicUrl;
      const defaultLabel = rawFile.name.replace(/\.[^.]+$/, "");

      const saveRes = await fetch("/api/admin/talisman/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asset_type: assetType,
          label: newAssetLabel.trim() || defaultLabel,
          image_url: imageUrl,
          element: assetType === "hanja" ? newHanjaElement : "공통",
          hanja_char: assetType === "hanja" ? newHanjaChar.trim() : "",
          meaning: assetType === "hanja" ? newHanjaMeaning.trim() : "",
        }),
      });
      const saved = await saveRes.json().catch(() => null);
      if (!saveRes.ok || saved?.success !== true) {
        throw new Error(saved?.error || "소재 보관함 저장 실패");
      }

      // 방금 등록한 소재를 왼쪽 부적에 즉시 적용
      if (assetType === "background") {
        setBgUrl(imageUrl);
        setNotice(`배경 ‘${saved.asset.label}’이 보관함에 저장되고 왼쪽 부적에 적용되었습니다.`);
      } else if (assetType === "hanja") {
        setGlyphImageUrl(imageUrl);
        if (newHanjaChar.trim()) setGlyphText(newHanjaChar.trim());
        setNotice(`한자 ‘${saved.asset.label}’이 보관함에 저장되고 왼쪽 부적에 적용되었습니다.`);
      } else {
        setSealUrl(imageUrl);
        setSealEnabled(true);
        setNotice(`인장 ‘${saved.asset.label}’이 투명 처리되어 보관함에 저장되었습니다. 이제 매번 다시 올리지 않고 클릭해 쓰실 수 있습니다.`);
      }

      setNewAssetLabel("");
      setNewHanjaChar("");
      setNewHanjaMeaning("");
      await loadAssets();
    } catch (err) {
      setError(err instanceof Error ? `소재 등록 실패: ${err.message}` : "소재 등록 중 오류 발생");
    } finally {
      setUploading("");
      event.target.value = "";
    }
  };

  const handleDeleteAsset = async (e, asset) => {
    e.stopPropagation();
    if (!window.confirm(`보관함에서 ‘${asset.label}’ 소재를 삭제할까요?`)) return;
    setError("");
    try {
      const res = await fetch(`/api/admin/talisman/assets?id=${encodeURIComponent(asset.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "삭제 실패");
      if (bgUrl === asset.image_url) setBgUrl("");
      if (glyphImageUrl === asset.image_url) setGlyphImageUrl("");
      if (sealUrl === asset.image_url) {
        setSealUrl("");
        setSealEnabled(false);
      }
      setNotice(`‘${asset.label}’ 소재가 보관함에서 삭제되었습니다.`);
      await loadAssets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "삭제 중 오류");
    }
  };

  const updateSealFromPointer = (clientX, clientY) => {
    if (!canvasRef.current || !sealEnabled || !sealUrl) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setSealX(Math.max(8, Math.min(92, Math.round(((clientX - rect.left) / rect.width) * 100))));
    setSealY(Math.max(8, Math.min(92, Math.round(((clientY - rect.top) / rect.height) * 100))));
  };

  const handleLookupMember = async () => {
    const email = recipientEmail.trim();
    if (!email) {
      setError("확인할 고객 이메일을 입력해 주세요.");
      return;
    }
    setMemberLookupState("loading");
    setMemberLookupLabel("");
    setError("");
    try {
      const res = await fetch(
        `/api/admin/talisman/offers?lookupEmail=${encodeURIComponent(email)}`,
        { cache: "no-store" },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "회원 조회 실패");
      if (data.member) {
        setMemberLookupState("found");
        setMemberLookupLabel(`가입 회원 확인됨: ${data.member.display_name} (${data.member.email}) — 발송 시 마이페이지로 바로 전달됩니다.`);
        if (!recipientName.trim() && data.member.display_name) {
          setRecipientName(data.member.display_name);
        }
      } else {
        setMemberLookupState("notfound");
        setMemberLookupLabel("아직 가입하지 않은 이메일입니다. 핸드폰 전용 결제 링크를 문자·카톡으로 보내 결제받으실 수 있습니다.");
      }
    } catch (err) {
      setMemberLookupState("idle");
      setError(err instanceof Error ? err.message : "회원 확인 중 오류");
    }
  };

  const handleSendPersonalOffer = async (e) => {
    e.preventDefault();
    if (sendingOffer) return;
    if (!recipientName.trim()) {
      setError("받으실 고객 이름을 입력해 주세요.");
      return;
    }
    if (!offerTitle.trim()) {
      setError("부적 제목을 입력해 주세요.");
      return;
    }

    setSendingOffer(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/talisman/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient_email: recipientEmail.trim(),
          recipient_name: recipientName.trim(),
          recipient_phone: recipientPhone.trim(),
          title: offerTitle.trim(),
          subtitle: offerSubtitle.trim(),
          dosa_message: dosaMessage.trim(),
          background_url: bgUrl,
          template_theme: templateTheme,
          hanja_text: glyphText.trim() || "吉",
          hanja_image_url: glyphImageUrl,
          seal_enabled: sealEnabled,
          seal_url: sealUrl,
          seal_x: sealX,
          seal_y: sealY,
          seal_size: sealSize,
          date_label: recipientName.trim() ? `${recipientName.trim()}님 · ${dateLabel}` : dateLabel,
          quote: quote.trim(),
          price: Number(offerPrice) || 0,
          duration_days: Number(offerDays) || 30,
          is_living_talisman: isLivingTalisman,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) {
        throw new Error(data?.error || "1:1 부적 발송에 실패했습니다.");
      }

      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${data.sharePath}`
          : data.sharePath;

      setLastCreatedOffer({
        ...data.offer,
        fullUrl,
        matchedMember: data.matchedMember,
      });
      setNotice(
        data.matchedMember
          ? `${recipientName.trim()}님의 마이페이지로 부적이 발송되었고, 핸드폰 결제 링크도 함께 생성되었습니다.`
          : `${recipientName.trim()}님 전용 핸드폰 결제 링크가 생성되었습니다. 아래 복사 버튼으로 문자·카톡에 전달해 주세요.`,
      );
      await loadOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "발송 중 오류가 발생했습니다.");
    } finally {
      setSendingOffer(false);
    }
  };

  const copyShareUrl = async (shareCode) => {
    const url = `${window.location.origin}/fortune/talisman/offer/${shareCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`모바일 결제 링크가 복사되었습니다: ${url}`);
    } catch {
      window.prompt("아래 링크를 복사해 고객에게 보내 주세요:", url);
    }
  };

  const copySmsTemplate = async (offer) => {
    const url = `${window.location.origin}/fortune/talisman/offer/${offer.share_code}`;
    const priceText = offer.price > 0 ? `${won(offer.price)} 결제 후` : "무료로";
    const text = `[운세인사이트] ${offer.recipient_name}님만을 위해 도사님이 직접 제작한 ‘${offer.title}’이 도착했습니다.\n아래 링크에서 부적을 확인하시고 ${priceText} 스마트폰에 저장해 보세요.\n${url}`;
    try {
      await navigator.clipboard.writeText(text);
      setNotice("카톡·문자 발송용 안내 문구와 링크가 클립보드에 복사되었습니다.");
    } catch {
      window.prompt("아래 안내 문구를 복사해 보내 주세요:", text);
    }
  };

  const handleOfferStatus = async (offer, status) => {
    setError("");
    try {
      const res = await fetch("/api/admin/talisman/offers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: offer.id, status }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "상태 변경 실패");
      setNotice("발송 상태가 변경되었습니다.");
      await loadOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "상태 변경 오류");
    }
  };

  const handleDeleteOffer = async (offer) => {
    if (!window.confirm(`${offer.recipient_name}님 발송 기록을 삭제할까요?`)) return;
    setError("");
    try {
      const res = await fetch(`/api/admin/talisman/offers?id=${encodeURIComponent(offer.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "삭제 실패");
      setNotice("발송 기록이 삭제되었습니다.");
      await loadOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "삭제 중 오류");
    }
  };

  const handleDownloadFinal = async () => {
    if (downloading) return;
    setDownloading(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/fortune/talisman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthId: "2027-01",
          hanja: glyphText.trim() || "吉",
          allowTextGlyph: true,
          variant: "download",
          dateLabel: recipientName.trim() ? `${recipientName.trim()}님 · ${dateLabel}` : dateLabel,
          quote: quote.trim(),
          ...(bgUrl ? { backgroundUrl: bgUrl, theme: "custom" } : { theme: templateTheme }),
          ...(glyphImageUrl ? { hanjaImageUrl: glyphImageUrl } : {}),
          ...(sealEnabled && sealUrl ? { sealUrl, sealX, sealY, sealSize } : {}),
        }),
      });
      if (!res.ok) throw new Error("고화질 부적 생성에 실패했습니다.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `운세인사이트_도사맞춤부적_${recipientName.trim() || "고객"}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice("인장과 기원 문구가 합성된 1080×1920 고화질 부적이 PC에 저장되었습니다.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "다운로드 실패");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: "1.2em" }}>
      {error && <p className={styles.alertErr}>{error}</p>}
      {notice && <p className={styles.alertOk}>{notice}</p>}

      {/* 숨겨진 파일 입력 3종 */}
      <input ref={bgInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => void handleRegisterAsset(e, "background")} />
      <input ref={hanjaInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => void handleRegisterAsset(e, "hanja")} />
      <input ref={sealInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => void handleRegisterAsset(e, "seal")} />

      {/* 메인 스튜디오: 왼쪽 고정 실시간 부적 + 오른쪽 소재 보관함 & 1:1 개인 발송 */}
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <h2>도사 스튜디오 · 소재 보관함 및 1:1 개인 발송</h2>
            <p className={styles.opsHelp}>
              배경·붓글씨 한자·인장을 한 번 등록해 보관함에서 계속 재사용하고, 완성된 부적을 고객 마이페이지나 핸드폰 링크로 바로 보낼 수 있습니다.
            </p>
          </div>
        </div>

        <div className={styles.talismanEditorLayout}>
          {/* 왼쪽: 고정 실시간 부적 캔버스 */}
          <div className={styles.talismanPreviewBox}>
            <p className={styles.opsLabel} style={{ margin: 0, width: "100%", textAlign: "center" }}>
              실시간 부적 작업 화면
            </p>

            <div
              ref={canvasRef}
              className={styles.talismanPreviewStage}
              style={{
                cursor: sealEnabled && sealUrl ? "crosshair" : "default",
                userSelect: "none",
                touchAction: "none",
              }}
              onPointerDown={(e) => {
                if (!sealEnabled || !sealUrl) return;
                setDraggingSeal(true);
                updateSealFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (draggingSeal) updateSealFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => setDraggingSeal(false)}
              onPointerLeave={() => setDraggingSeal(false)}
            >
              {loadingPreview && !previewImg ? (
                <div className={styles.placeholder} style={{ height: "100%" }}>부적 합성 중…</div>
              ) : previewImg ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewImg}
                  alt="도사 스튜디오 실시간 부적"
                  draggable={false}
                  style={{ width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }}
                />
              ) : null}

              {sealEnabled && sealUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sealUrl}
                  alt="인장"
                  draggable={false}
                  style={{
                    position: "absolute",
                    left: `${sealX}%`,
                    top: `${sealY}%`,
                    width: `${(sealSize / 1080) * 100}%`,
                    transform: "translate(-50%, -50%)",
                    pointerEvents: "none",
                  }}
                />
              )}
            </div>

            <p className={styles.opsHelp} style={{ margin: 0, textAlign: "center", width: "100%" }}>
              {sealEnabled && sealUrl
                ? `인장 위치: 가로 ${sealX}% · 세로 ${sealY}% (부적 위 클릭·드래그)`
                : "보관함에서 배경·한자·인장을 클릭하면 즉시 합성됩니다."}
            </p>

            <button
              type="button"
              disabled={downloading}
              className={`${styles.button} ${styles.buttonPrimary} ${styles.talismanWrapBtn}`}
              onClick={() => void handleDownloadFinal()}
            >
              {downloading ? "고화질 생성 중…" : "완성 부적 PNG 저장 (1080×1920)"}
            </button>
          </div>

          {/* 오른쪽: 파트 A (소재 보관함) + 파트 B (1:1 개인 맞춤 발송) */}
          <div className={styles.talismanControlsCol}>
            {/* 파트 A: 부적 소재 보관함 (배경 · 한자 · 인장) */}
            <div className={styles.dayCard}>
              <div className={styles.toolbar}>
                <p className={styles.opsLabel} style={{ margin: 0 }}>
                  1. 부적 소재 보관함 (1회 등록 후 모든 부적에서 재사용)
                </p>
                <div className={styles.range}>
                  <button type="button" aria-pressed={assetTab === "background"} onClick={() => setAssetTab("background")}>
                    배경 ({bgAssets.length})
                  </button>
                  <button type="button" aria-pressed={assetTab === "hanja"} onClick={() => setAssetTab("hanja")}>
                    붓글씨 한자 ({hanjaAssets.length})
                  </button>
                  <button type="button" aria-pressed={assetTab === "seal"} onClick={() => setAssetTab("seal")}>
                    인장 ({sealAssets.length})
                  </button>
                </div>
              </div>

              {/* 탭 1: 배경 보관함 */}
              {assetTab === "background" && (
                <div style={{ display: "grid", gap: "0.85em" }}>
                  <div style={{ display: "flex", gap: "0.5em", flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="text"
                      value={newAssetLabel}
                      onChange={(e) => setNewAssetLabel(e.target.value)}
                      placeholder="새 배경 이름 (예: 금빛 산수화)"
                      className={styles.opsInput}
                      style={{ flex: "1 1 200px" }}
                    />
                    <button
                      type="button"
                      disabled={uploading === "background"}
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      onClick={() => bgInputRef.current?.click()}
                    >
                      {uploading === "background" ? "업로드 중…" : "+ 새 배경 등록"}
                    </button>
                  </div>

                  {bgAssets.length > 0 && (
                    <div className={styles.assetGrid}>
                      {bgAssets.map((asset) => {
                        const active = bgUrl === asset.image_url;
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setBgUrl(asset.image_url)}
                            onKeyDown={(e) => e.key === "Enter" && setBgUrl(asset.image_url)}
                            className={`${styles.assetCard} ${active ? styles.assetCardActive : ""}`}
                          >
                            <button
                              type="button"
                              aria-label={`${asset.label} 삭제`}
                              className={styles.assetDeleteBtn}
                              onClick={(e) => void handleDeleteAsset(e, asset)}
                            >
                              ×
                            </button>
                            <div className={styles.assetThumbBg}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>{asset.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div>
                    <p className={styles.opsHelp} style={{ margin: "0 0 6px" }}>
                      기본 내장 시안 바로 선택:
                    </p>
                    <div className={styles.range}>
                      {BUILTIN_BG_PRESETS.map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={!bgUrl && templateTheme === id}
                          onClick={() => {
                            setBgUrl("");
                            setTemplateTheme(id);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 탭 2: 붓글씨 한자 보관함 */}
              {assetTab === "hanja" && (
                <div style={{ display: "grid", gap: "0.85em" }}>
                  <div className={styles.formGridThree}>
                    <input
                      type="text"
                      value={newAssetLabel}
                      onChange={(e) => setNewAssetLabel(e.target.value)}
                      placeholder="한자 이름 (예: 재물 복)"
                      className={styles.opsInput}
                    />
                    <select
                      value={newHanjaElement}
                      onChange={(e) => setNewHanjaElement(e.target.value)}
                      className={styles.opsInput}
                      aria-label="오행 분류"
                    >
                      {ELEMENT_OPTIONS.map((el) => (
                        <option key={el} value={el}>오행: {el}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      maxLength={4}
                      value={newHanjaChar}
                      onChange={(e) => setNewHanjaChar(e.target.value)}
                      placeholder="한자 표기 (예: 財)"
                      className={styles.opsInput}
                    />
                  </div>
                  <div style={{ display: "flex", gap: "0.5em", flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="text"
                      value={newHanjaMeaning}
                      onChange={(e) => setNewHanjaMeaning(e.target.value)}
                      placeholder="한자 의미 한 줄 (예: 재물을 모으고 지키는 기운)"
                      className={styles.opsInput}
                      style={{ flex: "1 1 220px" }}
                    />
                    <button
                      type="button"
                      disabled={uploading === "hanja"}
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      onClick={() => hanjaInputRef.current?.click()}
                    >
                      {uploading === "hanja" ? "업로드 중…" : "+ 붓글씨 한자 이미지 등록"}
                    </button>
                  </div>

                  {hanjaAssets.length > 0 ? (
                    <div className={styles.assetGrid}>
                      {hanjaAssets.map((asset) => {
                        const active = glyphImageUrl === asset.image_url;
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              setGlyphImageUrl(asset.image_url);
                              if (asset.hanja_char) setGlyphText(asset.hanja_char);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                setGlyphImageUrl(asset.image_url);
                                if (asset.hanja_char) setGlyphText(asset.hanja_char);
                              }
                            }}
                            className={`${styles.assetCard} ${active ? styles.assetCardActive : ""}`}
                          >
                            <button
                              type="button"
                              aria-label={`${asset.label} 삭제`}
                              className={styles.assetDeleteBtn}
                              onClick={(e) => void handleDeleteAsset(e, asset)}
                            >
                              ×
                            </button>
                            <div className={styles.assetThumbSquare}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>
                              {asset.hanja_char ? `${asset.hanja_char} · ` : ""}{asset.label}
                            </span>
                            <span className={styles.assetSubCaption}>오행: {asset.element}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={styles.opsHelp}>
                      아직 등록된 붓글씨 한자 이미지가 없습니다. 위 버튼으로 올리면 여기에 계속 보관됩니다.
                    </p>
                  )}

                  <div style={{ display: "flex", gap: "0.6em", flexWrap: "wrap", alignItems: "center", paddingTop: "0.4em", borderTop: "1px solid var(--ops-border)" }}>
                    <label htmlFor="studio-direct-glyph" className={styles.opsLabel} style={{ margin: 0 }}>
                      보관함에 없는 한자·문구 직접 입력 (1~4자)
                    </label>
                    <input
                      id="studio-direct-glyph"
                      type="text"
                      maxLength={4}
                      value={glyphText}
                      onChange={(e) => {
                        setGlyphText(e.target.value);
                        if (glyphImageUrl) setGlyphImageUrl("");
                      }}
                      placeholder="예: 榮, 大吉, 合格"
                      className={styles.opsInput}
                      style={{ width: "8em", textAlign: "center", fontWeight: 800 }}
                    />
                    {glyphImageUrl && (
                      <button type="button" className={styles.button} onClick={() => setGlyphImageUrl("")}>
                        이미지 해제
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 탭 3: 인장 보관함 */}
              {assetTab === "seal" && (
                <div style={{ display: "grid", gap: "0.85em" }}>
                  <div style={{ display: "flex", gap: "0.5em", flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="text"
                      value={newAssetLabel}
                      onChange={(e) => setNewAssetLabel(e.target.value)}
                      placeholder="새 인장 이름 (예: 운세인사이트 기본 인장)"
                      className={styles.opsInput}
                      style={{ flex: "1 1 200px" }}
                    />
                    <button
                      type="button"
                      disabled={uploading === "seal"}
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      onClick={() => sealInputRef.current?.click()}
                    >
                      {uploading === "seal" ? "투명 처리 · 등록 중…" : "+ 새 인장 등록"}
                    </button>
                    <label className={`${styles.checkCard} ${sealEnabled ? styles.checkCardActive : ""}`}>
                      <input
                        type="checkbox"
                        checked={sealEnabled}
                        onChange={(e) => setSealEnabled(e.target.checked)}
                      />
                      부적에 인장 찍기
                    </label>
                  </div>

                  {sealAssets.length > 0 ? (
                    <div className={styles.assetGrid}>
                      {sealAssets.map((asset) => {
                        const active = sealEnabled && sealUrl === asset.image_url;
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              setSealUrl(asset.image_url);
                              setSealEnabled(true);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                setSealUrl(asset.image_url);
                                setSealEnabled(true);
                              }
                            }}
                            className={`${styles.assetCard} ${active ? styles.assetCardActive : ""}`}
                          >
                            <button
                              type="button"
                              aria-label={`${asset.label} 삭제`}
                              className={styles.assetDeleteBtn}
                              onClick={(e) => void handleDeleteAsset(e, asset)}
                            >
                              ×
                            </button>
                            <div className={styles.assetThumbSquare} style={{ background: "#23201b" }}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>{asset.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={styles.opsHelp}>
                      인장을 한 번만 등록해 두면 흰 배경이 자동으로 투명 처리되어 보관함에 남습니다. 다음부터는 클릭만으로 바로 찍힙니다.
                    </p>
                  )}

                  {sealUrl && (
                    <div style={{ display: "grid", gap: "0.7em", paddingTop: "0.5em", borderTop: "1px solid var(--ops-border)" }}>
                      <div className={styles.range}>
                        {SEAL_POS_PRESETS.map((pos) => (
                          <button
                            key={pos.label}
                            type="button"
                            aria-pressed={sealX === pos.x && sealY === pos.y}
                            onClick={() => {
                              setSealEnabled(true);
                              setSealX(pos.x);
                              setSealY(pos.y);
                            }}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>

                      <div className={styles.formGridThree}>
                        <div>
                          <label className={styles.opsLabel}>가로 ({sealX}%)</label>
                          <input type="range" min={8} max={92} value={sealX} onChange={(e) => setSealX(Number(e.target.value))} style={{ width: "100%", accentColor: "var(--ops-accent)" }} />
                        </div>
                        <div>
                          <label className={styles.opsLabel}>세로 ({sealY}%)</label>
                          <input type="range" min={8} max={92} value={sealY} onChange={(e) => setSealY(Number(e.target.value))} style={{ width: "100%", accentColor: "var(--ops-accent)" }} />
                        </div>
                        <div>
                          <label className={styles.opsLabel}>크기 ({sealSize}px)</label>
                          <input type="range" min={60} max={240} step={5} value={sealSize} onChange={(e) => setSealSize(Number(e.target.value))} style={{ width: "100%", accentColor: "var(--ops-accent)" }} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 파트 B: 부적 기원 문구 + 1:1 고객 발송(마이페이지 / 핸드폰 결제 링크) */}
            <form onSubmit={handleSendPersonalOffer} className={styles.dayCard} style={{ gap: "0.9em" }}>
              <p className={styles.opsLabel} style={{ margin: 0 }}>
                2. 1:1 개인 맞춤 부적 발송 (마이페이지 전달 · 핸드폰 결제 링크 생성)
              </p>

              {/* 고객 이메일 회원 확인 */}
              <div>
                <label htmlFor="offer-email" className={styles.opsLabel}>
                  고객 이메일 / 아이디 (입력 시 해당 회원의 마이페이지로 자동 전달)
                </label>
                <div style={{ display: "flex", gap: "0.5em", flexWrap: "wrap" }}>
                  <input
                    id="offer-email"
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => {
                      setRecipientEmail(e.target.value);
                      setMemberLookupState("idle");
                      setMemberLookupLabel("");
                    }}
                    placeholder="예: customer@example.com (비워도 모바일 링크 생성 가능)"
                    className={styles.opsInput}
                    style={{ flex: "1 1 240px" }}
                  />
                  <button
                    type="button"
                    disabled={memberLookupState === "loading"}
                    className={styles.button}
                    onClick={() => void handleLookupMember()}
                  >
                    {memberLookupState === "loading" ? "조회 중…" : "회원 확인"}
                  </button>
                </div>
                {memberLookupLabel && (
                  <p
                    className={styles.opsHelp}
                    style={{
                      color: memberLookupState === "found" ? "var(--ops-price-accent)" : "var(--ops-muted)",
                      fontWeight: 700,
                    }}
                  >
                    {memberLookupLabel}
                  </p>
                )}
              </div>

              <div className={styles.formGrid}>
                <div>
                  <label htmlFor="offer-name" className={styles.opsLabel}>받으실 고객 이름 *</label>
                  <input
                    id="offer-name"
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="예: 홍길동"
                    className={styles.opsInput}
                  />
                </div>
                <div>
                  <label htmlFor="offer-phone" className={styles.opsLabel}>고객 연락처 (메모용 · 선택)</label>
                  <input
                    id="offer-phone"
                    type="text"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="예: 010-1234-5678"
                    className={styles.opsInput}
                  />
                </div>
              </div>

              <div className={styles.formGrid}>
                <div>
                  <label htmlFor="offer-title" className={styles.opsLabel}>부적 제목 *</label>
                  <input
                    id="offer-title"
                    type="text"
                    required
                    value={offerTitle}
                    onChange={(e) => setOfferTitle(e.target.value)}
                    className={styles.opsInput}
                  />
                </div>
                <div>
                  <label htmlFor="offer-date-label" className={styles.opsLabel}>부적 위 작은 라벨</label>
                  <input
                    id="offer-date-label"
                    type="text"
                    value={dateLabel}
                    onChange={(e) => setDateLabel(e.target.value)}
                    className={styles.opsInput}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="offer-quote" className={styles.opsLabel}>
                  부적 하단에 새길 기원 · 처방 문구 (비우면 글귀 없이 합성)
                </label>
                <textarea
                  id="offer-quote"
                  rows={2}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  className={styles.opsTextarea}
                />
              </div>

              <div>
                <label htmlFor="offer-dosa-msg" className={styles.opsLabel}>
                  고객 결제창에 보여줄 도사님 인사말 (선택)
                </label>
                <textarea
                  id="offer-dosa-msg"
                  rows={2}
                  value={dosaMessage}
                  onChange={(e) => setDosaMessage(e.target.value)}
                  placeholder="예: 상담하신 내용과 사주 흐름을 살펴 특별히 지어드린 수호 부적입니다."
                  className={styles.opsTextarea}
                />
              </div>

              <div className={styles.formGridThree}>
                <div>
                  <label htmlFor="offer-price" className={styles.opsLabel}>판매가 (원, 0원=무료 증정)</label>
                  <input
                    id="offer-price"
                    type="number"
                    min={0}
                    step={1000}
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(Number(e.target.value) || 0)}
                    className={styles.opsInput}
                  />
                </div>
                <div>
                  <label htmlFor="offer-days" className={styles.opsLabel}>이용 기간 (일)</label>
                  <input
                    id="offer-days"
                    type="number"
                    min={1}
                    max={3650}
                    value={offerDays}
                    onChange={(e) => setOfferDays(Number(e.target.value) || 30)}
                    className={styles.opsInput}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end" }}>
                  <label className={`${styles.checkCard} ${isLivingTalisman ? styles.checkCardActive : ""}`} style={{ width: "100%" }}>
                    <input
                      type="checkbox"
                      checked={isLivingTalisman}
                      onChange={(e) => setIsLivingTalisman(e.target.checked)}
                    />
                    매일 AI 처방 포함
                  </label>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6em", flexWrap: "wrap" }}>
                <button
                  type="submit"
                  disabled={sendingOffer}
                  className={`${styles.button} ${styles.buttonPrimary}`}
                >
                  {sendingOffer ? "부적 발송 중…" : "마이페이지 발송 · 핸드폰 결제 링크 생성"}
                </button>
              </div>

              {/* 방금 발송 완료된 링크 바로 복사 박스 */}
              {lastCreatedOffer && (
                <div className={styles.alertOk} style={{ display: "grid", gap: "0.6em" }}>
                  <div>
                    <strong>{lastCreatedOffer.recipient_name}님 전용 부적 발송 완료!</strong>
                    <div style={{ marginTop: 4, wordBreak: "break-all" }}>
                      모바일 결제 링크: {lastCreatedOffer.fullUrl}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.5em", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className={styles.button}
                      onClick={() => void copyShareUrl(lastCreatedOffer.share_code)}
                    >
                      결제 링크 복사
                    </button>
                    <button
                      type="button"
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      onClick={() => void copySmsTemplate(lastCreatedOffer)}
                    >
                      카톡 · 문자 안내문 통째로 복사
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* 하단: 최근 1:1 개인 부적 발송 내역 */}
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <h2>최근 1:1 개인 부적 발송 내역 ({offers.length}건)</h2>
            <p className={styles.opsHelp}>
              고객에게 보낸 부적의 결제·수령 현황을 확인하고 핸드폰 결제 링크를 다시 복사할 수 있습니다.
            </p>
          </div>
          <button type="button" className={styles.button} onClick={() => void loadOffers()}>
            새로고침
          </button>
        </div>

        {loadingOffers ? (
          <div className={styles.placeholder}>발송 내역을 불러오는 중입니다.</div>
        ) : offers.length === 0 ? (
          <div className={styles.placeholder}>아직 1:1로 발송한 맞춤 부적이 없습니다.</div>
        ) : (
          <div style={{ display: "grid", gap: "0.75em" }}>
            {offers.map((offer) => {
              const st = OFFER_STATUS_MAP[offer.status] || OFFER_STATUS_MAP.pending;
              return (
                <article key={offer.id} className={styles.dayCard}>
                  <div className={styles.toolbar}>
                    <div style={{ display: "grid", gap: "0.25em" }}>
                      <div style={{ display: "flex", gap: "0.45em", alignItems: "center", flexWrap: "wrap" }}>
                        <span className={`${styles.badge} ${st.cls}`}>{st.label}</span>
                        <strong style={{ fontSize: "1.05em" }}>
                          {offer.recipient_name}님 · {offer.title}
                        </strong>
                        <span className={`${styles.badge} ${styles.badgeMuted}`}>
                          {offer.price > 0 ? won(offer.price) : "무료 증정"} · {offer.duration_days}일
                        </span>
                      </div>
                      <div className={styles.memberId}>
                        {offer.recipient_email ? `이메일: ${offer.recipient_email}` : "이메일 미입력"}
                        {offer.recipient_user_id ? " (마이페이지 연결됨)" : " (모바일 링크 전달)"}
                        {offer.recipient_phone ? ` · ${offer.recipient_phone}` : ""}
                        {` · 코드: ${offer.share_code}`}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "0.45em", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className={styles.button}
                        onClick={() => void copyShareUrl(offer.share_code)}
                      >
                        링크 복사
                      </button>
                      <button
                        type="button"
                        className={`${styles.button} ${styles.buttonPrimary}`}
                        onClick={() => void copySmsTemplate(offer)}
                      >
                        문자 안내 복사
                      </button>
                      {offer.status === "pending" && (
                        <button
                          type="button"
                          className={styles.button}
                          onClick={() => void handleOfferStatus(offer, "cancelled")}
                        >
                          발송 취소
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${styles.button} ${styles.buttonDanger}`}
                        onClick={() => void handleDeleteOffer(offer)}
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}