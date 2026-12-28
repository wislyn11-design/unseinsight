"use client";

import "@/app/styles/fortune-typography.css";

import type { ReactNode } from "react";
import { useState } from "react";
import { Menu } from "lucide-react";

import FortuneSidebar from "@/app/components/fortune/FortuneSidebar";
import FortuneAccessGate from "@/app/components/fortune/FortuneAccessGate";
import SeolhwaGuideChat from "@/app/components/fortune/SeolhwaGuideChat";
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
      {/* 상단 고정 헤더만 최상단에 배치 → 1:1 상담 · 쇼핑몰과 정확히 같은 높이(101px)에서 왼쪽 메뉴 시작 */}
      <div className="fortune-header-shell z-40 shrink-0 bg-white">
        <SiteHeader onUserChange={() => {}} />
      </div>

      {/* 맨 왼쪽 고정 접이식 사이드바(72px ↔ 368px) + 우측 영역(안쪽 상단 사주 선택 바 + 본문 스크롤) */}
      <div className="flex min-h-0 flex-1 overflow-hidden bg-white">
        <FortuneSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onToggle={() => setSidebarOpen((open) => !open)}
          mode="fill"
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white">
          {/* 사주 선택 바를 왼쪽 메뉴 오른쪽 안쪽 영역으로 이동 */}
          <div className="fortune-mobile-subbar z-20 flex shrink-0 items-center gap-2 border-b border-[#edf1f7] bg-white px-3.5 py-2 md:block md:border-0 md:p-0">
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

          <div
            id="fortune-content"
            className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-white"
          >
            <div
              className="fortune-main-shell mx-auto w-full"
              style={{
                maxWidth: "1840px",
                paddingLeft: "clamp(20px, 3vw, 56px)",
                paddingRight: "clamp(20px, 3vw, 56px)",
              }}
            >
              <main className="min-w-0 flex-1">
                <FortuneAccessGate>
                  <div key={switchVersion}>{children}</div>
                  <SeolhwaGuideChat />
                </FortuneAccessGate>
              </main>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
