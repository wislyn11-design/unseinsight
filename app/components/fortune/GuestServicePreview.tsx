"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Lock, Sparkles } from "lucide-react";

export type GuestServiceKey =
  | "today"
  | "saju"
  | "tojeong"
  | "wealth"
  | "career"
  | "compatibility"
  | "children"
  | "oracle"
  | "consult";

type ServicePreviewMeta = {
  badge: string;
  titleAccent: string;
  titleRest: string;
  description: string;
  tabs: string[];
  heroBg: string;
  heroShadow: string;
  badgeBorder: string;
  badgeBg: string;
  badgeColor: string;
  accentColor: string;
  pillBorder: string;
  pillActiveBg: string;
  pillActiveColor: string;
  ctaBg: string;
  ctaHoverBg: string;
};

const SERVICE_META: Record<GuestServiceKey, ServicePreviewMeta> = {
  today: {
    badge: "운세인사이트 · 하루의 흐름 가이드",
    titleAccent: "오늘의 운세",
    titleRest: " · 하루의 흐름과 일정 점보기",
    description:
      "내 사주 원국과 오늘 일진의 만남을 분석해 오늘 좋은 일, 조심할 일, 행운 포인트와 내 일정 점보기까지 한눈에 정리해 드려요.",
    tabs: ["나의 30일 지도", "오늘의 운세", "오늘 일정 점보기"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(147, 197, 253, 0.25) 0%, transparent 48%), linear-gradient(135deg, #0d2149 0%, #173b82 55%, #2158dc 100%)",
    heroShadow: "0 14px 34px rgba(17, 41, 96, 0.16)",
    badgeBorder: "rgba(191, 219, 254, 0.45)",
    badgeBg: "rgba(191, 219, 254, 0.14)",
    badgeColor: "#dbeafe",
    accentColor: "#fde68a",
    pillBorder: "#d5e2f5",
    pillActiveBg: "#2158dc",
    pillActiveColor: "#ffffff",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
  saju: {
    badge: "운세인사이트 · 정통 명리 평생 사주",
    titleAccent: "사주총평",
    titleRest: " · 나의 인생 지도와 12가지 풀이",
    description:
      "타고난 일간과 오행의 균형부터 10년 단위 인생 대박운 시기, 나의 본질·관계·직업·재물까지 깊이 있게 풀어드립니다.",
    tabs: ["나의 인생 지도", "나의 본질", "균형과 관계", "직업·돈·사랑", "현재의 흐름과 조언"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(191, 219, 254, 0.24) 0%, transparent 48%), linear-gradient(135deg, #10244d 0%, #1d428a 55%, #2e5fc9 100%)",
    heroShadow: "0 14px 34px rgba(16, 36, 77, 0.16)",
    badgeBorder: "rgba(219, 234, 254, 0.45)",
    badgeBg: "rgba(219, 234, 254, 0.14)",
    badgeColor: "#e0ecff",
    accentColor: "#f6dc9c",
    pillBorder: "#d5e2f5",
    pillActiveBg: "#1d428a",
    pillActiveColor: "#ffffff",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
  tojeong: {
    badge: "정미년 · 붉은 양의 해",
    titleAccent: "2027년 토정비결",
    titleRest: " · 한 해 총운과 열두 달 흐름",
    description:
      "내 정확한 만세력 사주로 읽는 2027년 신년운세. 올해 총운, 열두 달 월별 흐름, 재물·직업·연애·가정 분야별 상세풀이를 확인해 보세요.",
    tabs: ["올해 총운", "열두 달의 흐름", "재물·자산", "일·직업", "연애·인연", "가정생활"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(253, 216, 155, 0.26) 0%, transparent 48%), linear-gradient(135deg, #4b1221 0%, #7a1f36 56%, #9d2b48 100%)",
    heroShadow: "0 14px 34px rgba(75, 18, 33, 0.18)",
    badgeBorder: "rgba(253, 224, 171, 0.48)",
    badgeBg: "rgba(253, 224, 171, 0.14)",
    badgeColor: "#fde6b8",
    accentColor: "#fde0a3",
    pillBorder: "#ebd5dc",
    pillActiveBg: "#7a1f36",
    pillActiveColor: "#fde6b8",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
  wealth: {
    badge: "운세인사이트 · 평생·타이밍·진단 재물운",
    titleAccent: "재물운",
    titleRest: " · 내 돈의 그릇과 타이밍",
    description:
      "타고난 재물 그릇과 평생 전성기부터 지금 돈이 막힌 현실 원인, 2027년 돈복이 열리는 달까지 한 흐름으로 풀어드립니다.",
    tabs: ["평생 재물사주 & 전성기", "지금 돈이 막힌 이유", "다가오는 돈복 타이밍", "내 돈 고민 상담"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(242, 211, 138, 0.24) 0%, transparent 46%), linear-gradient(135deg, #072620 0%, #0d3e34 56%, #145447 100%)",
    heroShadow: "0 14px 34px rgba(7, 38, 32, 0.16)",
    badgeBorder: "rgba(242, 211, 138, 0.48)",
    badgeBg: "rgba(242, 211, 138, 0.14)",
    badgeColor: "#f6dc9c",
    accentColor: "#f6dc9c",
    pillBorder: "#d4e3de",
    pillActiveBg: "#0a3b31",
    pillActiveColor: "#f6dc9c",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
  career: {
    badge: "운세인사이트 · 대화형 커리어 사주",
    titleAccent: "직업운",
    titleRest: " · 내 상황에 맞춘 커리어 풀이",
    description:
      "만세력만으로는 알 수 없는 지금의 일과 고민을 3가지 질문으로 먼저 여쭙고, 2027년 사주 흐름과 결합해 현실적인 선택 기준을 정리해 드려요.",
    tabs: ["평생 직업사주", "이직·도전 타이밍", "취업·시험·승진운", "직장 인간관계", "내 일 고민 상담"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(191, 219, 254, 0.2) 0%, transparent 48%), linear-gradient(135deg, #0c1936 0%, #152b59 56%, #1e3f7d 100%)",
    heroShadow: "0 14px 34px rgba(12, 25, 54, 0.16)",
    badgeBorder: "rgba(246, 220, 156, 0.45)",
    badgeBg: "rgba(246, 220, 156, 0.12)",
    badgeColor: "#f6dc9c",
    accentColor: "#f6dc9c",
    pillBorder: "#d5dfef",
    pillActiveBg: "#152b59",
    pillActiveColor: "#ffffff",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
  compatibility: {
    badge: "운세인사이트 · 4기둥 정밀 교차 궁합",
    titleAccent: "궁합",
    titleRest: " · 두 사람의 조화와 관계 풀이",
    description:
      "배우자·연인·가족·자녀·동업자까지 두 사람의 원국을 교차 분석해 역할 분담, 갈등 지점, 화해 처방과 기운 보완법을 풀어드립니다.",
    tabs: ["기본 궁합", "올해의 관계 흐름", "연애운", "결혼·가족 심층 궁합", "속궁합"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(251, 207, 232, 0.26) 0%, transparent 48%), linear-gradient(135deg, #56162c 0%, #862445 55%, #b2385f 100%)",
    heroShadow: "0 14px 34px rgba(86, 22, 44, 0.16)",
    badgeBorder: "rgba(252, 231, 243, 0.48)",
    badgeBg: "rgba(252, 231, 243, 0.14)",
    badgeColor: "#fce7f3",
    accentColor: "#fde6c4",
    pillBorder: "#f0d6df",
    pillActiveBg: "#862445",
    pillActiveColor: "#ffffff",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
  children: {
    badge: "운세인사이트 · 정통 명리 자녀운",
    titleAccent: "자녀운",
    titleRest: " · 인연과 기질 · 성장 가이드",
    description:
      "부모 사주의 자녀별·자녀궁 분석부터 등록한 자녀의 연령대별 맞춤 기질, 성장 방향, 앞으로의 타이밍과 부모 소통법까지 한눈에 풀어드립니다.",
    tabs: ["자녀 인연 · 타고난 기질", "성장 · 삶의 방향", "앞으로의 운 · 타이밍", "부모 관계 · 소통 상담"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(255, 224, 178, 0.32) 0%, transparent 48%), linear-gradient(135deg, #6b2b20 0%, #9b422e 54%, #c76242 100%)",
    heroShadow: "0 14px 34px rgba(107, 43, 32, 0.16)",
    badgeBorder: "rgba(255, 230, 190, 0.55)",
    badgeBg: "rgba(255, 230, 190, 0.16)",
    badgeColor: "#ffe6be",
    accentColor: "#ffe6be",
    pillBorder: "#ebd5c9",
    pillActiveBg: "#9a3e28",
    pillActiveColor: "#ffe6be",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
  oracle: {
    badge: "운세인사이트 · 두 장의 카드 점괘",
    titleAccent: "고민 점괘",
    titleRest: " · 지금 마음과 미래 흐름",
    description:
      "지금 마음에 걸리는 고민을 적고 두 장의 카드를 직접 뽑으면, 현재 마음과 앞으로의 흐름을 내 사주와 연결해 명쾌하게 풀어드려요.",
    tabs: ["고민 적기", "현재 마음 카드", "미래 흐름 카드", "사주 연결 종합 풀이"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(216, 180, 254, 0.24) 0%, transparent 48%), linear-gradient(135deg, #1b1642 0%, #312770 56%, #4a3b9e 100%)",
    heroShadow: "0 14px 34px rgba(27, 22, 66, 0.18)",
    badgeBorder: "rgba(233, 213, 255, 0.45)",
    badgeBg: "rgba(233, 213, 255, 0.14)",
    badgeColor: "#ede9fe",
    accentColor: "#fde68a",
    pillBorder: "#dfd8f3",
    pillActiveBg: "#312770",
    pillActiveColor: "#ffffff",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
  consult: {
    badge: "운세인사이트 · 프리미엄 1:1 명리 상담",
    titleAccent: "도사님과 1:1 맞춤 상담",
    titleRest: " · 내 만세력 기반 비공개 상담",
    description:
      "혼자 풀리지 않는 고민을 검증된 도사님과 1:1로 깊이 나누세요. 내 만세력을 함께 보며 현실적이고 명쾌한 해답을 짚어드립니다.",
    tabs: ["도사님 직접 선택", "실시간 1:1 채팅", "내 만세력 자동 연동", "1:1 비밀보장"],
    heroBg:
      "radial-gradient(circle at 86% 18%, rgba(246, 200, 76, 0.25) 0%, transparent 48%), linear-gradient(135deg, #0e1b33 0%, #15284b 56%, #1e3a6d 100%)",
    heroShadow: "0 14px 34px rgba(14, 27, 51, 0.18)",
    badgeBorder: "rgba(244, 217, 146, 0.45)",
    badgeBg: "rgba(244, 217, 146, 0.15)",
    badgeColor: "#f4d992",
    accentColor: "#f6c84c",
    pillBorder: "#d5dfef",
    pillActiveBg: "#15284b",
    pillActiveColor: "#f6c84c",
    ctaBg: "#2158dc",
    ctaHoverBg: "#1843ad",
  },
};

export function resolveGuestServiceKey(pathname: string): GuestServiceKey | null {
  if (pathname.startsWith("/fortune/today")) return "today";
  if (pathname.startsWith("/fortune/saju")) return "saju";
  if (pathname.startsWith("/fortune/tojeong")) return "tojeong";
  if (pathname.startsWith("/fortune/wealth")) return "wealth";
  if (pathname.startsWith("/fortune/career")) return "career";
  if (pathname.startsWith("/fortune/compatibility")) return "compatibility";
  if (pathname.startsWith("/fortune/children")) return "children";
  if (pathname.startsWith("/fortune/oracle")) return "oracle";
  if (pathname.startsWith("/consult")) return "consult";
  return null;
}

function FortuneLockIllustration() {
  return (
    <svg
      viewBox="0 0 300 185"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="unse-gp-illus"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="unseLockAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffdf7" stopOpacity="0.98" />
          <stop offset="68%" stopColor="#fff6e2" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#fcead2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="unseGoldShackle" x1="120" y1="22" x2="180" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff2c2" />
          <stop offset="48%" stopColor="#e5be6a" />
          <stop offset="100%" stopColor="#b88435" />
        </linearGradient>
        <linearGradient id="unseGoldBody" x1="108" y1="68" x2="192" y2="152" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff4cb" />
          <stop offset="42%" stopColor="#edd088" />
          <stop offset="78%" stopColor="#d8aa54" />
          <stop offset="100%" stopColor="#bd8a36" />
        </linearGradient>
        <linearGradient id="unseGoldInner" x1="118" y1="78" x2="182" y2="142" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff9e2" />
          <stop offset="100%" stopColor="#e4be6c" />
        </linearGradient>
        <linearGradient id="unseMoonGrad" x1="78" y1="22" x2="108" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="100%" stopColor="#deb054" />
        </linearGradient>
        <linearGradient id="unseCloudGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fffdf9" />
          <stop offset="100%" stopColor="#f8e7d3" />
        </linearGradient>
        <linearGradient id="unseScrollGrad" x1="194" y1="112" x2="236" y2="170" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff8e8" />
          <stop offset="100%" stopColor="#ecd3b1" />
        </linearGradient>
        <filter id="unseSoftShadow" x="-15%" y="-15%" width="130%" height="135%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#8b5a2b" floodOpacity="0.14" />
        </filter>
      </defs>

      {/* 은은한 후광 원 */}
      <circle cx="150" cy="96" r="82" fill="url(#unseLockAura)" />
      <circle cx="150" cy="96" r="68" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="1.5" />

      {/* 좌측 전통 문양 원형 장식 */}
      <g opacity="0.55" stroke="#b98a52" strokeWidth="1.35">
        <circle cx="38" cy="70" r="11" />
        <path d="M38 59v22M27 70h22" />
        <path d="M33 65h10v10H33z" />
      </g>

      {/* 좌상단 초승달 */}
      <path
        d="M94 24c-11 2-19 12-17 24 2 11 13 19 25 16 4-1 8-3 11-6-9 2-18-3-20-12-2-8 2-16 8-20-2-2-5-2-7-2Z"
        fill="url(#unseMoonGrad)"
        stroke="#b68335"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />

      {/* 좌측 구름 (상/하) */}
      <g stroke="#b88c5d" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M52 103c-6 0-10-3.2-10-7.2 0-3.6 3.2-6.5 7.5-6.8 1.4-4.2 5.7-7.2 10.9-7.2 5.4 0 9.8 3.2 11 7.6 1-.3 2.1-.4 3.2-.4 4.8 0 8.4 3 8.4 6.8 0 4-3.8 7.2-8.8 7.2H52Z"
          fill="url(#unseCloudGrad)"
        />
        <path d="M56 97.5c2.2-1.8 5.8-1.8 8 0" strokeOpacity="0.65" />
        <path
          d="M72 162c-5.5 0-9.5-2.8-9.5-6.4 0-3.2 2.8-5.7 6.7-6 1.3-3.7 5-6.4 9.7-6.4 4.8 0 8.8 2.8 9.9 6.7 1-.2 1.9-.3 2.9-.3 4.3 0 7.5 2.7 7.5 6 0 3.5-3.4 6.4-7.9 6.4H72Z"
          fill="url(#unseCloudGrad)"
        />
      </g>

      {/* 우측 상단 구름 */}
      <g stroke="#b88c5d" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M210 66c-5.6 0-9.6-3-9.6-6.7 0-3.3 2.9-5.9 6.9-6.2 1.4-3.9 5.3-6.6 10.1-6.6 5 0 9.1 2.9 10.3 7 .9-.2 1.9-.3 2.9-.3 4.5 0 7.9 2.8 7.9 6.3 0 3.6-3.6 6.5-8.3 6.5H210Z"
          fill="url(#unseCloudGrad)"
        />
        <path d="M214 60.5c2.2-1.7 5.5-1.7 7.6 0" strokeOpacity="0.65" />
      </g>

      {/* 중앙 황금 전통 자물쇠 */}
      <g filter="url(#unseSoftShadow)">
        {/* 자물쇠 고리 */}
        <path
          d="M126 76V55c0-13.8 10.7-25 24-25s24 11.2 24 25v21"
          stroke="#a8762c"
          strokeWidth="12.5"
          strokeLinecap="round"
        />
        <path
          d="M126 76V55c0-13.8 10.7-25 24-25s24 11.2 24 25v21"
          stroke="url(#unseGoldShackle)"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M132 72V55c0-10.2 8-18.5 18-18.5"
          stroke="#fffbe8"
          strokeOpacity="0.7"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* 자물쇠 몸체 */}
        <rect
          x="108"
          y="70"
          width="84"
          height="78"
          rx="13"
          fill="url(#unseGoldBody)"
          stroke="#9e6d26"
          strokeWidth="1.8"
        />
        <rect
          x="114"
          y="76"
          width="72"
          height="66"
          rx="9"
          fill="url(#unseGoldInner)"
          stroke="#c89742"
          strokeWidth="1.1"
        />

        {/* 4모서리 전통 격자 문양 */}
        <g stroke="#b68436" strokeWidth="1.35" strokeLinecap="square" opacity="0.82">
          {/* 좌상 */}
          <path d="M119 81h12v5h-7v6h-5V81Z" />
          <path d="M124 81v3h4" />
          {/* 우상 */}
          <path d="M181 81h-12v5h7v6h5V81Z" />
          <path d="M176 81v3h-4" />
          {/* 좌하 */}
          <path d="M119 137h12v-5h-7v-6h-5v11Z" />
          <path d="M124 137v-3h4" />
          {/* 우하 */}
          <path d="M181 137h-12v-5h7v-6h5v11Z" />
          <path d="M176 137v-3h-4" />
        </g>

        {/* 자물쇠 테두리 상단·하단 작은 마름모 별 */}
        <path d="M150 78.5l2.2 2.5-2.2 2.5-2.2-2.5 2.2-2.5Z" fill="#fffdf4" />
        <path d="M150 134.5l2.2 2.5-2.2 2.5-2.2-2.5 2.2-2.5Z" fill="#fffdf4" />

        {/* 열쇠 구멍 */}
        <circle cx="150" cy="102" r="8.2" fill="#6d4315" />
        <path d="M145.6 107.5h8.8l2.2 15.5h-13.2l2.2-15.5Z" fill="#6d4315" />
        <circle cx="148.2" cy="100.2" r="2" fill="#8f5f24" opacity="0.55" />
      </g>

      {/* 우하단 별자리 두루마리 */}
      <g transform="translate(206 138) rotate(22)" filter="url(#unseSoftShadow)">
        <rect x="-18" y="-24" width="36" height="48" rx="3" fill="url(#unseScrollGrad)" stroke="#9e6d3b" strokeWidth="1.5" />
        {/* 상단 축 */}
        <rect x="-23" y="-28" width="46" height="7" rx="3.5" fill="#d9b280" stroke="#8a5a2d" strokeWidth="1.4" />
        {/* 하단 축 */}
        <rect x="-23" y="21" width="46" height="7" rx="3.5" fill="#d9b280" stroke="#8a5a2d" strokeWidth="1.4" />
        {/* 두루마리 안 별자리 */}
        <path d="M-8 -10 L4 -6 L-2 4 L9 10" stroke="#a67c52" strokeWidth="1.2" strokeDasharray="1.5 1.5" />
        <circle cx="-8" cy="-10" r="1.8" fill="#8a5a2d" />
        <circle cx="4" cy="-6" r="1.8" fill="#8a5a2d" />
        <circle cx="-2" cy="4" r="1.8" fill="#8a5a2d" />
        <circle cx="9" cy="10" r="1.8" fill="#8a5a2d" />
      </g>

      {/* 반짝이는 별빛 포인트 */}
      <g fill="#e1b156">
        <path d="M56 32l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2 2-5.5Z" />
        <path d="M192 22l2.2 6.2 6.2 2.2-6.2 2.2-2.2 6.2-2.2-6.2-6.2-2.2 6.2-2.2 2.2-6.2Z" />
        <path d="M114 35l1.3 3.5 3.5 1.3-3.5 1.3-1.3 3.5-1.3-3.5-3.5-1.3 3.5-1.3 1.3-3.5Z" />
        <path d="M210 88l1.6 4.2 4.2 1.6-4.2 1.6-1.6 4.2-1.6-4.2-4.2-1.6 4.2-1.6 1.6-4.2Z" />
        <path d="M262 74l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5 1.5-4Z" opacity="0.72" />
        <circle cx="242" cy="28" r="2.2" />
        <circle cx="44" cy="128" r="2" opacity="0.75" />
        <circle cx="195" cy="70" r="1.8" />
        <circle cx="102" cy="130" r="1.8" opacity="0.8" />
      </g>
    </svg>
  );
}

export default function GuestServicePreview({
  serviceKey,
  nextPath,
}: {
  serviceKey: GuestServiceKey;
  nextPath: string;
}) {
  const meta = SERVICE_META[serviceKey];
  const [selectedTabIdx, setSelectedTabIdx] = useState(0);
  const safeNext =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/home";
  const loginHref = `/login?next=${encodeURIComponent(safeNext)}`;

  return (
    <article
      className="unse-guest-preview"
      style={{
        width: "100%",
        maxWidth: "1440px",
        margin: "0 auto",
        padding: "16px 0 84px",
        fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', sans-serif",
      }}
    >
      {/* 서비스 시그니처 히어로 배너 */}
      <header
        className="unse-gp-hero"
        style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: "22px",
          background: meta.heroBg,
          padding: "28px 32px",
          color: "#ffffff",
          boxShadow: meta.heroShadow,
        }}
      >
        <span
          className="unse-gp-badge"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "7px",
            padding: "7px 15px",
            borderRadius: "9999px",
            border: `1px solid ${meta.badgeBorder}`,
            background: meta.badgeBg,
            color: meta.badgeColor,
            fontSize: "15.5px",
            fontWeight: 800,
          }}
        >
          <Sparkles size={15} aria-hidden="true" />
          <span>{meta.badge}</span>
        </span>

        <h1
          className="unse-gp-title"
          style={{
            margin: "16px 0 0",
            fontSize: "clamp(24px, 2.8vw, 38px)",
            fontWeight: 900,
            letterSpacing: "-0.03em",
            lineHeight: 1.28,
            color: "#ffffff",
            wordBreak: "keep-all",
          }}
        >
          <span style={{ color: meta.accentColor }}>{meta.titleAccent}</span>
          {meta.titleRest}
        </h1>

        <p
          className="unse-gp-desc"
          style={{
            margin: "12px 0 0",
            maxWidth: "780px",
            fontSize: "18.5px",
            lineHeight: 1.65,
            color: "rgba(255, 255, 255, 0.9)",
            wordBreak: "keep-all",
          }}
        >
          {meta.description}
        </p>
      </header>

      {/* 세부 메뉴 칩 미리보기 */}
      <nav
        aria-label={`${meta.titleAccent} 세부 구성 미리보기`}
        className="unse-gp-tabs"
        style={{
          marginTop: "20px",
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
          paddingBottom: "18px",
          borderBottom: "1px solid #e6edf7",
        }}
      >
        {meta.tabs.map((label, idx) => {
          const active = idx === selectedTabIdx;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setSelectedTabIdx(idx)}
              className="unse-gp-tab-btn"
              style={{
                borderRadius: "9999px",
                border: active ? `1.5px solid ${meta.pillActiveBg}` : `1.5px solid ${meta.pillBorder}`,
                backgroundColor: active ? meta.pillActiveBg : "#ffffff",
                color: active ? meta.pillActiveColor : "#23324d",
                padding: "11px 20px",
                fontSize: "17.5px",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {label}
            </button>
          );
        })}
      </nav>

      {/* 재디자인된 간단 로그인 안내 카드 (따뜻한 한지·금빛 자물쇠 일러스트 + 로그인 CTA) */}
      <section
        role="status"
        aria-live="polite"
        className="unse-gp-login-card"
        style={{
          margin: "28px auto 0",
          width: "100%",
          maxWidth: "520px",
          borderRadius: "26px",
          border: "1.5px solid #efe0d1",
          background:
            "radial-gradient(circle at 50% 24%, rgba(255, 240, 212, 0.72) 0%, rgba(254, 236, 224, 0.46) 46%, rgba(255, 255, 255, 1) 82%), linear-gradient(180deg, #fff9ef 0%, #fff6f1 44%, #ffffff 100%)",
          padding: "30px 28px 34px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          boxShadow: "0 16px 40px rgba(128, 78, 38, 0.09)",
        }}
      >
        <span
          className="unse-gp-lock-pill"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "7px 16px",
            borderRadius: "9999px",
            border: "1px solid #ecd8b8",
            backgroundColor: "rgba(255, 247, 233, 0.92)",
            color: "#6d4822",
            fontSize: "14.5px",
            fontWeight: 800,
            boxShadow: "0 4px 12px rgba(176, 128, 60, 0.1)",
          }}
        >
          <Lock size={14} strokeWidth={2.4} style={{ color: "#a4742d" }} aria-hidden="true" />
          <span>로그인 후 즉시 열람</span>
        </span>

        <div className="unse-gp-illus-wrap" style={{ marginTop: "10px", width: "100%", maxWidth: "290px" }}>
          <FortuneLockIllustration />
        </div>

        <h2
          className="unse-gp-login-title"
          style={{
            margin: "6px 0 0",
            fontSize: "25px",
            fontWeight: 900,
            letterSpacing: "-0.03em",
            color: "#3f1710",
            lineHeight: 1.38,
            wordBreak: "keep-all",
          }}
        >
          간단 로그인이 필요한 서비스입니다
        </h2>

        <Link
          href={loginHref}
          className="unse-gp-login-btn"
          style={{
            marginTop: "24px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            width: "100%",
            maxWidth: "380px",
            minHeight: "56px",
            padding: "0 28px",
            borderRadius: "15px",
            backgroundColor: meta.ctaBg,
            color: "#ffffff",
            fontSize: "18.5px",
            fontWeight: 800,
            letterSpacing: "-0.02em",
            textDecoration: "none",
            boxShadow: "0 10px 24px rgba(33, 88, 220, 0.26)",
            transition: "transform 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease",
            whiteSpace: "nowrap",
          }}
        >
          <span>3초 만에 로그인하고 풀이 보기</span>
          <ArrowRight size={19} strokeWidth={2.5} aria-hidden="true" />
        </Link>
      </section>

      <style>{`
        .unse-gp-illus {
          display: block;
          width: 100%;
          height: auto;
        }
        .unse-gp-login-btn:hover {
          background-color: ${meta.ctaHoverBg} !important;
          transform: translateY(-1px);
          box-shadow: 0 12px 28px rgba(33, 88, 220, 0.32) !important;
        }
        @media (max-width: 767px) {
          .unse-guest-preview {
            padding: 10px 0 96px !important;
          }
          .unse-gp-hero {
            padding: 20px 18px !important;
            border-radius: 18px !important;
          }
          .unse-gp-badge {
            padding: 5px 11px !important;
            font-size: 12.5px !important;
          }
          .unse-gp-title {
            margin-top: 12px !important;
            font-size: 21px !important;
            line-height: 1.32 !important;
          }
          .unse-gp-desc {
            margin-top: 8px !important;
            font-size: 14.5px !important;
            line-height: 1.6 !important;
          }
          .unse-gp-tabs {
            margin-top: 16px !important;
            gap: 8px !important;
            padding-bottom: 14px !important;
          }
          .unse-gp-tab-btn {
            padding: 9px 14px !important;
            font-size: 14px !important;
          }
          .unse-gp-login-card {
            margin-top: 18px !important;
            padding: 24px 20px 26px !important;
            border-radius: 22px !important;
          }
          .unse-gp-lock-pill {
            padding: 6px 14px !important;
            font-size: 13px !important;
          }
          .unse-gp-illus-wrap {
            max-width: 240px !important;
          }
          .unse-gp-login-title {
            font-size: 20px !important;
          }
          .unse-gp-login-btn {
            margin-top: 20px !important;
            min-height: 50px !important;
            padding: 0 20px !important;
            font-size: 16px !important;
            border-radius: 13px !important;
          }
        }
      `}</style>
    </article>
  );
}
