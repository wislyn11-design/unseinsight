"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type TabItem = {
  key: string;
  label: string;
  href: string;
  match: (pathname: string) => boolean;
};

const TABS: TabItem[] = [
  {
    key: "home",
    label: "홈",
    href: "/home",
    match: (p) => p === "/home",
  },
  {
    key: "fortune",
    label: "운세",
    href: "/fortune/saju",
    match: (p) =>
      p.startsWith("/fortune/") &&
      !p.startsWith("/fortune/wish-box") &&
      !p.startsWith("/fortune/consultation"),
  },
  {
    key: "consult",
    label: "상담",
    href: "/consult",
    match: (p) => p.startsWith("/consult") || p.startsWith("/fortune/consultation"),
  },
  {
    key: "wish",
    label: "소원함",
    href: "/fortune/wish-box",
    match: (p) => p.startsWith("/fortune/wish-box"),
  },
  {
    key: "mypage",
    label: "마이페이지",
    href: "/mypage",
    match: (p) => p.startsWith("/mypage") || p.startsWith("/store"),
  },
];

function TabIcon({ name, active }: { name: string; active: boolean }) {
  const colorClass = active ? "text-[#DF8A28]" : "text-[#6B7684]";
  const strokeWidth = active ? 2.1 : 1.75;

  switch (name) {
    case "home":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={`h-[22px] w-[22px] ${colorClass}`} aria-hidden="true">
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5.5 9.5V20a1 1 0 0 0 1 1H10v-5.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V21h3.5a1 1 0 0 0 1-1V9.5" />
        </svg>
      );
    case "fortune":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={`h-[22px] w-[22px] ${colorClass}`} aria-hidden="true">
          <path d="M6 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2Z" />
          <path d="M8.5 9h6M8.5 13h6M8.5 17h3.5" />
          <path d="M18 8h1.5a1.5 1.5 0 0 1 0 3H18" />
        </svg>
      );
    case "consult":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={`h-[22px] w-[22px] ${colorClass}`} aria-hidden="true">
          <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7A8.38 8.38 0 0 1 4 11.5a8.5 8.5 0 1 1 17 0Z" />
        </svg>
      );
    case "wish":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={`h-[22px] w-[22px] ${colorClass}`} aria-hidden="true">
          <path d="m12 3 2.75 5.58 6.15.9-4.45 4.34 1.05 6.13L12 17.05 6.5 19.95l1.05-6.13L3.1 9.48l6.15-.9L12 3Z" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={`h-[22px] w-[22px] ${colorClass}`} aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
        </svg>
      );
  }
}

export default function MobileBottomNav() {
  const pathname = usePathname() || "";

  if (
    pathname === "/" ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/supabase-test") ||
    pathname.startsWith("/saju/input")
  ) {
    return null;
  }

  return (
    <>
      <div className="h-[72px] shrink-0 md:hidden" aria-hidden="true" />
      <nav
        aria-label="모바일 하단 메뉴"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#ECEFF4] bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="mx-auto grid max-w-[520px] grid-cols-5 px-1 pt-1.5 pb-1.5">
          {TABS.map((tab) => {
            const active = tab.match(pathname);
            return (
              <Link
                key={tab.key}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl transition active:scale-95"
              >
                <TabIcon name={tab.key} active={active} />
                <span
                  className={`text-[11px] leading-none tracking-[-0.02em] ${
                    active ? "font-bold text-[#DF8A28]" : "font-medium text-[#6B7684]"
                  }`}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
