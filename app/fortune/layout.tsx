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
      className="fortune-app-root flex h-dvh flex-col overflow-hidden bg-white text-[#111f3c]"
      style={{
        fontFamily: "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* 상단 고정 헤더 + 가로 전체 사주 선택 바 (PC 1840px 정렬 유지, 모바일은 앱 스타일 슬림 바) */}
      <div className="fortune-header-shell z-40 shrink-0 bg-white">
        <SiteHeader onUserChange={() => {}} />
        <div className="fortune-mobile-subbar flex items-center gap-2 border-b border-[#edf1f7] bg-white px-3.5 py-2 md:block md:border-0 md:p-0">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[#dce4f0] bg-[#f7f9fc] px-3 text-[13px] font-bold text-[#1e2f4d] active:bg-[#eaf0fa] md:hidden"
            aria-label="운세 메뉴 펼치기"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>메뉴</span>
          </button>
          <div className="min-w-0 flex-1">
            <ActiveSajuSwitcher onSwitch={handleSwitchSaju} />
          </div>
        </div>
      </div>

      {/* 순백색 단일 스크롤 영역 안에 사이드바 + 본문을 쇼핑몰과 동일한 1840px 폭으로 배치 */}
      <div
        id="fortune-content"
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-white"
      >
        <div
          className="fortune-main-shell mx-auto flex w-full items-start gap-8 lg:gap-12"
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
