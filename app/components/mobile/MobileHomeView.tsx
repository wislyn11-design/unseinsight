"use client";
import VipMoonPortal from "@/app/consult/VipMoonPortal";

import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { loadActiveSajuChart } from "@/app/lib/saju/chart-storage";

type MenuTile = {
  title: string;
  href: string;
  bg: string;
  fg: string;
  icon: ReactNode;
};

type TodayPreview = {
  score: number | null;
  headline: string;
  subline: string;
};

const FREE_SAJU_HREF = "/saju/input";

function formatKoreanToday(): string {
  try {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "long",
      day: "numeric",
      weekday: "long",
    }).format(new Date());
  } catch {
    const d = new Date();
    const days = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
    return `${d.getMonth() + 1}월 ${d.getDate()}일 ${days[d.getDay()]}`;
  }
}

function getTodayKstDateKey(): string {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

const MENU_TILES: MenuTile[] = [
  {
    title: "오늘의 운세",
    href: "/fortune/today",
    bg: "#FDF4E3",
    fg: "#C9892B",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M8 3v3.5M16 3v3.5M3.5 9.8h17" />
        <path d="M8.2 13.5h1.6M14.2 13.5h1.6M8.2 17h1.6M14.2 17h1.6" />
      </svg>
    ),
  },
  {
    title: "사주총평",
    href: "/fortune/saju",
    bg: "#ECF2FC",
    fg: "#4A6FC5",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <path d="M6.5 4.5h9.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H7a2.5 2.5 0 0 1-2.5-2.5V6.5a2 2 0 0 1 2-2Z" />
        <path d="M8.5 9.2h5.5M8.5 12.8h5.5M8.5 16.2h3.2" />
        <path d="M18 8h1.5a1.5 1.5 0 0 1 0 3H18" />
      </svg>
    ),
  },
  {
    title: "토정비결",
    href: "/fortune/tojeong/2027",
    bg: "#E6F4F1",
    fg: "#36887F",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <path d="M6 3.5h10.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5Z" />
        <path d="M8 3.5v17" />
        <circle cx="13.5" cy="11.5" r="2.6" />
        <path d="M11 16.5h5" />
      </svg>
    ),
  },
  {
    title: "재물운",
    href: "/fortune/wealth",
    bg: "#FBF3DA",
    fg: "#B58C29",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <circle cx="9.2" cy="10" r="4.5" />
        <path d="M9.2 8.2v3.6" />
        <circle cx="15.2" cy="14.6" r="4.5" />
        <path d="M13.8 14.6h2.8" />
      </svg>
    ),
  },
  {
    title: "직업운",
    href: "/fortune/career",
    bg: "#EDF1F7",
    fg: "#5A6F8E",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" />
        <path d="M8.5 7.5V5.8A1.8 1.8 0 0 1 10.3 4h3.4a1.8 1.8 0 0 1 1.8 1.8v1.7" />
        <path d="M3.5 13h17" />
        <path d="M10.5 13v2h3v-2" />
      </svg>
    ),
  },
  {
    title: "궁합",
    href: "/fortune/compatibility",
    bg: "#FCECED",
    fg: "#C96978",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <path d="M12 20s-7-4.5-8.5-9A4.8 4.8 0 0 1 12 7a4.8 4.8 0 0 1 8.5 4C19 15.5 12 20 12 20Z" />
        <path d="M9.5 12.5 11.5 14l3.5-3.5" />
      </svg>
    ),
  },
  {
    title: "자녀운",
    href: "/fortune/children",
    bg: "#E8F4EC",
    fg: "#5B946F",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <circle cx="12" cy="12.5" r="7" />
        <path d="M12 5.5c.8-1.5 2.4-1.5 2.4 0" />
        <path d="M9.5 12h.01M14.5 12h.01" strokeWidth="2.4" />
        <path d="M9.8 15.2c1.2 1.1 3.2 1.1 4.4 0" />
      </svg>
    ),
  },
  {
    title: "고민 점괘",
    href: "/fortune/oracle",
    bg: "#F2ECFA",
    fg: "#8662B8",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <path d="M12 3.5c.7 4.4 2.6 6.3 7 7-4.4.7-6.3 2.6-7 7-.7-4.4-2.6-6.3-7-7 4.4-.7 6.3-2.6 7-7Z" />
        <circle cx="18.5" cy="5.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    title: "부적쇼핑몰",
    href: "/store",
    bg: "#FCECE8",
    fg: "#D06255",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <path d="M12 3.5v3M12 17.5v3" />
        <rect x="8.8" y="8.8" width="6.4" height="6.4" rx="1.2" transform="rotate(45 12 12)" />
        <path d="M6.5 9.2c-1.8 1.5-1.8 4.1 0 5.6M17.5 9.2c1.8 1.5 1.8 4.1 0 5.6" />
        <path d="M10 18.5 9 21M14 18.5 15 21" />
      </svg>
    ),
  },
  {
    title: "만세력",
    href: "/fortune/manseryeok",
    bg: "#E7F4F6",
    fg: "#458B9A",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M8 3v3.5M16 3v3.5M3.5 9.8h17" />
        <path d="M7.5 13.5h4M7.5 16.8h9M14.5 13.5h2" />
      </svg>
    ),
  },
];

function extractTodayPreview(raw: unknown): TodayPreview | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const scoreRaw =
    obj.overallScore ??
    obj.score ??
    obj.fortuneScore ??
    (obj.summary && typeof obj.summary === "object"
      ? (obj.summary as Record<string, unknown>).score
      : null);
  const parsedScore = typeof scoreRaw === "number" ? Math.round(scoreRaw) : Number(scoreRaw);
  const score = Number.isFinite(parsedScore) && parsedScore > 0 && parsedScore <= 100 ? parsedScore : null;

  const headline = String(
    obj.headline || obj.title || obj.coreSentence || obj.oneLineSummary || "",
  ).trim();
  const subline = String(
    obj.subHeadline || obj.shortAdvice || obj.advice || obj.summaryText || "",
  ).trim();

  if (!headline && score === null) return null;
  return {
    score,
    headline: headline || "오늘의 흐름이 준비되었어요",
    subline: subline || "오늘 하루의 운세와 행운 포인트를 자세히 확인해보세요.",
  };
}

export default function MobileHomeView() {
  const [supabase] = useState(() => createClient());
  const [displayName, setDisplayName] = useState("방문자");
  const [hasChart, setHasChart] = useState(false);
  const [todayLabel, setTodayLabel] = useState("");
  const [todayPreview, setTodayPreview] = useState<TodayPreview>({
    score: null,
    headline: "새로운 가능성이 열리는 날",
    subline: "서두르기보다 차분하게 하루의 흐름을 살펴보세요.",
  });

  useEffect(() => {
    setTodayLabel(formatKoreanToday());
    let cancelled = false;

    async function hydrateMobileHome() {
      try {
        const [{ data: userData }, activeEntry] = await Promise.all([
          supabase.auth.getUser().catch(() => ({ data: { user: null } })),
          loadActiveSajuChart({}).catch(() => null),
        ]);
        if (cancelled) return;

        const user = userData?.user;
        const chartName = activeEntry?.birthProfile?.profileName?.trim();
        const metaName =
          (user?.user_metadata?.full_name as string | undefined)?.trim() ||
          (user?.user_metadata?.name as string | undefined)?.trim() ||
          (user?.user_metadata?.nickname as string | undefined)?.trim() ||
          "";
        const emailPrefix = user?.email ? user.email.split("@")[0] : "";

        const resolvedName =
          (chartName && chartName !== "내 사주" && chartName !== "다른 사람" ? chartName : "") ||
          metaName ||
          emailPrefix ||
          "방문자";

        setDisplayName(resolvedName);
        if (activeEntry?.chartId) {
          setHasChart(true);

          const todayKey = getTodayKstDateKey();
          const { data: cachedRows } = await supabase
            .from("saju_interpretations")
            .select("period_key, content_json")
            .eq("chart_id", activeEntry.chartId)
            .eq("generation_status", "completed")
            .ilike("period_key", `%${todayKey}%`)
            .order("created_at", { ascending: false })
            .limit(3);

          if (!cancelled && Array.isArray(cachedRows) && cachedRows.length > 0) {
            for (const row of cachedRows) {
              const parsed = extractTodayPreview(row.content_json);
              if (parsed) {
                setTodayPreview(parsed);
                break;
              }
            }
          }
        }
      } catch {
        // 초기 방문 시 기본 안내 유지
      }
    }

    void hydrateMobileHome();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const ringScore = todayPreview.score ?? 80;
  const radius = 31;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - ringScore / 100);

  return (
    <div className="min-h-screen bg-white text-[#141D2F]">
      {/* 모바일 상단 앱 헤더 (공식 로고 연결: /brand/unseinsight-starlight.png) */}
      <header className="sticky top-0 z-30 flex h-[56px] items-center justify-between border-b border-[#F0F2F6] bg-white/95 px-4 backdrop-blur-md">
        <div className="flex items-center gap-1">
          <Link href="/home" className="flex items-center" aria-label="운세인사이트 홈">
            <img
              src="/brand/unseinsight-starlight.png"
              alt="운세인사이트"
              className="h-[32px] w-auto object-contain mix-blend-multiply"
            />
          </Link>
          
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href="/fortune/talisman"
            aria-label="내 부적함 및 알림"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#2C3649] active:bg-[#F3F5F9]"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]">
              <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
          </Link>
          <Link
            href="/mypage"
            aria-label="마이페이지"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#2C3649] active:bg-[#F3F5F9]"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]">
              <circle cx="12" cy="12" r="9.5" />
              <circle cx="12" cy="9.5" r="3" />
              <path d="M6.8 18.8a6 6 0 0 1 10.4 0" />
            </svg>
          </Link>
        </div>
      </header>

      <main className="w-full pb-6">
        {/* 인사말 & 사주 변경 */}
        <section className="mx-auto flex max-w-[520px] items-start justify-between gap-2 px-4 pt-3.5 pb-3">
          <div>
            <h1 className="text-[21px] font-extrabold leading-tight tracking-[-0.03em] text-[#141D2F]">
              {displayName}님, 안녕하세요.
            </h1>
            <p className="mt-1 text-[13.5px] font-medium text-[#707B8C]">
              {todayLabel || "오늘의 흐름을 확인해보세요"}
            </p>
          </div>
          <Link
            href="/saju/input"
            className="mt-1 inline-flex shrink-0 items-center gap-0.5 text-[14px] font-medium text-[#5A6578] active:text-[#141D2F]"
          >
            <span>{hasChart ? "사주 변경" : "사주 입력"}</span>
            <span aria-hidden="true" className="text-[16px] leading-none">›</span>
          </Link>
        </section>

        {/* 풀블리드 용 히어로 배너 (좌우 끝까지 꽉 찬 직각 배너 + 용 얼굴 중심 + 무료 사주 보기 노란 버튼) */}
        <section className="relative w-full overflow-hidden bg-[#0E1E3A]" style={{ minHeight: "172px" }}>
          <video
            autoPlay
            loop
            muted
            playsInline
            poster="/brand/dragon-hero/poster.webp"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[66%_32%]"
          >
            <source src="/brand/dragon-hero/loop.mp4" type="video/mp4" />
          </video>
          <VipMoonPortal />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, rgba(11, 24, 49, 0.90) 0%, rgba(11, 24, 49, 0.68) 36%, rgba(11, 24, 49, 0.16) 56%, rgba(11, 24, 49, 0) 74%)",
            }}
          />
          <div className="relative z-10 mx-auto flex min-h-[172px] max-w-[520px] flex-col justify-center px-5 py-5 pr-[46%]">
            <p className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#E4C988]">
              나를 이해하는 시간
            </p>
            <h2 className="mt-1 text-[20px] font-extrabold leading-[1.3] tracking-[-0.03em] text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]">
              내 삶의 흐름을
              <br />
              살펴보세요
            </h2>
            <div className="mt-3.5">
              <Link
                href={FREE_SAJU_HREF}
                className="inline-flex items-center justify-center rounded-full bg-[#F6C84C] px-4 py-2 text-[13.5px] font-extrabold text-[#10203D] shadow-[0_4px_14px_rgba(246,200,76,0.35)] transition active:scale-95 hover:bg-[#F9D263]"
              >
                무료 사주 보기
              </Link>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[520px] px-4">
          {/* 나의 운세 5x2 아이콘 그리드 (기존 아이콘 디자인 그대로 유지) */}
          <section className="mt-5" aria-labelledby="mobile-my-fortune-heading">
            <h2
              id="mobile-my-fortune-heading"
              className="text-[18px] font-extrabold tracking-[-0.03em] text-[#141D2F]"
            >
              나의 운세
            </h2>
            <div className="mt-3 grid grid-cols-5 gap-x-1.5 gap-y-3.5">
              {MENU_TILES.map((item) => (
                <Link
                  key={item.title}
                  href={item.href}
                  className="group flex flex-col items-center text-center transition active:scale-95"
                >
                  <span
                    className="flex h-[54px] w-[54px] items-center justify-center rounded-[16px]"
                    style={{ backgroundColor: item.bg, color: item.fg }}
                  >
                    {item.icon}
                  </span>
                  <span className="mt-1.5 whitespace-nowrap text-[11.5px] font-semibold tracking-[-0.03em] text-[#283244]">
                    {item.title}
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* 도사님과 1:1 맞춤 상담 전용 와이드 배너 */}
          <section className="mt-5" aria-label="도사님과 1:1 상담">
            <Link
              href="/consult/general"
              className="relative flex items-center justify-between gap-3 overflow-hidden rounded-[20px] bg-gradient-to-r from-[#0E1B33] via-[#15284B] to-[#1E3560] px-4 py-4 text-white shadow-[0_8px_22px_rgba(14,27,51,0.16)] transition active:scale-[0.99]"
            >
              <div
                className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full opacity-30 blur-2xl"
                style={{ background: "radial-gradient(circle, #F6C84C 0%, transparent 70%)" }}
              />
              <div className="relative z-10 min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F4D992]/35 bg-[#F4D992]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#F4D992]">
                  1:1 프리미엄 상담
                </span>
                <h3 className="mt-1.5 text-[16.5px] font-extrabold tracking-[-0.02em] text-white">
                  도사님과 1:1 맞춤 상담
                </h3>
                <p className="mt-0.5 truncate text-[12.5px] text-white/75">
                  내 만세력을 보며 고민을 깊이 풀어드려요
                </p>
              </div>
              <span className="relative z-10 inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F6C84C] px-3.5 py-2 text-[12.5px] font-extrabold text-[#10203D] shadow-sm">
                <span>상담하기</span>
                <span aria-hidden="true">→</span>
              </span>
            </Link>
          </section>

          <hr className="my-5 border-0 border-t border-[#F0F2F6]" />

          {/* 오늘의 운세 요약 카드 */}
          <section aria-labelledby="mobile-today-heading">
            <div className="flex items-center justify-between">
              <h2
                id="mobile-today-heading"
                className="text-[18px] font-extrabold tracking-[-0.03em] text-[#141D2F]"
              >
                오늘의 운세
              </h2>
              <Link
                href="/fortune/today"
                className="inline-flex items-center gap-0.5 text-[14px] font-medium text-[#5A6578]"
              >
                <span>자세히 보기</span>
                <span aria-hidden="true" className="text-[16px] leading-none">›</span>
              </Link>
            </div>

            <Link
              href="/fortune/today"
              className="mt-3 flex items-center gap-4 rounded-[18px] bg-[#F5F6FA] px-4 py-4 transition active:bg-[#ECEFF7]"
            >
              <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center">
                <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="38"
                    cy="38"
                    r={radius}
                    fill="none"
                    stroke="#E4E7EE"
                    strokeWidth="6.5"
                  />
                  <circle
                    cx="38"
                    cy="38"
                    r={radius}
                    fill="none"
                    stroke="#C9A25B"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[20px] font-extrabold leading-none text-[#1D2B44]">
                    {todayPreview.score !== null ? todayPreview.score : "오늘"}
                  </span>
                  <span className="mt-1 text-[10px] font-semibold text-[#6F7B8F]">
                    운세 지수
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[16px] font-extrabold tracking-[-0.02em] text-[#141D2F]">
                  {todayPreview.headline}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-[1.48] text-[#5B6678]">
                  {todayPreview.subline}
                </p>
              </div>
            </Link>
          </section>

          {/* 별빛 소원나무 배너 */}
          <section className="mt-4">
            <Link
              href="/fortune/wish-box"
              className="relative block overflow-hidden rounded-[20px] bg-[#10272B] shadow-[0_6px_18px_rgba(16,39,43,0.16)] transition active:scale-[0.99]"
              style={{ minHeight: "126px" }}
            >
              <img
                src="/images/mobile/wish-tree.png"
                alt="별빛 소원나무"
                className="pointer-events-none absolute inset-y-0 right-0 h-full w-[58%] object-cover object-center"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(90deg, #10272B 0%, #10272B 44%, rgba(16,39,43,0.72) 60%, rgba(16,39,43,0.06) 100%)",
                }}
              />
              <div className="relative z-10 flex h-full flex-col justify-between p-5 pr-[42%]">
                <div>
                  <h2 className="text-[19px] font-extrabold tracking-[-0.03em] text-[#F4D992]">
                    별빛 소원나무
                  </h2>
                  <p className="mt-1.5 text-[13px] font-medium leading-[1.45] text-white/95">
                    당신의 소원을 별에 담아보세요.
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-[14px] font-bold text-[#F4D992]">
                  소원 걸기 <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>
          </section>
        </div>
      </main>
    </div>
  );
}