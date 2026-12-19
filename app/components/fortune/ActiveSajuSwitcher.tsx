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

const HIDDEN_PREFIXES = [
  "/fortune/manseryeok",
  "/fortune/compatibility",
  "/fortune/children",
  "/fortune/consultation",
  "/fortune/wish-box",
  "/fortune/wallet",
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
      style={{
        position: "relative",
        zIndex: 30,
        borderBottom: "1px solid #e6edf7",
        backgroundColor: "#ffffff",
      }}
      aria-label="볼 사주 선택"
    >
      <div
        style={{
          marginLeft: "auto",
          marginRight: "auto",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          width: "100%",
          maxWidth: "1840px",
          paddingTop: "14px",
          paddingBottom: "14px",
          paddingLeft: "clamp(20px, 3vw, 56px)",
          paddingRight: "clamp(20px, 3vw, 56px)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            minWidth: 0,
            flex: 1,
            overflowX: "auto",
            padding: "2px 0",
          }}
        >
          <span
            style={{
              flexShrink: 0,
              fontSize: "18px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
              color: "#4c5e7a",
            }}
          >
            사주 선택
          </span>
          <div
            style={{ display: "flex", alignItems: "center", gap: "10px" }}
            role="tablist"
            aria-label="등록된 사주 목록"
          >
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
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    height: "44px",
                    padding: "0 18px",
                    borderRadius: "9999px",
                    border: active ? "1px solid #2158dc" : "1px solid #dce5f4",
                    backgroundColor: active ? "#2158dc" : "#f7faff",
                    color: active ? "#ffffff" : "#1e2f4d",
                    fontSize: "17.5px",
                    fontWeight: 700,
                    cursor: switchingId ? "wait" : "pointer",
                    opacity: switchingId && !loadingThis ? 0.55 : 1,
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                    boxShadow: active ? "0 4px 12px rgba(33, 88, 220, 0.22)" : "none",
                    transition: "all 0.15s ease",
                  }}
                >
                  <span>{item.profileName}</span>
                  <span
                    style={{
                      borderRadius: "9999px",
                      padding: "3px 9px",
                      fontSize: "14px",
                      fontWeight: 700,
                      lineHeight: 1.1,
                      backgroundColor: active ? "rgba(255,255,255,0.22)" : "#e7effd",
                      color: active ? "#ffffff" : "#355ba8",
                    }}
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
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: "44px",
            padding: "0 18px",
            borderRadius: "9999px",
            border: "1px solid #d5e1f4",
            backgroundColor: "#ffffff",
            color: "#2b4268",
            fontSize: "17px",
            fontWeight: 700,
            textDecoration: "none",
            flexShrink: 0,
            whiteSpace: "nowrap",
          }}
        >
          + 사주 추가 · 관리
        </Link>
      </div>
      {error && (
        <p
          role="alert"
          style={{
            margin: "0 auto",
            paddingBottom: "10px",
            maxWidth: "1840px",
            paddingLeft: "clamp(20px, 3vw, 56px)",
            paddingRight: "clamp(20px, 3vw, 56px)",
            fontSize: "15.5px",
            fontWeight: 600,
            color: "#dc2626",
          }}
        >
          {error}
        </p>
      )}
    </div>
  );
}
