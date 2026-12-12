"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  ACTIVE_SAJU_CLEARED_EVENT,
  SAJU_LIST_UPDATED_EVENT,
  loadSajuChartById,
  loadSajuChartList,
  readActiveSajuChart,
  type SavedSajuSummary,
} from "@/app/lib/saju/chart-storage";

// 독립 선택 UI를 쓰는 페이지는 상단 공통 전환 바를 숨깁니다.
const HIDDEN_PREFIXES = [
  "/fortune/manseryeok",
  "/fortune/compatibility",
  "/fortune/children",
  "/fortune/consultation",
  "/fortune/wish-box",
];

type ActiveSajuSwitcherProps = {
  onSwitch: (chartId: string) => void;
};

export default function ActiveSajuSwitcher({ onSwitch }: ActiveSajuSwitcherProps) {
  const pathname = usePathname() || "";
  const hidden = HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  const [items, setItems] = useState<SavedSajuSummary[]>([]);
  const [activeChartId, setActiveChartId] = useState("");
  const [switchingId, setSwitchingId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (hidden) return;
    let cancelled = false;
    const controller = new AbortController();

    const syncList = async () => {
      try {
        const local = readActiveSajuChart();
        if (local?.chartId) setActiveChartId(local.chartId);
        const { items: fetched } = await loadSajuChartList(controller.signal);
        if (cancelled) return;
        setItems(fetched);
        setActiveChartId((current) => {
          if (current && fetched.some((item) => item.chartId === current)) return current;
          return fetched[0]?.chartId || "";
        });
      } catch {
        // 로그인 전이거나 일시적 네트워크 오류 시 조용히 대기
      }
    };

    const onActiveChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ chartId?: string }>).detail;
      if (detail?.chartId) setActiveChartId(detail.chartId);
    };

    const onCleared = () => setActiveChartId("");
    const onListUpdated = () => void syncList();

    void syncList();
    window.addEventListener(ACTIVE_SAJU_CHANGED_EVENT, onActiveChanged);
    window.addEventListener(ACTIVE_SAJU_CLEARED_EVENT, onCleared);
    window.addEventListener(SAJU_LIST_UPDATED_EVENT, onListUpdated);

    return () => {
      cancelled = true;
      controller.abort();
      window.removeEventListener(ACTIVE_SAJU_CHANGED_EVENT, onActiveChanged);
      window.removeEventListener(ACTIVE_SAJU_CLEARED_EVENT, onCleared);
      window.removeEventListener(SAJU_LIST_UPDATED_EVENT, onListUpdated);
    };
  }, [hidden, pathname]);

  if (hidden || items.length === 0) return null;

  const handleSelect = async (item: SavedSajuSummary) => {
    if (switchingId || item.chartId === activeChartId) return;
    setSwitchingId(item.chartId);
    setError("");
    try {
      const entry = await loadSajuChartById(item.chartId, { makeActive: true });
      const nextId = entry.chartId || item.chartId;
      setActiveChartId(nextId);
      onSwitch(nextId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "사주 전환에 실패했습니다.");
    } finally {
      setSwitchingId("");
    }
  };

  return (
    <div
      className="sticky top-0 z-20 border-b border-[#e3eaf5] bg-white/95 backdrop-blur"
      aria-label="볼 사주 선택"
    >
      <div className="mx-auto flex w-full max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto pb-0.5">
          <span className="shrink-0 text-[14px] font-extrabold text-[#52627a]">
            사주 선택
          </span>
          <div className="flex items-center gap-2" role="tablist" aria-label="등록된 사주 목록">
            {items.map((item) => {
              const active = item.chartId === activeChartId;
              const loadingThis = switchingId === item.chartId;
              return (
                <button
                  key={item.chartId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={Boolean(switchingId)}
                  onClick={() => void handleSelect(item)}
                  className={[
                    "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-[15px] font-bold transition",
                    active
                      ? "border-[#2158dc] bg-[#2158dc] text-white shadow-sm shadow-[#2158dc]/20"
                      : "border-[#d4dfef] bg-[#f7faff] text-[#1c3259] hover:border-[#2158dc] hover:bg-[#edf3ff]",
                    switchingId && !loadingThis ? "opacity-60" : "",
                  ].join(" ")}
                >
                  <span>{item.profileName}</span>
                  <span
                    className={[
                      "rounded-full px-2 py-0.5 text-[12px] font-bold",
                      active ? "bg-white/20 text-white" : "bg-[#e5eefc] text-[#2852a8]",
                    ].join(" ")}
                  >
                    {loadingThis ? "전환 중…" : item.relationLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <Link
          href="/fortune/manseryeok"
          className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-[#cddaf0] bg-white px-4 py-1.5 text-[14px] font-bold text-[#1d4ec4] transition hover:bg-[#f0f5ff]"
        >
          + 사주 추가 · 관리
        </Link>
      </div>
      {error && (
        <p role="alert" className="mx-auto max-w-[1480px] px-4 pb-2.5 text-[14px] font-semibold text-red-600 sm:px-8">
          {error}
        </p>
      )}
    </div>
  );
}