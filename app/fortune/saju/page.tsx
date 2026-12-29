"use client";

import SajuOverviewSection from "@/app/components/saju/SajuOverviewSection";
import SeolhwaBottomPromptBar from "@/app/components/fortune/SeolhwaBottomPromptBar";

export default function SajuTotalPage() {
  return (
    <>
      <SajuOverviewSection />
      <div className="mx-auto w-full max-w-[1040px] px-4 pb-28 sm:px-6 sm:pb-16">
        <SeolhwaBottomPromptBar
          serviceKey="saju"
          title="사주총평, 설화에게 바로 물어보세요"
          subtitle="타고난 기질이나 대운 흐름 중 더 궁금한 점을 적으면 설화 상담창으로 바로 이어져요."
          placeholder="예: 내 사주에서 가장 살려야 할 강점은 뭐예요?"
          quickExamples={[
            "내 가장 큰 강점은 뭐예요?",
            "지금 시기 특히 주의할 점은?",
          ]}
        />
      </div>
    </>
  );
}
