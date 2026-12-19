"use client";

export default function UnseinsightBrandLogo({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* 북극성(Polaris) 다면 블루-앰버 엠블럼 */}
      <svg
        width={compact ? 30 : 34}
        height={compact ? 30 : 34}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_3px_8px_rgba(33,88,220,0.22)]"
      >
        <defs>
          <linearGradient id="uiLogoBg" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1b44b8" />
            <stop offset="100%" stopColor="#2d68f2" />
          </linearGradient>
          <linearGradient id="uiLogoStar" x1="20" y1="7" x2="20" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#ffdca8" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#uiLogoBg)" />
        <path
          d="M20 7.5L23.1 16.9L32.5 20L23.1 23.1L20 32.5L16.9 23.1L7.5 20L16.9 16.9L20 7.5Z"
          fill="url(#uiLogoStar)"
        />
        <circle cx="20" cy="20" r="2.2" fill="#1b44b8" />
      </svg>

      <span className="flex flex-col leading-none">
        <span
          className="font-extrabold tracking-[-0.04em] text-[#0f1f3d]"
          style={{
            fontSize: compact ? "18px" : "20.5px",
            fontFamily:
              '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, sans-serif',
          }}
        >
          운세<span className="text-[#2158dc]">인사이트</span>
        </span>
        {!compact && (
          <span className="mt-0.5 text-[9.5px] font-bold tracking-[0.16em] text-[#7588a8]">
            UNSEINSIGHT
          </span>
        )}
      </span>
    </span>
  );
}
