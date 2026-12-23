"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Send,
} from "lucide-react";
import { createClient } from "@/app/lib/supabase/client";
import DraggableMessengerFrame from "./DraggableMessengerFrame";
import {
  buildCustomerSajuModel,
  formatElapsedTimer,
  formatMsgTime,
  playConsultChime,
} from "./consult-saju-helper";

const QUICK_REPLIES = [
  {
    label: "인사말",
    text: "안녕하세요, 운세인사이트 상담실입니다. 남겨주신 사주 원국을 먼저 살펴보았습니다. 지금 가장 마음이 쓰이는 고민부터 편하게 말씀해 주세요.",
  },
  {
    label: "원국 확인",
    text: "사주 원국과 오행의 흐름을 확인했습니다. 핵심 포인트를 짚어드릴 테니, 현재 상황이나 선택지를 조금 더 들려주시겠어요?",
  },
  {
    label: "시기·흐름",
    text: "전체 흐름으로 보면 무리하게 서두르기보다 기반을 다진 뒤 움직이는 시기가 훨씬 유리합니다. 구체적인 시기를 함께 잡아보겠습니다.",
  },
  {
    label: "마무리",
    text: "오늘 1:1 상담은 여기까지 마무리하겠습니다. 말씀드린 핵심 포인트를 꼭 기억하시고, 궁금한 점이 생기면 언제든 다시 찾아주세요.",
  },
];

const MISSED_CONSULT_KEY = "unseinsight_dosa_missed_consults";

function isCancelledBeforeAccept(room) {
  if (!room || room.status !== "closed") return false;
  if (
    room.close_reason === "customer_cancelled" ||
    room.close_reason === "customer_deleted"
  ) {
    return true;
  }
  return room.started_at === null;
}

function saveMissedConsultNotice(entry) {
  if (typeof window === "undefined" || !entry?.roomId) return;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(MISSED_CONSULT_KEY) || "[]");
    const list = Array.isArray(parsed) ? parsed : [];
    const next = [entry, ...list.filter((item) => item.roomId !== entry.roomId)].slice(0, 20);
    window.localStorage.setItem(MISSED_CONSULT_KEY, JSON.stringify(next));
  } catch {
    // 무시
  }
}

export default function GlobalDosaMessenger() {
  const pathname = usePathname() || "";
  const router = useRouter();
  const [db] = useState(() => createClient());
  const [mounted, setMounted] = useState(false);

  const [user, setUser] = useState(null);
  const [isAdviser, setIsAdviser] = useState(false);

  // 대기/진행 중 상담방 목록
  const [waitingList, setWaitingList] = useState([]);
  const [activeList, setActiveList] = useState([]);

  // 메신저 창 상태
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [messengerMinimized, setMessengerMinimized] = useState(false);
  const [roomId, setRoomId] = useState("");
  const [roomDetail, setRoomDetail] = useState(null);
  const [draft, setDraft] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const prevUserIdRef = useRef(undefined);
  const knownWaitingIdsRef = useRef(null);
  const knownLastMsgRef = useRef(new Map());
  const dismissedWaitingRef = useRef(new Set());
  const initialPopupDoneRef = useRef(false);
  const prevMsgCountRef = useRef(0);
  const chatEndRef = useRef(null);
  const originalTitleRef = useRef("");

  // /consult/me 에서는 DosaConsultWorkspace가 자체 메신저를 띄우므로 중복 실행 방지
  const isOnDosaPage =
    pathname === "/consult/me" || pathname.startsWith("/consult/me/");

  const [cancelToast, setCancelToast] = useState(null);
  const prevRoomStatusRef = useRef("");
  const knownWaitingMapRef = useRef(new Map());

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!messengerOpen && waitingList.length === 0) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [messengerOpen, waitingList.length]);

  // 인증 상태 감지
  useEffect(() => {
    let active = true;
    const syncAuth = async () => {
      const {
        data: { user: u },
      } = await db.auth.getUser();
      if (active) setUser(u ?? null);
    };
    void syncAuth();

    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, session) => {
      if (active) setUser(session?.user ?? null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [db]);

  // 계정 전환/로그아웃 시 모든 상태 초기화
  useEffect(() => {
    const nextId = user?.id ?? null;
    if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== nextId) {
      setIsAdviser(false);
      setWaitingList([]);
      setActiveList([]);
      setMessengerOpen(false);
      setMessengerMinimized(false);
      setRoomId("");
      setRoomDetail(null);
      setDraft("");
      knownWaitingIdsRef.current = null;
      knownLastMsgRef.current = new Map();
      dismissedWaitingRef.current = new Set();
      initialPopupDoneRef.current = false;
      prevMsgCountRef.current = 0;
    }
    prevUserIdRef.current = nextId;
  }, [user?.id]);

  // /consult/me 로 이동하면 글로벌 팝업은 깔끔히 닫고 전용 상담실에 넘김
  useEffect(() => {
    if (isOnDosaPage) {
      setMessengerOpen(false);
      setMessengerMinimized(false);
    }
  }, [isOnDosaPage]);

  // 로그인한 계정이 활성 도사님인지 확인 (일반 고객이면 여기서 멈춰 폴링 0회)
  useEffect(() => {
    if (!user?.id) {
      setIsAdviser(false);
      return;
    }
    let active = true;
    const checkAdviser = async () => {
      try {
        const { data } = await db
          .from("dosa_chat_advisers")
          .select("user_id")
          .eq("user_id", user.id)
          .eq("active", true)
          .maybeSingle();
        if (active) setIsAdviser(Boolean(data));
      } catch {
        if (active) setIsAdviser(false);
      }
    };
    void checkAdviser();
    return () => {
      active = false;
    };
  }, [db, user?.id]);

  const fetchRoomDetail = useCallback(
    async (targetRoomId) => {
      if (!targetRoomId || !isAdviser) return null;
      const { data, error } = await db.rpc("consult_v2_dosa_room_detail", {
        p_room: targetRoomId,
      });
      if (error) throw error;
      return data || null;
    },
    [db, isAdviser],
  );

  const openMessengerForRoom = useCallback(
    async (targetRoomId) => {
      if (!targetRoomId) return;
      dismissedWaitingRef.current.delete(targetRoomId);
      setRoomId(targetRoomId);
      setMessengerOpen(true);
      setMessengerMinimized(false);
      prevMsgCountRef.current = 0;
      prevRoomStatusRef.current = "";
      try {
        const data = await fetchRoomDetail(targetRoomId);
        if (data) {
          setRoomDetail(data);
          prevRoomStatusRef.current = data?.room?.status || "";
        }
      } catch {
        // 폴링이 이어받음
      }
    },
    [fetchRoomDetail],
  );

  // 어느 페이지에 있든 3초마다 내 상담 신청 인박스 감시 -> 신규 신청 시 즉시 메신저 팝업 + 알림음
  const pollInbox = useCallback(async () => {
    if (!user?.id || !isAdviser || isOnDosaPage) return;
    try {
      const { data, error } = await db.rpc("consult_v2_dosa_inbox", {
        p_scope: "mine",
      });
      if (error) return;
      const list = Array.isArray(data) ? data : [];

      const waitingRooms = list.filter((r) => r.status === "waiting");
      const activeRooms = list.filter((r) => r.status === "active");
      setWaitingList(waitingRooms);
      setActiveList(activeRooms);

      const nextWaitingIds = new Set(waitingRooms.map((r) => r.room_id));
      let newlyArrivedWaiting = null;
      let incomingActiveRoom = null;
      let shouldChime = false;

      if (knownWaitingIdsRef.current !== null) {
        for (const wr of waitingRooms) {
          if (!knownWaitingIdsRef.current.has(wr.room_id)) {
            newlyArrivedWaiting = wr;
            shouldChime = true;
            dismissedWaitingRef.current.delete(wr.room_id);
            break;
          }
        }
        if (!newlyArrivedWaiting) {
          for (const row of list) {
            const prevTs = knownLastMsgRef.current.get(row.room_id);
            if (
              prevTs &&
              row.last_message_at &&
              row.last_message_at > prevTs &&
              row.last_sender_id &&
              row.last_sender_id !== user.id
            ) {
              shouldChime = true;
              if (row.status === "active" && (!messengerOpen || messengerMinimized)) {
                incomingActiveRoom = row;
              }
              break;
            }
          }
        }
      } else if (!initialPopupDoneRef.current && waitingRooms.length > 0) {
        const firstWaiting = waitingRooms.find(
          (w) => !dismissedWaitingRef.current.has(w.room_id),
        );
        if (firstWaiting) {
          newlyArrivedWaiting = firstWaiting;
          shouldChime = true;
        }
        initialPopupDoneRef.current = true;
      }

      if (knownWaitingMapRef.current.size > 0) {
        for (const [prevId, prevRow] of knownWaitingMapRef.current.entries()) {
          if (!nextWaitingIds.has(prevId)) {
            const updated = list.find((r) => r.room_id === prevId);
            if (updated && updated.status === "closed") {
              const entry = {
                roomId: prevId,
                customerName: updated.customer_name || prevRow.customer_name || "고객",
                at: new Date().toISOString(),
              };
              saveMissedConsultNotice(entry);
              setCancelToast(entry);
              if (roomId === prevId) {
                setMessengerOpen(false);
                setMessengerMinimized(false);
                setRoomId("");
                setRoomDetail(null);
                prevRoomStatusRef.current = "";
              }
            }
          }
        }
      }
      const nextWaitingMap = new Map();
      for (const wr of waitingRooms) nextWaitingMap.set(wr.room_id, wr);
      knownWaitingMapRef.current = nextWaitingMap;

      knownWaitingIdsRef.current = nextWaitingIds;
      const nextMap = new Map();
      for (const row of list) {
        nextMap.set(row.room_id, row.last_message_at || "");
      }
      knownLastMsgRef.current = nextMap;

      if (shouldChime) {
        try {
          playConsultChime();
        } catch {
          // 브라우저 자동재생 정책 무시
        }
      }

      if (newlyArrivedWaiting) {
        void openMessengerForRoom(newlyArrivedWaiting.room_id);
      } else if (incomingActiveRoom) {
        void openMessengerForRoom(incomingActiveRoom.room_id);
      }
    } catch {
      // 네트워크 일시 오류 조용히 무시
    }
  }, [db, user?.id, isAdviser, isOnDosaPage, messengerOpen, messengerMinimized, roomId, openMessengerForRoom]);

  useEffect(() => {
    if (!isAdviser || isOnDosaPage || !user?.id) return;
    void pollInbox();
    const timer = setInterval(() => void pollInbox(), 3000);
    return () => clearInterval(timer);
  }, [isAdviser, isOnDosaPage, user?.id, pollInbox]);

  // 열린 메신저 창 2초 실시간 폴링
  useEffect(() => {
    if (!messengerOpen || !roomId || !isAdviser || isOnDosaPage) return;
    let alive = true;
    const syncDetail = async () => {
      try {
        const data = await fetchRoomDetail(roomId);
        if (!alive || !data) return;
        const room = data.room;
        const wasWaiting = prevRoomStatusRef.current === "waiting";
        if (room?.status === "closed" && (wasWaiting || isCancelledBeforeAccept(room))) {
          const entry = {
            roomId: room.id || roomId,
            customerName: room.customer_name || "고객",
            at: new Date().toISOString(),
          };
          saveMissedConsultNotice(entry);
          setCancelToast(entry);
          setMessengerOpen(false);
          setMessengerMinimized(false);
          setRoomId("");
          setRoomDetail(null);
          prevRoomStatusRef.current = "";
          void pollInbox();
          return;
        }
        prevRoomStatusRef.current = room?.status || "";
        setRoomDetail(data);
      } catch {
        // 무시
      }
    };
    void syncDetail();
    const timer = setInterval(() => void syncDetail(), 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [messengerOpen, roomId, isAdviser, isOnDosaPage, fetchRoomDetail, pollInbox]);

  // 대기 중인 상담 신청이 있을 때 브라우저 탭 제목 깜빡임으로 알림
  useEffect(() => {
    if (typeof document === "undefined" || isOnDosaPage || !isAdviser) return;
    if (waitingList.length === 0) {
      if (originalTitleRef.current) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = "";
      }
      return;
    }

    if (!originalTitleRef.current) {
      originalTitleRef.current = document.title;
    }
    const baseTitle = originalTitleRef.current;
    let flag = false;
    const id = setInterval(() => {
      flag = !flag;
      document.title = flag
        ? `🔔 [상담 신청 ${waitingList.length}건] ${baseTitle}`
        : baseTitle;
    }, 1200);

    return () => {
      clearInterval(id);
      if (originalTitleRef.current) {
        document.title = originalTitleRef.current;
      }
    };
  }, [waitingList.length, isOnDosaPage, isAdviser]);

  const messages = roomDetail?.messages || [];
  useEffect(() => {
    if (!messengerOpen || messengerMinimized) return;
    if (messages.length !== prevMsgCountRef.current) {
      prevMsgCountRef.current = messages.length;
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, messengerOpen, messengerMinimized]);

  const runAction = async (action, body = "") => {
    if (!roomId || actionBusy) return;
    setActionBusy(true);
    try {
      const { error } = await db.rpc("consult_v2_dosa_action", {
        p_room: roomId,
        p_action: action,
        p_body: body,
        p_client_id: action === "reply" ? crypto.randomUUID() : null,
      });
      if (error) throw error;
      if (action === "reply") setDraft("");
      const refreshed = await fetchRoomDetail(roomId);
      if (refreshed) setRoomDetail(refreshed);
      await pollInbox();
    } catch {
      // 무시
    } finally {
      setActionBusy(false);
    }
  };

  const handleCloseMessenger = () => {
    const st = roomDetail?.room?.status;
    if (roomId && st === "waiting") {
      dismissedWaitingRef.current.add(roomId);
    }
    setMessengerOpen(false);
  };

  const handleGoToDosaStudio = () => {
    const targetUrl = roomId ? `/consult/me?room=${encodeURIComponent(roomId)}` : "/consult/me";
    setMessengerOpen(false);
    router.push(targetUrl);
  };

  const sajuModel = useMemo(
    () => buildCustomerSajuModel(roomDetail?.customer_saju || null),
    [roomDetail?.customer_saju],
  );

  if (!mounted || !isAdviser || isOnDosaPage) return null;

  const room = roomDetail?.room || null;
  const status = room?.status || "waiting";

  // 메신저가 닫혀 있을 때도 대기 중이거나 진행 중인 상담이 있으면 우측 하단에 알림 배지 표시
  const showFloatingAlertPill =
    !messengerOpen && (waitingList.length > 0 || activeList.length > 0);
  const topAlertRoom = waitingList[0] || activeList[0] || null;

  const content = (
    <>
      {showFloatingAlertPill && topAlertRoom && (
        <div
          className="fixed bottom-5 right-5 z-[9985] flex items-center gap-2"
          style={{
            fontFamily:
              "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
          }}
        >
          <button
            type="button"
            onClick={() => void openMessengerForRoom(topAlertRoom.room_id)}
            className={`flex items-center gap-3 rounded-full border px-5 py-3.5 text-white shadow-[0_14px_34px_rgba(17,31,60,0.36)] transition hover:-translate-y-0.5 ${
              waitingList.length > 0
                ? "border-[#fdba74] bg-[#c2410c]"
                : "border-[#1e3a73] bg-[#111f3c]"
            }`}
          >
            <span className="relative flex h-3.5 w-3.5">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  waitingList.length > 0
                    ? "animate-ping bg-[#fef08a]"
                    : "bg-[#22c55e]"
                }`}
              />
              <span
                className={`relative inline-flex h-3.5 w-3.5 rounded-full ${
                  waitingList.length > 0 ? "bg-[#fde047]" : "bg-[#22c55e]"
                }`}
              />
            </span>
            {waitingList.length > 0 ? (
              <span className="flex items-center gap-1.5 text-[16px] font-extrabold">
                <Bell className="h-4 w-4" />
                <span>
                  {topAlertRoom.customer_name}님 상담 신청 ({waitingList.length}건) · 열기
                </span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-[16px] font-extrabold">
                <MessageCircle className="h-4 w-4" />
                <span>{topAlertRoom.customer_name}님 상담중 · 메신저 열기</span>
              </span>
            )}
          </button>
        </div>
      )}

      <DraggableMessengerFrame
        open={messengerOpen && Boolean(room)}
        minimized={messengerMinimized}
        onMinimize={() => setMessengerMinimized(true)}
        onRestore={() => setMessengerMinimized(false)}
        onClose={handleCloseMessenger}
        ariaLabel={`${room?.customer_name || "고객"}님 1:1 상담 메신저`}
        pillLabel={`도사님 창 · ${room?.customer_name || "고객"}님 (${
          status === "waiting"
            ? "상담 신청 도착!"
            : status === "active"
              ? "상담중"
              : "완료"
        })`}
        pillStatus={status}
        headerLeft={
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15 text-[20px] font-black text-[#f4d48c]">
              {String(room?.customer_name || "고").slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 rounded-md bg-[#f4d48c] px-2 py-0.5 text-[12px] font-black text-[#111f3c]">
                  도사님 창
                </span>
                <strong className="truncate text-[18px] font-extrabold">
                  고객: {room?.customer_name || "고객"}님
                </strong>
                {status === "active" && room?.started_at && (
                  <span className="shrink-0 rounded-md bg-white/15 px-1.5 py-0.5 text-[12.5px] font-bold tabular-nums text-[#fde68a]">
                    {formatElapsedTimer(room.started_at, nowMs)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-white/80">
                <span
                  className={`h-2 w-2 rounded-full ${
                    status === "active"
                      ? "bg-[#4ade80]"
                      : status === "waiting"
                        ? "animate-pulse bg-[#fbbf24]"
                        : "bg-[#94a3b8]"
                  }`}
                />
                <span className="truncate">
                  {status === "active"
                    ? "실시간 상담 연결됨 · 드래그 이동 · 크기 조절"
                    : status === "waiting"
                      ? "상담 수락 대기중 · 드래그 이동 · 크기 조절"
                      : "종료된 상담 기록"}
                </span>
              </div>
            </div>
          </div>
        }
        headerExtra={
          status === "active" && room?.id ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => {
                if (window.confirm("이 1:1 상담을 종료하시겠습니까?")) {
                  void runAction("close");
                }
              }}
              className="mr-1 rounded-lg bg-[#ef4444]/90 px-2.5 py-1.5 text-[13px] font-extrabold text-white transition hover:bg-[#dc2626]"
            >
              종료
            </button>
          ) : null
        }
      >
        {/* 상단 전체 만세력 상담실 바로가기 바 */}
        <div className="flex items-center justify-between gap-2 border-b border-[#dbe5f4] bg-[#f4f7fc] px-4 py-2 text-[13.5px]">
          <span className="truncate font-bold text-[#475569]">
            {sajuModel?.hasAnyPillar
              ? `${sajuModel.dayMasterLabel || ""} · ${sajuModel.dominantText || ""}`
              : "전체 만세력·대운·메모는 상담실에서 확인"}
          </span>
          <button
            type="button"
            onClick={handleGoToDosaStudio}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#111f3c] px-2.5 py-1 text-[12.5px] font-extrabold text-white hover:bg-[#1e325c]"
          >
            <span>전체 만세력</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* A) 대기중 상태 (본문 스크롤 + 하단 수락 버튼 항상 고정) */}
        {status === "waiting" ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#e6eef8]">
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
              <div className="flex flex-col items-center text-center">
                <div className="relative grid h-16 w-16 place-items-center sm:h-20 sm:w-20">
                  <span className="absolute inset-0 animate-ping rounded-full bg-[#ea580c]/25" />
                  <span className="relative grid h-14 w-14 place-items-center rounded-full bg-[#111f3c] text-[24px] font-black text-[#f4d48c] shadow-md sm:h-16 sm:w-16 sm:text-[28px]">
                    {String(room?.customer_name || "고").slice(0, 1)}
                  </span>
                </div>

                <span className="mt-3 rounded-full border border-[#fed7aa] bg-[#fff7ed] px-3 py-0.5 text-[13px] font-extrabold text-[#c2410c]">
                  신규 1:1 상담 신청 도착
                </span>
                <h3 className="mt-2 text-[20px] font-black text-[#111f3c] sm:text-[22px]">
                  {room?.customer_name}님이 상담을 신청했습니다
                </h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#475569] sm:text-[15.5px]">
                  아래 <strong>수락</strong> 버튼을 누르시면 고객님의 메신저가 즉시 열리며
                  <br />
                  지금 화면에서 바로 실시간 1:1 대화가 시작됩니다.
                </p>

                {sajuModel?.hasAnyPillar && (
                  <div className="mt-3 w-full rounded-2xl border border-[#c7dafc] bg-white px-4 py-2.5 text-left">
                    <p className="text-[12.5px] font-extrabold text-[#1843ad]">고객 만세력 요약</p>
                    <p className="mt-0.5 text-[14.5px] font-bold text-[#111f3c]">
                      {sajuModel.metaLine}
                    </p>
                    <p className="mt-0.5 text-[13.5px] font-semibold text-[#8c2d45]">
                      {sajuModel.dayMasterLabel} · {sajuModel.dominantText}
                    </p>
                  </div>
                )}

                {(room?.customer_memo || messages.length > 0) && (
                  <div className="mt-2.5 w-full rounded-2xl border border-[#fed7aa] bg-[#fffaf5] px-4 py-2.5 text-left">
                    <p className="text-[12.5px] font-extrabold text-[#c2410c]">고객이 남긴 고민</p>
                    <p className="mt-0.5 line-clamp-3 text-[14.5px] font-semibold leading-relaxed text-[#7c2d12]">
                      “{messages[messages.length - 1]?.body || room?.customer_memo}”
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="shrink-0 space-y-2 border-t border-[#cfdcf0] bg-white px-5 py-3.5 shadow-[0_-6px_16px_rgba(17,31,60,0.06)] sm:px-6">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void runAction("accept")}
                className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2158dc] text-[17.5px] font-extrabold text-white shadow-[0_8px_20px_rgba(33,88,220,0.32)] transition hover:bg-[#1843ad] disabled:opacity-60"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>{actionBusy ? "연결 중..." : "수락하고 실시간 상담 시작"}</span>
              </button>
              <button
                type="button"
                onClick={handleGoToDosaStudio}
                className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafd] text-[14.5px] font-bold text-[#1e2d4a] hover:bg-white"
              >
                도사님 상담실(전체 만세력)로 이동
              </button>
            </div>
          </div>
        ) : (
          /* B) 상담중(active) / 종료(closed) 카톡형 채팅 본문 */
          <>
            <div className="flex-1 space-y-3 overflow-y-auto bg-[#dce7f5] px-4 py-4">
              <div className="mx-auto w-fit rounded-full bg-[#111f3c]/10 px-3.5 py-1 text-[13.5px] font-bold text-[#334155]">
                {status === "active"
                  ? `${room?.customer_name}님과 1:1 상담이 연결되었습니다`
                  : "종료된 상담 기록입니다"}
              </div>

              {messages.length === 0 ? (
                <div className="py-12 text-center text-[16px] font-semibold text-[#475569]">
                  아래 빠른 인사말을 눌러 첫 인사를 건네보세요.
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.sender_id !== room?.customer_id;
                  return (
                    <div
                      key={m.client_message_id}
                      className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                    >
                      {!isMine && (
                        <span className="mb-1 px-1 text-[13.5px] font-extrabold text-[#334155]">
                          {room?.customer_name}님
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
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {status === "closed" ? (
              <div className="flex items-center justify-between gap-2 border-t border-[#e2e8f4] bg-white px-4 py-3.5">
                <span className="text-[15.5px] font-bold text-[#64748b]">상담이 종료되었습니다</span>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void runAction("reopen")}
                  className="h-10 rounded-xl bg-[#2158dc] px-4 text-[15px] font-extrabold text-white hover:bg-[#1843ad]"
                >
                  상담 다시 열기
                </button>
              </div>
            ) : (
              <div className="border-t border-[#e2e8f4] bg-white p-3">
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {QUICK_REPLIES.map((qr) => (
                    <button
                      key={qr.label}
                      type="button"
                      onClick={() => setDraft((prev) => (prev ? `${prev}\n${qr.text}` : qr.text))}
                      className="rounded-full border border-[#d6e0f0] bg-[#f8fafd] px-2.5 py-1 text-[13.5px] font-bold text-[#334155] transition hover:border-[#2158dc] hover:bg-[#edf3ff] hover:text-[#1843ad]"
                    >
                      + {qr.label}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draft.trim()) void runAction("reply", draft.trim());
                  }}
                  className="flex items-end gap-2"
                >
                  <textarea
                    rows={2}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (draft.trim()) void runAction("reply", draft.trim());
                      }
                    }}
                    placeholder="답변을 입력하세요 (Enter 전송)"
                    className="flex-1 resize-none rounded-xl border border-[#d6e0f0] bg-[#f8fafd] px-3.5 py-2.5 text-[17px] leading-snug text-[#111f3c] outline-none focus:border-[#2158dc] focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={actionBusy || !draft.trim()}
                    className="inline-flex h-[48px] shrink-0 items-center justify-center gap-1 rounded-xl bg-[#FEE500] px-4 text-[16.5px] font-extrabold text-[#191919] shadow-2xs transition hover:bg-[#f5dc00] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span>전송</span>
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </DraggableMessengerFrame>
      {cancelToast && (
        <div className="fixed bottom-6 right-6 z-[9999] w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border-2 border-[#fdba74] bg-white p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[15.5px] font-extrabold leading-snug text-[#9a3412]">
              {cancelToast.customerName} 고객님이 상담을 신청했으나 수락 전 끊어졌습니다.
            </p>
            <button
              type="button"
              onClick={() => setCancelToast(null)}
              className="shrink-0 rounded-lg px-2 py-0.5 text-[14px] font-bold text-[#64748b] hover:bg-[#f1f5f9]"
            >
              ✕
            </button>
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                const target = "/consult/me?room=" + encodeURIComponent(cancelToast.roomId);
                setCancelToast(null);
                router.push(target);
              }}
              className="rounded-xl bg-[#111f3c] px-3.5 py-2 text-[14px] font-extrabold text-white hover:bg-[#1e335c]"
            >
              상담 관리실에서 확인
            </button>
          </div>
        </div>
      )}
    </>
  );

  return createPortal(content, document.body);
}
