"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  ACTIVE_SAJU_CLEARED_EVENT,
  SAJU_LIST_UPDATED_EVENT,
  loadSajuChartById,
  loadSajuChartList,
  readActiveSajuChart,
  readPreferredChartId,
  type SavedSajuSummary,
} from "@/app/lib/saju/chart-storage";

const HIDDEN_PREFIXES = [
  "/fortune/manseryeok",
  "/fortune/compatibility",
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
  const switchingRef = useRef(false);

  useEffect(() => {
    if (hidden) return;
    let cancelled = false;
    const controller = new AbortController();

    const syncList = async () => {
      try {
        const preferred = readActiveSajuChart()?.chartId || readPreferredChartId();
        if (preferred && !switchingRef.current) setActiveChartId(preferred);
        const { items: fetched } = await loadSajuChartList(controller.signal);
        if (cancelled) return;
        setItems(fetched);
        const latestPreferred = readActiveSajuChart()?.chartId || readPreferredChartId();
        setActiveChartId((current) => {
          if (switchingRef.current && current) return current;
          if (latestPreferred && fetched.some((item) => item.chartId === latestPreferred)) {
            return latestPreferred;
          }
          if (current && fetched.some((item) => item.chartId === current)) return current;
          return fetched[0]?.chartId || "";
        });
      } catch {
        // 로그인 전이거나 일시적 네트워크 오류 시 조용히 대기
      }
    };

    const onActiveChanged = (event: Event) => {
      if (switchingRef.current) return;
      const detail = (event as CustomEvent<{ chartId?: string }>).detail;
      if (detail?.chartId) setActiveChartId(detail.chartId);
    };

    const onCleared = () => {
      if (!switchingRef.current) setActiveChartId("");
    };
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
    if (switchingRef.current || switchingId || item.chartId === activeChartId) return;
    switchingRef.current = true;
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
      switchingRef.current = false;
      setSwitchingId("");
    }
  };

  return (
    <div className="unse-saju-switcher" aria-label="볼 사주 선택">
      <div className="unse-saju-switcher-inner">
        <div className="unse-saju-switcher-list-wrap">
          <span className="unse-saju-switcher-label">사주 선택</span>
          <div
            className="unse-saju-switcher-tabs"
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
                  className={`unse-saju-pill ${active ? "is-active" : ""}`}
                  style={{
                    cursor: switchingId ? "wait" : "pointer",
                    opacity: switchingId && !loadingThis ? 0.55 : 1,
                  }}
                >
                  <span>{item.profileName}</span>
                  <span className="unse-saju-pill-badge">
                    {loadingThis ? "전환 중…" : item.relationLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {pathname.startsWith("/fortune/children") ? (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("children:open-add-modal"))}
            className="unse-saju-manage-btn"
            style={{ cursor: "pointer" }}
          >
            <span className="hidden md:inline">+ 자녀사주 추가</span>
            <span className="md:hidden">+ 자녀 추가</span>
          </button>
        ) : (
          <Link href="/fortune/manseryeok" className="unse-saju-manage-btn">
            <span className="hidden md:inline">+ 사주 추가 · 관리</span>
            <span className="md:hidden">+ 추가</span>
          </Link>
        )}
      </div>
      {error && (
        <p role="alert" className="unse-saju-switcher-error">
          {error}
        </p>
      )}

      <style>{`
        .unse-saju-switcher {
          position: relative;
          z-index: 30;
          border-bottom: 1px solid #e6edf7;
          background-color: #ffffff;
        }
        .unse-saju-switcher-inner {
          margin-left: auto;
          margin-right: auto;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          width: 100%;
          max-width: 1840px;
          padding: 14px clamp(20px, 3vw, 56px);
        }
        .unse-saju-switcher-list-wrap {
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
          flex: 1;
          overflow-x: auto;
          padding: 2px 0;
          scrollbar-width: none;
        }
        .unse-saju-switcher-list-wrap::-webkit-scrollbar {
          display: none;
        }
        .unse-saju-switcher-label {
          flex-shrink: 0;
          font-size: 18px;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: #4c5e7a;
        }
        .unse-saju-switcher-tabs {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .unse-saju-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          height: 44px;
          padding: 0 18px;
          border-radius: 9999px;
          border: 1px solid #dce5f4;
          background-color: #f7faff;
          color: #1e2f4d;
          font-size: 17.5px;
          font-weight: 700;
          flex-shrink: 0;
          white-space: nowrap;
          transition: all 0.15s ease;
        }
        .unse-saju-pill.is-active {
          border-color: #2158dc;
          background-color: #2158dc;
          color: #ffffff;
          box-shadow: 0 4px 12px rgba(33, 88, 220, 0.22);
        }
        .unse-saju-pill-badge {
          border-radius: 9999px;
          padding: 3px 9px;
          font-size: 14px;
          font-weight: 700;
          line-height: 1.1;
          background-color: #e7effd;
          color: #355ba8;
        }
        .unse-saju-pill.is-active .unse-saju-pill-badge {
          background-color: rgba(255, 255, 255, 0.22);
          color: #ffffff;
        }
        .unse-saju-manage-btn {
          display: inline-flex;
          align-items: center;
          height: 44px;
          padding: 0 18px;
          border-radius: 9999px;
          border: 1px solid #d5e1f4;
          background-color: #ffffff;
          color: #2b4268;
          font-size: 17px;
          font-weight: 700;
          text-decoration: none;
          flex-shrink: 0;
          white-space: nowrap;
        }
        .unse-saju-switcher-error {
          margin: 0 auto;
          padding: 0 clamp(20px, 3vw, 56px) 10px;
          max-width: 1840px;
          font-size: 15.5px;
          font-weight: 600;
          color: #dc2626;
        }
        @media (max-width: 767px) {
          .unse-saju-switcher {
            border-bottom: 0;
            background-color: transparent;
          }
          .unse-saju-switcher-inner {
            flex-wrap: nowrap;
            gap: 6px;
            padding: 0;
          }
          .unse-saju-switcher-label {
            display: none;
          }
          .unse-saju-switcher-list-wrap {
            gap: 6px;
            padding: 0;
          }
          .unse-saju-switcher-tabs {
            gap: 6px;
          }
          .unse-saju-pill {
            height: 32px;
            padding: 0 11px;
            gap: 5px;
            font-size: 13px;
          }
          .unse-saju-pill.is-active {
            box-shadow: 0 2px 8px rgba(33, 88, 220, 0.18);
          }
          .unse-saju-pill-badge {
            padding: 2px 6px;
            font-size: 11px;
          }
          .unse-saju-manage-btn {
            height: 32px;
            padding: 0 10px;
            font-size: 12.5px;
          }
          .unse-saju-switcher-error {
            padding: 6px 0 0;
            font-size: 12.5px;
          }
        }
      `}</style>
    </div>
  );
}
