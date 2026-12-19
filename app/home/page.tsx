"use client";

import Link from "next/link";
import DragonHero from "./DragonHero";
import HomePrewarmer from "./HomePrewarmer";
import { type ReactNode, useEffect, useState } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { loadActiveSajuChart, readPendingSajuChart, clearPendingSajuChart, persistActiveSajuChart, clearPendingFortunePath } from "@/app/lib/saju/chart-storage";
import { SiteHeader } from "@/app/components/layout/site-header";



type IconProps = { className?: string };


function LogoIcon({ className = "h-6 w-6" }: IconProps) {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="unse-logo-gradient"
            x1="8"
            y1="6"
            x2="40"
            y2="43"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#7C6CFF" />
            <stop offset="1" stopColor="#526FF2" />
          </linearGradient>
  
          <filter
            id="unse-logo-shadow"
            x="-30%"
            y="-30%"
            width="160%"
            height="170%"
          >
            <feDropShadow
              dx="0"
              dy="5"
              stdDeviation="4"
              floodColor="#6674F4"
              floodOpacity="0.3"
            />
          </filter>
        </defs>
  
        <circle
          cx="24"
          cy="22"
          r="19"
          fill="url(#unse-logo-gradient)"
          filter="url(#unse-logo-shadow)"
        />
  
        <path
          d="M24 10.5C24.8 16.2 27.8 19.2 33.5 20C27.8 20.8 24.8 23.8 24 29.5C23.2 23.8 20.2 20.8 14.5 20C20.2 19.2 23.2 16.2 24 10.5Z"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
  
        <path
          d="M13.5 27.5C17.5 25.7 21.7 26 25.7 28.2"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
  
        <circle cx="12.5" cy="28.2" r="2.1" fill="white" />
        <circle cx="33.8" cy="13.5" r="1.8" fill="white" />
      </svg>
    );
  }



function CalendarIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><rect x="8" y="11" width="32" height="29" rx="5"/><path d="M16 7v8M32 7v8M8 20h32"/><path d="M16 27h3M25 27h3M16 34h3M25 34h3"/></svg>;
}

function ClipboardIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><rect x="10" y="10" width="28" height="33" rx="4"/><path d="M19 10V7h10v3M18 24h3M27 24h5M18 32h3M27 32h5"/><rect x="17" y="7" width="14" height="7" rx="3" fill="white"/></svg>;
}

function ChartIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M8 40h34M13 40V29h7v11M25 40V22h7v18M37 40V14h7v26M11 23c9-1 18-5 27-15"/><path d="M31 8h7v7"/></svg>;
}

function ChildIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><circle cx="24" cy="15" r="7"/><path d="M14 42v-7c0-7 4.5-12 10-12s10 5 10 12v7M16 29 8 35M32 29l8 6M20 42v-8M28 42v-8"/><path d="M21 15h.1M27 15h.1M21 19c1.8 1.5 4.2 1.5 6 0"/></svg>;
}

function FaceIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><rect x="10" y="7" width="28" height="34" rx="14"/><path d="M18 21h.1M30 21h.1M23 23l-1 4h3M19 32c2.7 2 7.3 2 10 0"/></svg>;
}

function BriefcaseIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><rect x="7" y="14" width="34" height="25" rx="5"/><path d="M17 14v-3.5A3.5 3.5 0 0 1 20.5 7h7A3.5 3.5 0 0 1 31 10.5V14"/><path d="M7 24.5h34"/><path d="M21 24.5v3.5h6v-3.5"/></svg>;
}

function ConsultationIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M13 10h22a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H21l-9 7v-7a6 6 0 0 1-5-6V16a6 6 0 0 1 6-6Z"/><path d="M15 20h18M15 26h11"/></svg>;
}

function HeartIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M40 11.8a10 10 0 0 0-14.2 0L24 13.6l-1.8-1.8A10 10 0 0 0 8 26l2 2 14 13 14-13 2-2a10 10 0 0 0 0-14.2Z"/></svg>;
}

function PeopleIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><circle cx="17" cy="16" r="7"/><circle cx="34" cy="17" r="6"/><path d="M5 40v-3a12 12 0 0 1 24 0v3M29 27h3a10 10 0 0 1 10 10v3"/></svg>;
}

function DocumentIcon({ className = "h-12 w-12" }: IconProps) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M12 5h19l8 8v30H12z"/><path d="M31 5v9h8"/><path d="M18 23h14M18 29h14M18 35h10"/></svg>;
}


type ServiceItem = {
  title: string;
  description: string;
  href: string | null;
  icon: ReactNode;
  color: string;
  badge?: string;
};
const services: ServiceItem[] = [
  { title:"오늘의운세", description:"하루의 흐름을\n한눈에 확인하세요", href:"/fortune/today", icon:<CalendarIcon/>, color:"text-[#2873e6]" },
  
  {
    title: "사주총평",
    description: "나의 성향과 운세 흐름을\n종합적으로 분석해드려요",
    href: "/fortune/saju",
    icon: <ClipboardIcon />,
    color: "text-[#183f9e]",
    badge: "추천"
  },
  
  { title:"재물운", description:"재물 흐름과 기회를\n미리 살펴보세요", href:"/fortune/wealth", icon:<ChartIcon/>, color:"text-[#2774dd]" },
  { title:"자녀운", description:"자녀와의 인연과 성장의\n흐름을 살펴보세요", href:"/fortune/children", icon:<ChildIcon/>, color:"text-[#4d77df]" },
  { title:"궁합", description:"두 사람의 조화와\n궁합을 확인해보세요", href:"/fortune/compatibility", icon:<PeopleIcon/>, color:"text-[#3177db]" },
  { title:"직업운", description:"나에게 맞는 일과 이직·취업\n커리어 흐름을 살펴보세요", href:"/fortune/career", icon:<BriefcaseIcon/>, color:"text-[#1e45a8]" },
  { title:"토정비결", description:"다가오는 한 해의 흐름을\n미리 준비하세요", href:"/fortune/tojeong/2027", icon:<DocumentIcon/>, color:"text-[#2873df]" },
  { title:"1:1운세상담", description:"운세에 대한 고민을\n상담으로 풀어보세요", href:"/consult/general", icon:<ConsultationIcon/>, color:"text-[#4d67ba]" },
];
export default function HomePage() {
  const [supabase] = useState(() => createClient());
  const [loginReturnStatus, setLoginReturnStatus] = useState<"idle" | "loading" | "error">("idle");
  const [loginReturnError, setLoginReturnError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("login") !== "complete") return;
    let cancelled = false;

    const restoreMemberChart = async () => {
      setLoginReturnStatus("loading");
      setLoginReturnError("");
      try {
        const { data, error } = await supabase.auth.getUser();
        if (cancelled) return;
        if (error || !data?.user) {
          throw new Error("로그인 상태를 확인하지 못했습니다. 다시 시도해주세요.");
        }

        const pending = readPendingSajuChart();
        if (pending) {
          const saved = await persistActiveSajuChart(pending);
          if (!saved.saved) throw new Error("입력한 사주를 저장하지 못했습니다. 다시 시도해주세요.");
          if (cancelled) return;
        }
        await loadActiveSajuChart({ forceRemote: true, requireAuthenticated: true });
        if (cancelled) return;
        clearPendingSajuChart();
        clearPendingFortunePath();
        sessionStorage.removeItem("unseinsight:free-reading-return-home:v1");

        // 저장된 사주 복원이 끝난 뒤에만 메인 화면을 표시합니다.
        const url = new URL(window.location.href);
        url.searchParams.delete("login");
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
        setLoginReturnStatus("idle");
      } catch (error) {
        if (cancelled) return;
        setLoginReturnError(error instanceof Error ? error.message : "저장된 사주를 불러오지 못했습니다.");
        setLoginReturnStatus("error");
      }
    };

    void restoreMemberChart();
    return () => { cancelled = true; };
  }, [supabase, retryCount]);

  if (loginReturnStatus !== "idle") {
    return <div className="min-h-screen bg-white text-[#071536]">
      <SiteHeader />
      <main className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6 lg:px-10" aria-busy={loginReturnStatus === "loading"}>
        {loginReturnStatus === "loading" ? (
          <p role="status" className="text-[#536078]">저장된 사주를 불러오고 있습니다…</p>
        ) : (
          <div role="alert">
            <p className="text-[#536078]">{loginReturnError}</p>
            <button type="button" onClick={() => setRetryCount((count) => count + 1)} className="mt-5 rounded-xl bg-[#2862e3] px-5 py-3 font-bold text-white">다시 불러오기</button>
          </div>
        )}
      </main>
    </div>;
  }

  return <div className="min-h-screen bg-white pb-[calc(80px+env(safe-area-inset-bottom))] text-[#071536] lg:pb-0">
    <SiteHeader />

    <main>
      <HomePrewarmer />
      <DragonHero />

      <section id="services" className="bg-white px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <div className="mx-auto max-w-[1400px]">
          <h2 className="text-[20px] font-extrabold tracking-[-.035em] sm:text-[27px]">가장 많이 찾는 운세</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-5 lg:grid-cols-4">
            {services.map((service) => {
              const comingSoon = service.href === null;
              const badge = comingSoon ? "준비중" : service.badge;
              const cardClassName = `group relative flex min-h-[172px] min-w-0 flex-col items-center justify-center rounded-[14px] border bg-white px-2 py-5 sm:min-h-[248px] sm:px-4 sm:py-6 text-center transition ${comingSoon ? "cursor-not-allowed border-[#d8e0ed] bg-[#fbfcfe]" : badge ? "border-[#2862e3] shadow-[0_8px_23px_rgba(47,91,193,.09)] hover:-translate-y-1 hover:shadow-lg" : "border-[#d8e0ed] hover:-translate-y-1 hover:shadow-lg"}`;
              const cardContent = (
                <>
                  {badge && (
                    <span className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-[10px] sm:right-3 sm:top-3 sm:px-2.5 sm:py-1 sm:text-xs font-bold ${comingSoon ? "bg-[#eef1f6] text-[#778295]" : "bg-[#2862e3] text-white"}`}>
                      {badge}
                    </span>
                  )}
                  <span className={`[&>svg]:h-8 [&>svg]:w-8 sm:[&>svg]:h-12 sm:[&>svg]:w-12 ${comingSoon ? "text-[#9aa8bc]" : service.color}`}>{service.icon}</span>
                  <h3 className={`mt-3 text-[16px] font-extrabold sm:mt-5 sm:text-[21px] tracking-[-.035em] ${comingSoon ? "text-[#667085]" : ""}`}>{service.title}</h3>
                  <p className="mt-2 whitespace-pre-line break-keep text-[12px] leading-5 sm:mt-3 sm:text-[14px] sm:leading-6 text-[#536078]">{service.description}</p>
                </>
              );

              if (service.href === null) {
                return (
                  <div key={service.title} className={cardClassName} aria-disabled="true" title={`${service.title} (준비중)`}>
                    {cardContent}
                  </div>
                );
              }

              return (
                <Link href={service.href} key={service.title} className={cardClassName}>
                  {cardContent}
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </main>
    <footer className="border-t border-[#e5e9f2] bg-[#f7f8fb] px-4 py-7 sm:px-6 lg:px-10" aria-label="회사 정보">
      <div className="mx-auto max-w-[1400px]">
        <p className="text-[14px] font-bold text-[#344054]">(주)운세인사이트</p>
        <dl className="mt-3 grid gap-y-1 text-[12px] leading-6 text-[#667085] sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-3">
          <div className="flex gap-2"><dt>대표이사:</dt><dd /></div>
          <div className="flex gap-2"><dt>주소:</dt><dd /></div>
          <div className="flex gap-2"><dt>사업자등록증:</dt><dd /></div>
          <div className="flex gap-2"><dt>통신판매업신고:</dt><dd /></div>
          <div className="flex gap-2"><dt>대표전화:</dt><dd /></div>
          <div className="flex gap-2"><dt>이메일:</dt><dd /></div>
        </dl>
      </div>
    </footer>
    <nav aria-label="모바일 하단 메뉴" className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e5e9f2] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="mx-auto grid max-w-[640px] grid-cols-3 px-2 py-2">
        <Link href="/fortune/oracle" className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg text-[12px] font-medium text-[#344054] hover:bg-[#f3f6ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2862e3]">
          <ClipboardIcon className="h-6 w-6 text-[#526ff2]" />
          고민 점괘
        </Link>
        <Link href="/fortune/wish-box" className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg text-[12px] font-medium text-[#344054] hover:bg-[#f3f6ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2862e3]">
          <HeartIcon className="h-6 w-6 text-[#526ff2]" />
          소원함
        </Link>
        <Link href="/fortune/manseryeok" className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg text-[12px] font-medium text-[#344054] hover:bg-[#f3f6ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2862e3]">
          <CalendarIcon className="h-6 w-6 text-[#526ff2]" />
          만세력
        </Link>
      </div>
    </nav>
  </div>;
}
