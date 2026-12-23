"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/app/components/layout/site-header";
import FortuneSidebar from "@/app/components/fortune/FortuneSidebar";
import { createClient } from "@/app/lib/supabase/client";
import { LoginModal } from "@/app/components/layout/login-modal";
import { loadActiveSajuChart } from "@/app/lib/saju/chart-storage";
import Consult from "../Consult";
import CustomerConsultWorkspace from "../CustomerConsultWorkspace";

// 부적쇼핑몰(/store) 및 공식 상단 헤더와 100% 동일한 와이드 기준선
const WIDE_CONTAINER_STYLE = {
  width: "100%",
  maxWidth: "1840px",
  marginLeft: "auto",
  marginRight: "auto",
  paddingLeft: "clamp(20px, 3vw, 56px)",
  paddingRight: "clamp(20px, 3vw, 56px)",
};

const FAVORITES_STORAGE_KEY = "unseinsight:consult-favorites:v1";

const CATEGORIES = [
  "전체",
  "사주·명리",
  "재물·사업운",
  "직업·이직",
  "연애·궁합",
  "2027 토정·신년",
  "자녀·학업운",
];

const METHODS = [
  { key: "all", label: "전체" },
  { key: "chat", label: "💬 채팅 상담" },
  { key: "phone", label: "📞 전화 상담" },
  { key: "letter", label: "✉️ 1:1 질문 답변" },
];

const PRESET_COUNSELORS = [
  {
    id: "sample-cheongun",
    name: "청운 도사",
    hanja: "靑雲",
    title: "정통 자평명리 · 재물·사업 타이밍",
    status: "available",
    statusLabel: "지금 상담 가능",
    isVip: true,
    categories: ["재물·사업운", "사주·명리", "2027 토정·신년"],
    tags: ["재물·사업운", "2027 토정·신년", "정통명리"],
    styleLine: "현실적인 재무 타이밍과 사업 전환점을 명쾌하게 짚어드립니다.",
    rating: 4.9,
    totalCount: 2480,
    reviewCount: 842,
    revisitRate: 88,
    methods: ["chat", "phone", "letter"],
    price15: 22000,
    price30: 39000,
    priceLetter: 18000,
    avatarBg1: "#14233E",
    avatarBg2: "#245BC3",
    robeColor: "#1E3A5F",
    accent: "#F6C84C",
    isFemale: false,
    career: "정통 자평명리 연구 22년 · 기업 대표 및 자영업자 경영·재무 타이밍 자문 다수",
    philosophy:
      "사주는 겁을 주는 도구가 아니라, 비가 올 때 우산을 미리 챙기게 해주는 인생의 일기예보입니다. 숫자처럼 명확한 시기와 실행 전략을 드립니다.",
    reviews: [
      {
        author: "김*훈님 (40대)",
        text: "매장 확장 시기를 두고 반년 넘게 고민했는데, 제 만세력 대운 흐름을 보시더니 딱 짚어주셔서 큰 손실을 피했습니다.",
      },
      {
        author: "박*연님 (50대)",
        text: "두루뭉술한 위로가 아니라 언제 조심하고 언제 움직여야 하는지 현실적으로 알려주셔서 매년 찾아뵙습니다.",
      },
    ],
  },
  {
    id: "sample-seolhwa",
    name: "설화 선생",
    hanja: "雪花",
    title: "심리명리 · 연애·궁합·마음 치유",
    status: "available",
    statusLabel: "지금 상담 가능",
    isVip: true,
    categories: ["연애·궁합", "사주·명리", "직업·이직"],
    tags: ["연애·궁합", "인연운", "심리명리"],
    styleLine: "따뜻하지만 정확한 시선으로 인연의 결과 관계의 해답을 풀어드립니다.",
    rating: 4.9,
    totalCount: 1960,
    reviewCount: 715,
    revisitRate: 86,
    methods: ["chat", "phone", "letter"],
    price15: 19000,
    price30: 35000,
    priceLetter: 15000,
    avatarBg1: "#1B2D4F",
    avatarBg2: "#3B5998",
    robeColor: "#E8EFEA",
    accent: "#D9777F",
    isFemale: true,
    career: "명리상담 경력 14년 · 운세인사이트 대표 안내자 · 관계·궁합 심층 풀이 1,900건 이상",
    philosophy:
      "마음이 지쳐 있을 때일수록 다정하면서도 흔들리지 않는 기준이 필요합니다. 상대의 기질과 내 기운이 만나는 지점을 편안하게 설명해 드립니다.",
    reviews: [
      {
        author: "이*진님 (30대)",
        text: "무료 사주에서 설화님 인상이 좋아 신청했는데, 제 성향과 상대방 속마음을 너무 정확히 짚어주셔서 눈물이 났어요.",
      },
      {
        author: "최*영님 (40대)",
        text: "부부 관계로 답답했는데 서로 다른 오행 구조를 알기 쉽게 풀어주셔서 마음이 한결 가벼워졌습니다.",
      },
    ],
  },
  {
    id: "sample-hyeondam",
    name: "현담 명리사",
    hanja: "玄潭",
    title: "커리어·이직·승진 및 대운 분석",
    status: "busy",
    statusLabel: "상담 중 (대기 1명)",
    isVip: false,
    categories: ["직업·이직", "사주·명리", "재물·사업운"],
    tags: ["직업·이직", "승진·적성", "대운분석"],
    styleLine: "지금 자리에서 버틸지 움직일지, 커리어 분기점을 명확히 가려드립니다.",
    rating: 4.8,
    totalCount: 1420,
    reviewCount: 512,
    revisitRate: 84,
    methods: ["chat", "letter"],
    price15: 19000,
    price30: 34000,
    priceLetter: 15000,
    avatarBg1: "#112236",
    avatarBg2: "#1F6E52",
    robeColor: "#234E46",
    accent: "#F6C84C",
    isFemale: false,
    career: "명리·진로 컨설팅 16년 · 직장인 이직·퇴사·창업 타이밍 전문 분석",
    philosophy:
      "같은 능력도 어떤 대운의 무대에 서느냐에 따라 결과가 달라집니다. 원국 속 직업성과 향후 3년 세운을 함께 대조해 드립니다.",
    reviews: [
      {
        author: "정*우님 (30대)",
        text: "이직 제안을 두고 밤잠을 설쳤는데, 올해와 내년 운의 흐름을 비교해 주셔서 자신 있게 결정했습니다.",
      },
      {
        author: "한*미님 (40대)",
        text: "차분하고 논리적인 설명이 정말 좋았습니다. 상담 기록도 깔끔해서 자주 꺼내 봅니다.",
      },
    ],
  },
  {
    id: "sample-songwol",
    name: "송월 도사",
    hanja: "松月",
    title: "2027 토정비결 · 신년운세 · 가족운",
    status: "available",
    statusLabel: "지금 상담 가능",
    isVip: false,
    categories: ["2027 토정·신년", "자녀·학업운", "사주·명리"],
    tags: ["2027 토정·신년", "자녀·학업운", "가택운"],
    styleLine: "다가올 한 해의 월별 길흉과 가족·자녀의 중요한 시기를 꼼꼼히 짚어드립니다.",
    rating: 4.9,
    totalCount: 1680,
    reviewCount: 628,
    revisitRate: 85,
    methods: ["phone", "letter"],
    price15: 18000,
    price30: 32000,
    priceLetter: 14000,
    avatarBg1: "#23192D",
    avatarBg2: "#5B3A63",
    robeColor: "#3E2D4C",
    accent: "#F6DFA2",
    isFemale: true,
    career: "정통 토정비결·명리학 19년 · 자녀 입시·진로 및 가정 대소사 택일 전문",
    philosophy:
      "한 해의 흐름을 미리 알면 불필요한 걱정이 반으로 줄어듭니다. 40~60대 부모님들이 가장 편하게 여쭤보실 수 있도록 쉽게 풀어드립니다.",
    reviews: [
      {
        author: "오*숙님 (50대)",
        text: "아이 수능과 집 이사 시기를 함께 여쭤봤는데, 달별로 조심할 점까지 꼼꼼히 짚어주셔서 든든했습니다.",
      },
      {
        author: "강*철님 (60대)",
        text: "목소리가 차분하시고 설명이 귀에 쏙쏙 들어옵니다. 2027년 준비를 미리 잘 해두겠습니다.",
      },
    ],
  },
  {
    id: "sample-baeksan",
    name: "백산 선생",
    hanja: "白山",
    title: "정통 사주총평 · 부동산·문서운",
    status: "reserve",
    statusLabel: "예약 가능",
    isVip: true,
    categories: ["재물·사업운", "사주·명리", "2027 토정·신년"],
    tags: ["부동산·문서운", "사주총평", "대운풀이"],
    styleLine: "큰 계약과 문서운, 10년 대운의 큰 그림을 묵직하고 깊이 있게 읽어드립니다.",
    rating: 5.0,
    totalCount: 1190,
    reviewCount: 430,
    revisitRate: 91,
    methods: ["phone", "chat"],
    price15: 25000,
    price30: 45000,
    priceLetter: 20000,
    avatarBg1: "#1C2434",
    avatarBg2: "#475569",
    robeColor: "#2B3648",
    accent: "#E2E8F0",
    isFemale: false,
    career: "명리학 연구 25년 · 부동산 매매·계약 타이밍 및 장기 자산 흐름 상담 전문",
    philosophy:
      "큰 결정 앞에서는 작은 유행보다 10년 대운의 뿌리를 먼저 봐야 합니다. 흔들리지 않는 명리학적 근거로 답을 드립니다.",
    reviews: [
      {
        author: "윤*호님 (50대)",
        text: "집 매매 시기를 두고 고민이 많았는데 문서운이 열리는 분기를 정확히 알려주셔서 감사했습니다.",
      },
      {
        author: "서*경님 (40대)",
        text: "예약해서 들은 보람이 있었습니다. 평생 기억에 남을 만큼 깊이 있는 사주총평이었습니다.",
      },
    ],
  },
  {
    id: "sample-haeyeon",
    name: "해연 도사",
    hanja: "海蓮",
    title: "연애·재회·귀인운 · 자녀 적성",
    status: "available",
    statusLabel: "지금 상담 가능",
    isVip: false,
    categories: ["연애·궁합", "자녀·학업운", "직업·이직"],
    tags: ["연애·궁합", "자녀·학업운", "귀인운"],
    styleLine: "막혀 있던 인간관계와 자녀의 숨은 재능을 맑고 명쾌하게 찾아드립니다.",
    rating: 4.8,
    totalCount: 1050,
    reviewCount: 389,
    revisitRate: 82,
    methods: ["chat", "phone", "letter"],
    price15: 17000,
    price30: 30000,
    priceLetter: 13000,
    avatarBg1: "#122E3D",
    avatarBg2: "#2A6B84",
    robeColor: "#1E4A5C",
    accent: "#F6C84C",
    isFemale: true,
    career: "명리상담 11년 · 인간관계·귀인운 및 청소년 진로·적성 상담 전문",
    philosophy:
      "사람과의 인연에도 계절이 있습니다. 억지로 애쓰기보다 내 기운이 자연스럽게 통하는 방향을 찾아드리겠습니다.",
    reviews: [
      {
        author: "임*아님 (30대)",
        text: "채팅 상담이 처음이었는데 답변이 정말 빠르고 핵심만 짚어주셔서 15분이 알찼습니다.",
      },
      {
        author: "조*민님 (40대)",
        text: "중학생 딸 진로 때문에 걱정했는데 아이 사주의 강점을 정확히 알려주셔서 방향이 잡혔어요.",
      },
    ],
  },
  {
    id: "sample-mujin",
    name: "무진 도사",
    hanja: "無盡",
    title: "가택·이사 택일 · 건강·체질 명리",
    status: "available",
    statusLabel: "지금 상담 가능",
    isVip: false,
    categories: ["사주·명리", "2027 토정·신년", "재물·사업운"],
    tags: ["이사·택일", "오행균형", "가정화목"],
    styleLine: "오행의 편중을 바로 읽어 집안의 안녕과 길한 날짜를 정확히 잡아드립니다.",
    rating: 4.9,
    totalCount: 1340,
    reviewCount: 495,
    revisitRate: 87,
    methods: ["chat", "phone", "letter"],
    price15: 20000,
    price30: 36000,
    priceLetter: 16000,
    avatarBg1: "#1D243B",
    avatarBg2: "#4B3B73",
    robeColor: "#2C2B4B",
    accent: "#F6C84C",
    isFemale: false,
    career: "정통 명리·택일 18년 · 이사·개업 길일 선정 및 가족 오행 조화 상담 전문",
    philosophy:
      "작은 시기의 차이가 큰 편안함을 만듭니다. 가족 모두의 사주를 함께 살피며 가장 무리 없는 길일을 권해드립니다.",
    reviews: [
      {
        author: "배*철님 (50대)",
        text: "가게 이전 날짜와 방향을 여쭤봤는데 꼼꼼하게 짚어주셔서 마음 편하게 계약했습니다.",
      },
      {
        author: "권*희님 (40대)",
        text: "가족 건강과 이사 시기를 한 번에 정리해 주셔서 속이 시원했습니다.",
      },
    ],
  },
  {
    id: "sample-yeonhwa",
    name: "연화 선생",
    hanja: "蓮花",
    title: "시험·합격운 · 자녀 진학·특기",
    status: "available",
    statusLabel: "지금 상담 가능",
    isVip: true,
    categories: ["자녀·학업운", "직업·이직", "사주·명리"],
    tags: ["합격·시험운", "자녀진로", "적성풀이"],
    styleLine: "타고난 학업 기운과 합격 시기를 짚어 가장 빛나는 진로 방향을 열어드립니다.",
    rating: 4.9,
    totalCount: 1510,
    reviewCount: 564,
    revisitRate: 89,
    methods: ["chat", "phone", "letter"],
    price15: 19000,
    price30: 34000,
    priceLetter: 15000,
    avatarBg1: "#2A1B2E",
    avatarBg2: "#8B2635",
    robeColor: "#4A2030",
    accent: "#F6DFA2",
    isFemale: true,
    career: "진로·학업 명리 15년 · 입시·자격증 합격운 및 자녀 재능 설계 상담 전문",
    philosophy:
      "아이마다 피어나는 계절과 빛나는 무대가 다릅니다. 원국에 담긴 재능의 씨앗을 부모님이 확신할 수 있게 풀어드립니다.",
    reviews: [
      {
        author: "신*주님 (40대)",
        text: "아이 진학 선택으로 고민이 컸는데 성향과 대운을 딱 맞게 설명해 주셔서 큰 힘이 됐습니다.",
      },
      {
        author: "문*석님 (30대)",
        text: "전문직 시험 준비 시기를 상담받고 마음을 다잡아 올해 최종 합격했습니다.",
      },
    ],
  },
];

const CHAR_INFO = {
  갑: { hanja: "甲", ko: "갑목", el: "wood" },
  甲: { hanja: "甲", ko: "갑목", el: "wood" },
  을: { hanja: "乙", ko: "을목", el: "wood" },
  乙: { hanja: "乙", ko: "을목", el: "wood" },
  병: { hanja: "丙", ko: "병화", el: "fire" },
  丙: { hanja: "丙", ko: "병화", el: "fire" },
  정: { hanja: "丁", ko: "정화", el: "fire" },
  丁: { hanja: "丁", ko: "정화", el: "fire" },
  무: { hanja: "戊", ko: "무토", el: "earth" },
  戊: { hanja: "戊", ko: "무토", el: "earth" },
  기: { hanja: "己", ko: "기토", el: "earth" },
  己: { hanja: "己", ko: "기토", el: "earth" },
  경: { hanja: "庚", ko: "경금", el: "metal" },
  庚: { hanja: "庚", ko: "경금", el: "metal" },
  신: { hanja: "辛", ko: "신금", el: "metal" },
  辛: { hanja: "辛", ko: "신금", el: "metal" },
  임: { hanja: "壬", ko: "임수", el: "water" },
  壬: { hanja: "壬", ko: "임수", el: "water" },
  계: { hanja: "癸", ko: "계수", el: "water" },
  癸: { hanja: "癸", ko: "계수", el: "water" },
  자: { hanja: "子", ko: "자수", el: "water" },
  子: { hanja: "子", ko: "자수", el: "water" },
  축: { hanja: "丑", ko: "축토", el: "earth" },
  丑: { hanja: "丑", ko: "축토", el: "earth" },
  인: { hanja: "寅", ko: "인목", el: "wood" },
  寅: { hanja: "寅", ko: "인목", el: "wood" },
  묘: { hanja: "卯", ko: "묘목", el: "wood" },
  卯: { hanja: "卯", ko: "묘목", el: "wood" },
  진: { hanja: "辰", ko: "진토", el: "earth" },
  辰: { hanja: "辰", ko: "진토", el: "earth" },
  사: { hanja: "巳", ko: "사화", el: "fire" },
  巳: { hanja: "巳", ko: "사화", el: "fire" },
  오: { hanja: "午", ko: "오화", el: "fire" },
  午: { hanja: "午", ko: "오화", el: "fire" },
  미: { hanja: "未", ko: "미토", el: "earth" },
  未: { hanja: "未", ko: "미토", el: "earth" },
  申: { hanja: "申", ko: "신금", el: "metal" },
  유: { hanja: "酉", ko: "유금", el: "metal" },
  酉: { hanja: "酉", ko: "유금", el: "metal" },
  술: { hanja: "戌", ko: "술토", el: "earth" },
  戌: { hanja: "戌", ko: "술토", el: "earth" },
  해: { hanja: "亥", ko: "해수", el: "water" },
  亥: { hanja: "亥", ko: "해수", el: "water" },
};

const EL_COLOR = {
  wood: "#1F6E52",
  fire: "#B84A27",
  earth: "#9A6B16",
  metal: "#475569",
  water: "#23529C",
};

const EL_LABEL = {
  wood: "목(木)",
  fire: "화(火)",
  earth: "토(土)",
  metal: "금(金)",
  water: "수(水)",
};

function parseGlyph(raw, isJi = false) {
  const s = String(raw || "").trim();
  if (!s) return { hanja: "-", ko: "미상", el: "metal", raw: "" };
  const first = s.slice(0, 1);
  if (isJi && first === "신") {
    return { hanja: "申", ko: "신금", el: "metal", raw: s };
  }
  const hit = CHAR_INFO[first];
  if (hit) return { ...hit, raw: s };
  return { hanja: first, ko: s, el: "metal", raw: s };
}

function buildSajuViewModel(entry) {
  if (!entry?.chart?.day?.gan || !entry?.chart?.day?.ji) return null;
  const bp = entry.birthProfile || {};
  const ch = entry.chart || {};

  const pillars = [
    { key: "hour", label: "시주", data: ch.hour, isDay: false },
    { key: "day", label: "일주(나)", data: ch.day, isDay: true },
    { key: "month", label: "월주", data: ch.month, isDay: false },
    { key: "year", label: "년주", data: ch.year, isDay: false },
  ].map((p) => {
    const gan = parseGlyph(p.data?.gan, false);
    const ji = parseGlyph(p.data?.ji, true);
    const shortKo =
      p.data?.gan && p.data?.ji
        ? `${String(p.data.gan).slice(0, 1)}${String(p.data.ji).slice(0, 1)}`
        : "시간미상";
    return {
      ...p,
      gan,
      ji,
      hasValue: Boolean(p.data?.gan && p.data?.ji),
      display:
        p.data?.gan && p.data?.ji
          ? `${shortKo}(${gan.hanja}${ji.hanja})`
          : "미상",
    };
  });

  const counts = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  pillars.forEach((p) => {
    if (!p.hasValue) return;
    counts[p.gan.el] = (counts[p.gan.el] || 0) + 1;
    counts[p.ji.el] = (counts[p.ji.el] || 0) + 1;
  });

  const sortedEls = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const topElLabel = sortedEls
    .filter(([, v]) => v > 0)
    .slice(0, 2)
    .map(([k]) => EL_LABEL[k])
    .join("·");

  const dayGan = parseGlyph(ch.day?.gan, false);
  const calendarLabel = bp.calendarType === "lunar" ? "음력" : "양력";
  const genderLabel = bp.gender === "female" ? "여" : "남";
  const dateText = bp.birthDate ? String(bp.birthDate).replace(/-/g, ".") : "";
  const timeText = bp.birthTime ? ` · ${bp.birthTime}` : "";

  return {
    name: bp.profileName || "내 사주",
    birthLine: `${calendarLabel} ${dateText}${timeText}`,
    genderLabel,
    dayGanText: `${dayGan.ko}(${dayGan.hanja}${EL_LABEL[dayGan.el].slice(2, 3)})`,
    pillars,
    counts,
    topElLabel: topElLabel || "균형",
  };
}

function enrichDbAdvisor(row, index) {
  const preset = PRESET_COUNSELORS[index % PRESET_COUNSELORS.length];
  const accepting = row.accepting !== false;
  const displayName = row.display_name || preset.name;
  const rawTags = Array.isArray(row.tags)
    ? row.tags
    : typeof row.specialty === "string" && row.specialty.trim()
      ? row.specialty
          .split(/[,·/]/)
          .map((s) => s.trim().replace(/^#/, ""))
          .filter(Boolean)
      : preset.tags;

  return {
    ...preset,
    id: row.user_id,
    name: displayName,
    hanja: row.hanja || preset.hanja,
    title: row.title || row.specialty || preset.title,
    status: accepting ? "available" : "reserve",
    statusLabel: accepting ? "지금 상담 가능" : "예약 가능",
    categories: Array.isArray(row.categories) ? row.categories : preset.categories,
    tags: rawTags.slice(0, 3),
    styleLine: row.bio || row.intro || preset.styleLine,
    career: row.career || preset.career,
    philosophy: row.philosophy || row.bio || preset.philosophy,
    isRealDb: true,
  };
}

function CounselorAvatar({ c }) {
  const gradId = `av-bg-${String(c.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg
      viewBox="0 0 120 120"
      style={{ width: "100%", height: "100%", display: "block" }}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`${c.name} 일러스트`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={c.avatarBg1} />
          <stop offset="100%" stopColor={c.avatarBg2} />
        </linearGradient>
      </defs>
      <rect width="120" height="120" fill={`url(#${gradId})`} />
      <circle cx="92" cy="28" r="18" fill={c.accent} fillOpacity="0.18" />
      <circle cx="24" cy="24" r="2" fill="#F6C84C" fillOpacity="0.7" />
      <circle cx="100" cy="52" r="1.5" fill="#F6C84C" fillOpacity="0.6" />
      <path d="M18 120 C20 88, 36 78, 60 78 C84 78, 100 88, 102 120 Z" fill={c.robeColor} />
      <path d="M46 79 L60 99 L74 79 L69 78 L60 91 L51 78 Z" fill="#FFFFFF" />
      <path
        d="M58 96 L52 115 M62 96 L67 113"
        stroke={c.accent}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="60" cy="52" r="21" fill="#F7DFC9" />
      {c.isFemale ? (
        <>
          <path d="M38 50 C38 32, 82 32, 82 50 C76 41, 44 41, 38 50 Z" fill="#1F2937" />
          <circle cx="60" cy="29" r="7.5" fill="#1F2937" />
          <line
            x1="49"
            y1="29"
            x2="71"
            y2="29"
            stroke="#F6C84C"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <path d="M39 48 C39 30, 81 30, 81 48 C76 38, 44 38, 39 48 Z" fill="#1E293B" />
          <path d="M43 37 Q60 25 77 37" fill="none" stroke={c.accent} strokeWidth="2.5" />
        </>
      )}
      <path d="M50 52 Q53 50 56 52" fill="none" stroke="#2D3748" strokeWidth="2" strokeLinecap="round" />
      <path d="M64 52 Q67 50 70 52" fill="none" stroke="#2D3748" strokeWidth="2" strokeLinecap="round" />
      <path d="M55 61 Q60 65 65 61" fill="none" stroke="#9C5A4C" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function GeneralConsultHub() {
  const [db] = useState(() => createClient());
  const [uid, setUid] = useState(undefined);
  const [advisors, setAdvisors] = useState(PRESET_COUNSELORS);
  const [requestStatus, setRequestStatus] = useState(null);
  const [sajuVm, setSajuVm] = useState(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewMode, setViewMode] = useState("list");
  const [category, setCategory] = useState("전체");
  const [method, setMethod] = useState("all");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [sortBy, setSortBy] = useState("recommended");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setFavoriteIds(parsed.filter((v) => typeof v === "string"));
        }
      }
    } catch {}
  }, []);

  const [detailCounselor, setDetailCounselor] = useState(null);
  const [activeCounselor, setActiveCounselor] = useState(PRESET_COUNSELORS[0]);
  const [selectedMethod, setSelectedMethod] = useState("실시간 채팅");
  const [selectedPlan, setSelectedPlan] = useState("30분 심층 상담");
  const [shareSaju, setShareSaju] = useState(true);
  const [concernInput, setConcernInput] = useState("");
  const [loginOpen, setLoginOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? "" : curr));
    }, 2800);
  };

  useEffect(() => {
    let mounted = true;
    db.auth.getSession().then(({ data }) => {
      if (mounted) setUid(data?.session?.user?.id ?? null);
    });
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, session) => {
      setUid(session?.user?.id ?? null);
    });

    loadActiveSajuChart({})
      .then((entry) => {
        if (mounted && entry) setSajuVm(buildSajuViewModel(entry));
      })
      .catch(() => {});

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [db]);

  useEffect(() => {
    let live = true;
    async function loadGeneral() {
      try {
        const { data: rows, error } = await db
          .from("dosa_chat_advisers")
          .select("*")
          .eq("active", true)
          .eq("consult_channel", "general")
          .order("display_name", { ascending: true });

        if (!live) return;

        if (!error && Array.isArray(rows) && rows.length > 0) {
          const enriched = rows.map(enrichDbAdvisor);
          setAdvisors(enriched);
          setActiveCounselor(enriched[0]);
        } else {
          setAdvisors(PRESET_COUNSELORS);
        }

        if (uid) {
          const { data: reqRows } = await db.rpc("consult_request_status", {
            p_channel: "general",
          });
          if (!live) return;
          setRequestStatus(Array.isArray(reqRows) ? reqRows[0] || null : reqRows || null);
        } else {
          setRequestStatus(null);
        }
      } catch {
        if (live) setAdvisors(PRESET_COUNSELORS);
      }
    }

    if (uid !== undefined) {
      void loadGeneral();
    }
    return () => {
      live = false;
    };
  }, [db, uid]);

  const toggleFavorite = (counselor, e) => {
    if (e) e.stopPropagation();
    setFavoriteIds((prev) => {
      const exists = prev.includes(counselor.id);
      const next = exists
        ? prev.filter((id) => id !== counselor.id)
        : [...prev, counselor.id];
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      showToast(
        exists
          ? `${counselor.name}님을 찜한 도사님에서 해제했습니다.`
          : `${counselor.name}님을 찜한 도사님에 저장했습니다.`,
      );
      return next;
    });
  };

  const favoriteCount = useMemo(
    () => advisors.filter((c) => favoriteIds.includes(c.id)).length,
    [advisors, favoriteIds],
  );

  const filteredList = useMemo(() => {
    let list = [...advisors];
    if (onlyFavorites) {
      list = list.filter((c) => favoriteIds.includes(c.id));
    }
    if (category !== "전체") {
      list = list.filter((c) => c.categories.includes(category));
    }
    if (method !== "all") {
      list = list.filter((c) => c.methods.includes(method));
    }
    if (availableOnly) {
      list = list.filter((c) => c.status === "available");
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.styleLine.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    if (sortBy === "rating") {
      list.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    } else if (sortBy === "reviews") {
      list.sort((a, b) => b.reviewCount - a.reviewCount);
    } else if (sortBy === "priceAsc") {
      list.sort((a, b) => a.price15 - b.price15);
    }
    return list;
  }, [advisors, category, method, availableOnly, onlyFavorites, favoriteIds, sortBy, searchQuery]);

  const hasActiveFilter =
    category !== "전체" ||
    method !== "all" ||
    availableOnly ||
    onlyFavorites ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setCategory("전체");
    setMethod("all");
    setAvailableOnly(false);
    setOnlyFavorites(false);
    setSortBy("recommended");
    setSearchQuery("");
  };

  const handleShowFavorites = () => {
    const el = document.getElementById("counselor-filter-section");
    if (onlyFavorites) {
      setOnlyFavorites(false);
      showToast("전체 도사님 목록으로 돌아왔습니다.");
      el?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (favoriteCount === 0) {
      showToast("아직 찜한 도사님이 없습니다. 도사님 카드의 ★ 버튼으로 찜해 보세요.");
      el?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    setCategory("전체");
    setMethod("all");
    setAvailableOnly(false);
    setSearchQuery("");
    setOnlyFavorites(true);
    el?.scrollIntoView({ behavior: "smooth" });
    showToast(`내가 찜한 도사님 ${favoriteCount}명을 표시했습니다.`);
  };

  const openDetail = (c) => {
    setDetailCounselor(c);
    setSelectedMethod("실시간 채팅");
    setSelectedPlan("30분 심층 상담");
    setConcernInput("");
  };

  const handleSubmitModal = (e) => {
    e.preventDefault();
    if (!detailCounselor) return;
    setActiveCounselor(detailCounselor);
    setDetailCounselor(null);

    if (!uid) {
      setLoginOpen(true);
      showToast("로그인 후 1:1 상담실에 바로 입장하실 수 있습니다.");
      return;
    }

    setViewMode("room");
    window.scrollTo({ top: 0, behavior: "smooth" });
    showToast(`${detailCounselor.name}님과의 1:1 상담실로 이동했습니다.`);
  };

  const enterRoomDirect = () => {
    if (!uid) {
      setLoginOpen(true);
      return;
    }
    setViewMode("room");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div
      className={`unse-consult-page ${sidebarOpen ? "is-sidebar-open" : ""}`}
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#F7F8FC",
        color: "#141D2F",
        fontFamily:
          "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
      }}
    >
      {/* 운세인사이트 공식 상단 헤더 */}
      <SiteHeader />

      {/* 모바일 전용 운세 메뉴 열기 바 (768px 미만) */}
      <div className="consult-mobile-menu-bar">
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="운세 메뉴 펼치기"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            height: "34px",
            borderRadius: "9999px",
            border: "1px solid #dce4f0",
            backgroundColor: "#f7f9fc",
            padding: "0 14px",
            fontSize: "14px",
            fontWeight: 700,
            color: "#1e2f4d",
            cursor: "pointer",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
          <span>운세 메뉴</span>
        </button>
        <span style={{ fontSize: "13.5px", fontWeight: 600, color: "#667085" }}>
          사주·재물·토정비결 바로가기
        </span>
      </div>

      {/* 토스트 알림 */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: "28px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 100,
            pointerEvents: "none",
            width: "100%",
            maxWidth: "560px",
            padding: "0 16px",
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              borderRadius: "16px",
              border: "1px solid rgba(255,255,255,0.16)",
              backgroundColor: "#0E1B33",
              padding: "14px 22px",
              fontSize: "18px",
              fontWeight: 700,
              color: "#FFFFFF",
              boxShadow: "0 14px 36px rgba(14,27,51,0.3)",
            }}
          >
            <span style={{ color: "#F6C84C" }}>✦</span>
            <span>{toastMsg}</span>
          </div>
        </div>
      )}

      <div className="consult-body-shell">
        <FortuneSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onToggle={() => setSidebarOpen((prev) => !prev)}
          mode="sticky"
        />

        <div style={{ minWidth: 0, flex: 1 }}>
          {viewMode === "list" ? (
        <main>
          {/* 1. 한옥 사주 상담 파노라마 히어로 배너 (좌측 타이틀·설명·2개 버튼 / 우측 한옥 일러스트) */}
          <section className="consult-hanok-hero">
            {/* 배경 이미지 (public/consult/consult-hero-hanok.png) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/consult/consult-hero-hanok.png"
              alt="한옥 누마루에서 달빛 아래 차분히 사주 상담을 나누는 풍경"
              className="consult-hanok-hero-img"
            />
            {/* 좌측 텍스트 가독성 확보용 부드러운 그라데이션 오버레이 (우측 인물·배경은 선명하게 보존) */}
            <div className="consult-hanok-hero-overlay" aria-hidden="true" />

            <div className="consult-hanok-hero-inner" style={WIDE_CONTAINER_STYLE}>
              <div className="consult-hanok-hero-copy">
                {/* 상단 배지 (✦ 제거) */}
                <div>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      borderRadius: "9999px",
                      border: "1px solid rgba(246, 223, 162, 0.36)",
                      backgroundColor: "rgba(9, 22, 46, 0.45)",
                      backdropFilter: "blur(8px)",
                      padding: "9px 22px",
                      fontSize: "17.5px",
                      fontWeight: 700,
                      color: "#F6DFA2",
                      letterSpacing: "-0.01em",
                    }}
                  >
                    운세인사이트 프리미엄 1:1 명리 상담관
                  </span>
                </div>

                {/* 메인 헤드라인 & 설명 */}
                <div style={{ marginTop: "24px" }}>
                  <h1
                    style={{
                      margin: 0,
                      fontSize: "clamp(34px, 3vw, 52px)",
                      fontWeight: 800,
                      lineHeight: 1.24,
                      letterSpacing: "-0.035em",
                      wordBreak: "keep-all",
                      color: "#FFFFFF",
                      textShadow: "0 3px 18px rgba(6, 15, 34, 0.55)",
                    }}
                  >
                    혼자 풀리지 않는 고민,
                    <br />
                    검증된 도사님과 <span style={{ color: "#F6C84C" }}>1:1로 깊이</span> 풀어보세요
                  </h1>

                  <p
                    style={{
                      margin: "20px 0 0",
                      maxWidth: "660px",
                      fontSize: "clamp(18px, 1.32vw, 22px)",
                      fontWeight: 500,
                      lineHeight: 1.66,
                      color: "rgba(255, 255, 255, 0.92)",
                      textShadow: "0 2px 12px rgba(6, 15, 34, 0.55)",
                    }}
                  >
                    과장된 점괘가 아닌 정통 명리학과 실전 상담 경험을 바탕으로,
                    <br className="hidden sm:inline" /> 지금 내 사주 대운에서 가장 현실적이고 명쾌한
                    해답을 짚어드립니다.
                  </p>
                </div>

                {/* 좌측 하단 핵심 버튼 2개: 1:1 상담실 입장 + 내가 찜한 도사님 */}
                <div
                  style={{
                    marginTop: "32px",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "14px",
                  }}
                >
                  <button
                    type="button"
                    onClick={enterRoomDirect}
                    className="consult-hero-cta-primary"
                  >
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3c-1.4 0-2.8-.3-4-.9L3 20.5l1.6-4.8A8.2 8.2 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3.2 8.4 8.4 0 0 1 21 11.5Z" />
                      <path d="M9 11.5h.01M12.5 11.5h.01M16 11.5h.01" strokeWidth="2.7" />
                    </svg>
                    <span>1:1 상담실 입장</span>
                    {requestStatus?.status === "active" && (
                      <span
                        title="진행 중인 상담"
                        style={{
                          width: "9px",
                          height: "9px",
                          borderRadius: "9999px",
                          backgroundColor: "#059669",
                        }}
                      />
                    )}
                    <span aria-hidden="true">→</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShowFavorites}
                    className={`consult-hero-cta-secondary ${onlyFavorites ? "is-active" : ""}`}
                  >
                    <svg
                      width="21"
                      height="21"
                      viewBox="0 0 24 24"
                      fill={onlyFavorites ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      style={{ color: "#F6C84C" }}
                    >
                      <polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.6 12 17.5 6.2 20.6 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8" />
                    </svg>
                    <span>내가 찜한 도사님</span>
                    {favoriteCount > 0 && (
                      <span className="consult-hero-fav-badge">{favoriteCount}</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2. 카테고리 필터 & 검색 & 정렬 바 (쇼핑몰급 큰 글씨) */}
          <section
            id="counselor-filter-section"
            style={{ ...WIDE_CONTAINER_STYLE, paddingTop: "38px", paddingBottom: "22px" }}
          >
            <div
              style={{
                borderRadius: "24px",
                border: "1px solid #E2E8F4",
                backgroundColor: "#FFFFFF",
                padding: "24px 28px",
                boxShadow: "0 6px 22px rgba(14,27,51,0.04)",
              }}
            >
              {/* 1줄: 카테고리 칩 + 검색창 */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "14px",
                  paddingBottom: "18px",
                  borderBottom: "1px solid #EEF2F9",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                  {CATEGORIES.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        style={{
                          borderRadius: "14px",
                          padding: "11px 20px",
                          fontSize: "18px",
                          fontWeight: 700,
                          cursor: "pointer",
                          border: active ? "1px solid #0E1B33" : "1px solid #DCE3F0",
                          backgroundColor: active ? "#0E1B33" : "#F7F8FC",
                          color: active ? "#FFFFFF" : "#344054",
                          transition: "all 0.15s ease",
                        }}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <div style={{ position: "relative", width: "100%", maxWidth: "380px" }}>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="도사님 이름, 고민 분야 검색 (예: 이직, 궁합)"
                    aria-label="도사님 또는 고민 분야 검색"
                    style={{
                      width: "100%",
                      borderRadius: "14px",
                      border: "1px solid #CBD5E1",
                      backgroundColor: "#F7F8FC",
                      padding: "12px 16px 12px 44px",
                      fontSize: "17px",
                      fontWeight: 500,
                      color: "#141D2F",
                      outline: "none",
                    }}
                  />
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      top: "50%",
                      left: "15px",
                      transform: "translateY(-50%)",
                      fontSize: "17px",
                      color: "#667085",
                      pointerEvents: "none",
                    }}
                  >
                    🔍
                  </span>
                </div>
              </div>

              {/* 2줄: 상담 방식 + 가능 스위치 + 정렬 */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "16px",
                  paddingTop: "18px",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "17.5px", fontWeight: 800, color: "#475467", marginRight: "4px" }}>
                    상담 방식
                  </span>
                  {METHODS.map((m) => {
                    const active = method === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setMethod(m.key)}
                        style={{
                          borderRadius: "12px",
                          padding: "10px 18px",
                          fontSize: "17px",
                          fontWeight: 700,
                          cursor: "pointer",
                          border: active ? "1.5px solid #245BC3" : "1px solid #D5DDEA",
                          backgroundColor: active ? "#EDF3FF" : "#FFFFFF",
                          color: active ? "#1D4ED8" : "#344054",
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "20px" }}>
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "12px",
                      cursor: "pointer",
                      userSelect: "none",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={availableOnly}
                      onChange={(e) => setAvailableOnly(e.target.checked)}
                      className="peer sr-only"
                    />
                    <div className="relative h-7 w-13 rounded-full bg-[#CBD5E1] shadow-inner transition-colors after:absolute after:top-0.5 after:left-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:transition-all after:content-[''] peer-checked:bg-[#245BC3] peer-checked:after:translate-x-6" />
                    <span style={{ fontSize: "18px", fontWeight: 700, color: "#14233E" }}>
                      지금 상담 가능만 보기
                    </span>
                  </label>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <label
                      htmlFor="sort-select"
                      style={{ fontSize: "17.5px", fontWeight: 700, color: "#475467" }}
                    >
                      정렬
                    </label>
                    <select
                      id="sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      style={{
                        borderRadius: "12px",
                        border: "1px solid #CBD5E1",
                        backgroundColor: "#F7F8FC",
                        padding: "10px 16px",
                        fontSize: "17px",
                        fontWeight: 700,
                        color: "#14233E",
                        outline: "none",
                      }}
                    >
                      <option value="recommended">추천순</option>
                      <option value="rating">평점순</option>
                      <option value="reviews">후기많은순</option>
                      <option value="priceAsc">가격낮은순</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* 결과 요약 카운트 */}
            <div
              style={{
                marginTop: "24px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
                <p style={{ margin: 0, fontSize: "20px", fontWeight: 700, color: "#344054" }}>
                  {onlyFavorites ? (
                    <>
                      내가 찜한 도사님{" "}
                      <strong style={{ fontWeight: 800, color: "#245BC3" }}>
                        {filteredList.length}
                      </strong>
                      명을 보고 있습니다.
                    </>
                  ) : (
                    <>
                      총{" "}
                      <strong style={{ fontWeight: 800, color: "#0E1B33" }}>
                        {filteredList.length}
                      </strong>
                      명의 검증된 도사님이 상담을 준비하고 있습니다.
                    </>
                  )}
                </p>
                {onlyFavorites && (
                  <button
                    type="button"
                    onClick={() => setOnlyFavorites(false)}
                    style={{
                      borderRadius: "9999px",
                      border: "1px solid #C7DAFA",
                      backgroundColor: "#EDF3FF",
                      color: "#1D4ED8",
                      padding: "5px 14px",
                      fontSize: "14.5px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    전체 도사님 보기
                  </button>
                )}
              </div>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  style={{
                    border: "none",
                    backgroundColor: "transparent",
                    fontSize: "17px",
                    fontWeight: 800,
                    color: "#245BC3",
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  필터 초기화
                </button>
              )}
            </div>
          </section>

          {/* 3. 도사님 카드 그리드 (와이드 4열 / 일반 데스크톱 3열 + 쇼핑몰급 큰 글씨) */}
          <section style={{ ...WIDE_CONTAINER_STYLE, paddingBottom: "72px" }}>
            {filteredList.length === 0 ? (
              <div
                style={{
                  borderRadius: "24px",
                  border: "1px solid #E4E9F4",
                  backgroundColor: "#FFFFFF",
                  padding: "64px 24px",
                  textAlign: "center",
                }}
              >
                <p style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "#0E1B33" }}>
                  조건에 맞는 도사님이 아직 없습니다.
                </p>
                <p style={{ margin: "10px 0 0", fontSize: "18px", color: "#667085" }}>
                  필터를 초기화하시면 모든 검증된 도사님을 보실 수 있습니다.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  style={{
                    marginTop: "22px",
                    border: "none",
                    borderRadius: "14px",
                    backgroundColor: "#0E1B33",
                    color: "#FFFFFF",
                    padding: "14px 28px",
                    fontSize: "18px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  필터 초기화
                </button>
              </div>
            ) : (
              <div className="consult-advisor-grid">
                {filteredList.map((c) => (
                  <article key={c.id} className="consult-advisor-card">
                    <div>
                      {/* 상태 배지 + 명인 태그 */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          marginBottom: "18px",
                        }}
                      >
                        {c.status === "available" ? (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "7px",
                              borderRadius: "9999px",
                              border: "1px solid #A7F3D0",
                              backgroundColor: "#ECFDF5",
                              padding: "6px 14px",
                              fontSize: "15px",
                              fontWeight: 800,
                              color: "#047857",
                            }}
                          >
                            <span
                              style={{
                                width: "9px",
                                height: "9px",
                                borderRadius: "9999px",
                                backgroundColor: "#10B981",
                              }}
                            />
                            {c.statusLabel}
                          </span>
                        ) : c.status === "busy" ? (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "7px",
                              borderRadius: "9999px",
                              border: "1px solid #FDE68A",
                              backgroundColor: "#FFFBEB",
                              padding: "6px 14px",
                              fontSize: "15px",
                              fontWeight: 800,
                              color: "#B45309",
                            }}
                          >
                            <span
                              style={{
                                width: "9px",
                                height: "9px",
                                borderRadius: "9999px",
                                backgroundColor: "#F59E0B",
                              }}
                            />
                            {c.statusLabel}
                          </span>
                        ) : (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "7px",
                              borderRadius: "9999px",
                              border: "1px solid #E2E8F0",
                              backgroundColor: "#F1F5F9",
                              padding: "6px 14px",
                              fontSize: "15px",
                              fontWeight: 700,
                              color: "#475569",
                            }}
                          >
                            <span
                              style={{
                                width: "9px",
                                height: "9px",
                                borderRadius: "9999px",
                                backgroundColor: "#94A3B8",
                              }}
                            />
                            {c.statusLabel}
                          </span>
                        )}

                        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                          {c.isVip ? (
                            <span
                              style={{
                                borderRadius: "9999px",
                                backgroundColor: "#8B2635",
                                padding: "5px 13px",
                                fontSize: "14px",
                                fontWeight: 800,
                                color: "#F6DFA2",
                              }}
                            >
                              대표 명인
                            </span>
                          ) : (
                            <span style={{ fontSize: "14.5px", fontWeight: 700, color: "#667085" }}>
                              검증 명리사
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => toggleFavorite(c, e)}
                            aria-label={
                              favoriteIds.includes(c.id)
                                ? `${c.name} 찜 해제`
                                : `${c.name} 찜하기`
                            }
                            aria-pressed={favoriteIds.includes(c.id)}
                            title={favoriteIds.includes(c.id) ? "찜한 도사님 해제" : "도사님 찜하기"}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: "36px",
                              height: "36px",
                              borderRadius: "10px",
                              border: favoriteIds.includes(c.id)
                                ? "1px solid #F6C84C"
                                : "1px solid #E2E8F4",
                              backgroundColor: favoriteIds.includes(c.id) ? "#FFFBEB" : "#F8FAFC",
                              color: favoriteIds.includes(c.id) ? "#D97706" : "#94A3B8",
                              cursor: "pointer",
                              transition: "all 0.15s ease",
                            }}
                          >
                            <svg
                              width="19"
                              height="19"
                              viewBox="0 0 24 24"
                              fill={favoriteIds.includes(c.id) ? "currentColor" : "none"}
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.6 12 17.5 6.2 20.6 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8" />
                            </svg>
                          </button>
                        </div>
                      </div>

                      {/* 프로필 헤더 + 한복 일러스트 아바타 */}
                      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                        <div
                          style={{
                            position: "relative",
                            width: "88px",
                            height: "88px",
                            flexShrink: 0,
                            overflow: "hidden",
                            borderRadius: "18px",
                            border: "1px solid #DCE3F0",
                            boxShadow: "0 4px 12px rgba(14,27,51,0.08)",
                          }}
                        >
                          <CounselorAvatar c={c} />
                          <span
                            style={{
                              position: "absolute",
                              right: "5px",
                              bottom: "5px",
                              borderRadius: "5px",
                              backgroundColor: "rgba(14, 27, 51, 0.88)",
                              padding: "2px 6px",
                              fontSize: "12.5px",
                              fontWeight: 800,
                              lineHeight: 1.2,
                              color: "#F6C84C",
                            }}
                          >
                            {c.hanja}
                          </span>
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <h3
                            style={{
                              margin: 0,
                              fontSize: "24px",
                              fontWeight: 800,
                              lineHeight: 1.25,
                              color: "#0E1B33",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {c.name}
                          </h3>
                          <p
                            style={{
                              margin: "5px 0 0",
                              fontSize: "16px",
                              fontWeight: 700,
                              color: "#245BC3",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {c.title}
                          </p>
                          <div
                            style={{
                              marginTop: "7px",
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              fontSize: "16px",
                            }}
                          >
                            <span style={{ fontWeight: 800, color: "#0E1B33" }}>
                              <span style={{ color: "#F59E0B" }}>★</span> {c.rating.toFixed(1)}
                            </span>
                            <span style={{ color: "#CBD5E1" }}>|</span>
                            <span style={{ fontWeight: 600, color: "#475467" }}>
                              후기 {c.reviewCount.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 전문 분야 태그 */}
                      <div
                        style={{
                          marginTop: "18px",
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "7px",
                        }}
                      >
                        {c.tags.map((t) => (
                          <span
                            key={t}
                            style={{
                              borderRadius: "10px",
                              backgroundColor: "#EDF3FF",
                              padding: "6px 12px",
                              fontSize: "14.5px",
                              fontWeight: 700,
                              color: "#1D4ED8",
                            }}
                          >
                            #{t}
                          </span>
                        ))}
                      </div>

                      {/* 한 줄 핵심 상담 스타일 */}
                      <p
                        style={{
                          margin: "16px 0 0",
                          fontSize: "17.5px",
                          fontWeight: 500,
                          lineHeight: 1.62,
                          color: "#2F3C52",
                          minHeight: "56px",
                        }}
                      >
                        “{c.styleLine}”
                      </p>

                      {/* 신뢰 지표 바 */}
                      <div
                        style={{
                          marginTop: "18px",
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "8px",
                          borderRadius: "16px",
                          border: "1px solid #E8EEF7",
                          backgroundColor: "#F7F8FC",
                          padding: "14px 10px",
                          textAlign: "center",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: "14.5px", fontWeight: 600, color: "#667085" }}>
                            누적 상담
                          </div>
                          <div
                            style={{
                              marginTop: "3px",
                              fontSize: "19.5px",
                              fontWeight: 800,
                              color: "#0E1B33",
                            }}
                          >
                            {c.totalCount.toLocaleString()}건
                          </div>
                        </div>
                        <div style={{ borderLeft: "1px solid #DFE6F2" }}>
                          <div style={{ fontSize: "14.5px", fontWeight: 600, color: "#667085" }}>
                            재상담률
                          </div>
                          <div
                            style={{
                              marginTop: "3px",
                              fontSize: "19.5px",
                              fontWeight: 800,
                              color: "#245BC3",
                            }}
                          >
                            {c.revisitRate}%
                          </div>
                        </div>
                      </div>

                      {/* 지원 방식 & 요금 */}
                      <div
                        style={{
                          marginTop: "18px",
                          paddingTop: "16px",
                          borderTop: "1px solid #EEF2F9",
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                        }}
                      >
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "7px" }}>
                          {c.methods.includes("chat") && (
                            <span
                              style={{
                                borderRadius: "8px",
                                backgroundColor: "#F2F5FB",
                                padding: "5px 10px",
                                fontSize: "14.5px",
                                fontWeight: 700,
                                color: "#344054",
                              }}
                            >
                              💬 채팅
                            </span>
                          )}
                          {c.methods.includes("phone") && (
                            <span
                              style={{
                                borderRadius: "8px",
                                backgroundColor: "#F2F5FB",
                                padding: "5px 10px",
                                fontSize: "14.5px",
                                fontWeight: 700,
                                color: "#344054",
                              }}
                            >
                              📞 전화
                            </span>
                          )}
                          {c.methods.includes("letter") && (
                            <span
                              style={{
                                borderRadius: "8px",
                                backgroundColor: "#F2F5FB",
                                padding: "5px 10px",
                                fontSize: "14.5px",
                                fontWeight: 700,
                                color: "#344054",
                              }}
                            >
                              ✉️ 질문지
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            justifyContent: "space-between",
                            gap: "8px",
                          }}
                        >
                          <span style={{ fontSize: "16px", fontWeight: 700, color: "#667085" }}>
                            15분 집중
                          </span>
                          <span style={{ fontSize: "20px", fontWeight: 800, color: "#0E1B33" }}>
                            {c.price15.toLocaleString()}원{" "}
                            <span style={{ fontSize: "14.5px", fontWeight: 600, color: "#667085" }}>
                              / 질문 {c.priceLetter.toLocaleString()}원
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 하단 버튼 2개 */}
                    <div
                      style={{
                        marginTop: "22px",
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "10px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => openDetail(c)}
                        style={{
                          borderRadius: "14px",
                          border: "1.5px solid #D5DDEA",
                          backgroundColor: "#FFFFFF",
                          color: "#14233E",
                          padding: "14px 10px",
                          fontSize: "17px",
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        프로필 · 후기
                      </button>
                      <button
                        type="button"
                        onClick={() => openDetail(c)}
                        style={{
                          borderRadius: "14px",
                          border: "none",
                          backgroundColor: "#0E1B33",
                          color: "#FFFFFF",
                          padding: "14px 10px",
                          fontSize: "17px",
                          fontWeight: 800,
                          cursor: "pointer",
                          boxShadow: "0 4px 12px rgba(14,27,51,0.16)",
                        }}
                      >
                        1:1 상담 신청
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 4. 하단 3단계 이용 안내 */}
          <section
            style={{
              borderTop: "1px solid #E4E9F4",
              backgroundColor: "#FFFFFF",
              paddingTop: "68px",
              paddingBottom: "76px",
            }}
          >
            <div style={WIDE_CONTAINER_STYLE}>
              <div
                style={{
                  maxWidth: "820px",
                  margin: "0 auto 48px",
                  textAlign: "center",
                }}
              >
                <span
                  style={{
                    display: "inline-block",
                    borderRadius: "9999px",
                    backgroundColor: "#EDF3FF",
                    padding: "7px 18px",
                    fontSize: "16.5px",
                    fontWeight: 800,
                    color: "#245BC3",
                    marginBottom: "14px",
                  }}
                >
                  이용 안내
                </span>
                <h2
                  style={{
                    margin: 0,
                    fontSize: "clamp(28px, 2.4vw, 38px)",
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    color: "#0E1B33",
                  }}
                >
                  처음이셔도 어렵지 않게, 3단계로 바로 시작하세요
                </h2>
                <p style={{ margin: "14px 0 0", fontSize: "19px", color: "#526077", lineHeight: 1.6 }}>
                  이미 입력해 두신 사주 만세력이 도사님께 자동 전달되어 생년월일을 다시 설명하실
                  필요가 없습니다.
                </p>
              </div>

              <div className="consult-steps-grid">
                <div
                  style={{
                    borderRadius: "24px",
                    border: "1px solid #E4E9F4",
                    backgroundColor: "#F7F8FC",
                    padding: "32px",
                  }}
                >
                  <div
                    style={{
                      width: "52px",
                      height: "52px",
                      borderRadius: "16px",
                      backgroundColor: "#0E1B33",
                      color: "#F6C84C",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "22px",
                      fontWeight: 800,
                      marginBottom: "20px",
                    }}
                  >
                    01
                  </div>
                  <h3 style={{ margin: 0, fontSize: "23px", fontWeight: 800, color: "#0E1B33" }}>
                    나에게 맞는 도사님 선택
                  </h3>
                  <p style={{ margin: "12px 0 0", fontSize: "18px", lineHeight: 1.68, color: "#475467" }}>
                    재물·이직·연애·2027 토정비결 등 고민 분야와 상담 스타일, 실제 내담자 후기를 보고
                    원하는 도사님을 고릅니다.
                  </p>
                </div>

                <div
                  style={{
                    borderRadius: "24px",
                    border: "1px solid #E4E9F4",
                    backgroundColor: "#F7F8FC",
                    padding: "32px",
                  }}
                >
                  <div
                    style={{
                      width: "52px",
                      height: "52px",
                      borderRadius: "16px",
                      backgroundColor: "#245BC3",
                      color: "#FFFFFF",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "22px",
                      fontWeight: 800,
                      marginBottom: "20px",
                    }}
                  >
                    02
                  </div>
                  <h3 style={{ margin: 0, fontSize: "23px", fontWeight: 800, color: "#0E1B33" }}>
                    만세력 자동 연동 &amp; 고민 작성
                  </h3>
                  <p style={{ margin: "12px 0 0", fontSize: "18px", lineHeight: 1.68, color: "#475467" }}>
                    채팅·전화·1:1 질문지 중 편한 방식을 선택하면 저장된 만세력 원국표와 대운표가
                    도사님 화면에 안전하게 전달됩니다.
                  </p>
                </div>

                <div
                  style={{
                    borderRadius: "24px",
                    border: "1px solid #E4E9F4",
                    backgroundColor: "#F7F8FC",
                    padding: "32px",
                  }}
                >
                  <div
                    style={{
                      width: "52px",
                      height: "52px",
                      borderRadius: "16px",
                      backgroundColor: "#8B2635",
                      color: "#F6DFA2",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "22px",
                      fontWeight: 800,
                      marginBottom: "20px",
                    }}
                  >
                    03
                  </div>
                  <h3 style={{ margin: 0, fontSize: "23px", fontWeight: 800, color: "#0E1B33" }}>
                    1:1 맞춤 풀이 &amp; 기록 보관
                  </h3>
                  <p style={{ margin: "12px 0 0", fontSize: "18px", lineHeight: 1.68, color: "#475467" }}>
                    도사님과 같은 만세력을 보며 깊이 있는 풀이를 받고, 끝난 상담 내용은 안전하게
                    보관되어 언제든 다시 볼 수 있습니다.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </main>
      ) : (
        /* VIEW 2: 2단 스플릿 1:1 상담실 */
        <section style={{ minHeight: "calc(100vh - 100px)", backgroundColor: "#F2F5FB" }}>
          <div style={{ ...WIDE_CONTAINER_STYLE, paddingTop: "28px", paddingBottom: "48px" }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "22px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    borderRadius: "14px",
                    border: "1px solid #DCE3F0",
                    backgroundColor: "#FFFFFF",
                    padding: "11px 18px",
                    fontSize: "17px",
                    fontWeight: 800,
                    color: "#14233E",
                    cursor: "pointer",
                  }}
                >
                  <span>←</span>
                  <span>도사님 목록으로</span>
                </button>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    borderRadius: "9999px",
                    border: "1px solid #A7F3D0",
                    backgroundColor: "#ECFDF5",
                    padding: "9px 18px",
                    fontSize: "16px",
                    fontWeight: 800,
                    color: "#047857",
                  }}
                >
                  <span
                    style={{
                      width: "10px",
                      height: "10px",
                      borderRadius: "9999px",
                      backgroundColor: "#10B981",
                    }}
                  />
                  <span>1:1 비공개 상담실</span>
                </span>
              </div>
              <span
                style={{
                  borderRadius: "14px",
                  backgroundColor: "#0E1B33",
                  padding: "10px 18px",
                  fontSize: "16.5px",
                  fontWeight: 700,
                  color: "#F6DFA2",
                }}
              >
                {selectedMethod} · {selectedPlan}
              </span>
            </div>

            <CustomerConsultWorkspace />
          </div>
        </section>
      )}

        </div>
      </div>

      {/* 5. 도사님 상세 및 1:1 상담 신청 모달 */}
      {detailCounselor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={() => setDetailCounselor(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "rgba(9, 18, 36, 0.72)",
            padding: "16px",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxHeight: "90vh",
              width: "100%",
              maxWidth: "780px",
              overflowY: "auto",
              borderRadius: "28px",
              border: "1px solid #E4E9F4",
              backgroundColor: "#FFFFFF",
              boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
            }}
          >
            <div
              style={{
                position: "sticky",
                top: 0,
                zIndex: 10,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottom: "1px solid #EEF2F9",
                backgroundColor: "rgba(255,255,255,0.96)",
                padding: "20px 28px",
                backdropFilter: "blur(8px)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span style={{ fontSize: "20px", fontWeight: 800, color: "#245BC3" }}>✦</span>
                <h2 id="modal-title" style={{ margin: 0, fontSize: "23px", fontWeight: 800, color: "#0E1B33" }}>
                  도사님 상세 및 1:1 상담 신청
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailCounselor(null)}
                aria-label="닫기"
                style={{
                  width: "42px",
                  height: "42px",
                  borderRadius: "9999px",
                  border: "none",
                  backgroundColor: "#F2F5FB",
                  fontSize: "20px",
                  fontWeight: 700,
                  color: "#475467",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: "28px", display: "flex", flexDirection: "column", gap: "24px" }}>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "20px",
                  paddingBottom: "22px",
                  borderBottom: "1px solid #EEF2F9",
                }}
              >
                <div
                  style={{
                    width: "96px",
                    height: "96px",
                    flexShrink: 0,
                    overflow: "hidden",
                    borderRadius: "20px",
                    border: "1px solid #DCE3F0",
                  }}
                >
                  <CounselorAvatar c={detailCounselor} />
                </div>
                <div style={{ flex: 1, minWidth: "240px" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                    <span
                      style={{
                        borderRadius: "8px",
                        backgroundColor: "#0E1B33",
                        padding: "4px 10px",
                        fontSize: "14.5px",
                        fontWeight: 800,
                        color: "#F6C84C",
                      }}
                    >
                      {detailCounselor.hanja}
                    </span>
                    <h3 style={{ margin: 0, fontSize: "26px", fontWeight: 800, color: "#0E1B33" }}>
                      {detailCounselor.name}
                    </h3>
                    <span style={{ fontSize: "17.5px", fontWeight: 800, color: "#F59E0B" }}>
                      ★ {detailCounselor.rating.toFixed(1)}
                    </span>
                    <span style={{ fontSize: "16px", color: "#667085", fontWeight: 600 }}>
                      (재상담률 {detailCounselor.revisitRate}%)
                    </span>
                  </div>
                  <p style={{ margin: "8px 0 0", fontSize: "16.5px", fontWeight: 700, color: "#245BC3" }}>
                    {detailCounselor.career}
                  </p>
                  <p style={{ margin: "10px 0 0", fontSize: "17px", lineHeight: 1.65, color: "#344054" }}>
                    “{detailCounselor.philosophy}”
                  </p>
                </div>
              </div>

              <div>
                <h4 style={{ margin: "0 0 12px", fontSize: "19px", fontWeight: 800, color: "#0E1B33" }}>
                  최근 내담자 대표 후기
                </h4>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px" }}>
                  {detailCounselor.reviews.map((r, idx) => (
                    <div
                      key={idx}
                      style={{
                        borderRadius: "16px",
                        border: "1px solid #E4E9F4",
                        backgroundColor: "#F7F8FC",
                        padding: "16px 18px",
                      }}
                    >
                      <div
                        style={{
                          marginBottom: "8px",
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "15px",
                          fontWeight: 700,
                          color: "#667085",
                        }}
                      >
                        <span>{r.author}</span>
                        <span style={{ color: "#F59E0B" }}>★★★★★</span>
                      </div>
                      <p style={{ margin: 0, fontSize: "16px", lineHeight: 1.6, color: "#344054" }}>
                        {r.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleSubmitModal}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "20px",
                  paddingTop: "18px",
                  borderTop: "1px solid #EEF2F9",
                }}
              >
                <div>
                  <label style={{ display: "block", marginBottom: "10px", fontSize: "18px", fontWeight: 800, color: "#0E1B33" }}>
                    1. 상담 방식 선택
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
                    {[
                      { val: "실시간 채팅", label: "💬 실시간 채팅" },
                      { val: "전화 1:1", label: "📞 전화 1:1" },
                      { val: "1:1 질문지", label: "✉️ 1:1 질문지" },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setSelectedMethod(opt.val)}
                        style={{
                          borderRadius: "14px",
                          padding: "14px 8px",
                          fontSize: "16.5px",
                          fontWeight: 700,
                          cursor: "pointer",
                          border:
                            selectedMethod === opt.val
                              ? "2px solid #245BC3"
                              : "1px solid #D5DDEA",
                          backgroundColor:
                            selectedMethod === opt.val ? "#EDF3FF" : "#FFFFFF",
                          color: selectedMethod === opt.val ? "#1D4ED8" : "#475467",
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label style={{ display: "block", marginBottom: "10px", fontSize: "18px", fontWeight: 800, color: "#0E1B33" }}>
                    2. 시간 · 상품 선택
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
                    {[
                      { val: "15분 집중 상담", label: "15분 집중", price: detailCounselor.price15 },
                      {
                        val: "30분 심층 상담",
                        label: "30분 심층",
                        price: detailCounselor.price30,
                        popular: true,
                      },
                      {
                        val: "1:1 서면 질문",
                        label: "1:1 서면 질문",
                        price: detailCounselor.priceLetter,
                      },
                    ].map((plan) => (
                      <button
                        key={plan.val}
                        type="button"
                        onClick={() => setSelectedPlan(plan.val)}
                        style={{
                          position: "relative",
                          borderRadius: "14px",
                          padding: "16px 12px",
                          textAlign: "center",
                          cursor: "pointer",
                          border:
                            selectedPlan === plan.val
                              ? "2px solid #245BC3"
                              : "1px solid #D5DDEA",
                          backgroundColor:
                            selectedPlan === plan.val ? "#EDF3FF" : "#FFFFFF",
                        }}
                      >
                        {plan.popular && (
                          <span
                            style={{
                              position: "absolute",
                              top: "-10px",
                              right: "10px",
                              borderRadius: "6px",
                              backgroundColor: "#8B2635",
                              padding: "2px 8px",
                              fontSize: "12.5px",
                              fontWeight: 800,
                              color: "#F6DFA2",
                            }}
                          >
                            인기
                          </span>
                        )}
                        <div style={{ fontSize: "17px", fontWeight: 800, color: "#0E1B33" }}>
                          {plan.label}
                        </div>
                        <div style={{ marginTop: "4px", fontSize: "19px", fontWeight: 800, color: "#245BC3" }}>
                          {plan.price.toLocaleString()}원
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px",
                    borderRadius: "16px",
                    border: "1px solid #C7DAFA",
                    backgroundColor: "#EDF3FF",
                    padding: "16px 18px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={shareSaju}
                    onChange={(e) => setShareSaju(e.target.checked)}
                    style={{ marginTop: "4px", width: "20px", height: "20px", accentColor: "#245BC3" }}
                  />
                  <div>
                    <span style={{ fontSize: "17px", fontWeight: 800, color: "#0E1B33" }}>
                      내 저장 사주(만세력 원국·대운표) 도사님께 자동 전달하기
                    </span>
                    <p style={{ margin: "4px 0 0", fontSize: "15.5px", color: "#475467" }}>
                      {sajuVm
                        ? `${sajuVm.name}님 (${sajuVm.birthLine} · ${sajuVm.dayGanText}) 원국표가 상담실에 자동 연동됩니다.`
                        : "사주를 저장해 두시면 상담실에 원국표가 자동 연동됩니다."}
                    </p>
                  </div>
                </label>

                <div>
                  <label
                    htmlFor="modal-concern-input"
                    style={{ display: "block", marginBottom: "8px", fontSize: "18px", fontWeight: 800, color: "#0E1B33" }}
                  >
                    3. 미리 전하고 싶은 고민 (선택)
                  </label>
                  <textarea
                    id="modal-concern-input"
                    rows={3}
                    value={concernInput}
                    onChange={(e) => setConcernInput(e.target.value)}
                    placeholder="예: 2027년 상반기에 이직을 고민 중인데, 지금 옮기는 게 좋을지 아니면 하반기까지 기다릴지 궁금합니다."
                    style={{
                      width: "100%",
                      borderRadius: "14px",
                      border: "1px solid #CBD5E1",
                      backgroundColor: "#F7F8FC",
                      padding: "14px 16px",
                      fontSize: "17px",
                      color: "#141D2F",
                      outline: "none",
                    }}
                  />
                </div>

                <button
                  type="submit"
                  style={{
                    width: "100%",
                    border: "none",
                    borderRadius: "16px",
                    backgroundColor: "#F6C84C",
                    color: "#0E1B33",
                    padding: "18px 24px",
                    fontSize: "20px",
                    fontWeight: 800,
                    cursor: "pointer",
                    boxShadow: "0 8px 22px rgba(246, 200, 76, 0.34)",
                  }}
                >
                  {uid ? "상담 신청하고 바로 입장하기 →" : "로그인하고 바로 상담 입장하기 →"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        nextPath="/consult/general"
      />

      <style>{`
        .consult-mobile-menu-bar {
          display: flex;
          align-items: center;
          gap: 10px;
          border-bottom: 1px solid #e6edf7;
          background-color: #ffffff;
          padding: 8px 16px;
        }
        @media (min-width: 768px) {
          .consult-mobile-menu-bar {
            display: none;
          }
        }
        .consult-body-shell {
          display: flex;
          flex: 1 1 auto;
          align-items: flex-start;
          width: 100%;
          min-width: 0;
        }
        .consult-hanok-hero {
          position: relative;
          overflow: hidden;
          background-color: #0B1B38;
          color: #FFFFFF;
          min-height: 410px;
          display: flex;
          align-items: center;
        }
        @media (min-width: 1280px) {
          .consult-hanok-hero {
            min-height: 440px;
          }
        }
        @media (min-width: 1600px) {
          .consult-hanok-hero {
            min-height: 480px;
          }
        }
        .consult-hanok-hero-img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: 78% center;
          pointer-events: none;
          user-select: none;
        }
        @media (min-width: 1200px) {
          .consult-hanok-hero-img {
            object-position: right center;
          }
        }
        .consult-hanok-hero-overlay {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(
            90deg,
            rgba(8, 20, 42, 0.92) 0%,
            rgba(8, 20, 42, 0.82) 48%,
            rgba(8, 20, 42, 0.45) 75%,
            rgba(8, 20, 42, 0.18) 100%
          );
        }
        @media (min-width: 1024px) {
          .consult-hanok-hero-overlay {
            background: linear-gradient(
              90deg,
              rgba(8, 20, 42, 0.88) 0%,
              rgba(8, 20, 42, 0.72) 32%,
              rgba(8, 20, 42, 0.28) 48%,
              rgba(8, 20, 42, 0.0) 62%
            );
          }
        }
        .consult-hanok-hero-inner {
          position: relative;
          z-index: 10;
          padding-top: 44px;
          padding-bottom: 48px;
        }
        .consult-hanok-hero-copy {
          max-width: 720px;
          text-align: left;
        }
        .consult-hero-cta-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          border: none;
          border-radius: 16px;
          background-color: #F6C84C;
          color: #0E1B33;
          padding: 16px 28px;
          font-size: 19px;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 10px 26px rgba(246, 200, 76, 0.34);
          transition: transform 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
        }
        .consult-hero-cta-primary:hover {
          background-color: #F8D269;
          transform: translateY(-2px);
          box-shadow: 0 14px 30px rgba(246, 200, 76, 0.42);
        }
        .consult-hero-cta-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          border-radius: 16px;
          border: 1.5px solid rgba(255, 255, 255, 0.32);
          background-color: rgba(11, 25, 52, 0.62);
          backdrop-filter: blur(10px);
          color: #FFFFFF;
          padding: 15px 26px;
          font-size: 19px;
          font-weight: 800;
          cursor: pointer;
          transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease;
        }
        .consult-hero-cta-secondary:hover {
          background-color: rgba(18, 38, 76, 0.82);
          border-color: rgba(246, 200, 76, 0.7);
          transform: translateY(-2px);
        }
        .consult-hero-cta-secondary.is-active {
          border-color: #F6C84C;
          background-color: rgba(246, 200, 76, 0.18);
          color: #F6DFA2;
        }
        .consult-hero-fav-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 26px;
          height: 26px;
          padding: 0 8px;
          border-radius: 9999px;
          background-color: #F6C84C;
          color: #0E1B33;
          font-size: 14px;
          font-weight: 800;
        }
        .consult-advisor-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
        }
        @media (min-width: 720px) {
          .consult-advisor-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (min-width: 1120px) {
          .consult-advisor-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (min-width: 1520px) {
          .consult-advisor-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
          .unse-consult-page.is-sidebar-open .consult-advisor-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (min-width: 1840px) {
          .unse-consult-page.is-sidebar-open .consult-advisor-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
        }
        .consult-advisor-card {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          border-radius: 24px;
          border: 1px solid #E2E8F4;
          background-color: #FFFFFF;
          padding: 26px;
          box-shadow: 0 6px 20px rgba(14, 27, 51, 0.04);
          transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
        }
        .consult-advisor-card:hover {
          transform: translateY(-3px);
          border-color: rgba(36, 91, 195, 0.55);
          box-shadow: 0 16px 34px rgba(14, 27, 51, 0.1);
        }
        .consult-steps-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
        }
        @media (min-width: 900px) {
          .consult-steps-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        .consult-room-split {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
          align-items: start;
        }
        @media (min-width: 1024px) {
          .consult-room-split {
            grid-template-columns: 420px minmax(0, 1fr);
          }
        }
        .consult-embedded-chat-wrap {
          min-height: 620px;
          background-color: #F7F8FC;
          padding: 18px;
        }
        .consult-embedded-chat-wrap .dosaRoom {
          height: 660px;
          width: 100%;
          max-width: none;
        }
      `}</style>
    </div>
  );
}
