"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent as ReactFormEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import styles from "./MoonlitWishTree.module.css";

type Prize = {
  id: string;
  name: string;
  shortName: string;
  icon: string;
  winners: string;
  desc: string;
  tag: string;
};

type WishEntry = {
  id: string;
  nickname: string;
  title: string;
  content: string;
  prizeId: string;
  cheers: number;
  cheeredByMe?: boolean;
  isMine?: boolean;
  slotIndex: number;
  createdAt: string;
};

type StoredState = {
  tickets: number;
  cheerCount: number;
  totalCommunityCheers: number;
  wishes: WishEntry[];
};

type AnchorSlot = {
  x: number; // percentage on tree stage (0~100)
  y: number; // percentage on tree stage (0~100)
  swayDelay: number;
  scale: number;
};

const STORAGE_KEY = "unseinsight:moonlit-wish-tree:v1";
const TREE_IMAGE_CANDIDATES = ["/wish/moonlit-tree.png", "/wish/moonlit-tree.jpg"] as const;

const PRIZES: Prize[] = [
  {
    id: "wallet_30k",
    name: "운세인사이트 충전금 30,000원",
    shortName: "충전금 3만원",
    icon: "💰",
    winners: "매달 5명 추첨",
    desc: "사주총평·토정비결·부적 쇼핑몰 어디서나 바로 쓸 수 있는 충전금을 드려요.",
    tag: "BEST",
  },
  {
    id: "dosa_talisman",
    name: "1:1 도사 맞춤 수호 부적",
    shortName: "맞춤 부적",
    icon: "📜",
    winners: "매달 10명 추첨",
    desc: "내 사주의 빈 오행을 채워 30일간 매일 AI 마음 처방이 갱신되는 맞춤 부적입니다.",
    tag: "인기",
  },
  {
    id: "shop_10k",
    name: "부적 쇼핑몰 10,000원 이용권",
    shortName: "부적 1만원권",
    icon: "✨",
    winners: "매달 20명 추첨",
    desc: "재물·건강·합격·인연 부적 중 원하는 수호 부적을 바로 발급받을 수 있어요.",
    tag: "추천",
  },
  {
    id: "coffee",
    name: "스타벅스 아메리카노 기프티콘",
    shortName: "아메리카노",
    icon: "☕",
    winners: "매달 50명 추첨",
    desc: "따뜻한 커피 한 잔과 함께 기분 좋은 하루의 운을 열어보세요.",
    tag: "다다익선",
  },
];

// 달빛 느티나무(moonlit-tree.jpg) 실제 나뭇가지 위치에 맞춘 18개 소원패 좌표
const BRANCH_SLOTS: AnchorSlot[] = [
  { x: 50, y: 49, swayDelay: 0.0, scale: 1.06 }, // 0: 정면 중앙 명당 (내 소원 우선 배치)
  { x: 41, y: 44, swayDelay: 0.6, scale: 0.98 },
  { x: 59, y: 43, swayDelay: 1.2, scale: 0.98 },
  { x: 31, y: 49, swayDelay: 1.8, scale: 0.96 },
  { x: 69, y: 49, swayDelay: 2.3, scale: 0.96 },
  { x: 49, y: 35, swayDelay: 0.9, scale: 0.92 },
  { x: 34, y: 37, swayDelay: 1.5, scale: 0.92 },
  { x: 65, y: 37, swayDelay: 2.1, scale: 0.92 },
  { x: 21, y: 42, swayDelay: 0.3, scale: 0.9 },
  { x: 79, y: 42, swayDelay: 1.1, scale: 0.9 },
  { x: 14, y: 48, swayDelay: 2.6, scale: 0.88 },
  { x: 86, y: 48, swayDelay: 0.8, scale: 0.88 },
  { x: 36, y: 55, swayDelay: 1.9, scale: 0.95 },
  { x: 64, y: 55, swayDelay: 0.4, scale: 0.95 },
  { x: 19, y: 55, swayDelay: 1.4, scale: 0.88 },
  { x: 81, y: 55, swayDelay: 2.4, scale: 0.88 },
  { x: 26, y: 60, swayDelay: 0.7, scale: 0.86 },
  { x: 74, y: 60, swayDelay: 1.7, scale: 0.86 },
];

const INITIAL_WISHES: WishEntry[] = [
  {
    id: "w-1",
    nickname: "다정한 청룡 355",
    title: "가족 건강",
    content: "올 한 해 부모님과 우리 가족 모두 아프지 않고 웃는 날만 가득하게 해주세요.",
    prizeId: "wallet_30k",
    cheers: 128,
    slotIndex: 1,
    createdAt: "방금 전",
  },
  {
    id: "w-2",
    nickname: "빛나는 백호 108",
    title: "재물 대박",
    content: "새로 준비하는 사업 계약이 순조롭게 성사되어 넉넉한 한 해가 되길 바랍니다.",
    prizeId: "dosa_talisman",
    cheers: 94,
    slotIndex: 2,
    createdAt: "3분 전",
  },
  {
    id: "w-3",
    nickname: "차분한 현무 77",
    title: "합격 기원",
    content: "오래 준비해 온 자격증 시험에서 실력 발휘 제대로 하고 꼭 한 번에 합격하게 해주세요!",
    prizeId: "shop_10k",
    cheers: 162,
    slotIndex: 3,
    createdAt: "8분 전",
  },
  {
    id: "w-4",
    nickname: "따뜻한 주작 412",
    title: "좋은 인연",
    content: "마음이 통하고 서로를 아껴주는 평생의 귀인을 만나 행복한 날을 보내고 싶어요.",
    prizeId: "coffee",
    cheers: 81,
    slotIndex: 4,
    createdAt: "15분 전",
  },
  {
    id: "w-5",
    nickname: "별빛 달토끼",
    title: "만사 형통",
    content: "막혀 있던 일들이 술술 풀리고 좋은 소식만 들려오는 2027년이 되기를 기원합니다.",
    prizeId: "wallet_30k",
    cheers: 113,
    slotIndex: 5,
    createdAt: "24분 전",
  },
  {
    id: "w-6",
    nickname: "고요한 소나무",
    title: "자녀 성장",
    content: "우리 아이가 원하는 목표를 향해 건강하고 자신감 있게 나아가길 응원합니다.",
    prizeId: "dosa_talisman",
    cheers: 147,
    slotIndex: 6,
    createdAt: "31분 전",
  },
  {
    id: "w-7",
    nickname: "행운의 금두꺼비",
    title: "승진 기원",
    content: "그동안 열심히 노력한 결실을 맺어 올해 꼭 원하는 자리로 승진하고 싶습니다.",
    prizeId: "shop_10k",
    cheers: 67,
    slotIndex: 7,
    createdAt: "42분 전",
  },
  {
    id: "w-8",
    nickname: "은하수 산책",
    title: "마음 평안",
    content: "불안한 생각은 모두 내려놓고 매일 밤 편안하게 잠들 수 있는 평온을 주세요.",
    prizeId: "coffee",
    cheers: 89,
    slotIndex: 8,
    createdAt: "1시간 전",
  },
  {
    id: "w-9",
    nickname: "새벽의 여명",
    title: "내집 마련",
    content: "우리 가족이 오래도록 행복하게 살 아늑한 보금자리를 꼭 마련하게 해주세요.",
    prizeId: "wallet_30k",
    cheers: 105,
    slotIndex: 9,
    createdAt: "1시간 전",
  },
  {
    id: "w-10",
    nickname: "포근한 보름달",
    title: "귀인 상봉",
    content: "힘들 때 손 내밀어 줄 좋은 동료와 든든한 조력자를 만나게 해주세요.",
    prizeId: "dosa_talisman",
    cheers: 74,
    slotIndex: 12,
    createdAt: "2시간 전",
  },
  {
    id: "w-11",
    nickname: "청아한 바람",
    title: "소원 성취",
    content: "마음속 깊이 품은 작은 꿈이 올해 꼭 현실이 되어 반짝이길 기도합니다.",
    prizeId: "shop_10k",
    cheers: 58,
    slotIndex: 13,
    createdAt: "2시간 전",
  },
  {
    id: "w-12",
    nickname: "단정한 금잉어",
    title: "행복 가득",
    content: "소소한 일상 속에서 매일 감사할 일이 하나씩 찾아오는 복된 날이 이어지길!",
    prizeId: "coffee",
    cheers: 91,
    slotIndex: 14,
    createdAt: "3시간 전",
  },
  {
    id: "w-13",
    nickname: "솔향기 99",
    title: "건강 장수",
    content: "할머니, 할아버지 오래오래 건강하시고 다음 명절에도 다 같이 웃으며 만나요.",
    prizeId: "wallet_30k",
    cheers: 136,
    slotIndex: 15,
    createdAt: "3시간 전",
  },
];

const QUICK_TITLES = ["가족 건강", "재물 대박", "시험 합격", "만사 형통", "좋은 인연", "마음 평안"];

const RANDOM_NICK_PREFIX = ["다정한", "빛나는", "포근한", "청아한", "행운의", "고요한", "따뜻한"];
const RANDOM_NICK_ANIMAL = ["청룡", "백호", "달토끼", "금두꺼비", "소나무", "별빛", "금잉어"];

function makeRandomNickname() {
  const a = RANDOM_NICK_PREFIX[Math.floor(Math.random() * RANDOM_NICK_PREFIX.length)];
  const b = RANDOM_NICK_ANIMAL[Math.floor(Math.random() * RANDOM_NICK_ANIMAL.length)];
  const n = Math.floor(10 + Math.random() * 890);
  return `${a} ${b} ${n}`;
}

function getPrize(id: string): Prize {
  return PRIZES.find((p) => p.id === id) || PRIZES[0];
}

// 부드러운 전통 풍경(Chime) 소리 생성기 (외부 오디오 파일 없이 Web Audio API로 동작)
function useSoftChime() {
  const [soundOn, setSoundOn] = useState(true);
  const ctxRef = useRef<AudioContext | null>(null);

  const play = useCallback(
    (kind: "cheer" | "hang" | "reward" = "cheer") => {
      if (!soundOn || typeof window === "undefined") return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!ctxRef.current) ctxRef.current = new AudioCtx();
        const ctx = ctxRef.current;
        if (ctx.state === "suspended") void ctx.resume();

        const now = ctx.currentTime;
        const notes =
          kind === "reward"
            ? [523.25, 659.25, 783.99, 1046.5]
            : kind === "hang"
              ? [587.33, 880, 1174.66]
              : [783.99, 1046.5];

        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + idx * 0.085);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
          gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.085 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.72);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.085);
          osc.stop(now + idx * 0.085 + 0.75);
        });
      } catch {
        // 자동재생 차단 시 조용히 무시
      }
    },
    [soundOn],
  );

  return { soundOn, toggleSound: () => setSoundOn((v) => !v), play };
}

type BurstParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
};

export default function MoonlitWishBoxPage() {
  const [tickets, setTickets] = useState(1);
  const [cheerCount, setCheerCount] = useState(7); // 3번만 응원해도 소원권 지급 바로 체험 가능
  const [totalCommunityCheers, setTotalCommunityCheers] = useState(12450);
  const [wishes, setWishes] = useState<WishEntry[]>(INITIAL_WISHES);
  const [hydrated, setHydrated] = useState(false);

  // 인터랙션 & 모달 상태
  const [selectedWishId, setSelectedWishId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [prizesOpen, setPrizesOpen] = useState(false);
  const [cardCollapsed, setCardCollapsed] = useState(false);

  // 소원 작성 폼 상태
  const [draftPrizeId, setDraftPrizeId] = useState<string>(PRIZES[0].id);
  const [draftTitle, setDraftTitle] = useState("가족 건강");
  const [draftContent, setDraftContent] = useState("");
  const [draftNickname, setDraftNickname] = useState("");

  // 상단 실시간 알림 & 축하 토스트
  const [liveTickerIndex, setLiveTickerIndex] = useState(0);
  const [customTicker, setCustomTicker] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");

  // 2.5D 줌 & 패닝 & 패럴랙스 상태
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [treeImgIndex, setTreeImgIndex] = useState(0);
  const treeImgError = treeImgIndex >= TREE_IMAGE_CANDIDATES.length;

  const stageRef = useRef<HTMLDivElement>(null);
  const treePlaneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const burstsRef = useRef<BurstParticle[]>([]);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragOriginRef = useRef({ x: 0, y: 0, panX: 0, panY: 0, moved: false });
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  const parallaxRef = useRef(parallax);

  const chime = useSoftChime();

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  useEffect(() => {
    panRef.current = pan;
  }, [pan]);
  useEffect(() => {
    parallaxRef.current = parallax;
  }, [parallax]);

  // localStorage 복원
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredState>;
        if (typeof parsed.tickets === "number") setTickets(parsed.tickets);
        if (typeof parsed.cheerCount === "number") setCheerCount(parsed.cheerCount);
        if (typeof parsed.totalCommunityCheers === "number") {
          setTotalCommunityCheers(parsed.totalCommunityCheers);
        }
        if (Array.isArray(parsed.wishes) && parsed.wishes.length > 0) {
          setWishes(parsed.wishes);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  // localStorage 저장
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: StoredState = { tickets, cheerCount, totalCommunityCheers, wishes };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [tickets, cheerCount, totalCommunityCheers, wishes, hydrated]);

  // 실시간 소원 알림 순환
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCustomTicker(null);
      setLiveTickerIndex((prev) => (prev + 1) % Math.max(1, wishes.length));
    }, 4800);
    return () => window.clearInterval(timer);
  }, [wishes.length]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout((window as unknown as { __wishToastTimer?: number }).__wishToastTimer);
    (window as unknown as { __wishToastTimer?: number }).__wishToastTimer = window.setTimeout(
      () => setToastMsg(""),
      3200,
    );
  }, []);

  const clampPan = useCallback((nx: number, ny: number, targetZoom: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const maxX = Math.max(40, (rect.width * (targetZoom - 1)) / 2 + 45);
    const maxY = Math.max(40, (rect.height * (targetZoom - 1)) / 2 + 45);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  }, []);

  const applyZoom = useCallback(
    (nextZoom: number) => {
      const clamped = Math.max(1, Math.min(2.4, Number(nextZoom.toFixed(2))));
      setZoom(clamped);
      setPan((prev) => (clamped === 1 ? { x: 0, y: 0 } : clampPan(prev.x, prev.y, clamped)));
    },
    [clampPan],
  );

  const resetCamera = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // 특정 소원패 위치로 부드럽게 카메라 줌인
  const focusOnSlot = useCallback(
    (slotIndex: number, targetZoom = 1.55) => {
      const slot = BRANCH_SLOTS[slotIndex % BRANCH_SLOTS.length];
      const plane = treePlaneRef.current?.getBoundingClientRect();
      const stage = stageRef.current?.getBoundingClientRect();
      if (!slot || !plane || !stage) {
        applyZoom(targetZoom);
        return;
      }
      // 현재 transform 전의 중심 대비 오프셋 계산
      const baseW = plane.width / zoomRef.current;
      const baseH = plane.height / zoomRef.current;
      const offsetX = ((50 - slot.x) / 100) * baseW * targetZoom;
      const offsetY = ((46 - slot.y) / 100) * baseH * targetZoom;
      setZoom(targetZoom);
      setPan(clampPan(offsetX, offsetY, targetZoom));
    },
    [applyZoom, clampPan],
  );

  // 특정 화면 좌표(또는 중앙)에 황금 별빛 스파클 폭발 생성
  const spawnStarBurst = useCallback((clientX?: number, clientY?: number, count = 34) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = clientX !== undefined ? clientX - rect.left : rect.width * 0.5;
    const cy = clientY !== undefined ? clientY - rect.top : rect.height * 0.45;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 1.6 + Math.random() * 4.4;
      burstsRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        life: 0,
        maxLife: 34 + Math.random() * 26,
        size: 2.2 + Math.random() * 4.2,
        hue: 38 + Math.random() * 18,
      });
    }
  }, []);

  // ===== 2.5D 반짝이는 별빛 궤도 + 풍등 + 반딧불 + 눈송이 캔버스 애니메이션 =====
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = stage.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);

    // 1) 배경 반짝이 별 (원거리 레이어)
    const stars = Array.from({ length: 68 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.55,
      r: 0.7 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      speed: 0.015 + Math.random() * 0.025,
    }));

    // 2) 느티나무 주위를 감싸 흐르는 나선형 별빛 스트림 (산타 대체 메인 연출!)
    const orbitStars = Array.from({ length: 92 }, (_, idx) => ({
      ribbon: idx % 2, // 0: 상단 수관 궤도, 1: 하단 가지 궤도
      t: (idx / 92) * Math.PI * 2,
      speed: (idx % 2 === 0 ? 0.0085 : -0.0068) * (0.85 + Math.random() * 0.35),
      size: 1.4 + Math.random() * 3.1,
      wobble: (Math.random() - 0.5) * 26,
      twinkle: Math.random() * Math.PI * 2,
      isCross: idx % 5 === 0,
    }));

    // 3) 하늘로 천천히 떠오르는 전통 풍등
    const lanterns = Array.from({ length: 9 }, (_, idx) => ({
      x: 0.08 + ((idx * 0.11 + Math.random() * 0.06) % 0.84),
      y: 0.05 + Math.random() * 0.52,
      speedY: 0.00022 + Math.random() * 0.00025,
      swayPhase: Math.random() * Math.PI * 2,
      scale: 0.65 + Math.random() * 0.55,
    }));

    // 4) 겨울 눈송이 + 금빛 반딧불
    const snow = Array.from({ length: 58 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.9 + Math.random() * 2.1,
      vy: 0.00045 + Math.random() * 0.00075,
      vx: (Math.random() - 0.5) * 0.00035,
      alpha: 0.25 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
    }));

    const drawFourPointStar = (x: number, y: number, radius: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = `rgba(255, 245, 205, ${alpha})`;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const r = i % 2 === 0 ? radius * 2.4 : radius * 0.45;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    let tick = 0;
    const render = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      const px = parallaxRef.current.x;
      const py = parallaxRef.current.y;
      const curZoom = zoomRef.current;
      const curPan = panRef.current;

      // 나무 중심 기준 좌표 (줌·패닝 연동)
      const treeW = Math.min(width, height * 0.58) * curZoom;
      const treeH = height * curZoom;
      const centerX = width * 0.5 + curPan.x + px * 16;
      const centerY = height * 0.45 + curPan.y + py * 10;

      // 1) 배경 반짝이 별
      for (const s of stars) {
        s.phase += s.speed;
        const alpha = 0.28 + 0.65 * (0.5 + 0.5 * Math.sin(s.phase));
        const sx = s.x * width + px * 6;
        const sy = s.y * height + py * 4;
        ctx.fillStyle = `rgba(255, 246, 214, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2) 전통 풍등 (부드러운 광채 + 따뜻한 주황 등불)
      for (const l of lanterns) {
        l.y -= l.speedY;
        l.swayPhase += 0.012;
        if (l.y < -0.08) {
          l.y = 0.68;
          l.x = 0.08 + Math.random() * 0.84;
        }
        const lx = l.x * width + Math.sin(l.swayPhase) * 14 + px * 12;
        const ly = l.y * height + py * 8;
        const lw = 14 * l.scale;
        const lh = 19 * l.scale;

        const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, lw * 2.5);
        glow.addColorStop(0, "rgba(255, 206, 112, 0.55)");
        glow.addColorStop(0.5, "rgba(255, 162, 64, 0.16)");
        glow.addColorStop(1, "rgba(255, 162, 64, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, lw * 2.5, 0, Math.PI * 2);
        ctx.fill();

        const bodyGrad = ctx.createLinearGradient(lx, ly - lh / 2, lx, ly + lh / 2);
        bodyGrad.addColorStop(0, "rgba(255, 180, 82, 0.88)");
        bodyGrad.addColorStop(0.65, "rgba(255, 224, 146, 0.95)");
        bodyGrad.addColorStop(1, "rgba(255, 247, 214, 0.98)");
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(lx - lw / 2, ly - lh / 2, lw, lh, [lw * 0.35, lw * 0.35, lw * 0.2, lw * 0.2]);
        ctx.fill();
      }

      // 3) 나선형 반짝이는 별빛 스트림 (느티나무 수관과 가지를 우아하게 감싸 도는 메인 빛줄기)
      ctx.save();
      for (let r = 0; r < 2; r += 1) {
        const rx = treeW * (r === 0 ? 0.5 : 0.44);
        const ry = treeH * (r === 0 ? 0.11 : 0.09);
        const baseY = centerY + treeH * (r === 0 ? -0.05 : 0.07);
        const tilt = r === 0 ? -0.14 : 0.11;

        ctx.beginPath();
        for (let step = 0; step <= 64; step += 1) {
          const ang = (step / 64) * Math.PI * 2 + tick * (r === 0 ? 0.004 : -0.003);
          const ox = Math.cos(ang) * rx;
          const oy = Math.sin(ang) * ry + ox * tilt;
          const x = centerX + ox;
          const y = baseY + oy;
          if (step === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          r === 0 ? "rgba(255, 226, 148, 0.16)" : "rgba(255, 215, 128, 0.13)";
        ctx.lineWidth = 2.2 * curZoom;
        ctx.stroke();
      }
      ctx.restore();

      for (const p of orbitStars) {
        p.t += p.speed;
        p.twinkle += 0.075;
        const rx = treeW * (p.ribbon === 0 ? 0.5 : 0.44);
        const ry = treeH * (p.ribbon === 0 ? 0.11 : 0.09);
        const baseY = centerY + treeH * (p.ribbon === 0 ? -0.05 : 0.07);
        const tilt = p.ribbon === 0 ? -0.14 : 0.11;

        const ox = Math.cos(p.t) * rx;
        const depth = Math.sin(p.t); // -1(뒤) ~ +1(앞)
        const oy = depth * ry + ox * tilt + Math.sin(p.t * 3 + p.wobble) * 9;
        const sx = centerX + ox;
        const sy = baseY + oy;

        const frontBoost = 0.45 + 0.55 * ((depth + 1) / 2);
        const alpha = frontBoost * (0.45 + 0.55 * Math.abs(Math.sin(p.twinkle)));
        const radius = p.size * (0.7 + 0.55 * ((depth + 1) / 2)) * Math.min(curZoom, 1.5);

        const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 3.8);
        glow.addColorStop(0, `rgba(255, 248, 210, ${alpha})`);
        glow.addColorStop(0.45, `rgba(245, 200, 96, ${alpha * 0.45})`);
        glow.addColorStop(1, "rgba(245, 200, 96, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx, sy, radius * 3.8, 0, Math.PI * 2);
        ctx.fill();

        if (p.isCross && depth > -0.1) {
          drawFourPointStar(sx, sy, radius, alpha);
        }
      }

      // 4) 겨울 눈송이
      for (const f of snow) {
        f.y += f.vy;
        f.phase += 0.02;
        f.x += f.vx + Math.sin(f.phase) * 0.00022;
        if (f.y > 1.03) {
          f.y = -0.03;
          f.x = Math.random();
        }
        if (f.x < 0) f.x = 1;
        if (f.x > 1) f.x = 0;

        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x * width + px * 22, f.y * height + py * 14, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5) 응원/소원 등록 황금 별빛 폭발 파티클
      const nextBursts: BurstParticle[] = [];
      for (const b of burstsRef.current) {
        b.life += 1;
        if (b.life >= b.maxLife) continue;
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.96;
        b.vy = b.vy * 0.96 + 0.035;
        const alpha = 1 - b.life / b.maxLife;
        const glow = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.size * 3);
        glow.addColorStop(0, `hsla(${b.hue}, 100%, 88%, ${alpha})`);
        glow.addColorStop(0.5, `hsla(${b.hue}, 95%, 64%, ${alpha * 0.55})`);
        glow.addColorStop(1, `hsla(${b.hue}, 95%, 60%, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * 3, 0, Math.PI * 2);
        ctx.fill();
        drawFourPointStar(b.x, b.y, b.size * 0.75, alpha);
        nextBursts.push(b);
      }
      burstsRef.current = nextBursts;

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // ===== 드래그 패닝 · 핀치 줌 · 휠 줌 · 패럴랙스 이벤트 =====
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a, input, textarea, [data-ui-control='true']")) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist: Math.max(10, dist), zoom: zoomRef.current };
      setIsDragging(false);
      return;
    }

    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: panRef.current.x,
      panY: panRef.current.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect && e.pointerType === "mouse") {
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      setParallax({ x: -nx, y: -ny });
    }

    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const scaleFactor = dist / pinchStartRef.current.dist;
      applyZoom(pinchStartRef.current.zoom * scaleFactor);
      return;
    }

    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    if (Math.hypot(dx, dy) > 4) dragOriginRef.current.moved = true;
    const nextPan = clampPan(
      dragOriginRef.current.panX + dx,
      dragOriginRef.current.panY + dy,
      zoomRef.current,
    );
    setPan(nextPan);
  };

  const handlePointerUpOrCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    if (pointersRef.current.size === 0) {
      setIsDragging(false);
      window.setTimeout(() => {
        dragOriginRef.current.moved = false;
      }, 0);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-modal='true']")) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.16 : -0.16;
    applyZoom(zoomRef.current + delta);
  };

  // ===== 소원 응원하기 (10회마다 소원권 +1장 자동 지급!) =====
  const selectedWish = useMemo(
    () => wishes.find((w) => w.id === selectedWishId) || null,
    [wishes, selectedWishId],
  );

  const myWish = useMemo(() => wishes.find((w) => w.isMine) || null, [wishes]);

  const handleCheer = (wish: WishEntry, clientX?: number, clientY?: number) => {
    if (wish.cheeredByMe) {
      showToast("이미 따뜻한 응원을 보낸 소원이에요. 다른 소원도 응원해 보세요!");
      return;
    }

    setWishes((prev) =>
      prev.map((w) =>
        w.id === wish.id ? { ...w, cheers: w.cheers + 1, cheeredByMe: true } : w,
      ),
    );
    setTotalCommunityCheers((prev) => prev + 1);

    const nextCheer = cheerCount + 1;
    if (nextCheer >= 10) {
      setCheerCount(0);
      setTickets((prev) => prev + 1);
      chime.play("reward");
      spawnStarBurst(clientX, clientY, 54);
      showToast("🎉 응원 10회 달성! 소원권 1장이 지급되었습니다!");
    } else {
      setCheerCount(nextCheer);
      chime.play("cheer");
      spawnStarBurst(clientX, clientY, 28);
      showToast(`💛 ${wish.nickname}님의 소원을 응원했어요! (${nextCheer}/10회)`);
    }
  };

  // 다른 사람 소원 랜덤 바로 보기
  const handleRandomCheerOpen = () => {
    const candidates = wishes.filter((w) => !w.cheeredByMe && !w.isMine);
    const pool = candidates.length > 0 ? candidates : wishes;
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setSelectedWishId(picked.id);
    focusOnSlot(picked.slotIndex, 1.5);
  };

  // 내 소원 찾아 줌인
  const handleFindMyWish = () => {
    if (!myWish) {
      showToast("아직 매단 내 소원이 없어요. 아래 버튼으로 첫 소원을 걸어보세요!");
      setComposerOpen(true);
      return;
    }
    focusOnSlot(myWish.slotIndex, 1.65);
    setSelectedWishId(myWish.id);
  };

  // 새 소원 매달기
  const handleHangWish = (e: ReactFormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (tickets <= 0) {
      showToast("보유한 소원권이 없어요. 다른 소원을 응원해 소원권을 모아보세요!");
      return;
    }
    const cleanContent = draftContent.trim();
    if (!cleanContent) {
      showToast("나무에 걸 소원 내용을 적어주세요.");
      return;
    }

    const usedSlots = new Set(wishes.map((w) => w.slotIndex));
    let targetSlot = 0; // 정면 중앙 명당 0번 최우선
    if (usedSlots.has(0)) {
      const empty = BRANCH_SLOTS.findIndex((_, idx) => !usedSlots.has(idx));
      targetSlot = empty >= 0 ? empty : wishes.length % BRANCH_SLOTS.length;
    }

    const nick = draftNickname.trim() || makeRandomNickname();
    const title = draftTitle.trim() || cleanContent.slice(0, 6);

    const newWish: WishEntry = {
      id: `my-${Date.now()}`,
      nickname: nick,
      title: title.slice(0, 8),
      content: cleanContent.slice(0, 90),
      prizeId: draftPrizeId,
      cheers: 1,
      isMine: true,
      slotIndex: targetSlot,
      createdAt: "방금 전",
    };

    setWishes((prev) => [newWish, ...prev.slice(0, BRANCH_SLOTS.length - 1)]);
    setTickets((prev) => Math.max(0, prev - 1));
    setComposerOpen(false);
    setDraftContent("");
    setCustomTicker(`✦ ${nick}님이 방금 소원을 매달았어요`);
    chime.play("hang");
    spawnStarBurst(undefined, undefined, 60);
    focusOnSlot(targetSlot, 1.6);
    showToast("✨ 소원패가 달빛 느티나무에 걸렸어요! 꼭 이루어지길 응원합니다.");
  };

  const activeTickerText =
    customTicker ||
    (wishes[liveTickerIndex]
      ? `✦ ${wishes[liveTickerIndex].nickname}님이 소원을 매달았어요`
      : "✦ 달빛 아래 당신의 소원을 매달아 보세요");

  const progressPercent = Math.min(100, (cheerCount / 10) * 100);

  return (
    <div className={styles.pageWrap}>
      <section
        ref={stageRef}
        className={`${styles.stage} ${isDragging ? styles.stageDragging : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onWheel={handleWheel}
        aria-label="달빛 소원나무 인터랙티브 무대"
      >
        {/* 1. 2.5D 배경 밤하늘 오로라 그라데이션 */}
        <div
          className={styles.skyBackdrop}
          style={{
            transform: `translate3d(${parallax.x * 8}px, ${parallax.y * 5}px, 0) scale(1.04)`,
          }}
          aria-hidden="true"
        />

        {/* 2. 2.5D 줌·드래그 대상: 원본 달빛 느티나무 + 가지 위 소원패 레이어 */}
        <div
          className={styles.cameraLayer}
          style={{
            transform: `translate3d(${pan.x + parallax.x * 14}px, ${pan.y + parallax.y * 9}px, 0) scale(${zoom})`,
          }}
        >
          <div ref={treePlaneRef} className={styles.treePlane}>
            {!treeImgError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={TREE_IMAGE_CANDIDATES[treeImgIndex]}
                alt="달빛 아래 빛나는 느티나무 소원나무"
                className={styles.treeImage}
                draggable={false}
                onError={() => setTreeImgIndex((idx) => idx + 1)}
              />
            ) : (
              <div className={styles.missingImgGuide}>
                <strong>느티나무 이미지 파일이 아직 연결되지 않았어요</strong>
                <p>
                  느티나무 이미지를 <code>public\wish\moonlit-tree.png</code>
                  <br />
                  (또는 <code>moonlit-tree.jpg</code>) 경로에 넣어주세요.
                </p>
              </div>
            )}

            {/* 가지 좌표에 핀 고정된 나무 소원패들 (줌·이동 시 나무와 한 몸처럼 움직임) */}
            <div className={styles.plaquesLayer}>
              {wishes.slice(0, BRANCH_SLOTS.length).map((wish) => {
                const slot = BRANCH_SLOTS[wish.slotIndex % BRANCH_SLOTS.length];
                const isSelected = selectedWishId === wish.id;
                return (
                  <button
                    key={wish.id}
                    type="button"
                    data-ui-control="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedWishId(wish.id);
                      focusOnSlot(wish.slotIndex, Math.max(zoomRef.current, 1.45));
                    }}
                    className={[
                      styles.plaqueBtn,
                      wish.isMine ? styles.plaqueMine : "",
                      isSelected ? styles.plaqueSelected : "",
                    ].join(" ")}
                    style={{
                      left: `${slot.x}%`,
                      top: `${slot.y}%`,
                      animationDelay: `${slot.swayDelay}s`,
                      ["--plaque-scale" as string]: String(slot.scale),
                    }}
                    aria-label={`${wish.nickname}님의 소원: ${wish.title}`}
                  >
                    <span className={styles.plaqueCord} aria-hidden="true" />
                    <span className={styles.plaqueKnot} aria-hidden="true" />
                    <span className={styles.plaqueBody}>
                      {wish.isMine && <span className={styles.mineBadge}>내 소원</span>}
                      <span className={styles.plaqueTitle}>{wish.title}</span>
                      <span className={styles.plaqueSeal} aria-hidden="true">
                        福
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. 반짝이는 별빛 궤도 · 풍등 · 눈송이 · 스파클 캔버스 레이어 */}
        <canvas ref={canvasRef} className={styles.effectsCanvas} aria-hidden="true" />

        {/* 4. 상단 타이틀 & 실시간 소원 알림 오버레이 */}
        <header className={styles.topOverlay}>
          <div className={styles.titleBlock}>
            <div className={styles.brandChip}>
              <span className={styles.moonDot} aria-hidden="true">
                🌙
              </span>
              <span>운세인사이트 · 소원함</span>
            </div>
            <h1 className={styles.headline}>달빛 소원나무</h1>
            <p className={styles.subline}>
              이루고 싶은 소원을 빌고 느티나무에 매달면 추첨을 통해 고른 선물을 보내 드려요
            </p>
            <div className={styles.liveTicker} role="status" aria-live="polite">
              {activeTickerText}
            </div>
          </div>

          {/* 우측 상단 컨트롤 버튼 (소리 · 내 소원 · 줌 +/- · 전체 보기) */}
          <div className={styles.toolControls} data-ui-control="true">
            <button
              type="button"
              className={styles.iconBtn}
              onClick={chime.toggleSound}
              title={chime.soundOn ? "풍경 소리 끄기" : "풍경 소리 켜기"}
              aria-pressed={chime.soundOn}
            >
              {chime.soundOn ? "♪" : "🔇"}
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={handleFindMyWish}
              title="내 소원패 바로 보기"
            >
              ★
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => applyZoom(zoom + 0.3)}
              title="나무 확대하기"
              aria-label="확대"
            >
              ＋
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => applyZoom(zoom - 0.3)}
              title="나무 축소하기"
              aria-label="축소"
            >
              －
            </button>
            {zoom > 1.02 && (
              <button
                type="button"
                className={styles.resetBtn}
                onClick={resetCamera}
                title="원래 크기로 보기"
              >
                전체 보기
              </button>
            )}
          </div>
        </header>

        {/* 5. 인터랙션 힌트 배지 */}
        {!cardCollapsed && (
          <div className={styles.hintPill} aria-hidden="true">
            ✋ 드래그해서 이동 · 휠/두 손가락 확대 · 소원패를 눌러 응원하세요
          </div>
        )}

        {/* 6. 하단 컨트롤 카드 (칩스 스타일 + 접기/펼치기 지원) */}
        <div
          className={`${styles.bottomDock} ${cardCollapsed ? styles.bottomDockCollapsed : ""}`}
          data-ui-control="true"
        >
          <button
            type="button"
            className={styles.collapseToggle}
            onClick={() => setCardCollapsed((v) => !v)}
            aria-expanded={!cardCollapsed}
          >
            {cardCollapsed ? "▲ 소원함 메뉴 열기" : "▼ 나무 크게 보기"}
          </button>

          {!cardCollapsed && (
            <div className={styles.controlCard}>
              <div className={styles.ticketRow}>
                <div className={styles.ticketLeft}>
                  <div className={styles.giftBox} aria-hidden="true">
                    🎁
                  </div>
                  <div>
                    <div className={styles.ticketTitle}>내 보유 소원권</div>
                    <div className={styles.ticketDesc}>응원 10회마다 소원권을 1장 받아요</div>
                  </div>
                </div>
                <div className={styles.ticketCount}>
                  <strong>{tickets}</strong>장
                </div>
              </div>

              {/* 응원 게이지 바 */}
              <div className={styles.progressWrap}>
                <div className={styles.progressHeader}>
                  <span>오늘의 응원 진행도</span>
                  <strong>{cheerCount} / 10회 완료</strong>
                </div>
                <div className={styles.progressTrack} role="progressbar" aria-valuenow={cheerCount} aria-valuemin={0} aria-valuemax={10}>
                  <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
                </div>
              </div>

              {/* 메인 CTA */}
              <button
                type="button"
                className={styles.primaryCta}
                onClick={() => {
                  if (tickets > 0) {
                    setComposerOpen(true);
                  } else {
                    handleRandomCheerOpen();
                    showToast("소원권이 필요해요! 다른 소원을 응원하면 소원권을 받을 수 있어요.");
                  }
                }}
              >
                {tickets > 0 ? "소원 빌고 소원패 매달기 →" : "소원 응원하고 소원권 받기 →"}
              </button>

              {/* 보조 버튼 2종 */}
              <div className={styles.secondaryRow}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setPrizesOpen(true)}
                >
                  <span>선물 목록 🎁</span>
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleRandomCheerOpen}
                >
                  <span>다른 소원 응원 ♥ {totalCommunityCheers.toLocaleString("ko-KR")}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 7. 소원 상세 & 응원하기 모달 */}
        {selectedWish && (
          <div
            className={styles.modalBackdrop}
            data-modal="true"
            data-ui-control="true"
            onClick={() => setSelectedWishId(null)}
          >
            <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalHeader}>
                <div className={styles.modalBadgeRow}>
                  <span className={styles.modalTag}>
                    {selectedWish.isMine ? "✨ 내가 매단 소원" : "🌙 이웃의 소원패"}
                  </span>
                  <span className={styles.modalTime}>{selectedWish.createdAt}</span>
                </div>
                <button
                  type="button"
                  className={styles.modalClose}
                  onClick={() => setSelectedWishId(null)}
                  aria-label="닫기"
                >
                  ✕
                </button>
              </div>

              <div className={styles.wishShowcase}>
                <div className={styles.wishShowcaseTitle}>{selectedWish.title}</div>
                <p className={styles.wishShowcaseContent}>“{selectedWish.content}”</p>
                <div className={styles.wishAuthor}>— {selectedWish.nickname}</div>
              </div>

              <div className={styles.wishPrizeLine}>
                <span>선택한 추첨 선물</span>
                <strong>
                  {getPrize(selectedWish.prizeId).icon} {getPrize(selectedWish.prizeId).name}
                </strong>
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={`${styles.cheerBtn} ${selectedWish.cheeredByMe ? styles.cheerBtnDone : ""}`}
                  onClick={(e) => handleCheer(selectedWish, e.clientX, e.clientY)}
                >
                  {selectedWish.cheeredByMe
                    ? `♥ 응원 완료 (${selectedWish.cheers})`
                    : `♥ 이 소원 응원하기 (${selectedWish.cheers})`}
                </button>
                <button
                  type="button"
                  className={styles.nextWishBtn}
                  onClick={handleRandomCheerOpen}
                >
                  다른 소원 보기
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 8. 소원 작성 & 선물 선택 모달 */}
        {composerOpen && (
          <div
            className={styles.modalBackdrop}
            data-modal="true"
            data-ui-control="true"
            onClick={() => setComposerOpen(false)}
          >
            <div className={styles.modalCardWide} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalHeader}>
                <div>
                  <h2 className={styles.modalTitle}>달빛 느티나무에 소원 매달기</h2>
                  <p className={styles.modalSub}>
                    보유 소원권 <strong>{tickets}장</strong> · 매달기 시 1장이 사용됩니다
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.modalClose}
                  onClick={() => setComposerOpen(false)}
                  aria-label="닫기"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleHangWish} className={styles.formStack}>
                <div className={styles.fieldBlock}>
                  <label className={styles.fieldLabel}>1. 추첨으로 받고 싶은 선물 고르기</label>
                  <div className={styles.prizeGrid}>
                    {PRIZES.map((prize) => {
                      const active = draftPrizeId === prize.id;
                      return (
                        <button
                          key={prize.id}
                          type="button"
                          onClick={() => setDraftPrizeId(prize.id)}
                          className={`${styles.prizeOption} ${active ? styles.prizeOptionActive : ""}`}
                        >
                          <span className={styles.prizeIcon}>{prize.icon}</span>
                          <span className={styles.prizeText}>
                            <strong>{prize.shortName}</strong>
                            <small>{prize.winners}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={styles.fieldBlock}>
                  <label className={styles.fieldLabel} htmlFor="wish-title-input">
                    2. 소원패 제목 (최대 6글자)
                  </label>
                  <div className={styles.quickChips}>
                    {QUICK_TITLES.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setDraftTitle(chip)}
                        className={`${styles.quickChip} ${draftTitle === chip ? styles.quickChipActive : ""}`}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                  <input
                    id="wish-title-input"
                    type="text"
                    maxLength={8}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="예: 가족 건강"
                    className={styles.textInput}
                  />
                </div>

                <div className={styles.fieldBlock}>
                  <label className={styles.fieldLabel} htmlFor="wish-content-input">
                    3. 이루고 싶은 소원 적기
                  </label>
                  <textarea
                    id="wish-content-input"
                    rows={3}
                    maxLength={90}
                    required
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    placeholder="예: 우리 가족 모두 건강하고 올해 준비하는 일이 순조롭게 풀리길 바랍니다."
                    className={styles.textArea}
                  />
                  <div className={styles.charCount}>{draftContent.length} / 90자</div>
                </div>

                <div className={styles.fieldBlock}>
                  <label className={styles.fieldLabel} htmlFor="wish-nick-input">
                    닉네임 (선택 · 비우면 길운 닉네임 자동 생성)
                  </label>
                  <input
                    id="wish-nick-input"
                    type="text"
                    maxLength={16}
                    value={draftNickname}
                    onChange={(e) => setDraftNickname(e.target.value)}
                    placeholder="예: 따뜻한 청룡"
                    className={styles.textInput}
                  />
                </div>

                <button type="submit" className={styles.primaryCta}>
                  소원권 1장 쓰고 나무에 매달기 ✨
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 9. 선물 목록 안내 모달 */}
        {prizesOpen && (
          <div
            className={styles.modalBackdrop}
            data-modal="true"
            data-ui-control="true"
            onClick={() => setPrizesOpen(false)}
          >
            <div className={styles.modalCardWide} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalHeader}>
                <div>
                  <h2 className={styles.modalTitle}>달빛 소원나무 추첨 선물</h2>
                  <p className={styles.modalSub}>매달 말일 추첨을 통해 마이페이지·알림으로 안내해 드립니다</p>
                </div>
                <button
                  type="button"
                  className={styles.modalClose}
                  onClick={() => setPrizesOpen(false)}
                  aria-label="닫기"
                >
                  ✕
                </button>
              </div>

              <div className={styles.prizeList}>
                {PRIZES.map((prize) => (
                  <div key={prize.id} className={styles.prizeListItem}>
                    <div className={styles.prizeListIcon}>{prize.icon}</div>
                    <div className={styles.prizeListBody}>
                      <div className={styles.prizeListTop}>
                        <strong>{prize.name}</strong>
                        <span className={styles.prizeListTag}>{prize.winners}</span>
                      </div>
                      <p>{prize.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 10. 알림 토스트 */}
        {toastMsg && (
          <div className={styles.toast} role="status" aria-live="polite">
            {toastMsg}
          </div>
        )}
      </section>
    </div>
  );
}
