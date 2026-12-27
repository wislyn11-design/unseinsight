"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Lock, Moon, Send, X } from "lucide-react";
import { createClient } from "@/app/lib/supabase/client";
import { LoginModal } from "@/app/components/layout/login-modal";
import DraggableMessengerFrame from "./DraggableMessengerFrame";
import {
  formatElapsedTimer,
  formatMsgTime,
  playConsultChime,
} from "./consult-saju-helper";

function parseObjectPos(val) {
  const parts = String(val || "50% 50%").trim().split(/\s+/);
  const toRatio = (tok, fallback) => {
    if (!tok) return fallback;
    if (tok === "left" || tok === "top") return 0;
    if (tok === "center") return 0.5;
    if (tok === "right" || tok === "bottom") return 1;
    if (tok.endsWith("%")) {
      const n = parseFloat(tok);
      return Number.isFinite(n) ? n / 100 : fallback;
    }
    return fallback;
  };
  return { x: toRatio(parts[0], 0.5), y: toRatio(parts[1], 0.5) };
}

function extractErrorMessage(err, fallback) {
  if (!err) return fallback;
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && typeof err.message === "string" && err.message.trim()) {
    return err.message.trim();
  }
  if (typeof err === "string" && err.trim()) return err.trim();
  return fallback;
}

export default function VipMoonPortal({
  posterSrc = "/brand/dragon-hero/poster.webp",
  loginNextPath = "/home",
} = {}) {
  const [db] = useState(() => createClient());
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState(undefined);
  const [loginOpen, setLoginOpen] = useState(false);

  // 메인 배너(DragonHero) 오른쪽 위 보름달 좌표 자동 추적
  const anchorRef = useRef(null);
  const moonUVRef = useRef({ u: 0.883, v: 0.14, dU: 0.095 });
  const imgMetaRef = useRef({ natW: 0, natH: 0 });
  const [moonBox, setMoonBox] = useState({
    left: "88.3%",
    top: "10%",
    size: 150,
  });

  // 초대 비밀번호 입력 모달 상태
  const [modalOpen, setModalOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [preMemo, setPreMemo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [codeError, setCodeError] = useState("");

  // VIP 카톡형 플로팅 메신저 상태
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [messengerMinimized, setMessengerMinimized] = useState(false);
  const [roomId, setRoomId] = useState("");
  const [roomData, setRoomData] = useState(null);
  const [adviserMeta, setAdviserMeta] = useState({ name: "VIP 도사님", specialty: "" });
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [waitStartedAt, setWaitStartedAt] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // VIP 도사님 본인 미리보기 모드
  const [previewMode, setPreviewMode] = useState(false);
  const [previewStage, setPreviewStage] = useState("waiting");
  const [previewMessages, setPreviewMessages] = useState([]);

  const prevStatusRef = useRef("");
  const prevMsgLenRef = useRef(0);
  const chatEndRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    db.auth.getUser().then(({ data }) => {
      if (active) setUser(data?.user ?? null);
    });
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_ev, session) => {
      if (!active) return;
      const nextU = session?.user ?? null;
      setUser(nextU);
      if (!nextU) {
        setModalOpen(false);
        setMessengerOpen(false);
        setRoomId("");
        setRoomData(null);
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [db]);

  // DragonHero 배너의 poster.webp에서 보름달 실제 좌표를 계산해 어떤 해상도에서도 정확히 일치
  useEffect(() => {
    const el = anchorRef.current;
    const section = el?.parentElement || anchorRef.current?.closest("section");
    if (!section) return;

    const recalc = () => {
      const boxW = section.clientWidth;
      const boxH = section.clientHeight;
      const { natW, natH } = imgMetaRef.current;
      if (!boxW || !boxH) return;

      if (!natW || !natH) {
        setMoonBox({
          left: `${Math.round(boxW * 0.883)}px`,
          top: `${Math.max(48, Math.round(boxH * 0.1))}px`,
          size: Math.max(120, Math.min(180, Math.round(boxH * 0.24))),
        });
        return;
      }

      const videoEl = section.querySelector("video");
      const artworkEl = section.querySelector("[data-dragon-artwork]");
      const posStr = videoEl
        ? window.getComputedStyle(videoEl).objectPosition
        : artworkEl
          ? window.getComputedStyle(artworkEl).backgroundPosition
          : "50% 50%";

      const scale = Math.max(boxW / natW, boxH / natH);
      const renW = natW * scale;
      const renH = natH * scale;
      const op = parseObjectPos(posStr);
      const offX = (boxW - renW) * op.x;
      const offY = (boxH - renH) * op.y;

      const { u, v, dU } = moonUVRef.current;
      const cx = offX + u * renW;
      const cy = offY + v * renH;
      const size = Math.max(116, Math.min(190, Math.round(dU * renW * 1.35)));

      const isCompact = boxW < 520;
      const finalSize = isCompact ? Math.max(96, Math.min(116, Math.round(boxH * 0.56))) : size;
      const clampedLeft = isCompact
        ? Math.max(boxW - 56, Math.min(boxW - 22, Math.round(cx)))
        : Math.max(36, Math.min(boxW - 36, Math.round(cx)));
      const clampedTop = isCompact
        ? Math.max(24, Math.min(Math.round(boxH * 0.42), Math.round(cy)))
        : Math.max(Math.round(finalSize * 0.35), Math.min(boxH - 36, Math.round(cy)));
      setMoonBox({
        left: `${clampedLeft}px`,
        top: `${clampedTop}px`,
        size: finalSize,
      });
    };

    let cancelled = false;
    const probeImg = new window.Image();
    probeImg.crossOrigin = "anonymous";
    probeImg.onload = () => {
      if (cancelled) return;
      const natW = probeImg.naturalWidth;
      const natH = probeImg.naturalHeight;
      imgMetaRef.current = { natW, natH };

      try {
        const cw = 280;
        const ch = Math.max(80, Math.round((natH / natW) * cw));
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(probeImg, 0, 0, cw, ch);
          const pixels = ctx.getImageData(0, 0, cw, ch).data;

          // 용 배너 오른쪽 상단 하늘의 보름달 구역만 탐색 (용 여의주 제외: x 78~97%, y 0~34%)
          const xStart = Math.floor(cw * 0.78);
          const xEnd = Math.floor(cw * 0.97);
          const yEnd = Math.floor(ch * 0.34);

          let sumX = 0;
          let sumY = 0;
          let count = 0;
          let minX = xEnd;
          let maxX = xStart;

          for (let y = 0; y < yEnd; y++) {
            for (let x = xStart; x < xEnd; x++) {
              const idx = (y * cw + x) * 4;
              const r = pixels[idx];
              const g = pixels[idx + 1];
              const b = pixels[idx + 2];
              if (r > 215 && g > 205 && b > 180) {
                sumX += x;
                sumY += y;
                count += 1;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
              }
            }
          }

          if (count > 8) {
            moonUVRef.current = {
              u: sumX / count / cw,
              v: sumY / count / ch,
              dU: Math.max(0.06, Math.min(0.13, (maxX - minX) / cw)),
            };
          }
        }
      } catch {
        // 기본 보름달 좌표 유지
      }
      recalc();
    };
    probeImg.onerror = () => {
      if (!cancelled) recalc();
    };
    probeImg.src = posterSrc;

    recalc();
    const ro = new ResizeObserver(() => recalc());
    ro.observe(section);
    window.addEventListener("resize", recalc);

    return () => {
      cancelled = true;
      ro.disconnect();
      window.removeEventListener("resize", recalc);
    };
  }, [posterSrc]);

  const fetchMessages = useCallback(
    async (targetRoomId) => {
      if (!targetRoomId || !user?.id) return null;
      const { data, error } = await db.rpc("consult_v2_customer_room_messages", {
        p_room: targetRoomId,
      });
      if (error) throw error;
      return data || null;
    },
    [db, user?.id],
  );

  // VIP 메신저 2초 실시간 폴링
  useEffect(() => {
    if (!messengerOpen || !roomId || previewMode || !user?.id) return;
    let alive = true;
    const sync = async () => {
      try {
        const data = await fetchMessages(roomId);
        if (!alive || !data) return;
        const nextSt = data?.room?.status || "";
        if (prevStatusRef.current === "waiting" && nextSt === "active") {
          playConsultChime();
        }
        prevStatusRef.current = nextSt;
        setRoomData(data);
      } catch {
        // 유지
      }
    };
    void sync();
    const timer = setInterval(() => void sync(), 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [messengerOpen, roomId, previewMode, user?.id, fetchMessages]);

  const liveMessages = previewMode
    ? previewMessages
    : Array.isArray(roomData?.messages)
      ? roomData.messages
      : [];

  useEffect(() => {
    if (!messengerOpen || messengerMinimized) return;
    if (liveMessages.length !== prevMsgLenRef.current) {
      prevMsgLenRef.current = liveMessages.length;
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [liveMessages.length, messengerOpen, messengerMinimized]);

  const handleMoonClick = async (event) => {
    event.preventDefault();
    event.stopPropagation();

    let activeUser = user;
    if (activeUser === undefined) {
      const { data } = await db.auth.getUser();
      activeUser = data?.user ?? null;
      setUser(activeUser);
    }

    if (!activeUser?.id) {
      setLoginOpen(true);
      return;
    }

    setCodeError("");
    setInviteCode("");
    setPreMemo("");
    setModalOpen(true);
  };

  const handleVerifyVipCode = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const cleanCode = inviteCode.trim();
    if (!cleanCode) {
      setCodeError("초대 비밀번호를 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    setCodeError("");
    try {
      const { data, error } = await db.rpc("consult_v2_vip_verify_and_request", {
        p_code: cleanCode,
        p_memo: preMemo.trim(),
      });
      if (error) throw error;

      const advName = data?.adviser_name || "VIP 도사님";
      setAdviserMeta({
        name: advName,
        specialty: data?.adviser_specialty || "VIP 비공개 1:1 명리 상담",
      });
      setWaitStartedAt(new Date().toISOString());
      setModalOpen(false);
      setInviteCode("");
      setPreMemo("");

      if (data?.preview) {
        setPreviewMode(true);
        setPreviewStage("waiting");
        setPreviewMessages([
          {
            client_message_id: "vip-preview-1",
            sender_id: data.adviser_id || "vip",
            body: `안녕하세요, ${advName} 도사입니다. 달빛 VIP 비밀 상담방이 연결되었습니다. 편하게 고민을 말씀해 주세요.`,
            sent_at: new Date().toISOString(),
          },
        ]);
        setRoomId("");
        setRoomData({
          room: {
            id: "preview",
            adviser_name: advName,
            status: "waiting",
          },
        });
        setMessengerOpen(true);
        setMessengerMinimized(false);
        return;
      }

      const nextRoomId = data?.room_id || "";
      setPreviewMode(false);
      setRoomId(nextRoomId);
      prevStatusRef.current = data?.status || "waiting";
      prevMsgLenRef.current = 0;
      setRoomData({
        room: {
          id: nextRoomId,
          adviser_id: data?.adviser_id,
          adviser_name: advName,
          status: data?.status || "waiting",
        },
        messages: [],
      });
      setMessengerOpen(true);
      setMessengerMinimized(false);

      if (nextRoomId) {
        const fetched = await fetchMessages(nextRoomId);
        if (fetched) setRoomData(fetched);
      }
    } catch (err) {
      const msg = extractErrorMessage(err, "초대 비밀번호 확인에 실패했습니다.");
      setCodeError(
        msg.toLowerCase().includes("function")
          ? "Supabase SQL Editor에서 supabase_vip_moon_consult_fix.sql 을 먼저 실행해 주세요."
          : msg,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSend = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    if (previewMode) {
      setPreviewMessages((prev) => [
        ...prev,
        {
          client_message_id: `vip-me-${Date.now()}`,
          sender_id: user?.id || "me",
          body: text,
          sent_at: new Date().toISOString(),
        },
      ]);
      setDraft("");
      return;
    }

    if (!roomId) return;
    setSending(true);
    try {
      const { error } = await db.rpc("consult_v2_customer_send", {
        p_room: roomId,
        p_body: text,
        p_client_id: crypto.randomUUID(),
      });
      if (error) throw error;
      setDraft("");
      const fetched = await fetchMessages(roomId);
      if (fetched) setRoomData(fetched);
    } catch {
      // 무시
    } finally {
      setSending(false);
    }
  };

  const handleCancelWaiting = async () => {
    if (previewMode) {
      setMessengerOpen(false);
      return;
    }
    if (!roomId) return;
    if (!window.confirm("VIP 도사님 연결 대기를 취소하시겠습니까?")) return;
    try {
      await db.rpc("consult_v2_customer_cancel", { p_room: roomId });
      setMessengerOpen(false);
    } catch {
      // 무시
    }
  };

  const currentStatus = previewMode
    ? previewStage
    : roomData?.room?.status || "waiting";

  const handleCloseMessenger = async () => {
    if (!previewMode && roomId && currentStatus === "waiting") {
      const ok = window.confirm(
        "도사님 연결 대기 중입니다. 창을 닫으면 상담 신청이 취소됩니다. 닫으시겠습니까?",
      );
      if (!ok) return;
      try {
        await db.rpc("consult_v2_customer_cancel", { p_room: roomId });
      } catch {
        // 무시
      }
    }
    setMessengerOpen(false);
  };
  const currentName = roomData?.room?.adviser_name || adviserMeta.name || "VIP 도사님";

  const overlays = (
    <>
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="달빛 VIP 비밀 상담 입장"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submitting) setModalOpen(false);
          }}
          className="fixed inset-0 z-[9995] flex items-center justify-center bg-[#081226]/65 p-4 backdrop-blur-xs"
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] overflow-hidden rounded-[28px] border border-[#2d3f66] bg-[#0f1d38] text-white shadow-[0_28px_72px_rgba(4,10,24,0.55)]"
            style={{
              fontFamily:
                "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
            }}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#f4d48c]/15 text-[#f4d48c]">
                  <Moon className="h-6 w-6" />
                </span>
                <div>
                  <span className="text-[12.5px] font-extrabold tracking-wide text-[#f4d48c]">
                    VIP SECRET LOUNGE
                  </span>
                  <h2 className="text-[21px] font-black text-white">달빛 VIP 비밀 상담</h2>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                aria-label="닫기"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleVerifyVipCode} className="space-y-4 p-6">
              <p className="text-[15.5px] leading-relaxed text-[#cbd5e1]">
                VIP 전담 도사님께 안내받으신 <strong className="text-[#f4d48c]">초대 비밀번호</strong>를
                입력하시면 비공개 1:1 메신저로 바로 연결됩니다.
              </p>

              <div>
                <label
                  htmlFor="vip-moon-code-input"
                  className="mb-1.5 flex items-center gap-1.5 text-[15px] font-bold text-[#f8fafc]"
                >
                  <Lock className="h-4 w-4 text-[#f4d48c]" />
                  VIP 초대 비밀번호 *
                </label>
                <input
                  id="vip-moon-code-input"
                  type="password"
                  required
                  autoFocus
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="초대 비밀번호를 입력하세요"
                  className="h-12 w-full rounded-xl border border-white/20 bg-white/10 px-4 text-[17px] font-bold tracking-wider text-white placeholder:font-normal placeholder:tracking-normal placeholder:text-white/45 outline-none focus:border-[#f4d48c] focus:bg-white/15"
                />
              </div>

              <div>
                <label
                  htmlFor="vip-moon-memo-input"
                  className="mb-1.5 block text-[14.5px] font-bold text-[#cbd5e1]"
                >
                  VIP 도사님께 미리 남길 고민 (선택)
                </label>
                <textarea
                  id="vip-moon-memo-input"
                  rows={2}
                  maxLength={500}
                  value={preMemo}
                  onChange={(e) => setPreMemo(e.target.value)}
                  placeholder="예: 사업 확장 시기와 귀인 운을 여쭙고 싶습니다."
                  className="w-full resize-none rounded-xl border border-white/15 bg-white/10 p-3.5 text-[15.5px] text-white placeholder:text-white/40 outline-none focus:border-[#f4d48c]"
                />
              </div>

              {codeError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-[14.5px] font-bold leading-relaxed text-rose-200"
                >
                  {codeError}
                </div>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="h-12 flex-1 rounded-xl border border-white/20 bg-transparent text-[15.5px] font-bold text-white/85 hover:bg-white/10"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e5b85c] to-[#f6d98c] text-[16.5px] font-black text-[#111f3c] shadow-lg transition hover:brightness-105 disabled:opacity-60"
                >
                  <Moon className="h-4 w-4" aria-hidden="true" />
                  <span>{submitting ? "비밀번호 확인 중..." : "VIP 상담 연결하기"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DraggableMessengerFrame
        open={messengerOpen}
        minimized={messengerMinimized}
        onMinimize={() => setMessengerMinimized(true)}
        onRestore={() => setMessengerMinimized(false)}
        onClose={handleCloseMessenger}
        ariaLabel={`${currentName} VIP 비밀 상담 메신저`}
        pillLabel={`🌙 VIP ${currentName} · ${
          currentStatus === "active"
            ? "상담중"
            : currentStatus === "waiting"
              ? "연결중..."
              : "종료됨"
        }`}
        pillStatus={currentStatus}
        headerLeft={
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f4d48c]/20 text-[#f4d48c]">
              <Moon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 rounded-md bg-[#f4d48c] px-2 py-0.5 text-[12px] font-black text-[#111f3c]">
                  VIP 비밀
                </span>
                <strong className="truncate text-[18px] font-extrabold">
                  {currentName} 도사님
                </strong>
              </div>
              <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-white/80">
                <span
                  className={`h-2 w-2 rounded-full ${
                    currentStatus === "active"
                      ? "bg-[#4ade80]"
                      : currentStatus === "waiting"
                        ? "animate-pulse bg-[#fbbf24]"
                        : "bg-[#94a3b8]"
                  }`}
                />
                <span className="truncate">
                  {currentStatus === "active"
                    ? "VIP 실시간 상담 연결됨 · 드래그 · 크기 조절"
                    : currentStatus === "waiting"
                      ? "VIP 도사님과 연결중입니다 · 드래그 · 크기 조절"
                      : "VIP 상담 종료"}
                </span>
              </div>
            </div>
          </div>
        }
      >
        {previewMode && (
          <div className="flex items-center justify-between gap-2 border-b border-[#c7dafc] bg-[#edf3ff] px-3.5 py-2 text-[13.5px] font-extrabold text-[#1843ad]">
            <span>VIP 도사님 본인 미리보기</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setPreviewStage("waiting")}
                className={`rounded-lg px-2.5 py-1 ${
                  previewStage === "waiting"
                    ? "bg-[#2158dc] text-white"
                    : "bg-white text-[#475569]"
                }`}
              >
                연결중
              </button>
              <button
                type="button"
                onClick={() => setPreviewStage("active")}
                className={`rounded-lg px-2.5 py-1 ${
                  previewStage === "active"
                    ? "bg-[#067647] text-white"
                    : "bg-white text-[#475569]"
                }`}
              >
                채팅
              </button>
            </div>
          </div>
        )}

        {currentStatus === "waiting" ? (
          <div className="flex flex-1 flex-col justify-between bg-[#e6eef8] p-6">
            <div className="my-auto flex flex-col items-center text-center">
              <div className="relative grid h-24 w-24 place-items-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#eab308]/25" />
                <span className="relative grid h-20 w-20 place-items-center rounded-full bg-[#111f3c] text-[#f4d48c] shadow-md">
                  <Moon className="h-9 w-9" />
                </span>
              </div>
              <span className="mt-4 rounded-full bg-[#111f3c] px-3.5 py-1 text-[13px] font-extrabold text-[#f4d48c]">
                VIP 초대 인증 완료
              </span>
              <h3 className="mt-3 text-[22px] font-black text-[#111f3c]">
                {currentName} 도사님과 연결중입니다
              </h3>
              <p className="mt-2 text-[16px] leading-relaxed text-[#475569]">
                VIP 도사님께 비공개 상담 알림을 보냈습니다.
                <br />
                수락하시면 바로 실시간 채팅이 시작됩니다.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#c7dafc] bg-white px-4 py-1.5 text-[15px] font-extrabold tabular-nums text-[#1843ad] shadow-2xs">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#2158dc]" />
                <span>연결 대기 {formatElapsedTimer(waitStartedAt, nowMs)}</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-4">
              {!previewMode && roomId && (
                <form onSubmit={handleSend} className="flex gap-2">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="기다리면서 고민을 미리 남겨두세요..."
                    className="h-11 flex-1 rounded-xl border border-[#c7d6ec] bg-white px-3.5 text-[16px] outline-none focus:border-[#2158dc]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="h-11 shrink-0 rounded-xl bg-[#2158dc] px-4 text-[15.5px] font-extrabold text-white disabled:opacity-50"
                  >
                    전달
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={() => void handleCancelWaiting()}
                className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-white/90 text-[15.5px] font-bold text-[#475569] hover:bg-white hover:text-[#b42318]"
              >
                연결 대기 취소
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto bg-[#dce7f5] px-4 py-4">
              <div className="mx-auto w-fit rounded-full bg-[#111f3c]/10 px-3.5 py-1 text-[13.5px] font-bold text-[#334155]">
                {currentStatus === "active"
                  ? `🌙 ${currentName} VIP 도사님과 연결되었습니다`
                  : "종료된 VIP 상담입니다"}
              </div>
              {liveMessages.map((m) => {
                const isMine = m.sender_id === user?.id || m.sender_id === "me";
                return (
                  <div
                    key={m.client_message_id}
                    className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                  >
                    {!isMine && (
                      <span className="mb-1 px-1 text-[13.5px] font-extrabold text-[#334155]">
                        {currentName} 도사님
                      </span>
                    )}
                    <div
                      className={`flex items-end gap-1.5 ${
                        isMine ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      <div
                        className={`max-w-[78%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[17px] leading-relaxed shadow-2xs ${
                          isMine
                            ? "rounded-tr-sm bg-[#FEE500] font-medium text-[#191919]"
                            : "rounded-tl-sm bg-white text-[#111f3c]"
                        }`}
                      >
                        {m.body}
                      </div>
                      <span className="shrink-0 text-[12.5px] font-semibold text-[#5b6b82]">
                        {formatMsgTime(m.sent_at)}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            {currentStatus === "closed" ? (
              <div className="flex items-center justify-between gap-2 border-t border-[#e2e8f4] bg-white px-4 py-3.5">
                <span className="text-[15.5px] font-bold text-[#64748b]">VIP 상담이 종료되었습니다</span>
                <button
                  type="button"
                  onClick={() => {
                    setMessengerOpen(false);
                    setModalOpen(true);
                  }}
                  className="h-10 rounded-xl bg-[#111f3c] px-4 text-[15px] font-extrabold text-[#f4d48c]"
                >
                  다시 연결하기
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="flex items-end gap-2 border-t border-[#e2e8f4] bg-white p-3"
              >
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (draft.trim()) void handleSend(e);
                    }
                  }}
                  placeholder="메시지를 입력하세요 (Enter 전송)"
                  className="flex-1 resize-none rounded-xl border border-[#d6e0f0] bg-[#f8fafd] px-3.5 py-2.5 text-[17px] leading-snug text-[#111f3c] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex h-[48px] shrink-0 items-center justify-center gap-1 rounded-xl bg-[#FEE500] px-4 text-[16.5px] font-extrabold text-[#191919] shadow-2xs transition hover:bg-[#f5dc00] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>전송</span>
                </button>
              </form>
            )}
          </>
        )}
      </DraggableMessengerFrame>

      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} nextPath={loginNextPath} />
    </>
  );

  return (
    <>
      <span ref={anchorRef} style={{ display: "none" }} aria-hidden="true" />

      {/* 완전 스텔스 보름달 클릭 영역: 호버 효과 없음 · 커서 변경 없음(default) · 테두리/빛 없음 */}
      <div
        onClick={(e) => void handleMoonClick(e)}
        aria-hidden="true"
        style={{
          position: "absolute",
          left: moonBox.left,
          top: moonBox.top,
          width: `${moonBox.size}px`,
          height: `${moonBox.size}px`,
          transform: "translate(-50%, -50%)",
          zIndex: 35,
          borderRadius: "9999px",
          background: "transparent",
          cursor: "default",
          userSelect: "none",
          WebkitTapHighlightColor: "transparent",
          touchAction: "manipulation",
        }}
      />

      {mounted ? createPortal(overlays, document.body) : null}
    </>
  );
}
