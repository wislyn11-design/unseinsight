"use client";

import Link from "next/link";
import { useState } from "react";
import { LogIn, Sparkles } from "lucide-react";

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

      {/* 간단 로그인 안내 카드 + 로그인 페이지 연결 버튼 */}
      <section
        role="status"
        aria-live="polite"
        className="unse-gp-login-card"
        style={{
          marginTop: "22px",
          borderRadius: "20px",
          border: "1.5px solid #f2d5d5",
          background: "linear-gradient(180deg, #fff6f6 0%, #fffafa 100%)",
          padding: "28px 26px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "18px",
        }}
      >
        <div style={{ minWidth: 0, flex: "1 1 280px" }}>
          <p
            className="unse-gp-login-title"
            style={{
              margin: 0,
              fontSize: "22px",
              fontWeight: 800,
              color: "#7f1d1d",
              lineHeight: 1.45,
              wordBreak: "keep-all",
            }}
          >
            간단 로그인이 필요한 서비스입니다
          </p>
          <p
            className="unse-gp-login-sub"
            style={{
              margin: "8px 0 0",
              fontSize: "16.5px",
              fontWeight: 500,
              color: "#6b4a4a",
              lineHeight: 1.6,
              wordBreak: "keep-all",
            }}
          >
            카카오 · 네이버 · 구글 또는 이메일로 간편 로그인하면 내 사주에 맞춘{" "}
            <strong>{meta.titleAccent}</strong> 풀이를 바로 보실 수 있어요.
          </p>
        </div>

        <Link
          href={loginHref}
          className="unse-gp-login-btn"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            minHeight: "50px",
            padding: "0 28px",
            borderRadius: "14px",
            backgroundColor: meta.ctaBg,
            color: "#ffffff",
            fontSize: "17.5px",
            fontWeight: 800,
            textDecoration: "none",
            boxShadow: "0 6px 18px rgba(33, 88, 220, 0.24)",
            whiteSpace: "nowrap",
          }}
        >
          <LogIn size={18} aria-hidden="true" />
          <span>로그인</span>
        </Link>
      </section>

      <style>{`
        .unse-gp-login-btn:hover {
          background-color: ${meta.ctaHoverBg} !important;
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
            margin-top: 16px !important;
            padding: 20px 18px !important;
            border-radius: 16px !important;
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 14px !important;
          }
          .unse-gp-login-title {
            font-size: 17.5px !important;
          }
          .unse-gp-login-sub {
            margin-top: 6px !important;
            font-size: 14px !important;
          }
          .unse-gp-login-btn {
            min-height: 44px !important;
            padding: 0 22px !important;
            font-size: 15px !important;
            border-radius: 12px !important;
          }
        }
      `}</style>
    </article>
  );
}
