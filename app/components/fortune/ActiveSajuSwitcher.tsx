"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  ACTIVE_SAJU_CLEARED_EVENT,
  SAJU_LIST_UPDATED_EVENT,
  clearActiveSajuChart,
  createStoredSajuChart,
  deleteSajuProfile,
  loadSajuChartById,
  loadSajuChartList,
  persistActiveSajuChart,
  readActiveSajuChart,
  readPreferredChartId,
  type SajuChart,
  type SavedSajuSummary,
} from "@/app/lib/saju/chart-storage";
import { enrichDaeunSinsal } from "@/app/lib/saju/transit-sinsal-adapter";
import SajuBirthForm, { type SajuBirthEntry } from "@/app/components/saju/SajuBirthForm";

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

  const [addOpen, setAddOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingProfileId, setDeletingProfileId] = useState("");
  const [deleteError, setDeleteError] = useState("");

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

  // ESC 키로 추가/삭제 모달 닫기
  useEffect(() => {
    if (!addOpen && !deleteOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deletingProfileId) {
        setAddOpen(false);
        setDeleteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addOpen, deleteOpen, deletingProfileId]);

  if (hidden || items.length === 0) return null;

  const selfExists = items.some(
    (item) => item.isSelf || item.isPrimary || item.relationLabel === "본인",
  );
  const deletableItems = items.filter((item) => !item.isPrimary && !item.isSelf);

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

  const handleSaveNewSaju = async (entry: SajuBirthEntry) => {
    const [year, month, day] = entry.birth.date.split("-");
    const hourInput = entry.birth.unknownTime ? "" : entry.birth.time.replace(":", "");
    const hour = entry.birth.unknownTime ? 12 : Number(hourInput.slice(0, 2) || 12);
    const isSelf = entry.relation === "본인";

    const formPayload = {
      profileName: entry.name,
      year,
      month,
      day,
      gender: entry.gender,
      calType: entry.birth.calType,
      isLeap: entry.birth.isLeap,
      isLeapMonth: entry.birth.isLeap,
      yajasi: entry.birth.yajasi,
      hourInput,
      hour,
      unknownTime: entry.birth.unknownTime,
      birthTimeUnknown: entry.birth.unknownTime,
      relationship: isSelf ? "self" : "other",
      isSelf,
      profileKind: entry.relation === "자녀" ? "child" : "person",
      relationLabel: entry.relation,
    };

    const enriched = enrichDaeunSinsal(entry.rawSaju, entry.gender) as SajuChart;
    const stored = createStoredSajuChart(enriched, formPayload);
    const saved = await persistActiveSajuChart(stored, { makeActive: true });
    if (!saved.saved || !saved.chartId) {
      throw new Error("로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.");
    }

    setAddOpen(false);
    setActiveChartId(saved.chartId);
    onSwitch(saved.chartId);
  };

  const handleDeleteTarget = async (target: SavedSajuSummary) => {
    if (!target.birthProfileId || deletingProfileId) return;
    const ok = window.confirm(
      `'${target.profileName}'님의 사주를 삭제할까요?\n연결된 만세력과 저장된 풀이도 함께 삭제되며 복구할 수 없습니다.`,
    );
    if (!ok) return;

    setDeletingProfileId(target.birthProfileId);
    setDeleteError("");
    try {
      const { nextChartId } = await deleteSajuProfile(target.birthProfileId);
      const remaining = items.filter((it) => it.birthProfileId !== target.birthProfileId);
      setItems(remaining);

      if (target.chartId === activeChartId) {
        const fallback =
          remaining.find((it) => it.chartId === nextChartId) ||
          remaining.find((it) => it.isPrimary || it.isSelf) ||
          remaining[0] ||
          null;
        if (fallback?.chartId) {
          const loaded = await loadSajuChartById(fallback.chartId, { makeActive: true });
          const nextId = loaded.chartId || fallback.chartId;
          setActiveChartId(nextId);
          onSwitch(nextId);
        } else {
          clearActiveSajuChart();
          setActiveChartId("");
        }
      }

      if (remaining.filter((it) => !it.isPrimary && !it.isSelf).length === 0) {
        setDeleteOpen(false);
      }
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "사주 삭제 중 오류가 발생했습니다.");
    } finally {
      setDeletingProfileId("");
    }
  };

  const modalPortal =
    typeof document !== "undefined" && (addOpen || deleteOpen)
      ? createPortal(
          <>
            {addOpen && (
              <div
                className="unse-saju-modal-backdrop"
                role="presentation"
                onClick={() => setAddOpen(false)}
              >
                <div
                  className="unse-saju-modal-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="unse-global-add-saju-title"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="unse-saju-modal-header">
                    <div>
                      <h3 id="unse-global-add-saju-title" className="unse-saju-modal-title">
                        사주 추가
                      </h3>
                      <p className="unse-saju-modal-sub">
                        한 번 등록하면 모든 운세 서비스의 상단 사주 선택 바에서 바로 전환할 수 있어요.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="unse-saju-modal-close"
                      aria-label="사주 추가 창 닫기"
                      onClick={() => setAddOpen(false)}
                    >
                      ×
                    </button>
                  </div>
                  <SajuBirthForm
                    onSave={handleSaveNewSaju}
                    onCancel={() => setAddOpen(false)}
                    selfExists={selfExists}
                    defaultRelation={pathname.startsWith("/fortune/children") ? "자녀" : ""}
                  />
                </div>
              </div>
            )}

            {deleteOpen && (
              <div
                className="unse-saju-modal-backdrop"
                role="presentation"
                onClick={() => {
                  if (!deletingProfileId) setDeleteOpen(false);
                }}
              >
                <div
                  className="unse-saju-modal-dialog unse-saju-modal-dialog-sm"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="unse-global-del-saju-title"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="unse-saju-modal-header">
                    <div>
                      <h3 id="unse-global-del-saju-title" className="unse-saju-modal-title">
                        사주 삭제
                      </h3>
                      <p className="unse-saju-modal-sub">
                        삭제할 사주를 선택해 주세요. 본인 대표 사주는 보호됩니다.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="unse-saju-modal-close"
                      aria-label="사주 삭제 창 닫기"
                      disabled={Boolean(deletingProfileId)}
                      onClick={() => setDeleteOpen(false)}
                    >
                      ×
                    </button>
                  </div>

                  {deleteError && (
                    <p role="alert" className="unse-saju-modal-error">
                      {deleteError}
                    </p>
                  )}

                  {deletableItems.length === 0 ? (
                    <p className="unse-saju-modal-empty">
                      삭제할 수 있는 추가 사주가 없습니다.
                    </p>
                  ) : (
                    <ul className="unse-saju-delete-list">
                      {items.map((item) => {
                        const isProtected = Boolean(item.isPrimary || item.isSelf);
                        const isDeletingThis = deletingProfileId === item.birthProfileId;
                        const calLabel =
                          item.calendarType === "lunar"
                            ? `음력${item.isLeapMonth ? " 윤달" : ""}`
                            : "양력";
                        return (
                          <li key={item.birthProfileId} className="unse-saju-delete-item">
                            <div className="unse-saju-delete-info">
                              <div className="unse-saju-delete-name-row">
                                <strong>{item.profileName}</strong>
                                <span className="unse-saju-delete-rel">{item.relationLabel}</span>
                                {item.chartId === activeChartId && (
                                  <span className="unse-saju-delete-active">현재 선택</span>
                                )}
                              </div>
                              <span className="unse-saju-delete-meta">
                                {item.birthDate.replaceAll("-", ".")} · {calLabel}
                                {item.birthTime ? ` · ${item.birthTime.slice(0, 5)}` : ""}
                              </span>
                            </div>
                            {isProtected ? (
                              <span className="unse-saju-delete-protected">대표 사주</span>
                            ) : (
                              <button
                                type="button"
                                className="unse-saju-delete-btn"
                                disabled={Boolean(deletingProfileId)}
                                onClick={() => void handleDeleteTarget(item)}
                              >
                                {isDeletingThis ? "삭제 중…" : "삭제"}
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <p className="unse-saju-modal-warn">
                    ※ 사주를 삭제하면 연결된 만세력과 저장된 운세 풀이 기록이 함께 삭제되며 복구할 수 없습니다.
                  </p>
                </div>
              </div>
            )}

            <style>{`
              .unse-saju-modal-backdrop {
                position: fixed;
                inset: 0;
                z-index: 1000;
                display: grid;
                place-items: center;
                padding: 16px;
                background: rgba(16, 32, 62, 0.52);
                backdrop-filter: blur(3px);
                font-family: 'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif;
              }
              .unse-saju-modal-dialog {
                width: 100%;
                max-width: 720px;
                max-height: 90dvh;
                overflow-y: auto;
                border-radius: 20px;
                border: 1px solid #dce5f2;
                background: #ffffff;
                padding: 24px 26px;
                color: #10203e;
                box-shadow: 0 24px 60px rgba(16, 32, 62, 0.24);
              }
              .unse-saju-modal-dialog-sm {
                max-width: 520px;
              }
              .unse-saju-modal-header {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 12px;
                margin-bottom: 14px;
                padding-bottom: 12px;
                border-bottom: 1px solid #edf2f8;
              }
              .unse-saju-modal-title {
                margin: 0;
                font-size: 20px;
                font-weight: 850;
                color: #10203e;
              }
              .unse-saju-modal-sub {
                margin: 5px 0 0;
                font-size: 14px;
                line-height: 1.5;
                color: #5a6b84;
                word-break: keep-all;
              }
              .unse-saju-modal-close {
                width: 34px;
                height: 34px;
                border-radius: 10px;
                border: 1px solid #dce5f2;
                background: #ffffff;
                color: #52627a;
                font-size: 22px;
                line-height: 1;
                display: inline-grid;
                place-items: center;
                cursor: pointer;
                flex-shrink: 0;
              }
              .unse-saju-modal-close:hover {
                background: #f6f8fc;
                color: #10203e;
              }
              .unse-saju-modal-error {
                margin: 0 0 12px;
                padding: 10px 12px;
                border-radius: 10px;
                border: 1px solid #f0c2cf;
                background: #fff3f6;
                color: #9e2240;
                font-size: 13.5px;
                font-weight: 700;
              }
              .unse-saju-modal-empty {
                margin: 12px 0;
                padding: 18px;
                border-radius: 12px;
                background: #f7f9fc;
                color: #5a6b84;
                font-size: 14.5px;
                text-align: center;
              }
              .unse-saju-delete-list {
                list-style: none;
                margin: 0;
                padding: 0;
                display: flex;
                flex-direction: column;
                gap: 8px;
              }
              .unse-saju-delete-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 12px 14px;
                border-radius: 12px;
                border: 1px solid #e1e8f3;
                background: #fafcff;
              }
              .unse-saju-delete-info {
                display: flex;
                flex-direction: column;
                gap: 3px;
                min-width: 0;
              }
              .unse-saju-delete-name-row {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 6px;
                font-size: 15.5px;
                color: #10203e;
              }
              .unse-saju-delete-rel {
                padding: 2px 8px;
                border-radius: 9999px;
                background: #e7effd;
                color: #2f55a0;
                font-size: 12px;
                font-weight: 700;
              }
              .unse-saju-delete-active {
                padding: 2px 8px;
                border-radius: 9999px;
                background: #2158dc;
                color: #ffffff;
                font-size: 11.5px;
                font-weight: 700;
              }
              .unse-saju-delete-meta {
                font-size: 13px;
                color: #5a6b84;
              }
              .unse-saju-delete-protected {
                padding: 5px 10px;
                border-radius: 8px;
                background: #eef2f8;
                color: #607089;
                font-size: 12.5px;
                font-weight: 700;
                white-space: nowrap;
              }
              .unse-saju-delete-btn {
                height: 34px;
                padding: 0 14px;
                border-radius: 9px;
                border: 1px solid #e9bcc8;
                background: #fff5f7;
                color: #b42848;
                font-size: 13.5px;
                font-weight: 800;
                cursor: pointer;
                white-space: nowrap;
              }
              .unse-saju-delete-btn:hover:not(:disabled) {
                background: #b42848;
                border-color: #b42848;
                color: #ffffff;
              }
              .unse-saju-delete-btn:disabled {
                opacity: 0.55;
                cursor: wait;
              }
              .unse-saju-modal-warn {
                margin: 14px 0 0;
                font-size: 12.5px;
                line-height: 1.5;
                color: #687993;
                word-break: keep-all;
              }
              @media (max-width: 767px) {
                .unse-saju-modal-backdrop {
                  padding: 10px;
                }
                .unse-saju-modal-dialog {
                  padding: 16px 14px;
                  border-radius: 14px;
                }
                .unse-saju-modal-title {
                  font-size: 17px;
                }
                .unse-saju-modal-sub {
                  font-size: 12.5px;
                }
              }
            `}</style>
          </>,
          document.body,
        )
      : null;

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

        <div className="unse-saju-actions">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="unse-saju-manage-btn"
          >
            + 사주 추가
          </button>
          <button
            type="button"
            onClick={() => {
              setDeleteError("");
              setDeleteOpen(true);
            }}
            className="unse-saju-manage-btn unse-saju-delete-trigger"
          >
            사주 삭제
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="unse-saju-switcher-error">
          {error}
        </p>
      )}

      {modalPortal}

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
        .unse-saju-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }
        .unse-saju-manage-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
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
          cursor: pointer;
          transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .unse-saju-manage-btn:hover {
          background-color: #f4f8ff;
          border-color: #9fb8e8;
          color: #1c449e;
        }
        .unse-saju-delete-trigger {
          border-color: #ebd0d8;
          color: #9e2d47;
        }
        .unse-saju-delete-trigger:hover {
          background-color: #fff5f7;
          border-color: #d995a8;
          color: #841d34;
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
          /* 모바일: 1줄(메뉴 + 사주 추가/삭제), 2줄(화면 100% 폭 사주 선택 칩 4개 한눈에) */
          .unse-saju-switcher,
          .unse-saju-switcher-inner {
            display: contents;
          }
          .unse-saju-actions {
            order: 2;
            margin-left: auto;
            gap: 5px;
          }
          .unse-saju-switcher-list-wrap {
            order: 3;
            flex: 1 0 100%;
            width: 100%;
            gap: 5px;
            padding: 1px 0;
          }
          .unse-saju-switcher-label {
            display: none;
          }
          .unse-saju-switcher-tabs {
            gap: 5px;
          }
          .unse-saju-pill {
            height: 29px;
            padding: 0 9px;
            gap: 4px;
            font-size: 12px;
          }
          .unse-saju-pill.is-active {
            box-shadow: 0 2px 6px rgba(33, 88, 220, 0.18);
          }
          .unse-saju-pill-badge {
            padding: 1.5px 5px;
            font-size: 10px;
          }
          .unse-saju-manage-btn {
            height: 30px;
            padding: 0 9px;
            font-size: 12px;
          }
          .unse-saju-switcher-error {
            order: 4;
            flex: 1 0 100%;
            padding: 4px 0 0;
            font-size: 12px;
          }
        }
      `}</style>
    </div>
  );
}
