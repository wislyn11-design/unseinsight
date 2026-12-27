"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";
import { SiteHeader } from "@/app/components/layout/site-header";
import { LoginModal } from "@/app/components/layout/login-modal";
import { createClient } from "@/app/lib/supabase/client";
import DraggableMessengerFrame from "./DraggableMessengerFrame";
import SajuTable from "@/app/components/saju/SajuTable";
import Daeun from "@/app/components/saju/Daeun";
import SeunSinsalView from "@/app/components/saju/SeunSinsalView";
import WolunSinsalView from "@/app/components/saju/WolunSinsalView";
import { enrichDaeunSinsal } from "@/app/lib/saju/transit-sinsal-adapter";
import {
  ELEMENT_STYLE,
  buildCustomerSajuModel,
  formatElapsedTimer,
  formatFortuneTypeLabel,
  formatMsgTime,
  formatShortTime,
  playConsultChime,
} from "./consult-saju-helper";

const STATUS_BADGE = {
  waiting: { label: "대기중", bg: "#fff7ed", color: "#c2410c", border: "#fed7aa" },
  active: { label: "상담중", bg: "#ecfdf3", color: "#067647", border: "#abefc6" },
  closed: { label: "완료", bg: "#f1f5f9", color: "#475569", border: "#cbd5e1" },
  cancelled_before_accept: {
    label: "수락 전 끊어짐",
    bg: "#fef2f2",
    color: "#b91c1c",
    border: "#fecaca",
  },
};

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

function readMissedConsultStorage() {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(MISSED_CONSULT_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMissedConsultStorage(list) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MISSED_CONSULT_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // 무시
  }
}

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


class ManseryeokErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err) {
    console.error("도사님 만세력 상세 렌더링 오류:", err);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || null;
    }
    return this.props.children;
  }
}

function buildFullManseryeokBundle(rawSaju) {
  if (!rawSaju || !rawSaju.chart_data) return null;

  const cd = rawSaju.chart_data;
  const rawChart = cd?.day?.gan
    ? cd
    : cd?.chart?.day?.gan
      ? cd.chart
      : cd?.saju?.day?.gan
        ? cd.saju
        : null;

  if (!rawChart) return null;

  const birthDate = String(rawSaju.birth_date || "");
  const [year = "", month = "", day = ""] = birthDate.split("-");
  const gNorm = String(rawSaju.gender || "").trim().toLowerCase();
  const genderKr = gNorm === "female" || gNorm.startsWith("여") ? "여" : "남";
  const cNorm = String(rawSaju.calendar_type || "").trim().toLowerCase();
  const calTypeKr = cNorm === "lunar" || cNorm.includes("음") ? "음력" : "양력";
  const rawTime = rawSaju.birth_time_unknown ? "" : String(rawSaju.birth_time || "");
  const hourInput = rawTime.replace(/\D/g, "").slice(0, 4);

  const form = {
    profileName: rawSaju.profile_name || "고객",
    relationship: rawSaju.relationship || "self",
    isSelf: rawSaju.relationship === "self",
    gender: genderKr,
    calType: calTypeKr,
    year,
    month,
    day,
    hourInput,
    isLeap: Boolean(rawSaju.is_leap_month),
    isYajasi: false,
    yajasi: false,
  };

  let enriched = rawChart;
  try {
    const res = enrichDaeunSinsal(rawChart, rawSaju.gender || genderKr);
    if (res && res.day?.gan) enriched = res;
  } catch {
    enriched = rawChart;
  }

  return { saju: enriched, form };
}

export default function DosaConsultWorkspace() {
  const router = useRouter();
  const [db] = useState(() => createClient());
  const [user, setUser] = useState(undefined);
  const [loginOpen, setLoginOpen] = useState(false);

  const [roleState, setRoleState] = useState({
    loading: true,
    isAdmin: false,
    isAdviser: false,
    adviserRow: null,
  });

  const [scope, setScope] = useState("mine");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [mobileDosaTab, setMobileDosaTab] = useState("list"); // list | detail

  // 알림음 & 신규 요청 감지
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const knownWaitingIdsRef = useRef(null);
  const knownLastMsgRef = useRef(new Map());
  const dismissedWaitingRoomsRef = useRef(new Set());
  const initialAutoPopupDoneRef = useRef(false);

  // 왼쪽 고객 리스트 & 선택된 고객 상세
  const [inbox, setInbox] = useState([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [inboxError, setInboxError] = useState("");

  const [selectedRoomId, setSelectedRoomId] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("room") || "";
  });
  const [roomDetail, setRoomDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);

  // 도사님 비공개 메모
  const [memoDraft, setMemoDraft] = useState("");
  const [memoSavedRoomId, setMemoSavedRoomId] = useState("");
  const [savingMemo, setSavingMemo] = useState(false);
  const [manseryeokTab, setManseryeokTab] = useState("all"); // all | table | daeun | seun | wolun

  // 드래그 가능 카톡형 메신저 창 상태
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [messengerMinimized, setMessengerMinimized] = useState(false);
  const [messengerRoomId, setMessengerRoomId] = useState("");
  const [messengerDetail, setMessengerDetail] = useState(null);
  const [draft, setDraft] = useState("");

  const [actionBusy, setActionBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const chatEndRef = useRef(null);
  const prevMsgCountRef = useRef(0);
  const prevDosaUserIdRef = useRef(undefined);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const syncAuth = async () => {
      const {
        data: { user: u },
      } = await db.auth.getUser();
      if (!active) return;
      setUser(u ?? null);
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

  // 계정 전환/로그아웃 시 이전 도사님 상태 완전 초기화
  useEffect(() => {
    const nextId = user?.id ?? null;
    if (prevDosaUserIdRef.current !== undefined && prevDosaUserIdRef.current !== nextId) {
      setInbox([]);
      setInboxError("");
      setSelectedRoomId("");
      setRoomDetail(null);
      setMemoDraft("");
      setMemoSavedRoomId("");
      setMessengerOpen(false);
      setMessengerMinimized(false);
      setMessengerRoomId("");
      setMessengerDetail(null);
      setDraft("");
      setNotice("");
      knownWaitingIdsRef.current = null;
      knownLastMsgRef.current = new Map();
      dismissedWaitingRoomsRef.current = new Set();
      initialAutoPopupDoneRef.current = false;
      prevMsgCountRef.current = 0;
    }
    prevDosaUserIdRef.current = nextId;
  }, [user?.id]);

  // 도사님·관리자 권한 확인
  useEffect(() => {
    if (!user?.id) {
      setRoleState({ loading: false, isAdmin: false, isAdviser: false, adviserRow: null });
      return;
    }
    let active = true;
    const loadRoles = async () => {
      setRoleState((prev) => ({ ...prev, loading: true }));
      try {
        const [adminRes, advRes] = await Promise.all([
          db.from("consult_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
          db
            .from("dosa_chat_advisers")
            .select("*")
            .eq("user_id", user.id)
            .eq("active", true)
            .maybeSingle(),
        ]);
        if (!active) return;
        const isAdmin = Boolean(adminRes.data);
        const isAdviser = Boolean(advRes.data);
        setRoleState({
          loading: false,
          isAdmin,
          isAdviser,
          adviserRow: advRes.data || null,
        });
        if (isAdmin && !isAdviser) {
          setScope("all");
        }
      } catch {
        if (active) {
          setRoleState({ loading: false, isAdmin: false, isAdviser: false, adviserRow: null });
        }
      }
    };
    void loadRoles();
    return () => {
      active = false;
    };
  }, [db, user?.id]);

  const [missedAlerts, setMissedAlerts] = useState([]);
  const messengerPrevStatusRef = useRef("");
  const knownWaitingMapRef = useRef(new Map());

  const pushMissedAlert = useCallback((entry) => {
    if (!entry?.roomId) return;
    setMissedAlerts((prev) => {
      const next = [entry, ...prev.filter((x) => x.roomId !== entry.roomId)].slice(0, 20);
      writeMissedConsultStorage(next);
      return next;
    });
  }, []);

  const dismissMissedAlert = useCallback((targetRoomId) => {
    setMissedAlerts((prev) => {
      const next = prev.filter((x) => x.roomId !== targetRoomId);
      writeMissedConsultStorage(next);
      return next;
    });
  }, []);

  useEffect(() => {
    setMissedAlerts(readMissedConsultStorage());
  }, []);

  const canAccess = roleState.isAdviser || roleState.isAdmin;

  const fetchRoomDetail = useCallback(
    async (roomId) => {
      if (!roomId || !canAccess) return null;
      const { data, error } = await db.rpc("consult_v2_dosa_room_detail", {
        p_room: roomId,
      });
      if (error) throw error;
      return data || null;
    },
    [db, canAccess],
  );

  // 특정 고객방 메신저 창 열기 (중앙 배치 + 드래그 가능)
  const openMessengerForRoom = useCallback(
    async (roomId) => {
      if (!roomId) return;
      dismissedWaitingRoomsRef.current.delete(roomId);
      setSelectedRoomId(roomId);
      setMessengerRoomId(roomId);
      setMessengerOpen(true);
      setMessengerMinimized(false);
      prevMsgCountRef.current = 0;
      messengerPrevStatusRef.current = "";
      try {
        const data = await fetchRoomDetail(roomId);
        if (data) {
          messengerPrevStatusRef.current = data?.room?.status || "";
          setMessengerDetail(data);
          setRoomDetail(data);
          if (data?.room?.id) {
            setMemoDraft(data.room.adviser_memo || "");
            setMemoSavedRoomId(data.room.id);
          }
        }
      } catch {
        // 폴링이 이어받음
      }
    },
    [fetchRoomDetail],
  );

  // 상담 신청 고객 리스트 조회 + 신규 상담 신청 시 메신저 자동 팝업 + 알림음
  const loadInbox = useCallback(
    async (silent = false) => {
      if (!user?.id || !canAccess) return;
      if (!silent) setLoadingInbox(true);
      try {
        const { data, error } = await db.rpc("consult_v2_dosa_inbox", {
          p_scope: roleState.isAdmin ? scope : "mine",
        });
        if (error) throw error;
        const list = Array.isArray(data) ? data : [];

        const waitingRooms = list.filter((r) => r.status === "waiting");
        const nextWaitingIds = new Set(waitingRooms.map((r) => r.room_id));

        let newlyArrivedWaiting = null;
        let shouldChime = false;

        if (knownWaitingIdsRef.current !== null) {
          for (const wr of waitingRooms) {
            if (!knownWaitingIdsRef.current.has(wr.room_id)) {
              newlyArrivedWaiting = wr;
              shouldChime = true;
              dismissedWaitingRoomsRef.current.delete(wr.room_id);
              break;
            }
          }
          if (!shouldChime) {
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
                break;
              }
            }
          }
        } else if (!initialAutoPopupDoneRef.current && waitingRooms.length > 0) {
          // 페이지에 들어왔을 때 아직 수락 대기 중인 신청이 있으면 즉시 메신저 팝업으로 안내
          const firstWaiting = waitingRooms.find(
            (w) => !dismissedWaitingRoomsRef.current.has(w.room_id),
          );
          if (firstWaiting) {
            newlyArrivedWaiting = firstWaiting;
          }
          initialAutoPopupDoneRef.current = true;
        }

        if (knownWaitingMapRef.current.size > 0) {
          for (const [prevRoomId, prevRow] of knownWaitingMapRef.current.entries()) {
            if (!nextWaitingIds.has(prevRoomId)) {
              const updated = list.find((r) => r.room_id === prevRoomId);
              if (updated && updated.status === "closed") {
                pushMissedAlert({
                  roomId: prevRoomId,
                  customerName: updated.customer_name || prevRow.customer_name || "고객",
                  at: new Date().toISOString(),
                });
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

        if (shouldChime && soundEnabledRef.current) {
          playConsultChime();
        }

        setInbox(list);
        setInboxError("");

        setSelectedRoomId((prev) => {
          if (newlyArrivedWaiting) return newlyArrivedWaiting.room_id;
          if (prev && list.some((r) => r.room_id === prev)) return prev;
          return list[0]?.room_id || "";
        });

        // 신규 상담 신청이 오면 도사님 창에도 메신저 창 자동 오픈!
        if (newlyArrivedWaiting) {
          setNotice(
            `${newlyArrivedWaiting.customer_name} 고객님이 1:1 상담을 신청했습니다. 메신저에서 ‘수락’을 누르면 바로 연결됩니다.`,
          );
          void openMessengerForRoom(newlyArrivedWaiting.room_id);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "상담 목록을 불러오지 못했습니다.";
        setInboxError(
          msg.toLowerCase().includes("function")
            ? "상담 v2 DB 함수가 아직 적용되지 않았습니다. Supabase SQL Editor에서 supabase_consult_v2.sql을 실행해 주세요."
            : msg,
        );
      } finally {
        if (!silent) setLoadingInbox(false);
      }
    },
    [db, user?.id, canAccess, roleState.isAdmin, scope, openMessengerForRoom, pushMissedAlert],
  );

  const loadSelectedDetail = useCallback(
    async (roomId, silent = false) => {
      if (!roomId || !canAccess) {
        setRoomDetail(null);
        return;
      }
      if (!silent) setLoadingDetail(true);
      try {
        const data = await fetchRoomDetail(roomId);
        setRoomDetail(data);
        if (data?.room?.id && memoSavedRoomId !== data.room.id) {
          setMemoDraft(data.room.adviser_memo || "");
          setMemoSavedRoomId(data.room.id);
        }
      } catch {
        // 조용히 유지
      } finally {
        if (!silent) setLoadingDetail(false);
      }
    },
    [canAccess, fetchRoomDetail, memoSavedRoomId],
  );

  // 인박스 3초 폴링
  useEffect(() => {
    if (!canAccess || roleState.loading) return;
    void loadInbox(false);
    const timer = setInterval(() => void loadInbox(true), 3000);
    return () => clearInterval(timer);
  }, [canAccess, roleState.loading, loadInbox]);

  // 오른쪽 보드 선택 고객 상세 3초 폴링
  useEffect(() => {
    if (!selectedRoomId || !canAccess) return;
    void loadSelectedDetail(selectedRoomId, false);
    const timer = setInterval(() => void loadSelectedDetail(selectedRoomId, true), 3000);
    return () => clearInterval(timer);
  }, [selectedRoomId, canAccess, loadSelectedDetail]);

  // 메신저 창 실시간 2초 폴링
  useEffect(() => {
    if (!messengerOpen || !messengerRoomId || !canAccess) return;
    let alive = true;
    const syncMessenger = async () => {
      try {
        const data = await fetchRoomDetail(messengerRoomId);
        if (!alive || !data) return;
        const room = data.room;
        const wasWaiting = messengerPrevStatusRef.current === "waiting";
        if (room?.status === "closed" && (wasWaiting || isCancelledBeforeAccept(room))) {
          const customerName = room.customer_name || "고객";
          pushMissedAlert({
            roomId: room.id || messengerRoomId,
            customerName,
            at: new Date().toISOString(),
          });
          setNotice(customerName + " 고객님이 상담을 신청했으나 수락 전 끊어졌습니다.");
          setMessengerOpen(false);
          setMessengerMinimized(false);
          setMessengerRoomId("");
          messengerPrevStatusRef.current = "";
          setSelectedRoomId(room.id || messengerRoomId);
          setRoomDetail(data);
          void loadInbox(true);
          return;
        }
        messengerPrevStatusRef.current = room?.status || "";
        setMessengerDetail(data);
        if (messengerRoomId === selectedRoomId) {
          setRoomDetail(data);
        }
      } catch {
        // 무시
      }
    };
    void syncMessenger();
    const timer = setInterval(() => void syncMessenger(), 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [messengerOpen, messengerRoomId, canAccess, fetchRoomDetail, selectedRoomId, pushMissedAlert, loadInbox]);

  const messengerMessages = messengerDetail?.messages || [];
  useEffect(() => {
    if (!messengerOpen || messengerMinimized) return;
    if (messengerMessages.length !== prevMsgCountRef.current) {
      prevMsgCountRef.current = messengerMessages.length;
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messengerMessages.length, messengerOpen, messengerMinimized]);

  const handleToggleSound = () => {
    if (!soundEnabled) {
      playConsultChime();
      setSoundEnabled(true);
      setNotice("알림음이 켜졌습니다. 새 상담 신청이나 고객 메시지가 오면 알림음이 울립니다.");
    } else {
      setSoundEnabled(false);
      setNotice("알림음을 껐습니다.");
    }
  };

  const handleToggleAvailability = async () => {
    if (!roleState.adviserRow) return;
    const nextVal = !roleState.adviserRow.accepting;
    setActionBusy(true);
    setNotice("");
    try {
      const { error } = await db.rpc("consult_v2_set_availability", {
        p_accepting: nextVal,
      });
      if (error) throw error;
      setRoleState((prev) => ({
        ...prev,
        adviserRow: prev.adviserRow ? { ...prev.adviserRow, accepting: nextVal } : null,
      }));
      setNotice(
        nextVal ? "'지금 상담 가능' 상태로 전환했습니다." : "'휴식 / 예약만 가능' 상태로 전환했습니다.",
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "상태 변경에 실패했습니다.");
    } finally {
      setActionBusy(false);
    }
  };

  const runDosaAction = async (targetRoomId, action, body = "") => {
    if (!targetRoomId || actionBusy) return;
    setActionBusy(true);
    setNotice("");
    try {
      const { error } = await db.rpc("consult_v2_dosa_action", {
        p_room: targetRoomId,
        p_action: action,
        p_body: body,
        p_client_id: action === "reply" ? crypto.randomUUID() : null,
      });
      if (error) throw error;
      if (action === "reply") setDraft("");
      if (action === "accept") {
        setNotice("상담을 수락했습니다. 이제 고객님과 메신저로 실시간 통신이 시작됩니다.");
        setMessengerRoomId(targetRoomId);
        setMessengerOpen(true);
        setMessengerMinimized(false);
      }
      if (action === "close") setNotice("1:1 상담을 종료했습니다.");
      if (action === "reopen") {
        setNotice("상담을 다시 열었습니다.");
        setMessengerRoomId(targetRoomId);
        setMessengerOpen(true);
        setMessengerMinimized(false);
      }

      await loadInbox(true);
      const refreshed = await fetchRoomDetail(targetRoomId);
      if (refreshed) {
        if (targetRoomId === selectedRoomId) setRoomDetail(refreshed);
        if (targetRoomId === messengerRoomId || action === "accept" || action === "reopen") {
          setMessengerDetail(refreshed);
        }
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveMemo = async () => {
    if (!selectedRoomId || savingMemo) return;
    setSavingMemo(true);
    setNotice("");
    try {
      const { error } = await db.rpc("consult_v2_dosa_action", {
        p_room: selectedRoomId,
        p_action: "save_memo",
        p_body: memoDraft,
      });
      if (error) throw error;
      setNotice("도사님 비공개 메모를 저장했습니다. (고객 화면에는 표시되지 않습니다.)");
      await loadSelectedDetail(selectedRoomId, true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "메모 저장에 실패했습니다.");
    } finally {
      setSavingMemo(false);
    }
  };

  const handleSendReply = (event) => {
    event.preventDefault();
    if (!draft.trim() || !messengerRoomId) return;
    void runDosaAction(messengerRoomId, "reply", draft.trim());
  };

  const handleCloseMessenger = () => {
    const activeStatus = messengerDetail?.room?.status;
    if (messengerRoomId && activeStatus === "waiting") {
      dismissedWaitingRoomsRef.current.add(messengerRoomId);
    }
    setMessengerOpen(false);
  };

  const counts = useMemo(() => {
    let waiting = 0;
    let active = 0;
    let closed = 0;
    for (const r of inbox) {
      if (r.status === "waiting") waiting += 1;
      else if (r.status === "active") active += 1;
      else closed += 1;
    }
    return { all: inbox.length, waiting, active, closed };
  }, [inbox]);

  const filteredInbox = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return inbox.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(item.customer_name || "").toLowerCase().includes(q) ||
        String(item.customer_email || "").toLowerCase().includes(q) ||
        String(item.customer_memo || "").toLowerCase().includes(q) ||
        String(item.last_message || "").toLowerCase().includes(q)
      );
    });
  }, [inbox, statusFilter, searchText]);

  const sajuModel = useMemo(
    () => buildCustomerSajuModel(roomDetail?.customer_saju || null),
    [roomDetail?.customer_saju],
  );
  const fullManseryeok = useMemo(
    () => buildFullManseryeokBundle(roomDetail?.customer_saju || null),
    [roomDetail?.customer_saju],
  );
  const messengerSajuModel = useMemo(
    () => buildCustomerSajuModel(messengerDetail?.customer_saju || null),
    [messengerDetail?.customer_saju],
  );

  const currentRoom = roomDetail?.room || null;
  const boardMessages = roomDetail?.messages || [];
  const recentOracle = Array.isArray(roomDetail?.recent_oracle) ? roomDetail.recent_oracle : [];
  const recentFortunes = Array.isArray(roomDetail?.recent_fortunes)
    ? roomDetail.recent_fortunes
    : [];

  const messengerRoom = messengerDetail?.room || null;
  const messengerStatus = messengerRoom?.status || "waiting";

  return (
    <div
      className="min-h-screen bg-[#f4f7fc] text-[#111f3c]"
      style={{
        fontFamily: "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <SiteHeader />

      <main className="mx-auto w-full max-w-[1640px] px-4 pb-20 pt-5 sm:px-7">
        {/* 상단 컨트롤 바 */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/home");
                }
              }}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#d6e0f0] bg-white px-4 text-[17px] font-bold text-[#1e2d4a] shadow-2xs transition hover:bg-[#f1f5fe]"
            >
              ← 뒤로가기
            </button>
            <span className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#c7dafc] bg-[#edf3ff] px-4 text-[17px] font-extrabold text-[#1843ad]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2158dc]" />
              도사님 상담 관리실
            </span>
            {counts.waiting > 0 && (
              <span className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#fed7aa] bg-[#fff7ed] px-4 text-[17px] font-extrabold text-[#c2410c]">
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-[#ea580c]" />
                대기중 {counts.waiting}건
              </span>
            )}
            {roleState.isAdmin && (
              <div className="inline-flex rounded-xl border border-[#d6e0f0] bg-white p-1 text-[16px] font-bold">
                <button
                  type="button"
                  onClick={() => setScope("mine")}
                  className={`rounded-lg px-3.5 py-1.5 transition ${
                    scope === "mine" ? "bg-[#111f3c] text-white" : "text-[#526584] hover:bg-[#f4f7fc]"
                  }`}
                >
                  내 상담
                </button>
                <button
                  type="button"
                  onClick={() => setScope("all")}
                  className={`rounded-lg px-3.5 py-1.5 transition ${
                    scope === "all" ? "bg-[#111f3c] text-white" : "text-[#526584] hover:bg-[#f4f7fc]"
                  }`}
                >
                  전체 모니터링
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSound}
              className={`inline-flex h-11 items-center gap-1.5 rounded-xl border px-4 text-[16px] font-bold transition ${
                soundEnabled
                  ? "border-[#abefc6] bg-[#ecfdf3] text-[#067647]"
                  : "border-[#fed7aa] bg-[#fff7ed] text-[#c2410c] hover:bg-[#ffedd5]"
              }`}
            >
              {soundEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              <span>{soundEnabled ? "알림음 켜짐" : "알림음 켜기 (클릭)"}</span>
            </button>

            {soundEnabled && (
              <button
                type="button"
                onClick={() => playConsultChime()}
                className="inline-flex h-11 items-center rounded-xl border border-[#d6e0f0] bg-white px-3.5 text-[16px] font-bold text-[#475569] hover:bg-[#f1f5fe]"
              >
                소리 테스트
              </button>
            )}

            {roleState.adviserRow && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleToggleAvailability()}
                className={`inline-flex h-11 items-center gap-1.5 rounded-xl border px-4 text-[16px] font-extrabold transition ${
                  roleState.adviserRow.accepting
                    ? "border-[#abefc6] bg-[#ecfdf3] text-[#067647]"
                    : "border-[#cbd5e1] bg-white text-[#475569]"
                }`}
              >
                <span>
                  {roleState.adviserRow.accepting ? "● 지금 상담 가능" : "○ 휴식 중"}
                </span>
              </button>
            )}

            {roleState.adviserRow?.consult_channel === "dosa" && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={async () => {
                  const cur = roleState.adviserRow?.vip_invite_code || "2027";
                  const next = window.prompt(
                    "배너의 보름달을 클릭한 VIP 고객이 입력할 초대 비밀번호를 설정하세요 (2자 이상):",
                    cur,
                  );
                  if (next === null) return;
                  const clean = next.trim();
                  if (clean.length < 2) {
                    setNotice("초대 비밀번호는 2자 이상으로 입력해 주세요.");
                    return;
                  }
                  setActionBusy(true);
                  try {
                    const { error } = await db.rpc("consult_v2_set_vip_code", { p_code: clean });
                    if (error) throw error;
                    setRoleState((prev) => ({
                      ...prev,
                      adviserRow: prev.adviserRow ? { ...prev.adviserRow, vip_invite_code: clean } : null,
                    }));
                    setNotice(`VIP 달빛 초대 비밀번호를 '${clean}'(으)로 변경했습니다.`);
                  } catch (e) {
                    setNotice(e instanceof Error ? e.message : "VIP 초대 비밀번호 변경에 실패했습니다.");
                  } finally {
                    setActionBusy(false);
                  }
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#e5c77c] bg-[#fffbeb] px-4 text-[15px] font-extrabold text-[#92400e] hover:bg-[#fef3c7]"
                title="클릭하여 VIP 달빛 초대 비밀번호를 변경합니다"
              >
                <span>🌙 VIP 비번: {roleState.adviserRow?.vip_invite_code || "2027"} (변경)</span>
              </button>
            )}
            {roleState.isAdmin && (
              <Link
                href="/consult/general?preview=customer"
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#111f3c] px-4 text-[16px] font-bold text-white transition hover:bg-[#1e325c]"
              >
                <span>고객 화면 미리보기</span>
                <ExternalLink className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>

        {/* 상단 알림 배너 */}
        {missedAlerts.length > 0 && (
          <div className="mb-4 space-y-2">
            {missedAlerts.map((alert) => (
              <div
                key={alert.roomId}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[#991b1b] sm:gap-3 sm:px-5 sm:py-3.5"
              >
                <div className="text-[14.5px] font-extrabold sm:text-[16px]">
                  ⚠️ <span>{alert.customerName}</span> 고객님이 상담을 신청했으나 수락 전 끊어졌습니다.
                  {alert.at && (
                    <span className="ml-2 text-[14px] font-semibold text-[#b91c1c]/80">
                      ({new Date(alert.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRoomId(alert.roomId);
                      setMemoSavedRoomId("");
                      setMobileDosaTab("detail");
                    }}
                    className="rounded-xl bg-white px-3 py-1.5 text-[14px] font-bold text-[#991b1b] ring-1 ring-[#fca5a5] hover:bg-[#fee2e2]"
                  >
                    내역 보기
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissMissedAlert(alert.roomId)}
                    className="rounded-xl bg-[#991b1b] px-3 py-1.5 text-[14px] font-bold text-white hover:bg-[#7f1d1d]"
                  >
                    확인
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-[#c7dafc] bg-[#edf3ff] px-5 py-3.5 text-[17px] font-bold text-[#1843ad]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice("")}
              className="text-[22px] leading-none hover:opacity-70"
              aria-label="알림 닫기"
            >
              ×
            </button>
          </div>
        )}

        {/* 접근 상태 분기 */}
        {user === undefined || roleState.loading ? (
          <div className="grid min-h-[420px] place-items-center rounded-3xl border border-[#dce6f7] bg-white p-10">
            <p className="text-[19px] font-bold text-[#526584]">도사님 상담 관리실을 준비하고 있습니다...</p>
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-[#dce6f7] bg-white p-10 text-center shadow-xs">
            <h1 className="text-[25px] font-extrabold">도사님 · 관리자 로그인이 필요합니다</h1>
            <p className="mt-2 text-[17px] text-[#526584]">
              등록된 도사님 또는 관리자 계정으로 로그인해 주세요.
            </p>
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              className="mt-6 h-12 rounded-xl bg-[#2158dc] px-7 text-[18px] font-bold text-white hover:bg-[#1843ad]"
            >
              로그인하기
            </button>
            <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} nextPath="/consult/me" />
          </div>
        ) : !canAccess ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-[#dce6f7] bg-white p-10 text-center shadow-xs">
            <h1 className="text-[25px] font-extrabold">도사님 전용 상담실입니다</h1>
            <p className="mt-2 text-[17px] leading-relaxed text-[#526584]">
              등록된 도사님 또는 관리자 계정만 접근할 수 있습니다.
              <br />
              1:1 운세 상담을 신청하시려면 고객 상담 페이지로 이동해 주세요.
            </p>
            <Link
              href="/consult/general"
              className="mt-6 inline-flex h-12 items-center rounded-xl bg-[#2158dc] px-7 text-[18px] font-bold text-white hover:bg-[#1843ad]"
            >
              1:1 상담 보러가기
            </Link>
          </div>
        ) : (
          /* ===================== 도사님 상담 관리실 (모바일 2탭 / PC 2단) ===================== */
          <div
            className={`grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)] items-start gap-5 overflow-x-hidden pb-24 lg:grid-cols-[460px_minmax(0,1fr)] lg:gap-6 lg:pb-0 [&>*]:min-w-0 ${
              mobileDosaTab === "list"
                ? "max-lg:[&>*:nth-child(3)]:hidden"
                : "max-lg:[&>*:nth-child(2)]:hidden"
            }`}
          >
            {/* 1번째 자식: 모바일 전용 2탭 전환 바 (PC에서는 숨김) */}
            <div className="col-span-full grid grid-cols-2 gap-1.5 rounded-2xl border border-[#dce6f7] bg-[#f4f7fc] p-1 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileDosaTab("list")}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[14.5px] font-extrabold transition ${
                  mobileDosaTab === "list"
                    ? "bg-[#111f3c] text-white shadow-xs"
                    : "text-[#526584]"
                }`}
              >
                <span>고객 목록 ({counts.all})</span>
                {counts.waiting > 0 && (
                  <span className="rounded-full bg-[#ea580c] px-1.5 py-0.5 text-[11px] font-black text-white">
                    대기 {counts.waiting}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setMobileDosaTab("detail")}
                className={`truncate rounded-xl px-2 py-2.5 text-[14.5px] font-extrabold transition ${
                  mobileDosaTab === "detail"
                    ? "bg-[#111f3c] text-white shadow-xs"
                    : "text-[#526584]"
                }`}
              >
                {currentRoom ? `${currentRoom.customer_name} 상세·사주` : "고객 상세·사주"}
              </button>
            </div>

            {/* 2번째 자식: 왼쪽 열 (상담 신청 고객 리스트 + 지난 대화 기록) */}
            <div className="flex min-w-0 flex-col gap-5">
              {/* 1. 상담 신청 고객 리스트 */}
              <section className="min-w-0 rounded-2xl border border-[#dce6f7] bg-white p-4 shadow-[0_12px_32px_rgba(17,31,60,0.06)] sm:rounded-[26px] sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[22px] font-extrabold tracking-tight text-[#111f3c]">
                      상담 신청 고객 리스트
                    </h2>
                    <p className="mt-0.5 text-[16px] text-[#526584]">
                      고객의 <strong>입장 →</strong>을 누르면 메신저 창이 열립니다
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadInbox(false)}
                    className="grid h-10 w-10 place-items-center rounded-xl border border-[#dbe5f4] text-[#526584] hover:bg-[#f1f5fe]"
                    title="목록 새로고침"
                  >
                    <RefreshCw className={`h-4 w-4 ${loadingInbox ? "animate-spin" : ""}`} />
                  </button>
                </div>

                {/* 상태 필터 탭 */}
                <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-xl border border-[#dce6f7] bg-[#f4f7fc] p-1">
                  {[
                    { key: "all", label: `전체 ${counts.all}` },
                    { key: "waiting", label: `대기 ${counts.waiting}` },
                    { key: "active", label: `상담 ${counts.active}` },
                    { key: "closed", label: `완료 ${counts.closed}` },
                  ].map((tab) => {
                    const active = statusFilter === tab.key;
                    const isAlert = tab.key === "waiting" && counts.waiting > 0;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusFilter(tab.key)}
                        className={`whitespace-nowrap rounded-lg py-1.5 text-[13px] font-extrabold transition sm:py-2 sm:text-[15px] ${
                          active
                            ? isAlert
                              ? "bg-[#ea580c] text-white"
                              : "bg-[#111f3c] text-white"
                            : isAlert
                              ? "bg-[#fff7ed] text-[#c2410c]"
                              : "text-[#526584] hover:text-[#111f3c]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* 검색 입력 */}
                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="고객 이름 · 이메일 · 고민 검색"
                    className="h-11 w-full rounded-xl border border-[#dce6f7] bg-[#f8fafd] pl-10 pr-3.5 text-[17px] outline-none focus:border-[#2158dc] focus:bg-white"
                  />
                </div>

                {/* 고객 리스트 */}
                {inboxError ? (
                  <p className="mt-4 rounded-2xl bg-red-50 p-4 text-[16px] font-bold text-red-600">
                    {inboxError}
                  </p>
                ) : filteredInbox.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-[#cfdcf0] bg-[#f8fafd] px-4 py-9 text-center text-[17px] leading-relaxed text-[#64748b]">
                    {inbox.length === 0
                      ? "아직 상담 신청 내역이 없습니다.\n고객이 신청하면 메신저 창과 알림음이 자동으로 뜹니다."
                      : "선택한 조건에 해당하는 고객이 없습니다."}
                  </div>
                ) : (
                  <ul className="mt-4 max-h-[380px] space-y-3 overflow-y-auto pr-1">
                    {filteredInbox.map((item) => {
                      const isSelected = selectedRoomId === item.room_id;
                      const isDropped =
  isCancelledBeforeAccept(item) ||
  missedAlerts.some((a) => a.roomId === item.room_id);
const badge = isDropped
  ? STATUS_BADGE.cancelled_before_accept
  : STATUS_BADGE[item.status] || STATUS_BADGE.closed;
                      const initialChar = String(item.customer_name || "고").trim().slice(0, 1);

                      return (
                        <li
                          key={item.room_id}
                          onClick={() => {
                            setSelectedRoomId(item.room_id);
                            setMemoSavedRoomId("");
                            setMobileDosaTab("detail");
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedRoomId(item.room_id);
                              setMemoSavedRoomId("");
                              setMobileDosaTab("detail");
                            }
                          }}
                          className={`cursor-pointer rounded-2xl border-2 p-3.5 transition sm:p-4 ${
                            isSelected
                              ? "border-[#2158dc] bg-[#f3f7ff] shadow-xs"
                              : item.status === "waiting"
                                ? "border-[#fdba74] bg-[#fffaf5] hover:border-[#ea580c]"
                                : "border-[#e5ecf7] bg-white hover:border-[#b9cdec] hover:bg-[#fafcff]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 sm:gap-3">
                            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                              <div
                                className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[18px] font-black sm:h-12 sm:w-12 sm:rounded-2xl sm:text-[21px] ${
                                  item.status === "waiting"
                                    ? "bg-[#ea580c] text-white"
                                    : item.status === "active"
                                      ? "bg-[#067647] text-white"
                                      : "bg-[#111f3c] text-[#f4d48c]"
                                }`}
                              >
                                {initialChar}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                                  <strong className="truncate text-[16.5px] font-extrabold text-[#111f3c] sm:text-[19px]">
                                    {item.customer_name}
                                  </strong>
                                  <span
                                    className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-extrabold sm:px-2.5 sm:text-[14px]"
                                    style={{
                                      backgroundColor: badge.bg,
                                      color: badge.color,
                                      border: `1px solid ${badge.border}`,
                                    }}
                                  >
                                    {badge.label}
                                  </span>
                                  {item.has_saju && (
                                    <span className="shrink-0 whitespace-nowrap rounded-md bg-[#edf3ff] px-1.5 py-0.5 text-[11.5px] font-bold text-[#1843ad] sm:px-2 sm:text-[13px]">
                                      만세력
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 line-clamp-1 text-[14px] text-[#526584] sm:mt-1 sm:text-[16px]">
                                  {item.last_message || "사전 고민이 입력되지 않았습니다."}
                                </p>
                              </div>
                            </div>

                            {/* 우측 입장 화살표 버튼 */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void openMessengerForRoom(item.room_id);
                              }}
                              className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-3 text-[14px] font-extrabold text-white shadow-xs transition sm:h-11 sm:px-3.5 sm:text-[16px] ${
                                item.status === "waiting"
                                  ? "bg-[#ea580c] hover:bg-[#c2410c]"
                                  : item.status === "active"
                                    ? "bg-[#067647] hover:bg-[#055e38]"
                                    : "bg-[#2158dc] hover:bg-[#1843ad]"
                              }`}
                            >
                              <span>
                                {item.status === "waiting"
                                  ? "수락"
                                  : item.status === "active"
                                    ? "채팅"
                                    : "열기"}
                              </span>
                              <ArrowRight className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-2 flex items-center justify-between text-[14px] font-semibold text-[#8a99b0]">
                            <span className="truncate">
                              {roleState.isAdmin && scope === "all"
                                ? `담당: ${item.adviser_name} · ${item.customer_email}`
                                : item.customer_email}
                            </span>
                            <span className="shrink-0">{formatShortTime(item.last_message_at)}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* 2. 선택 고객 대화 내역 미리보기 (왼쪽 인라인 펼침) */}
              <section className="rounded-[26px] border border-[#dce6f7] bg-white p-5 shadow-[0_12px_32px_rgba(17,31,60,0.06)] sm:p-6">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div>
                    <h2 className="text-[21px] font-extrabold tracking-tight text-[#111f3c]">
                      {currentRoom
                        ? `${currentRoom.customer_name}님 대화 기록 (${boardMessages.length})`
                        : "고객 대화 기록"}
                    </h2>
                    <p className="mt-0.5 text-[16px] text-[#526584]">
                      메신저를 열지 않아도 주고받은 대화를 바로 확인할 수 있어요
                    </p>
                  </div>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f1f5fb] text-[#475569]">
                    {historyOpen ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                  </span>
                </button>

                {historyOpen && (
                  <div className="mt-4 border-t border-[#edf2fa] pt-4">
                    {!currentRoom ? (
                      <p className="py-5 text-center text-[16px] text-[#64748b]">
                        위 리스트에서 고객을 선택해 주세요.
                      </p>
                    ) : boardMessages.length === 0 ? (
                      <p className="rounded-2xl bg-[#f8fafd] py-6 text-center text-[16px] text-[#64748b]">
                        아직 주고받은 대화 내용이 없습니다.
                      </p>
                    ) : (
                      <div className="max-h-[300px] space-y-2.5 overflow-y-auto rounded-2xl bg-[#f5f8fd] p-3.5">
                        {boardMessages.map((m) => {
                          const isDosa = m.sender_id !== currentRoom.customer_id;
                          return (
                            <div
                              key={m.client_message_id}
                              className={`flex flex-col ${isDosa ? "items-end" : "items-start"}`}
                            >
                              <span className="mb-0.5 px-1 text-[14px] font-bold text-[#64748b]">
                                {isDosa ? currentRoom.adviser_name : currentRoom.customer_name} ·{" "}
                                {formatMsgTime(m.sent_at)}
                              </span>
                              <div
                                className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[17px] leading-relaxed ${
                                  isDosa
                                    ? "rounded-tr-sm bg-[#1e3a8a] text-white"
                                    : "rounded-tl-sm border border-[#e2e8f4] bg-white text-[#111f3c]"
                                }`}
                              >
                                {m.body}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>

            {/* ========== 오른쪽 열: 선택한 고객 상담 관리 · 만세력 · 운세 가이드 보드 ========== */}
            <section className="min-w-0 rounded-[28px] border border-[#dce6f7] bg-white p-6 shadow-[0_16px_40px_rgba(17,31,60,0.06)] sm:p-8">
              {!selectedRoomId || (!currentRoom && !loadingDetail) ? (
                <div className="py-20 text-center">
                  <MessageCircle className="mx-auto h-12 w-12 text-[#94a3b8]" aria-hidden="true" />
                  <h2 className="mt-4 text-[24px] font-extrabold text-[#111f3c]">
                    왼쪽에서 상담할 고객을 선택해 주세요
                  </h2>
                  <p className="mt-2 text-[18px] text-[#526584]">
                    고객을 선택하면 만세력 원국표·운세 가이드·비공개 메모가 이곳에 표시되며,
                    <br />
                    신규 신청이 들어오면 카톡형 메신저 창이 화면 가운데에 자동으로 뜹니다.
                  </p>
                </div>
              ) : loadingDetail && !currentRoom ? (
                <div className="py-20 text-center text-[18px] font-bold text-[#64748b]">
                  고객 만세력과 상담 정보를 불러오는 중입니다...
                </div>
              ) : (
                <div className="space-y-6">
                  {/* 고객 헤더 & 상태 제어 */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#edf2fa] pb-5">
                    <div className="flex items-center gap-4">
                      <div className="grid h-16 w-16 shrink-0 place-items-center rounded-[20px] bg-gradient-to-br from-[#111f3c] to-[#1e3a73] text-[29px] font-black text-[#f4d48c] shadow-sm">
                        {String(currentRoom.customer_name || "고").slice(0, 1)}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded-full px-3 py-1 text-[15px] font-extrabold"
                            style={{
                              backgroundColor: (STATUS_BADGE[currentRoom.status] || STATUS_BADGE.closed).bg,
                              color: (STATUS_BADGE[currentRoom.status] || STATUS_BADGE.closed).color,
                              border: `1px solid ${(STATUS_BADGE[currentRoom.status] || STATUS_BADGE.closed).border}`,
                            }}
                          >
                            {(STATUS_BADGE[currentRoom.status] || STATUS_BADGE.closed).label}
                          </span>
                          {isCancelledBeforeAccept(currentRoom) && (
  <span className="inline-flex items-center rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3 py-1.5 text-[14.5px] font-extrabold text-[#b91c1c]">
    ⚠️ {currentRoom.customer_name || "고객"}님 상담 신청 후 수락 전 끊어짐
  </span>
)}
{currentRoom.status === "active" && currentRoom.started_at && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#edf3ff] px-3 py-1 text-[15px] font-extrabold tabular-nums text-[#1843ad]">
                              <Clock className="h-4 w-4" />
                              경과 {formatElapsedTimer(currentRoom.started_at, nowMs)}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#e2e8f4] bg-[#f8fafd] px-3 py-1 text-[15px] font-bold text-[#475569]">
                            <Lock className="h-3.5 w-3.5 text-[#a16207]" />
                            1:1 비밀상담
                          </span>
                        </div>
                        <h1 className="mt-2 text-[29px] font-black tracking-tight text-[#111f3c]">
                          {currentRoom.customer_name}님
                        </h1>
                        <p className="mt-0.5 text-[17px] font-medium text-[#526584]">
                          {currentRoom.customer_email || "회원"} · 담당 도사님: {currentRoom.adviser_name}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {roleState.isAdmin && (
                        <Link
                          href="/admin/operations/talisman?tab=studio"
                          className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#d6e0f0] bg-white px-4 text-[16px] font-bold text-[#334155] hover:bg-[#f8fafd]"
                        >
                          <span className="h-2 w-2 rounded-full bg-[#8c2d45]" aria-hidden="true" />
                          맞춤 부적 제안
                        </Link>
                      )}
                      {currentRoom.status === "active" && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => {
                            if (window.confirm("이 1:1 상담을 종료하시겠습니까?")) {
                              void runDosaAction(currentRoom.id, "close");
                            }
                          }}
                          className="inline-flex h-11 items-center rounded-xl border border-[#fecaca] bg-[#fff5f5] px-4 text-[16px] font-extrabold text-[#b42318] hover:bg-[#fee2e2]"
                        >
                          상담 종료
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 상태 안내 & 고객 사전 고민 + 메인 메신저 액션 버튼 */}
                  <div
                    className={`rounded-2xl border p-5 ${
                      currentRoom.status === "waiting"
                        ? "border-[#fed7aa] bg-[#fff7ed]"
                        : currentRoom.status === "active"
                          ? "border-[#abefc6] bg-[#ecfdf3]"
                          : "border-[#dbe6fa] bg-[#f8fafd]"
                    }`}
                  >
                    <p
                      className={`text-[19px] font-extrabold ${
                        currentRoom.status === "waiting"
                          ? "text-[#c2410c]"
                          : currentRoom.status === "active"
                            ? "text-[#067647]"
                            : "text-[#334155]"
                      }`}
                    >
                      {currentRoom.status === "waiting"
                        ? `${currentRoom.customer_name} 고객님이 1:1 상담을 기다리고 있습니다`
                        : currentRoom.status === "active"
                          ? `${currentRoom.customer_name} 고객님과 실시간 상담이 연결되어 있습니다`
                          : "완료된 1:1 상담입니다"}
                    </p>
                    {currentRoom.customer_memo ? (
                      <p className="mt-2 rounded-xl bg-white/85 px-4 py-3 text-[17px] font-semibold leading-relaxed text-[#1e2d4a]">
                        사전 고민: “{currentRoom.customer_memo}”
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[17px] text-[#475569]">
                        아래 만세력과 운세 가이드를 확인하신 뒤 메신저 창을 열어 상담을 진행해 주세요.
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2.5">
                      {currentRoom.status === "waiting" ? (
                        <>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void runDosaAction(currentRoom.id, "accept")}
                            className="inline-flex h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2158dc] px-6 text-[19px] font-extrabold text-white shadow-[0_8px_20px_rgba(33,88,220,0.26)] transition hover:bg-[#1843ad] disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-5 w-5" />
                            <span>상담 수락 · 메신저 통신 시작</span>
                            <ArrowRight className="h-5 w-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void openMessengerForRoom(currentRoom.id)}
                            className="inline-flex h-[52px] items-center justify-center gap-1.5 rounded-2xl border border-[#fdba74] bg-white px-5 text-[17px] font-extrabold text-[#c2410c] hover:bg-[#ffedd5]"
                          >
                            <MessageCircle className="h-5 w-5" />
                            <span>메신저 창 열기</span>
                          </button>
                        </>
                      ) : currentRoom.status === "active" ? (
                        <button
                          type="button"
                          onClick={() => void openMessengerForRoom(currentRoom.id)}
                          className="inline-flex h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#067647] px-6 text-[19px] font-extrabold text-white shadow-sm transition hover:bg-[#055e38]"
                        >
                          <MessageCircle className="h-5 w-5" />
                          <span>{currentRoom.customer_name}님 실시간 메신저 열기</span>
                          <ArrowRight className="h-5 w-5" />
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void openMessengerForRoom(currentRoom.id)}
                            className="inline-flex h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#111f3c] px-5 text-[18px] font-extrabold text-white hover:bg-[#1e325c]"
                          >
                            <MessageCircle className="h-5 w-5" />
                            <span>지난 대화 메신저로 열기</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void runDosaAction(currentRoom.id, "reopen")}
                            className="inline-flex h-[50px] items-center justify-center rounded-2xl border border-[#c7dafc] bg-[#edf3ff] px-5 text-[17px] font-extrabold text-[#1843ad] hover:bg-[#dbeafe]"
                          >
                            상담 다시 열기
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 1) 도사님 전용 비공개 메모 (만세력 위로 배치) */}
                  <div className="rounded-3xl border border-[#c7dafc] bg-[#f8fbff] p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2 text-[20px] font-extrabold text-[#111f3c]">
                        <FileText className="h-5 w-5 text-[#1843ad]" />
                        도사님 전용 비공개 메모
                      </h2>
                      <span className="rounded-full bg-white px-3 py-1 text-[13.5px] font-bold text-[#526584] ring-1 ring-[#dce6f7]">
                        고객 화면에는 절대 표시되지 않습니다
                      </span>
                    </div>
                    <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={memoDraft}
                        onChange={(e) => setMemoDraft(e.target.value)}
                        placeholder="예: 일산 거주 / 재방문 고객 / 하반기 이직·사업 시기 고민 / 재물 부적 관심 있음"
                        className="flex-1 rounded-2xl border border-[#cddaf0] bg-white p-3.5 text-[17px] leading-relaxed text-[#111f3c] outline-none focus:border-[#2158dc]"
                      />
                      <button
                        type="button"
                        disabled={savingMemo}
                        onClick={() => void handleSaveMemo()}
                        className="h-12 shrink-0 self-end rounded-2xl bg-[#111f3c] px-6 text-[17px] font-extrabold text-white transition hover:bg-[#1e325c] disabled:opacity-60 sm:h-auto sm:min-h-[92px]"
                      >
                        {savingMemo ? "저장 중..." : "메모 저장"}
                      </button>
                    </div>
                  </div>

                  {/* 2) 고객 만세력 전체 결과 · 운세 가이드 (원국표 · 대운 · 세운 · 월운 전체 표시) */}
                  <div className="min-w-0 rounded-3xl border border-[#dce6f7] bg-[#fafcff] p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5ecf7] pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="flex items-center gap-2 text-[22px] font-black text-[#111f3c]">
                            <FileText className="h-5 w-5 text-[#2158dc]" aria-hidden="true" />
                            고객 만세력 전체 결과 · 운세 가이드
                          </h2>
                          {sajuModel?.dayMasterLabel && (
                            <span className="rounded-full bg-[#fdf2f4] px-3.5 py-1 text-[15px] font-extrabold text-[#8c2d45] ring-1 ring-[#f4c7d2]">
                              {sajuModel.dayMasterLabel}
                            </span>
                          )}
                        </div>
                        {sajuModel?.metaLine && (
                          <p className="mt-1.5 text-[16.5px] font-bold text-[#1e2d4a]">
                            {sajuModel.metaLine}
                            {sajuModel.dominantText ? ` · ${sajuModel.dominantText}` : ""}
                          </p>
                        )}
                      </div>

                      {fullManseryeok && (
                        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[#dce6f7] bg-white p-1 text-[14px] font-bold">
                          {[
                            { key: "all", label: "전체 보기" },
                            { key: "table", label: "원국표" },
                            { key: "daeun", label: "대운" },
                            { key: "seun", label: "세운" },
                            { key: "wolun", label: "월운" },
                          ].map((t) => (
                            <button
                              key={t.key}
                              type="button"
                              onClick={() => setManseryeokTab(t.key)}
                              className={`rounded-lg px-3 py-1.5 transition ${
                                manseryeokTab === t.key
                                  ? "bg-[#2158dc] text-white"
                                  : "text-[#526584] hover:bg-[#f1f5fe] hover:text-[#111f3c]"
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 상담 전 핵심 운세 가이드 + 최근 관심 운세·고민 요약 */}
                    {(sajuModel?.guidePoints?.length > 0 ||
                      recentFortunes.length > 0 ||
                      recentOracle.length > 0) && (
                      <div className="mt-4 grid gap-3.5 xl:grid-cols-2">
                        {sajuModel?.guidePoints?.length > 0 && (
                          <div className="rounded-2xl border border-[#dbe6fa] bg-[#f3f7ff] p-4">
                            <p className="text-[15px] font-extrabold text-[#1843ad]">
                              상담 전 핵심 운세 가이드
                            </p>
                            <ul className="mt-2 space-y-1.5 text-[15.5px] leading-relaxed text-[#25344d]">
                              {sajuModel.guidePoints.map((pt, idx) => (
                                <li key={idx} className="flex gap-1.5">
                                  <span className="font-black text-[#2158dc]">·</span>
                                  <span>{pt}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {(recentFortunes.length > 0 || recentOracle.length > 0) && (
                          <div className="rounded-2xl border border-[#e5ecf7] bg-white p-4">
                            <p className="text-[15px] font-extrabold text-[#334155]">
                              고객 최근 관심 운세 · 고민 기록
                            </p>
                            {recentFortunes.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {Array.from(
                                  new Set(
                                    recentFortunes.map((f) =>
                                      formatFortuneTypeLabel(f.interpretation_type, f.period_key),
                                    ),
                                  ),
                                ).map((label) => (
                                  <span
                                    key={label}
                                    className="rounded-full border border-[#d4e1f7] bg-[#f5f9ff] px-3 py-1 text-[14px] font-bold text-[#1843ad]"
                                  >
                                    #{label}
                                  </span>
                                ))}
                              </div>
                            )}
                            {recentOracle.length > 0 && (
                              <ul className="mt-2.5 space-y-1 text-[15.5px] text-[#475569]">
                                {recentOracle.map((o, idx) => (
                                  <li key={idx} className="truncate">
                                    • 최근 고민: “{o.question_text}”
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 만세력 전체 결과 본문 (/fortune/manseryeok과 동일한 SajuTable · Daeun · Seun · Wolun) */}
                    {fullManseryeok ? (
                      <ManseryeokErrorBoundary
                        key={currentRoom.id}
                        fallback={
                          sajuModel?.hasAnyPillar ? (
                            <div className="mt-4 grid grid-cols-4 gap-1.5 sm:mt-5 sm:gap-2.5">
                              {sajuModel.pillars.map((p) => {
                                const stem = p.data?.stem;
                                const branch = p.data?.branch;
                                const sStyle = stem ? ELEMENT_STYLE[stem.element] : null;
                                const bStyle = branch ? ELEMENT_STYLE[branch.element] : null;
                                return (
                                  <div
                                    key={p.key}
                                    className={`rounded-2xl border-2 px-2 py-3 text-center ${
                                      p.isDay
                                        ? "border-[#2158dc] bg-[#f1f6ff]"
                                        : "border-[#e2e8f4] bg-white"
                                    }`}
                                  >
                                    <div className="text-[14px] font-extrabold text-[#64748b]">
                                      {p.label}
                                    </div>
                                    <div
                                      className="mt-2 text-[30px] font-black leading-none"
                                      style={{ color: sStyle?.color || "#94a3b8" }}
                                    >
                                      {stem?.hanja || "—"}
                                    </div>
                                    <div className="mt-1 text-[14px] font-semibold text-[#526584]">
                                      {stem?.kr || "미상"}
                                    </div>
                                    <div
                                      className="mt-2.5 text-[30px] font-black leading-none"
                                      style={{ color: bStyle?.color || "#94a3b8" }}
                                    >
                                      {branch?.hanja || "—"}
                                    </div>
                                    <div className="mt-1 text-[14px] font-semibold text-[#526584]">
                                      {branch?.kr || "미상"}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : null
                        }
                      >
                        <div className="mt-5 space-y-5">
                          {(manseryeokTab === "all" || manseryeokTab === "table") && (
                            <div className="min-w-0 overflow-x-auto rounded-2xl border border-[#e2e8f4] bg-white p-3 sm:p-5">
                              <SajuTable saju={fullManseryeok.saju} form={fullManseryeok.form} />
                            </div>
                          )}

                          {(manseryeokTab === "all" || manseryeokTab === "daeun") &&
                            fullManseryeok.saju?.daeun &&
                            fullManseryeok.saju?.day?.gan && (
                              <div className="min-w-0 overflow-x-auto rounded-2xl border border-[#e2e8f4] bg-white p-3 sm:p-5">
                                <Daeun
                                  daeun={fullManseryeok.saju.daeun}
                                  dayGan={fullManseryeok.saju.day.gan}
                                  birthYear={fullManseryeok.form.year}
                                />
                              </div>
                            )}

                          {(manseryeokTab === "all" || manseryeokTab === "seun") &&
                            Number(fullManseryeok.form?.year) > 1900 && (
                              <div className="min-w-0 overflow-x-auto rounded-2xl border border-[#e2e8f4] bg-white p-3 sm:p-5">
                                <SeunSinsalView
                                  saju={fullManseryeok.saju}
                                  birthYear={Number(fullManseryeok.form.year)}
                                />
                              </div>
                            )}

                          {(manseryeokTab === "all" || manseryeokTab === "wolun") &&
                            fullManseryeok.saju?.day?.gan && (
                              <div className="min-w-0 overflow-x-auto rounded-2xl border border-[#e2e8f4] bg-white p-3 sm:p-5">
                                <WolunSinsalView saju={fullManseryeok.saju} />
                              </div>
                            )}
                        </div>
                      </ManseryeokErrorBoundary>
                    ) : sajuModel?.hasAnyPillar ? (
                      <div className="mt-5 space-y-4">
                        <div className="grid grid-cols-4 gap-2.5">
                          {sajuModel.pillars.map((p) => {
                            const stem = p.data?.stem;
                            const branch = p.data?.branch;
                            const sStyle = stem ? ELEMENT_STYLE[stem.element] : null;
                            const bStyle = branch ? ELEMENT_STYLE[branch.element] : null;
                            return (
                              <div
                                key={p.key}
                                className={`rounded-2xl border-2 px-2 py-3 text-center ${
                                  p.isDay
                                    ? "border-[#2158dc] bg-[#f1f6ff]"
                                    : "border-[#e2e8f4] bg-white"
                                }`}
                              >
                                <div className="text-[14px] font-extrabold text-[#64748b]">
                                  {p.label}
                                </div>
                                <div
                                  className="mt-2 text-[30px] font-black leading-none"
                                  style={{ color: sStyle?.color || "#94a3b8" }}
                                >
                                  {stem?.hanja || "—"}
                                </div>
                                <div className="mt-1 text-[14px] font-semibold text-[#526584]">
                                  {stem?.kr || "미상"}
                                </div>
                                <div
                                  className="mt-2.5 text-[30px] font-black leading-none"
                                  style={{ color: bStyle?.color || "#94a3b8" }}
                                >
                                  {branch?.hanja || "—"}
                                </div>
                                <div className="mt-1 text-[14px] font-semibold text-[#526584]">
                                  {branch?.kr || "미상"}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-5 rounded-2xl border border-dashed border-[#cfdcf0] bg-white p-6 text-center text-[16px] text-[#64748b]">
                        이 고객은 아직 만세력 생년월일을 등록하지 않았습니다.
                        <br />
                        메신저가 연결되면 생년월일과 태어난 시간을 먼저 여쭤봐 주세요.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* ===================== 도사님용 드래그 가능 · 중앙 팝업 카톡형 메신저 창 ===================== */}
      <DraggableMessengerFrame
        open={messengerOpen && Boolean(messengerRoom)}
        minimized={messengerMinimized}
        onMinimize={() => setMessengerMinimized(true)}
        onRestore={() => setMessengerMinimized(false)}
        onClose={handleCloseMessenger}
        ariaLabel={`${messengerRoom?.customer_name || "고객"}님 1:1 상담 메신저`}
        pillLabel={`${messengerRoom?.customer_name || "고객"}님 · ${
          messengerStatus === "waiting"
            ? "상담 요청 도착!"
            : messengerStatus === "active"
              ? "상담중"
              : "완료"
        }`}
        pillStatus={messengerStatus}
        headerLeft={
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15 text-[20px] font-black text-[#f4d48c]">
              {String(messengerRoom?.customer_name || "고").slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 rounded-md bg-[#f4d48c] px-2 py-0.5 text-[13px] font-black text-[#111f3c]">
                  도사님 창
                </span>
                <strong className="truncate text-[19px] font-extrabold">
                  고객: {messengerRoom?.customer_name || "고객"}님
                </strong>
                {messengerStatus === "active" && messengerRoom?.started_at && (
                  <span className="shrink-0 rounded-md bg-white/15 px-1.5 py-0.5 text-[13px] font-bold tabular-nums text-[#fde68a]">
                    {formatElapsedTimer(messengerRoom.started_at, nowMs)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[14px] font-semibold text-white/80">
                <span
                  className={`h-2 w-2 rounded-full ${
                    messengerStatus === "active"
                      ? "bg-[#4ade80]"
                      : messengerStatus === "waiting"
                        ? "animate-pulse bg-[#fbbf24]"
                        : "bg-[#94a3b8]"
                  }`}
                />
                <span className="truncate">
                  {messengerStatus === "active"
                    ? "실시간 상담 연결됨 · 드래그 이동 · 크기 조절"
                    : messengerStatus === "waiting"
                      ? "상담 수락 대기중 · 드래그 이동 · 크기 조절"
                      : "종료된 상담 기록"}
                </span>
              </div>
            </div>
          </div>
        }
        headerExtra={
          messengerStatus === "active" && messengerRoom?.id ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => {
                if (window.confirm("이 1:1 상담을 종료하시겠습니까?")) {
                  void runDosaAction(messengerRoom.id, "close");
                }
              }}
              className="mr-1 rounded-lg bg-[#ef4444]/90 px-2.5 py-1.5 text-[14px] font-extrabold text-white transition hover:bg-[#dc2626]"
            >
              종료
            </button>
          ) : null
        }
      >
        {/* A) 대기중 상태: 본문 스크롤 + 하단 수락 버튼 항상 고정 */}
        {messengerStatus === "waiting" ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#e6eef8]">
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
              <div className="flex flex-col items-center text-center">
                <div className="relative grid h-16 w-16 place-items-center sm:h-20 sm:w-20">
                  <span className="absolute inset-0 animate-ping rounded-full bg-[#ea580c]/25" />
                  <span className="relative grid h-14 w-14 place-items-center rounded-full bg-[#111f3c] text-[24px] font-black text-[#f4d48c] shadow-md sm:h-16 sm:w-16 sm:text-[28px]">
                    {String(messengerRoom?.customer_name || "고").slice(0, 1)}
                  </span>
                </div>

                <span className="mt-3 rounded-full border border-[#fed7aa] bg-[#fff7ed] px-3 py-0.5 text-[13px] font-extrabold text-[#c2410c]">
                  신규 1:1 상담 신청 도착
                </span>
                <h3 className="mt-2 text-[20px] font-black text-[#111f3c] sm:text-[22px]">
                  {messengerRoom?.customer_name}님이 상담을 신청했습니다
                </h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#475569] sm:text-[15.5px]">
                  아래 <strong>수락</strong> 버튼을 누르시면 고객님의 메신저가 즉시 열리며
                  <br />
                  실시간 1:1 대화가 시작됩니다.
                </p>

                {/* 만세력 요약 1줄 */}
                {messengerSajuModel?.hasAnyPillar && (
                  <div className="mt-3 w-full rounded-2xl border border-[#c7dafc] bg-white px-4 py-2.5 text-left">
                    <p className="text-[12.5px] font-extrabold text-[#1843ad]">고객 만세력 요약</p>
                    <p className="mt-0.5 text-[14.5px] font-bold text-[#111f3c]">
                      {messengerSajuModel.metaLine}
                    </p>
                    <p className="mt-0.5 text-[13.5px] font-semibold text-[#8c2d45]">
                      {messengerSajuModel.dayMasterLabel} · {messengerSajuModel.dominantText}
                    </p>
                  </div>
                )}

                {/* 고객 사전 고민 / 미리 보낸 메시지 */}
                {(messengerRoom?.customer_memo || messengerMessages.length > 0) && (
                  <div className="mt-2.5 w-full rounded-2xl border border-[#fed7aa] bg-[#fffaf5] px-4 py-2.5 text-left">
                    <p className="text-[12.5px] font-extrabold text-[#c2410c]">고객이 남긴 고민</p>
                    <p className="mt-0.5 line-clamp-3 text-[14.5px] font-semibold leading-relaxed text-[#7c2d12]">
                      “
                      {messengerMessages[messengerMessages.length - 1]?.body ||
                        messengerRoom?.customer_memo}
                      ”
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="shrink-0 space-y-2 border-t border-[#cfdcf0] bg-white px-5 py-3.5 shadow-[0_-6px_16px_rgba(17,31,60,0.06)] sm:px-6">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void runDosaAction(messengerRoom.id, "accept")}
                className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2158dc] text-[17.5px] font-extrabold text-white shadow-[0_8px_20px_rgba(33,88,220,0.32)] transition hover:bg-[#1843ad] disabled:opacity-60"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>{actionBusy ? "연결 중..." : "수락하고 실시간 상담 시작"}</span>
              </button>
              <button
                type="button"
                onClick={handleCloseMessenger}
                className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-[#f8fafd] text-[14.5px] font-bold text-[#475569] hover:bg-white"
              >
                잠시 닫고 만세력 먼저 보기
              </button>
            </div>
          </div>
        ) : (
          /* B) 상담 연결됨(active) 또는 완료(closed) 카톡형 채팅 본문 */
          <>
            <div className="flex-1 space-y-3 overflow-y-auto bg-[#dce7f5] px-4 py-4">
              <div className="mx-auto w-fit rounded-full bg-[#111f3c]/10 px-3.5 py-1 text-[14px] font-bold text-[#334155]">
                {messengerStatus === "active"
                  ? `${messengerRoom?.customer_name}님과 1:1 상담이 연결되었습니다`
                  : "종료된 상담 기록입니다"}
              </div>

              {messengerMessages.length === 0 ? (
                <div className="py-12 text-center text-[17px] font-semibold text-[#475569]">
                  아래 빠른 인사말을 눌러 첫 인사를 건네보세요.
                </div>
              ) : (
                messengerMessages.map((m) => {
                  const isMine = m.sender_id !== messengerRoom?.customer_id;
                  return (
                    <div
                      key={m.client_message_id}
                      className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                    >
                      {!isMine && (
                        <span className="mb-1 px-1 text-[14px] font-extrabold text-[#334155]">
                          {messengerRoom?.customer_name}님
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
                        <span className="shrink-0 text-[13px] font-semibold text-[#5b6b82]">
                          {formatMsgTime(m.sent_at)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* 빠른 입력 + 하단 채팅 입력창 */}
            {messengerStatus === "closed" ? (
              <div className="flex items-center justify-between gap-2 border-t border-[#e2e8f4] bg-white px-4 py-3.5">
                <span className="text-[16px] font-bold text-[#64748b]">상담이 종료되었습니다</span>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void runDosaAction(messengerRoom.id, "reopen")}
                  className="h-10 rounded-xl bg-[#2158dc] px-4 text-[16px] font-extrabold text-white hover:bg-[#1843ad]"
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
                      className="rounded-full border border-[#d6e0f0] bg-[#f8fafd] px-2.5 py-1 text-[14px] font-bold text-[#334155] transition hover:border-[#2158dc] hover:bg-[#edf3ff] hover:text-[#1843ad]"
                    >
                      + {qr.label}
                    </button>
                  ))}
                </div>
                <form onSubmit={handleSendReply} className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (draft.trim()) void runDosaAction(messengerRoom.id, "reply", draft.trim());
                      }
                    }}
                    placeholder="답변을 입력하세요 (Enter 전송)"
                    className="flex-1 resize-none rounded-xl border border-[#d6e0f0] bg-[#f8fafd] px-3.5 py-2.5 text-[17px] leading-snug text-[#111f3c] outline-none focus:border-[#2158dc] focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={actionBusy || !draft.trim()}
                    className="inline-flex h-[48px] shrink-0 items-center justify-center gap-1 rounded-xl bg-[#FEE500] px-4 text-[17px] font-extrabold text-[#191919] shadow-2xs transition hover:bg-[#f5dc00] disabled:opacity-50"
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
    </div>
  );
}
