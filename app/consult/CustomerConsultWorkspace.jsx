"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  Lock,
  MessageCircle,
  Send,
  Trash2,
} from "lucide-react";
import { createClient } from "@/app/lib/supabase/client";
import { LoginModal } from "@/app/components/layout/login-modal";
import DraggableMessengerFrame from "./DraggableMessengerFrame";
import {
  formatElapsedTimer,
  formatMsgTime,
  formatShortTime,
  playConsultChime,
} from "./consult-saju-helper";

const FAVORITES_STORAGE_KEY = "unseinsight:consult-favorites:v1";

const STATUS_BADGE = {
  waiting: { label: "연결중", bg: "#fff7ed", color: "#c2410c", border: "#fed7aa" },
  active: { label: "상담중", bg: "#ecfdf3", color: "#067647", border: "#abefc6" },
  closed: { label: "완료", bg: "#f1f5f9", color: "#475569", border: "#cbd5e1" },
};

const HANJA_POOL = ["明", "運", "道", "天", "福", "星", "光", "和"];

function readFavoriteIds() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeFavoriteIds(ids) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // 저장 불가 환경 무시
  }
}

export default function CustomerConsultWorkspace({ activeCounselor = null }) {
  const router = useRouter();
  const [db] = useState(() => createClient());
  const [user, setUser] = useState(undefined);
  const [loginOpen, setLoginOpen] = useState(false);

  const [staffFlags, setStaffFlags] = useState({
    checked: false,
    isAdmin: false,
    isAdviser: false,
  });
  const prevUserIdRef = useRef(undefined);

  // 1) 도사님 리스트 (DB에서 모든 활동 중 일반 1:1 도사님 불러오기 + 찜 연동)
  const [counselors, setCounselors] = useState([]);
  const [loadingCounselors, setLoadingCounselors] = useState(true);
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [counselorFilter, setCounselorFilter] = useState("all"); // "all" | "fav"
  const [selectedCounselorId, setSelectedCounselorId] = useState(activeCounselor?.id || "");

  // 2) 내 상담 내역 리스트 + 왼쪽 인라인 대화 열람
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [expandedRoomId, setExpandedRoomId] = useState("");
  const [expandedMessagesByRoom, setExpandedMessagesByRoom] = useState({});
  const [loadingHistoryRoomId, setLoadingHistoryRoomId] = useState("");

  // 3) 우측 상담 신청 보드 입력값
  const [preMemo, setPreMemo] = useState("");
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // 4) 카톡형 플로팅 메신저 창 상태
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [messengerMinimized, setMessengerMinimized] = useState(false);
  const [messengerRoomId, setMessengerRoomId] = useState("");
  const [messengerRoomData, setMessengerRoomData] = useState(null);
  const [messengerDraft, setMessengerDraft] = useState("");
  const [messengerSending, setMessengerSending] = useState(false);
  const [waitStartedAt, setWaitStartedAt] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // 관리자·도사님 본인 미리보기용 로컬 시뮬레이션 상태
  const [previewMode, setPreviewMode] = useState(false);
  const [previewStage, setPreviewStage] = useState("waiting"); // "waiting" | "active"
  const [previewMessages, setPreviewMessages] = useState([]);

  const prevMessengerStatusRef = useRef("");
  const prevMsgLenRef = useRef(0);
  const chatEndRef = useRef(null);

  // 1초 타이머 (연결 대기 / 상담 경과 시간 표시)
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // 찜 목록 초기 로드
  useEffect(() => {
    setFavoriteIds(readFavoriteIds());
  }, []);

  // props로 넘어온 activeCounselor 동기화
  useEffect(() => {
    if (activeCounselor?.id) {
      setSelectedCounselorId(activeCounselor.id);
    }
  }, [activeCounselor?.id]);

  // 로그인 세션 확인
  const [mobileConsultTab, setMobileConsultTab] = useState("counselors");

  useEffect(() => {
    let active = true;
    const init = async () => {
      const {
        data: { user: u },
      } = await db.auth.getUser();
      if (active) setUser(u ?? null);
    };
    void init();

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

  // 계정 전환·로그아웃 시 이전 사용자의 메신저·알림·대화 상태 완전 초기화
  useEffect(() => {
    const nextId = user?.id ?? null;
    if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== nextId) {
      setMessengerOpen(false);
      setMessengerMinimized(false);
      setMessengerRoomId("");
      setMessengerRoomData(null);
      setMessengerDraft("");
      setWaitStartedAt(null);
      setPreviewMode(false);
      setPreviewStage("waiting");
      setPreviewMessages([]);
      setSelectedCounselorId("");
      setRooms([]);
      setExpandedRoomId("");
      setExpandedMessagesByRoom({});
      setLoadingHistoryRoomId("");
      setPreMemo("");
      setNotice("");
      setErrorMsg("");
      prevMessengerStatusRef.current = "";
      prevMsgLenRef.current = 0;
    }
    prevUserIdRef.current = nextId;
  }, [user?.id]);

  // 관리자·도사님 여부 확인 (도사님 계정은 고객 화면이 아닌 도사님 전용 상담실로 자동 전환)
  useEffect(() => {
    if (user === undefined) return;
    if (!user?.id) {
      setStaffFlags({ checked: true, isAdmin: false, isAdviser: false });
      return;
    }
    let active = true;
    setStaffFlags((prev) => ({ ...prev, checked: false }));
    const checkStaff = async () => {
      try {
        const [aRes, dRes] = await Promise.all([
          db.from("consult_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
          db
            .from("dosa_chat_advisers")
            .select("user_id")
            .eq("user_id", user.id)
            .eq("active", true)
            .maybeSingle(),
        ]);
        if (active) {
          setStaffFlags({
            checked: true,
            isAdmin: Boolean(aRes.data),
            isAdviser: Boolean(dRes.data),
          });
        }
      } catch {
        if (active) {
          setStaffFlags({ checked: true, isAdmin: false, isAdviser: false });
        }
      }
    };
    void checkStaff();
    return () => {
      active = false;
    };
  }, [db, user]);

  // 도사님 계정이면(관리자의 명시적 고객 화면 미리보기 제외) 도사님 전용 상담실(/consult/me)로 즉시 이동
  const isExplicitAdminPreview =
    staffFlags.isAdmin &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "customer";

  const shouldRedirectToDosa =
    Boolean(user?.id) &&
    staffFlags.checked &&
    staffFlags.isAdviser &&
    !isExplicitAdminPreview;

  useEffect(() => {
    if (shouldRedirectToDosa) {
      setMessengerOpen(false);
      setMessengerRoomId("");
      setMessengerRoomData(null);
      router.replace("/consult/me");
    }
  }, [shouldRedirectToDosa, router]);

  // DB에서 전체 활동 중 일반 1:1 도사님 불러오기
  useEffect(() => {
    let active = true;
    const loadCounselors = async () => {
      setLoadingCounselors(true);
      try {
        const { data, error } = await db
          .from("dosa_chat_advisers")
          .select("*")
          .eq("active", true)
          .eq("consult_channel", "general")
          .order("display_name", { ascending: true });

        if (!active) return;

        const mapped =
          !error && Array.isArray(data)
            ? data.map((row, idx) => ({
                id: row.user_id,
                name: row.display_name || "도사님",
                hanja: row.hanja || HANJA_POOL[idx % HANJA_POOL.length],
                title: row.specialty || "정통 자평명리 · 1:1 심층 상담",
                bio:
                  row.bio ||
                  "사주 원국과 대운의 흐름을 바탕으로 현실적이고 명쾌한 해답을 드립니다.",
                accepting: row.accepting !== false,
                isRealDb: true,
              }))
            : [];

        // activeCounselor가 목록에 없으면 맨 앞에 보강
        if (activeCounselor?.id && !mapped.some((c) => c.id === activeCounselor.id)) {
          mapped.unshift({
            id: activeCounselor.id,
            name: activeCounselor.name || "도사님",
            hanja: activeCounselor.hanja || "明",
            title: activeCounselor.title || "정통 자평명리 · 1:1 상담",
            bio:
              activeCounselor.styleLine ||
              activeCounselor.philosophy ||
              "사주 원국과 대운의 흐름을 현실적이고 명쾌하게 짚어드립니다.",
            accepting: activeCounselor.status !== "reserve",
            isRealDb: Boolean(activeCounselor.isRealDb),
          });
        }

        setCounselors(mapped);
        setSelectedCounselorId((prev) => {
          if (prev && mapped.some((c) => c.id === prev)) return prev;
          return "";
        });
      } catch {
        if (active && activeCounselor?.id) {
          setCounselors([
            {
              id: activeCounselor.id,
              name: activeCounselor.name || "도사님",
              hanja: activeCounselor.hanja || "明",
              title: activeCounselor.title || "정통 자평명리 · 1:1 상담",
              bio: activeCounselor.styleLine || "1:1 맞춤 명리 상담",
              accepting: activeCounselor.status !== "reserve",
              isRealDb: Boolean(activeCounselor.isRealDb),
            },
          ]);
          setSelectedCounselorId(activeCounselor.id);
        }
      } finally {
        if (active) setLoadingCounselors(false);
      }
    };
    void loadCounselors();
    return () => {
      active = false;
    };
  }, [db, activeCounselor]);

  // 고객의 내 상담 내역 리스트 로드
  const loadCustomerRooms = useCallback(
    async (silent = false) => {
      if (!user?.id) {
        setRooms([]);
        return;
      }
      if (!silent) setLoadingRooms(true);
      try {
        const { data, error } = await db.rpc("consult_v2_customer_rooms");
        if (error) throw error;
        const list = Array.isArray(data) ? data : [];
        setRooms(list);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.toLowerCase().includes("function")) {
          setErrorMsg(
            "상담 v2 DB 함수가 아직 적용되지 않았습니다. Supabase SQL Editor에서 supabase_consult_v2.sql을 실행해 주세요.",
          );
        }
      } finally {
        if (!silent) setLoadingRooms(false);
      }
    },
    [db, user?.id],
  );

  // 특정 방의 대화 내용 불러오기 (왼쪽 내역 펼치기 & 카톡 메신저 공용)
  const fetchRoomMessages = useCallback(
    async (roomId) => {
      if (!roomId || !user?.id) return null;
      const { data, error } = await db.rpc("consult_v2_customer_room_messages", {
        p_room: roomId,
      });
      if (error) throw error;
      return data || null;
    },
    [db, user?.id],
  );

  useEffect(() => {
    if (!user?.id) return;
    void loadCustomerRooms(false);
    const timer = setInterval(() => void loadCustomerRooms(true), 4000);
    return () => clearInterval(timer);
  }, [user?.id, loadCustomerRooms]);

  // 카톡형 플로팅 메신저가 열려 있을 때 2초 간격 실시간 폴링 (연결중 → 연결됨 자동 전환 감지)
  useEffect(() => {
    if (!messengerOpen || !messengerRoomId || previewMode || !user?.id) return;
    let alive = true;

    const syncMessenger = async () => {
      try {
        const data = await fetchRoomMessages(messengerRoomId);
        if (!alive || !data) return;

        const nextStatus = data?.room?.status || "";
        if (prevMessengerStatusRef.current === "waiting" && nextStatus === "active") {
          playConsultChime();
          setNotice(`${data.room.adviser_name || "도사님"}과 실시간 상담이 연결되었습니다!`);
        }
        prevMessengerStatusRef.current = nextStatus;

        setMessengerRoomData(data);
        setExpandedMessagesByRoom((prev) => ({
          ...prev,
          [messengerRoomId]: data.messages || [],
        }));
      } catch {
        // 조용히 유지
      }
    };

    void syncMessenger();
    const timer = setInterval(() => void syncMessenger(), 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [messengerOpen, messengerRoomId, previewMode, user?.id, fetchRoomMessages]);

  // 메신저 메시지 자동 스크롤
  const liveMessages = previewMode
    ? previewMessages
    : Array.isArray(messengerRoomData?.messages)
      ? messengerRoomData.messages
      : [];

  useEffect(() => {
    if (!messengerOpen || messengerMinimized) return;
    if (liveMessages.length !== prevMsgLenRef.current) {
      prevMsgLenRef.current = liveMessages.length;
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [liveMessages.length, messengerOpen, messengerMinimized]);

  // 정렬된 도사님 목록 (찜한 도사님 우선)
  const sortedCounselors = useMemo(() => {
    const favSet = new Set(favoriteIds);
    const list = [...counselors].sort((a, b) => {
      const aFav = favSet.has(a.id) ? 1 : 0;
      const bFav = favSet.has(b.id) ? 1 : 0;
      if (aFav !== bFav) return bFav - aFav;
      if (a.accepting !== b.accepting) return a.accepting ? -1 : 1;
      return a.name.localeCompare(b.name, "ko");
    });
    if (counselorFilter === "fav") {
      return list.filter((c) => favSet.has(c.id));
    }
    return list;
  }, [counselors, favoriteIds, counselorFilter]);

  const selectedCounselor = useMemo(() => {
    if (!selectedCounselorId) return null;
    return counselors.find((c) => c.id === selectedCounselorId) || null;
  }, [counselors, selectedCounselorId]);

  const selectedCounselorRoom = useMemo(() => {
    if (!selectedCounselor?.id) return null;
    return rooms.find((r) => r.adviser_id === selectedCounselor.id) || null;
  }, [rooms, selectedCounselor?.id]);

  const toggleFavorite = (event, counselorId) => {
    event.stopPropagation();
    setFavoriteIds((prev) => {
      const next = prev.includes(counselorId)
        ? prev.filter((id) => id !== counselorId)
        : [counselorId, ...prev];
      writeFavoriteIds(next);
      return next;
    });
  };

  // 왼쪽 '내 상담 내역' 클릭 시 왼쪽 카드 안에 대화 내용 바로 펼치기
  const handleToggleHistoryRoom = async (room) => {
    if (expandedRoomId === room.room_id) {
      setExpandedRoomId("");
      return;
    }
    setExpandedRoomId(room.room_id);
    setLoadingHistoryRoomId(room.room_id);
    try {
      const data = await fetchRoomMessages(room.room_id);
      if (data) {
        setExpandedMessagesByRoom((prev) => ({
          ...prev,
          [room.room_id]: data.messages || [],
        }));
      }
    } catch {
      // 무시
    } finally {
      setLoadingHistoryRoomId("");
    }
  };

  // 기존 진행/대기 방을 카톡 메신저 창으로 바로 열기
  const openExistingRoomInMessenger = async (room) => {
    setSelectedCounselorId(room.adviser_id);
    setPreviewMode(false);
    setMessengerRoomId(room.room_id);
    setMessengerOpen(true);
    setMessengerMinimized(false);
    setWaitStartedAt(room.updated_at || new Date().toISOString());
    prevMessengerStatusRef.current = room.status || "";
    prevMsgLenRef.current = 0;

    try {
      const data = await fetchRoomMessages(room.room_id);
      if (data) setMessengerRoomData(data);
    } catch {
      // 폴링이 이어받음
    }
  };

  // ★ 핵심 동작: '입장 →' 또는 '도사 입장 · 상담 연결하기' 클릭 시
  // 카톡형 메신저 창이 뜨면서 '도사님과 연결중입니다...' 표시 → 도사 수락 시 실시간 채팅 전환
  const handleEnterCounselor = async (targetCounselor, customMemo = "") => {
    if (!targetCounselor?.id) return;
    setSelectedCounselorId(targetCounselor.id);
    setErrorMsg("");
    setNotice("");

    if (!user?.id) {
      setLoginOpen(true);
      return;
    }

    // 관리자·도사님 본인 계정이 디자인 확인차 누른 경우: 미리보기 카톡 메신저 바로 실행
    const isSelf = targetCounselor.id === user.id;
    if (isSelf || !targetCounselor.isRealDb) {
      setPreviewMode(true);
      setPreviewStage("waiting");
      setWaitStartedAt(new Date().toISOString());
      setPreviewMessages([
        {
          client_message_id: "preview-1",
          sender_id: targetCounselor.id,
          body: `안녕하세요, ${targetCounselor.name} 도사입니다. 상담이 연결되었습니다. 지금 가장 궁금하신 고민을 편하게 말씀해 주세요.`,
          sent_at: new Date().toISOString(),
        },
      ]);
      setMessengerRoomId("");
      setMessengerRoomData({
        room: {
          id: "preview",
          adviser_id: targetCounselor.id,
          adviser_name: targetCounselor.name,
          status: "waiting",
        },
      });
      setMessengerOpen(true);
      setMessengerMinimized(false);
      setNotice(
        `${targetCounselor.name} 도사님 상담 창을 미리보기 모드로 열었습니다. (실제 연결 테스트는 시크릿 창에서 일반 회원으로 진행하세요.)`,
      );
      return;
    }

    // 이미 진행중(active) 또는 연결중(waiting) 방이 있으면 바로 메신저로 복귀
    const existing = rooms.find(
      (r) => r.adviser_id === targetCounselor.id && (r.status === "active" || r.status === "waiting"),
    );
    if (existing) {
      await openExistingRoomInMessenger(existing);
      return;
    }

    // 신규 상담 신청 → 즉시 카톡형 메신저 창을 띄워 "도사님과 연결중입니다..." 표시
    setBusy(true);
    setPreviewMode(false);
    setWaitStartedAt(new Date().toISOString());
    setMessengerRoomData({
      room: {
        id: "",
        adviser_id: targetCounselor.id,
        adviser_name: targetCounselor.name,
        status: "waiting",
      },
      messages: [],
    });
    setMessengerOpen(true);
    setMessengerMinimized(false);

    try {
      const memoToSend = (customMemo || preMemo || "").trim();
      const { data: roomId, error } = await db.rpc("consult_v2_customer_request", {
        p_adviser: targetCounselor.id,
        p_memo: memoToSend,
      });
      if (error) throw error;

      setPreMemo("");
      prevMessengerStatusRef.current = "waiting";
      prevMsgLenRef.current = 0;
      setMessengerRoomId(roomId);
      setNotice(
        `${targetCounselor.name} 도사님께 상담 신청을 보냈습니다. 도사님이 수락하시면 메신저가 바로 연결됩니다.`,
      );

      await loadCustomerRooms(true);
      if (roomId) {
        const data = await fetchRoomMessages(roomId);
        if (data) setMessengerRoomData(data);
      }
    } catch (err) {
      setMessengerOpen(false);
      setErrorMsg(err instanceof Error ? err.message : "상담 신청 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  // 메신저 채팅 메시지 전송
  const handleSendMessenger = async (event) => {
    event.preventDefault();
    const text = messengerDraft.trim();
    if (!text || messengerSending) return;

    if (previewMode) {
      setPreviewMessages((prev) => [
        ...prev,
        {
          client_message_id: `preview-me-${Date.now()}`,
          sender_id: user?.id || "me",
          body: text,
          sent_at: new Date().toISOString(),
        },
      ]);
      setMessengerDraft("");
      return;
    }

    if (!messengerRoomId) return;
    setMessengerSending(true);
    setErrorMsg("");
    try {
      const { error } = await db.rpc("consult_v2_customer_send", {
        p_room: messengerRoomId,
        p_body: text,
        p_client_id: crypto.randomUUID(),
      });
      if (error) throw error;
      setMessengerDraft("");
      const data = await fetchRoomMessages(messengerRoomId);
      if (data) {
        setMessengerRoomData(data);
        setExpandedMessagesByRoom((prev) => ({
          ...prev,
          [messengerRoomId]: data.messages || [],
        }));
      }
      await loadCustomerRooms(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "메시지 전송에 실패했습니다.");
    } finally {
      setMessengerSending(false);
    }
  };

  // 연결 대기 취소
  const handleCancelWaiting = async () => {
    if (previewMode) {
      setMessengerOpen(false);
      return;
    }
    if (!messengerRoomId || busy) return;
    if (!window.confirm("도사님 연결 대기를 취소하시겠습니까?")) return;
    setBusy(true);
    try {
      const { error } = await db.rpc("consult_v2_customer_cancel", {
        p_room: messengerRoomId,
      });
      if (error) throw error;
      setNotice("상담 신청을 취소했습니다.");
      setMessengerOpen(false);
      await loadCustomerRooms(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "취소에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  // 왼쪽 '내 상담 내역'에서 항목 삭제
  const handleDeleteRoomFromList = async (event, room) => {
    event.stopPropagation();
    if (busy) return;
    if (
      !window.confirm(
        `${room.adviser_name}님과의 상담 내역을 삭제하시겠습니까?\n(내 상담 목록에서 더 이상 표시되지 않습니다.)`,
      )
    ) {
      return;
    }
    setBusy(true);
    setErrorMsg("");
    setNotice("");
    try {
      const { error } = await db.rpc("consult_v2_customer_hide_room", {
        p_room: room.room_id,
      });
      if (error) throw error;
      setNotice(`${room.adviser_name}님과의 상담 내역을 삭제했습니다.`);
      if (expandedRoomId === room.room_id) setExpandedRoomId("");
      if (messengerRoomId === room.room_id) {
        setMessengerOpen(false);
        setMessengerRoomId("");
        setMessengerRoomData(null);
      }
      await loadCustomerRooms(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const isStaffUser = staffFlags.isAdmin || staffFlags.isAdviser;

  if (shouldRedirectToDosa) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-[#dce6f7] bg-white p-10 text-center shadow-xs">
        <p className="text-[21px] font-extrabold text-[#111f3c]">
          도사님 전용 상담실로 이동하고 있습니다...
        </p>
        <p className="mt-2 text-[17px] text-[#526584]">
          도사님 계정으로 로그인되어 고객 상담 화면을 종료하고 도사님 상담실로 전환합니다.
        </p>
        <Link
          href="/consult/me"
          className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#111f3c] px-6 text-[17px] font-extrabold text-white hover:bg-[#1e325c]"
        >
          <span>도사님 전용 상담실 바로가기</span>
          <ExternalLink className="h-4 w-4" />
        </Link>
      </div>
    );
  }
  const currentMessengerStatus = previewMode
    ? previewStage
    : messengerRoomData?.room?.status || "waiting";
  const currentMessengerName =
    messengerRoomData?.room?.adviser_name || selectedCounselor?.name || "도사님";

  return (
    <div
      className="w-full min-w-0 max-w-full space-y-4 overflow-x-hidden pb-24 sm:space-y-5 lg:pb-0"
      style={{
        fontFamily: "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* 관리자·도사님 확인용 상단 배너 */}
      {isStaffUser && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c7dafc] bg-[#edf3ff] px-5 py-4 text-[#1843ad]">
          <div className="text-[17px] font-bold leading-relaxed">
            <span className="mr-2 rounded-full bg-[#2158dc] px-3 py-1 text-[15px] font-extrabold text-white">
              관리자 · 도사님 확인 모드
            </span>
            고객 상담 관리 허브 디자인을 확인 중입니다. 도사님의 <strong>‘입장 →’</strong>을 누르면
            카톡형 메신저(연결중 · 채팅 화면)도 바로 미리보기하실 수 있습니다.
          </div>
          <Link
            href="/consult/me"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#111f3c] px-4 text-[16px] font-extrabold text-white transition hover:bg-[#1e325c]"
          >
            <span>도사님 전용 상담실(/consult/me) 열기</span>
            <ExternalLink className="h-4 w-4" />
          </Link>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#abefc6] bg-[#ecfdf3] px-5 py-3.5 text-[17px] font-bold text-[#067647]"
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

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#fecaca] bg-[#fef2f2] px-5 py-3.5 text-[17px] font-bold text-[#b42318]"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg("")}
            className="text-[22px] leading-none hover:opacity-70"
            aria-label="오류 닫기"
          >
            ×
          </button>
        </div>
      )}

      {/* 모바일 전용 2탭 전환 바 (도사님 선택 / 내 상담 내역) */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#dce6f7] bg-[#f4f7fc] p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileConsultTab("counselors")}
          className={`rounded-xl py-2.5 text-[14.5px] font-extrabold transition ${
            mobileConsultTab === "counselors"
              ? "bg-[#111f3c] text-white shadow-xs"
              : "text-[#526584]"
          }`}
        >
          도사님 선택 ({counselors.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileConsultTab("history")}
          className={`rounded-xl py-2.5 text-[14.5px] font-extrabold transition ${
            mobileConsultTab === "history"
              ? "bg-[#111f3c] text-white shadow-xs"
              : "text-[#526584]"
          }`}
        >
          내 상담 내역 ({rooms.length})
        </button>
      </div>

      {/* ===================== 메인 2단 고객 상담 관리 허브 ===================== */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[460px_minmax(0,1fr)] lg:gap-6">
        {/* ========== 왼쪽 열: 1) 나의 도사님 목록 + 2) 내 상담 내역 ========== */}
        <div className="flex min-w-0 flex-col gap-5">
          {/* 1. 나의 도사님 목록 */}
          <section
            className={`${
              mobileConsultTab === "counselors" ? "block" : "hidden lg:block"
            } min-w-0 rounded-2xl border border-[#dce6f7] bg-white p-4 shadow-[0_12px_32px_rgba(17,31,60,0.06)] sm:rounded-[26px] sm:p-6`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[19px] font-extrabold tracking-tight text-[#111f3c] sm:text-[22px]">
                  나의 도사님 선택
                </h2>
                <p className="mt-0.5 text-[14px] text-[#526584] sm:text-[16px]">
                  원하시는 도사님의 <strong>입장 →</strong>을 누르면 메신저로 바로 연결됩니다
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-[#dce6f7] bg-[#f4f7fc] p-1 text-[15px] font-bold">
                <button
                  type="button"
                  onClick={() => setCounselorFilter("all")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    counselorFilter === "all"
                      ? "bg-[#111f3c] text-white"
                      : "text-[#526584] hover:text-[#111f3c]"
                  }`}
                >
                  전체 ({counselors.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCounselorFilter("fav")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    counselorFilter === "fav"
                      ? "bg-[#9b2b48] text-white"
                      : "text-[#526584] hover:text-[#111f3c]"
                  }`}
                >
                  찜 ({counselors.filter((c) => favoriteIds.includes(c.id)).length})
                </button>
              </div>
            </div>

            {loadingCounselors ? (
              <p className="py-8 text-center text-[17px] text-[#64748b]">
                상담 가능한 도사님 목록을 불러오는 중입니다...
              </p>
            ) : sortedCounselors.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#cfdcf0] bg-[#f8fafd] px-4 py-8 text-center text-[17px] text-[#64748b]">
                {counselorFilter === "fav"
                  ? "아직 찜한 도사님이 없습니다. 하트(♥)를 눌러 자주 찾는 도사님을 저장해 보세요."
                  : "현재 상담 가능한 도사님이 없습니다."}
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {sortedCounselors.map((c) => {
                  const isSelected = selectedCounselor?.id === c.id;
                  const isFav = favoriteIds.includes(c.id);
                  const roomForC = rooms.find((r) => r.adviser_id === c.id);
                  const isWaitingOrActive =
                    roomForC?.status === "waiting" || roomForC?.status === "active";

                  return (
                    <li
                      key={c.id}
                      onClick={() => setSelectedCounselorId(c.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedCounselorId(c.id);
                        }
                      }}
                      className={`cursor-pointer rounded-2xl border-2 p-3.5 transition sm:p-4 ${
                        isSelected
                          ? "border-[#2158dc] bg-[#f3f7ff] shadow-xs"
                          : "border-[#e5ecf7] bg-white hover:border-[#b9cdec] hover:bg-[#fafcff]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5 sm:gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3.5">
                          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#111f3c] font-serif text-[20px] font-black text-[#f4d48c] sm:h-13 sm:w-13 sm:rounded-2xl sm:text-[24px]">
                            {c.hanja}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                              <strong className="truncate text-[17px] font-extrabold text-[#111f3c] sm:text-[20px]">
                                {c.name}
                              </strong>
                              <span
                                className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-extrabold sm:px-2.5 sm:text-[14px] ${
                                  c.accepting
                                    ? "bg-[#ecfdf3] text-[#067647] ring-1 ring-[#abefc6]"
                                    : "bg-[#f1f5f9] text-[#475569] ring-1 ring-[#cbd5e1]"
                                }`}
                              >
                                {c.accepting ? "상담 가능" : "예약 가능"}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => toggleFavorite(e, c.id)}
                                aria-label={isFav ? "찜 해제" : "찜하기"}
                                title={isFav ? "찜 해제" : "찜하기"}
                                className="rounded-full p-1 transition hover:bg-rose-50"
                              >
                                <Heart
                                  className={`h-4 w-4 ${
                                    isFav
                                      ? "fill-[#e11d48] text-[#e11d48]"
                                      : "text-[#94a3b8] hover:text-[#e11d48]"
                                  }`}
                                />
                              </button>
                            </div>
                            <p className="mt-0.5 truncate text-[13.5px] text-[#526584] sm:mt-1 sm:text-[16px]">{c.title}</p>
                          </div>
                        </div>

                        {/* 우측 입장 화살표 버튼 */}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleEnterCounselor(c);
                          }}
                          className={`inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-3 text-[14.5px] font-extrabold shadow-xs transition disabled:opacity-60 sm:h-11 sm:gap-1.5 sm:px-4 sm:text-[17px] ${
                            isWaitingOrActive
                              ? "bg-[#067647] text-white hover:bg-[#055e38]"
                              : "bg-[#2158dc] text-white hover:bg-[#1843ad]"
                          }`}
                        >
                          <span>
                            {roomForC?.status === "active"
                              ? "채팅 열기"
                              : roomForC?.status === "waiting"
                                ? "연결중"
                                : "입장"}
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 2. 내 상담 내역 */}
          <section
            className={`${
              mobileConsultTab === "history" ? "block" : "hidden lg:block"
            } min-w-0 rounded-2xl border border-[#dce6f7] bg-white p-4 shadow-[0_12px_32px_rgba(17,31,60,0.06)] sm:rounded-[26px] sm:p-6`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[19px] font-extrabold tracking-tight text-[#111f3c] sm:text-[22px]">
                  내 상담 내역 ({rooms.length})
                </h2>
                <p className="mt-0.5 text-[14px] text-[#526584] sm:text-[16px]">
                  상담 항목을 누르면 지난 대화 내용이 아래에 펼쳐집니다
                </p>
              </div>
            </div>

            {!user ? (
              <div className="mt-4 rounded-2xl bg-[#f8fafd] px-4 py-7 text-center">
                <p className="text-[17px] font-semibold text-[#526584]">
                  로그인하시면 지금까지 상담한 대화 기록을 이곳에서 확인하고 관리할 수 있어요.
                </p>
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  className="mt-3 h-11 rounded-xl bg-[#2158dc] px-5 text-[17px] font-extrabold text-white hover:bg-[#1843ad]"
                >
                  로그인하기
                </button>
              </div>
            ) : loadingRooms && rooms.length === 0 ? (
              <p className="py-7 text-center text-[17px] text-[#64748b]">
                상담 내역을 불러오는 중입니다...
              </p>
            ) : rooms.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#cfdcf0] bg-[#f8fafd] px-4 py-8 text-center text-[17px] text-[#64748b]">
                아직 상담한 내역이 없습니다.
                <br />
                위 도사님 목록에서 <strong>입장 →</strong>을 눌러 첫 상담을 시작해 보세요.
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {rooms.map((r) => {
                  const isExpanded = expandedRoomId === r.room_id;
                  const badge = STATUS_BADGE[r.status] || STATUS_BADGE.closed;
                  const roomMsgs = expandedMessagesByRoom[r.room_id] || [];

                  return (
                    <li
                      key={r.room_id}
                      className={`overflow-hidden rounded-2xl border-2 transition ${
                        isExpanded
                          ? "border-[#2158dc] bg-[#f8fbff]"
                          : "border-[#e5ecf7] bg-white hover:border-[#b9cdec]"
                      }`}
                    >
                      {/* 요약 헤더 행 */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleToggleHistoryRoom(r)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            void handleToggleHistoryRoom(r);
                          }
                        }}
                        className="cursor-pointer p-3.5 sm:p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                            <strong className="truncate text-[16.5px] font-extrabold text-[#111f3c] sm:text-[19px]">
                              {r.adviser_name} 도사님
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
                          </div>

                          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => void handleDeleteRoomFromList(e, r)}
                              className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-transparent px-1.5 text-[13px] font-bold text-[#7c8ca3] transition hover:border-[#fecaca] hover:bg-[#fef2f2] hover:text-[#b42318] sm:px-2 sm:text-[15px]"
                              title="상담 내역 삭제"
                            >
                              <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                              <span>삭제</span>
                            </button>
                            <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#f1f5fb] text-[#475569] sm:h-8 sm:w-8">
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </span>
                          </div>
                        </div>

                        <p className="mt-1.5 line-clamp-1 text-[14.5px] text-[#475569] sm:text-[17px]">
                          {r.last_message || "상담 대화 보기"}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[13px] font-semibold text-[#8a99b0] sm:text-[15px]">
                          <span>대화 {Number(r.message_count || 0)}건</span>
                          <span>{formatShortTime(r.last_message_at)}</span>
                        </div>
                      </div>

                      {/* 클릭 시 왼쪽 카드 안에 펼쳐지는 지난 상담 내용 */}
                      {isExpanded && (
                        <div className="border-t border-[#dbe6fa] bg-white px-4 py-4">
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <span className="text-[15px] font-extrabold text-[#1843ad]">
                              상담 대화 기록
                            </span>
                            {(r.status === "waiting" || r.status === "active") && (
                              <button
                                type="button"
                                onClick={() => void openExistingRoomInMessenger(r)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#2158dc] px-3 text-[15px] font-extrabold text-white hover:bg-[#1843ad]"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                메신저로 이어하기
                              </button>
                            )}
                          </div>

                          {loadingHistoryRoomId === r.room_id ? (
                            <p className="py-6 text-center text-[16px] text-[#64748b]">
                              상담 내용을 불러오는 중입니다...
                            </p>
                          ) : roomMsgs.length === 0 ? (
                            <p className="py-5 text-center text-[16px] text-[#64748b]">
                              표시할 대화 내용이 없습니다.
                            </p>
                          ) : (
                            <div className="max-h-[300px] space-y-2.5 overflow-y-auto rounded-2xl bg-[#f5f8fd] p-3.5">
                              {roomMsgs.map((m) => {
                                const isMine = m.sender_id === user?.id;
                                return (
                                  <div
                                    key={m.client_message_id}
                                    className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                                  >
                                    <span className="mb-0.5 px-1 text-[14px] font-bold text-[#64748b]">
                                      {isMine ? "나" : r.adviser_name} · {formatMsgTime(m.sent_at)}
                                    </span>
                                    <div
                                      className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[17px] leading-relaxed ${
                                        isMine
                                          ? "rounded-tr-sm bg-[#2158dc] text-white"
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
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* ========== 오른쪽 열: 선택한 도사님 상담 신청 · 연결 관리 보드 (시원하고 큰 글씨) ========== */}
        <section
          className={`${
            mobileConsultTab === "counselors" && selectedCounselor
              ? "block"
              : "hidden lg:block"
          } min-w-0 rounded-2xl border border-[#dce6f7] bg-white p-4 shadow-[0_16px_40px_rgba(17,31,60,0.06)] sm:rounded-[28px] sm:p-9`}
        >
          {!selectedCounselor ? (
            <div className="space-y-7 py-10 text-center">
              <div>
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-[#edf3ff] text-[#2158dc]">
                  <MessageCircle className="h-8 w-8" aria-hidden="true" />
                </span>
                <h2 className="mt-5 text-[26px] font-black tracking-tight text-[#111f3c]">
                  왼쪽에서 상담할 도사님을 선택해 주세요
                </h2>
                <p className="mt-2.5 text-[18px] leading-relaxed text-[#526584]">
                  원하시는 도사님을 클릭하면 상담 신청 안내가 표시되며,
                  <br />
                  도사님의 <strong>입장 →</strong> 버튼을 누르면 카톡형 메신저 창이 바로 열립니다.
                </p>
              </div>

              <div className="grid gap-3 border-t border-[#edf2fa] pt-6 text-left sm:grid-cols-3">
                {[
                  {
                    step: "STEP 1",
                    title: "도사님 직접 선택",
                    desc: "왼쪽 목록에서 원하는 도사님을 고르거나 ‘입장 →’을 누릅니다.",
                  },
                  {
                    step: "STEP 2",
                    title: "도사님 연결 대기",
                    desc: "화면 가운데에 메신저 창이 뜨며 이동·크기 조절이 자유롭습니다.",
                  },
                  {
                    step: "STEP 3",
                    title: "실시간 카톡형 상담",
                    desc: "도사님이 수락하면 바로 대화하고, 지난 기록은 왼쪽에 보관됩니다.",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-[#e5ecf7] bg-[#fafcff] p-4"
                  >
                    <span className="text-[14px] font-black text-[#2158dc]">{item.step}</span>
                    <p className="mt-1 text-[18px] font-extrabold text-[#111f3c]">{item.title}</p>
                    <p className="mt-1 text-[16px] leading-relaxed text-[#526584]">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* 도사님 상단 헤더 */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#edf2fa] pb-6">
                <div className="flex items-center gap-4">
                  <div className="grid h-18 w-18 shrink-0 place-items-center rounded-[22px] bg-gradient-to-br from-[#111f3c] to-[#1e3a73] font-serif text-[32px] font-black text-[#f4d48c] shadow-sm">
                    {selectedCounselor.hanja}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-[15px] font-extrabold ${
                          selectedCounselor.accepting
                            ? "bg-[#ecfdf3] text-[#067647] ring-1 ring-[#abefc6]"
                            : "bg-[#f1f5f9] text-[#475569] ring-1 ring-[#cbd5e1]"
                        }`}
                      >
                        {selectedCounselor.accepting ? "● 지금 바로 상담 가능" : "○ 예약 대기 가능"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#e2e8f4] bg-[#f8fafd] px-3 py-1 text-[15px] font-bold text-[#475569]">
                        <Lock className="h-3.5 w-3.5 text-[#a16207]" />
                        1:1 비밀보장
                      </span>
                    </div>
                    <h1 className="mt-2 text-[29px] font-black tracking-tight text-[#111f3c] sm:text-[31px]">
                      {selectedCounselor.name} 도사님
                    </h1>
                    <p className="mt-1 text-[18px] font-semibold text-[#526584]">
                      {selectedCounselor.title}
                    </p>
                  </div>
                </div>
              </div>

              {/* 현재 선택된 도사님과의 연결 상태 안내 카드 */}
              <div
                className={`rounded-2xl border p-5 ${
                  selectedCounselorRoom?.status === "active"
                    ? "border-[#abefc6] bg-[#ecfdf3]"
                    : selectedCounselorRoom?.status === "waiting"
                      ? "border-[#fed7aa] bg-[#fff7ed]"
                      : "border-[#dbe6fa] bg-[#f5f9ff]"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 shrink-0">
                    {selectedCounselorRoom?.status === "active" ? (
                      <CheckCircle2 className="h-6 w-6 text-[#067647]" />
                    ) : (
                      <MessageCircle
                        className={`h-6 w-6 ${
                          selectedCounselorRoom?.status === "waiting"
                            ? "text-[#ea580c]"
                            : "text-[#2158dc]"
                        }`}
                      />
                    )}
                  </span>
                  <div className="space-y-1">
                    <p
                      className={`text-[20px] font-extrabold ${
                        selectedCounselorRoom?.status === "active"
                          ? "text-[#067647]"
                          : selectedCounselorRoom?.status === "waiting"
                            ? "text-[#c2410c]"
                            : "text-[#1843ad]"
                      }`}
                    >
                      {selectedCounselorRoom?.status === "active"
                        ? `${selectedCounselor.name} 도사님과 상담이 연결되어 있습니다`
                        : selectedCounselorRoom?.status === "waiting"
                          ? `${selectedCounselor.name} 도사님과 연결중입니다`
                          : `${selectedCounselor.name} 도사님께 1:1 상담을 신청합니다`}
                    </p>
                    <p className="text-[17px] leading-relaxed text-[#334155]">
                      {selectedCounselorRoom?.status === "active"
                        ? "아래 버튼을 눌러 메신저 창을 열면 바로 실시간 대화를 이어가실 수 있습니다."
                        : selectedCounselorRoom?.status === "waiting"
                          ? "도사님께 알림을 보냈습니다. 메신저 창을 열어두시면 도사님이 수락하는 즉시 대화가 시작됩니다."
                          : selectedCounselor.bio}
                    </p>
                  </div>
                </div>
              </div>

              {/* 사전 고민 입력 (신규 신청일 때만 표시) */}
              {selectedCounselorRoom?.status !== "active" &&
                selectedCounselorRoom?.status !== "waiting" && (
                  <div>
                    <label
                      htmlFor="hub-pre-memo"
                      className="mb-2 block text-[18px] font-extrabold text-[#111f3c]"
                    >
                      도사님께 미리 전해둘 고민 <span className="font-semibold text-[#64748b]">(선택)</span>
                    </label>
                    <textarea
                      id="hub-pre-memo"
                      rows={3}
                      maxLength={500}
                      value={preMemo}
                      onChange={(e) => setPreMemo(e.target.value)}
                      placeholder="예: 하반기 이직과 재물 흐름이 궁금합니다. 언제 움직이는 게 좋을까요?"
                      className="w-full rounded-2xl border border-[#cfdcf0] bg-[#f8fafd] p-4 text-[18px] leading-relaxed text-[#111f3c] outline-none transition focus:border-[#2158dc] focus:bg-white"
                    />
                  </div>
                )}

              {/* 메인 상담 입장 · 메신저 열기 버튼 */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleEnterCounselor(selectedCounselor, preMemo)}
                  className="inline-flex h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2158dc] px-4 text-[16px] font-extrabold text-white shadow-[0_10px_24px_rgba(33,88,220,0.28)] transition hover:bg-[#1843ad] disabled:cursor-not-allowed disabled:opacity-60 sm:h-[56px] sm:px-7 sm:text-[20px]"
                >
                  <MessageCircle className="h-5 w-5" />
                  <span>
                    {selectedCounselorRoom?.status === "active"
                      ? `${selectedCounselor.name} 도사님 메신저 열기`
                      : selectedCounselorRoom?.status === "waiting"
                        ? "연결중 메신저 창 열기"
                        : `${selectedCounselor.name} 도사 입장 · 메신저 연결하기`}
                  </span>
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>

              {/* 이용 안내 3단계 */}
              <div className="grid gap-3 border-t border-[#edf2fa] pt-6 sm:grid-cols-3">
                {[
                  {
                    step: "STEP 1",
                    title: "도사님 선택 · 입장",
                    desc: "원하는 도사님의 ‘입장 →’ 버튼을 누릅니다.",
                  },
                  {
                    step: "STEP 2",
                    title: "도사님 연결 대기",
                    desc: "화면 가운데에 메신저 창이 뜨며 마우스로 자유롭게 옮길 수 있습니다.",
                  },
                  {
                    step: "STEP 3",
                    title: "실시간 카톡형 상담",
                    desc: "연결되면 바로 채팅하며, 지난 내역은 왼쪽에 보관됩니다.",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-[#e5ecf7] bg-[#fafcff] p-4"
                  >
                    <span className="text-[14px] font-black text-[#2158dc]">{item.step}</span>
                    <p className="mt-1 text-[18px] font-extrabold text-[#111f3c]">{item.title}</p>
                    <p className="mt-1 text-[16px] leading-relaxed text-[#526584]">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* ===================== 카톡형 플로팅 메신저 창 (중앙 오픈 · 마우스 드래그 이동 · 크기 조절 · 세로 확장) ===================== */}
      <DraggableMessengerFrame
        open={messengerOpen}
        minimized={messengerMinimized}
        onMinimize={() => setMessengerMinimized(true)}
        onRestore={() => setMessengerMinimized(false)}
        onClose={() => setMessengerOpen(false)}
        ariaLabel={`${currentMessengerName} 도사님 메신저`}
        pillLabel={`${currentMessengerName} 도사님 · ${
          currentMessengerStatus === "active"
            ? "상담중"
            : currentMessengerStatus === "waiting"
              ? "연결중..."
              : "종료됨"
        }`}
        pillStatus={currentMessengerStatus}
        headerLeft={
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15 font-serif text-[20px] font-black text-[#f4d48c]">
              {selectedCounselor?.hanja || "明"}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 rounded-md bg-[#3b82f6] px-2 py-0.5 text-[13px] font-black text-white">
                  고객 창
                </span>
                <strong className="truncate text-[19px] font-extrabold">
                  {currentMessengerName} 도사님
                </strong>
              </div>
              <div className="flex items-center gap-1.5 text-[14px] font-semibold text-white/80">
                <span
                  className={`h-2 w-2 rounded-full ${
                    currentMessengerStatus === "active"
                      ? "bg-[#4ade80]"
                      : currentMessengerStatus === "waiting"
                        ? "animate-pulse bg-[#fbbf24]"
                        : "bg-[#94a3b8]"
                  }`}
                />
                <span className="truncate">
                  {currentMessengerStatus === "active"
                    ? "실시간 상담 연결됨 · 드래그 이동 · 크기 조절"
                    : currentMessengerStatus === "waiting"
                      ? "도사님과 연결중입니다 · 드래그 이동 · 크기 조절"
                      : "상담 종료"}
                </span>
              </div>
            </div>
          </div>
        }
      >
        {/* 관리자·도사님 미리보기 전환 바 */}
        {previewMode && (
          <div className="flex items-center justify-between gap-2 border-b border-[#c7dafc] bg-[#edf3ff] px-3.5 py-2 text-[14px] font-extrabold text-[#1843ad]">
            <span>미리보기 모드</span>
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
                연결중 화면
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
                연결됨 채팅
              </button>
            </div>
          </div>
        )}

        {/* 본문: A) 연결중(waiting) vs B) 연결됨 실시간 채팅(active / closed) */}
        {currentMessengerStatus === "waiting" ? (
          <div className="flex flex-1 flex-col justify-between bg-[#e6eef8] p-6">
            <div className="my-auto flex flex-col items-center text-center">
              <div className="relative grid h-24 w-24 place-items-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#2158dc]/20" />
                <span className="relative grid h-20 w-20 place-items-center rounded-full bg-[#111f3c] font-serif text-[34px] font-black text-[#f4d48c] shadow-md">
                  {selectedCounselor?.hanja || "明"}
                </span>
              </div>

              <h3 className="mt-5 text-[23px] font-black text-[#111f3c]">
                {currentMessengerName} 도사님과 연결중입니다
              </h3>
              <p className="mt-2 text-[17px] leading-relaxed text-[#475569]">
                도사님께 상담 신청 알림을 보냈습니다.
                <br />
                도사님이 수락하시면 바로 채팅창이 열립니다.
              </p>

              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#c7dafc] bg-white px-4 py-1.5 text-[16px] font-extrabold tabular-nums text-[#1843ad] shadow-2xs">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#2158dc]" />
                <span>연결 대기 {formatElapsedTimer(waitStartedAt, nowMs)}</span>
              </div>

              {!previewMode && liveMessages.length > 0 && (
                <div className="mt-5 w-full rounded-2xl border border-[#d6e2f3] bg-white/90 p-3.5 text-left">
                  <p className="text-[14px] font-extrabold text-[#1843ad]">
                    도사님께 먼저 전달된 내용
                  </p>
                  <p className="mt-1 line-clamp-3 text-[16px] text-[#334155]">
                    {liveMessages[liveMessages.length - 1]?.body}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-4">
              {!previewMode && messengerRoomId && (
                <form onSubmit={handleSendMessenger} className="flex gap-2">
                  <input
                    type="text"
                    value={messengerDraft}
                    onChange={(e) => setMessengerDraft(e.target.value)}
                    placeholder="기다리면서 고민을 미리 남겨두세요..."
                    className="h-11 flex-1 rounded-xl border border-[#c7d6ec] bg-white px-3.5 text-[16px] outline-none focus:border-[#2158dc]"
                  />
                  <button
                    type="submit"
                    disabled={messengerSending || !messengerDraft.trim()}
                    className="h-11 shrink-0 rounded-xl bg-[#2158dc] px-4 text-[16px] font-extrabold text-white disabled:opacity-50"
                  >
                    전달
                  </button>
                </form>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancelWaiting()}
                className="h-11 w-full rounded-xl border border-[#cbd5e1] bg-white/90 text-[16px] font-bold text-[#475569] transition hover:bg-white hover:text-[#b42318]"
              >
                연결 대기 취소
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto bg-[#dce7f5] px-4 py-4">
              <div className="mx-auto w-fit rounded-full bg-[#111f3c]/10 px-3.5 py-1 text-[14px] font-bold text-[#334155]">
                {currentMessengerStatus === "active"
                  ? `${currentMessengerName} 도사님과 연결되었습니다`
                  : "종료된 상담 기록입니다"}
              </div>

              {liveMessages.length === 0 ? (
                <div className="py-12 text-center text-[17px] font-semibold text-[#475569]">
                  도사님께 첫 인사를 건네보세요.
                </div>
              ) : (
                liveMessages.map((m) => {
                  const isMine = m.sender_id === user?.id || m.sender_id === "me";
                  return (
                    <div
                      key={m.client_message_id}
                      className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                    >
                      {!isMine && (
                        <span className="mb-1 px-1 text-[14px] font-extrabold text-[#334155]">
                          {currentMessengerName} 도사님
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

            {currentMessengerStatus === "closed" ? (
              <div className="flex items-center justify-between gap-2 border-t border-[#e2e8f4] bg-white px-4 py-3.5">
                <span className="text-[16px] font-bold text-[#64748b]">상담이 종료되었습니다</span>
                {selectedCounselor && (
                  <button
                    type="button"
                    onClick={() => void handleEnterCounselor(selectedCounselor)}
                    className="h-10 rounded-xl bg-[#2158dc] px-4 text-[16px] font-extrabold text-white hover:bg-[#1843ad]"
                  >
                    다시 연결하기
                  </button>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleSendMessenger}
                className="flex items-end gap-2 border-t border-[#e2e8f4] bg-white p-3"
              >
                <textarea
                  rows={2}
                  value={messengerDraft}
                  onChange={(e) => setMessengerDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (messengerDraft.trim()) void handleSendMessenger(e);
                    }
                  }}
                  placeholder="메시지를 입력하세요 (Enter 전송)"
                  className="flex-1 resize-none rounded-xl border border-[#d6e0f0] bg-[#f8fafd] px-3.5 py-2.5 text-[17px] leading-snug text-[#111f3c] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={messengerSending || !messengerDraft.trim()}
                  className="inline-flex h-[48px] shrink-0 items-center justify-center gap-1 rounded-xl bg-[#FEE500] px-4 text-[17px] font-extrabold text-[#191919] shadow-2xs transition hover:bg-[#f5dc00] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>전송</span>
                </button>
              </form>
            )}
          </>
        )}
      </DraggableMessengerFrame>

      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} nextPath="/consult/general" />
    </div>
  );
}
