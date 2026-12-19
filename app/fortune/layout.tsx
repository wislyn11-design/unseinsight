"use client";

import "@/app/styles/fortune-typography.css";

import type { ReactNode } from "react";
import { useState } from "react";
import { Menu } from "lucide-react";

import FortuneSidebar from "@/app/components/fortune/FortuneSidebar";
import FortuneAccessGate from "@/app/components/fortune/FortuneAccessGate";
import ActiveSajuSwitcher from "@/app/components/fortune/ActiveSajuSwitcher";
import { SiteHeader } from "@/app/components/layout/site-header";

type FortuneLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default function FortuneLayout({ children }: FortuneLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // 상단 사주 선택 바에서 다른 사람을 눌렀을 때만 하위 서비스 화면을 깔끔하게 다시 불러옵니다.
  const [switchVersion, setSwitchVersion] = useState(0);

  const handleSwitchSaju = () => {
    setSwitchVersion((prev) => prev + 1);
    const content = document.getElementById("fortune-content");
    content?.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden bg-white text-[#111f3c]"
      style={{
        fontFamily: "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* 상단 고정 헤더 + 가로 전체 사주 선택 바 (쇼핑몰과 동일한 1840px 정렬선) */}
      <div className="z-40 shrink-0 bg-white">
        <SiteHeader onUserChange={() => {}} />
        <ActiveSajuSwitcher onSwitch={handleSwitchSaju} />
      </div>

      {/* 모바일 전용 좌측 메뉴 열기 버튼 */}
      <button
        type="button"
        onClick={() => setSidebarOpen(true)}
        className="fixed left-3 top-[154px] z-40 grid h-12 w-12 place-items-center rounded-xl border border-[#dce4f0] bg-white text-[#263149] shadow-sm md:hidden"
        aria-label="운세 메뉴 펼치기"
      >
        <Menu className="h-6 w-6" aria-hidden="true" />
      </button>

      {/* 순백색 단일 스크롤 영역 안에 사이드바 + 본문을 쇼핑몰과 동일한 1840px 폭으로 배치 */}
      <div
        id="fortune-content"
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-white"
      >
        <div
          className="mx-auto flex w-full items-start gap-8 lg:gap-12"
          style={{
            maxWidth: "1840px",
            paddingLeft: "clamp(20px, 3vw, 56px)",
            paddingRight: "clamp(20px, 3vw, 56px)",
          }}
        >
          <FortuneSidebar
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            onToggle={() => setSidebarOpen((open) => !open)}
          />

          <main className="min-w-0 flex-1">
            <FortuneAccessGate>
              <div key={switchVersion}>{children}</div>
            </FortuneAccessGate>
          </main>
        </div>
      </div>
    </div>
  );
}
