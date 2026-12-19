"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import OperationsShell, { useOperator } from "../OperationsShell";
import TalismanProductManager from "./TalismanProductManager";
import DosaTalismanStudio from "./DosaTalismanStudio";
import TalismanAutoRuleManager from "./TalismanAutoRuleManager";
import styles from "../Operations.module.css";

const BG_OPTIONS = [
  ["bg-talisman1", "시안 1"],
  ["bg-talisman2", "시안 2"],
  ["bg-talisman3", "시안 3"],
  ["bg-talisman4", "시안 4"],
  ["bg-talisman5", "시안 5"],
];

const AI_BADGE = {
  completed: { label: "AI 맞춤 생성", cls: styles.badgeMint },
  fallback: { label: "예비 문구(재생성 권장)", cls: styles.badgeWarn },
  failed: { label: "생성 실패", cls: styles.badgeDanger },
};

const TAB_TITLES = {
  studio: "쇼핑몰 · 부적 제작 및 발송",
  auto: "쇼핑몰 · 운세별 자동 부적 설정",
  products: "쇼핑몰 · 부적 상품 관리",
  overview: "쇼핑몰 · 발급 및 구독 현황",
  prescriptions: "쇼핑몰 · 30일 처방 검수",
  preview: "쇼핑몰 · 부적 시안 미리보기",
};

const ALLOWED_TABS = ["studio", "auto", "products", "overview", "prescriptions", "preview"];

function AdminTalismanInner() {
  const access = useOperator();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") || "products";
  const tab = ALLOWED_TABS.includes(rawTab) ? rawTab : "products";

  const [stats, setStats] = useState({ total: 0, active: 0, aiCompleted: 0, needsRegen: 0, alarmEnabled: 0 });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busyId, setBusyId] = useState("");

  const [selectedTalismanId, setSelectedTalismanId] = useState("");
  const [prescriptions, setPrescriptions] = useState([]);
  const [loadingPres, setLoadingPres] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [editQuote, setEditQuote] = useState("");
  const [editAction, setEditAction] = useState("");

  const [previewBg, setPreviewBg] = useState("bg-talisman1");
  const [previewHanja, setPreviewHanja] = useState("榮");
  const [previewWatermark, setPreviewWatermark] = useState(false);
  const [previewQuote, setPreviewQuote] = useState(
    "깊은 물일수록 소리를 내지 않습니다. 오늘 삼킨 한마디가 내일의 나를 지키는 방패가 됩니다.",
  );
  const [previewImg, setPreviewImg] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/talisman", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) {
        throw new Error(data?.error || "부적 발급 데이터를 불러오지 못했습니다.");
      }
      setStats(data.stats);
      setRows(data.talismans || []);
      if (!selectedTalismanId && data.talismans?.length > 0) {
        setSelectedTalismanId(data.talismans[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [selectedTalismanId]);

  useEffect(() => {
    if (access.status === "ready" && (tab === "overview" || tab === "prescriptions")) {
      void loadList();
    }
  }, [access.status, tab, loadList]);

  const loadPrescriptions = useCallback(async (talismanId) => {
    if (!talismanId) {
      setPrescriptions([]);
      return;
    }
    setLoadingPres(true);
    setEditingId("");
    try {
      const res = await fetch(`/api/admin/talisman?talismanId=${encodeURIComponent(talismanId)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "처방 조회 실패");
      setPrescriptions(data.prescriptions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "처방 조회 오류");
    } finally {
      setLoadingPres(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "prescriptions" && selectedTalismanId) {
      void loadPrescriptions(selectedTalismanId);
    }
  }, [tab, selectedTalismanId, loadPrescriptions]);

  useEffect(() => {
    if (tab !== "preview" || access.status !== "ready") return;
    let cancelled = false;
    let url = "";
    const run = async () => {
      setPreviewLoading(true);
      try {
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId: "2027-01",
            hanja: previewHanja || "榮",
            theme: previewBg,
            variant: previewWatermark ? "preview" : "download",
          }),
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPreviewImg(url);
      } catch {
        if (!cancelled) setPreviewImg("");
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [tab, access.status, previewBg, previewHanja, previewWatermark]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.recipient_name.toLowerCase().includes(q) ||
        row.caution_title.toLowerCase().includes(q) ||
        row.month_id.toLowerCase().includes(q) ||
        row.hanja.includes(q)
      );
    });
  }, [rows, query, statusFilter]);

  const selectedTalisman = useMemo(
    () => rows.find((r) => r.id === selectedTalismanId) || null,
    [rows, selectedTalismanId],
  );

  const handleStatusChange = async (talismanId, status) => {
    setBusyId(talismanId);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/admin/talisman", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_status", talismanId, status }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "상태 변경 실패");
      setNotice("부적 상태가 변경되었습니다.");
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "상태 변경 오류");
    } finally {
      setBusyId("");
    }
  };

  const handleRegenerateAI = async (row) => {
    if (!window.confirm(`${row.recipient_name}님의 30일 처방을 AI로 새로 생성할까요?`)) return;
    setBusyId(row.id);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/admin/talisman", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_ai", talismanId: row.id }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "AI 재생성 실패");
      setNotice(`${row.recipient_name}님의 30일 처방이 새로 생성되었습니다.`);
      await loadList();
      if (tab === "prescriptions" && selectedTalismanId === row.id) {
        await loadPrescriptions(row.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI 재생성 오류");
    } finally {
      setBusyId("");
    }
  };

  const handleSaveEdit = async (prescriptionId) => {
    setBusyId(prescriptionId);
    setError("");
    try {
      const res = await fetch("/api/admin/talisman", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_prescription",
          prescriptionId,
          quote: editQuote,
          actionTip: editAction,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) throw new Error(data?.error || "수정 실패");
      setPrescriptions((prev) =>
        prev.map((p) =>
          p.id === prescriptionId
            ? { ...p, quote: editQuote.trim(), action_tip: editAction.trim() }
            : p,
        ),
      );
      setEditingId("");
      setNotice("해당 날짜의 처방 문구가 수정되었습니다.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "문구 수정 오류");
    } finally {
      setBusyId("");
    }
  };

  // 자체 알림 배너를 가진 전용 탭(products, studio, auto)에서는 상단 공통 배너 숨김
  const showSharedAlerts = tab !== "products" && tab !== "studio" && tab !== "auto";

  return (
    <OperationsShell
      section="talisman"
      subSection={tab}
      title={TAB_TITLES[tab]}
      access={access}
    >
      {/* 전용 컴포넌트 탭 */}
      {tab === "studio" && <DosaTalismanStudio />}
      {tab === "auto" && <TalismanAutoRuleManager />}
      {tab === "products" && <TalismanProductManager />}

      {showSharedAlerts && error && <p className={styles.alertErr}>{error}</p>}
      {showSharedAlerts && notice && <p className={styles.alertOk}>{notice}</p>}

      {/* 발급 · 구독 현황 */}
      {tab === "overview" && (
        <>
          <div className={styles.metricsFive}>
            {[
              ["누적 발급 부적", `${stats.total}건`],
              ["현재 활성 (30일 내)", `${stats.active}건`],
              ["AI 맞춤 생성 완료", `${stats.aiCompleted}건`],
              ["AI 재생성 필요", `${stats.needsRegen}건`],
              ["아침 알림 켜짐", `${stats.alarmEnabled}명`],
            ].map(([label, val]) => (
              <section key={label} className={styles.panel}>
                <div className={styles.metricLabel}>{label}</div>
                <strong>{val}</strong>
              </section>
            ))}
          </div>

          <section className={styles.panel}>
            <div className={styles.toolbar}>
              <div className={styles.search} style={{ flex: "1 1 320px" }}>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="대상자명, 월(2027-01), 한자, 테마 검색"
                />
                <button type="button" className={styles.button} onClick={() => void loadList()}>
                  새로고침
                </button>
              </div>
              <div className={styles.range}>
                {[
                  ["all", "전체"],
                  ["active", "활성"],
                  ["paused", "일시정지"],
                  ["refunded", "환불·취소"],
                  ["expired", "만료"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={statusFilter === key}
                    onClick={() => setStatusFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.tableWrap}>
              {loading ? (
                <div className={styles.placeholder}>발급 내역을 불러오는 중입니다.</div>
              ) : filteredRows.length === 0 ? (
                <div className={styles.placeholder}>조건에 맞는 디지털 부적 발급 내역이 없습니다.</div>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>대상자 / 월</th>
                      <th>부적 시안 · 테마</th>
                      <th>30일 보호 기간</th>
                      <th>AI 생성 상태</th>
                      <th>상태</th>
                      <th>운영 작업</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((row) => {
                      const ai = AI_BADGE[row.ai_status] || AI_BADGE.completed;
                      const isBusy = busyId === row.id;
                      return (
                        <tr key={row.id}>
                          <td>
                            <strong style={{ fontSize: "1.02em" }}>{row.recipient_name}</strong>
                            <div className={styles.memberId}>
                              {row.month_id} · 알림 {row.alarm_enabled ? row.alarm_time : "꺼짐"}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span className={styles.hanjaChip}>{row.hanja}</span>
                              <div>
                                <div style={{ fontWeight: 700 }}>{row.caution_title}</div>
                                <div className={styles.memberId}>{row.theme}</div>
                              </div>
                            </div>
                          </td>
                          <td>{row.start_date} ~ {row.end_date}</td>
                          <td>
                            <span className={`${styles.badge} ${ai.cls}`}>{ai.label}</span>
                          </td>
                          <td>
                            <select
                              aria-label={`${row.recipient_name} 부적 상태`}
                              disabled={isBusy}
                              value={row.status}
                              onChange={(e) => void handleStatusChange(row.id, e.target.value)}
                              className={styles.opsSelect}
                            >
                              <option value="active">활성</option>
                              <option value="paused">일시정지</option>
                              <option value="expired">기간만료</option>
                              <option value="refunded">환불·취소</option>
                            </select>
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              <button
                                type="button"
                                className={styles.button}
                                onClick={() => {
                                  setSelectedTalismanId(row.id);
                                  router.push("/admin/operations/talisman?tab=prescriptions");
                                }}
                              >
                                30일 문구 검수
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                className={styles.button}
                                onClick={() => void handleRegenerateAI(row)}
                              >
                                {isBusy ? "생성 중…" : "AI 재생성"}
                              </button>
                              <Link
                                href={`/fortune/talisman/${row.id}`}
                                target="_blank"
                                className={styles.button}
                              >
                                고객 화면 ↗
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </>
      )}

      {/* 30일 처방 검수 */}
      {tab === "prescriptions" && (
        <div className={styles.splitGrid}>
          <section className={styles.panel}>
            <div className={styles.panelHeading}>
              <h2>발급된 부적 선택</h2>
            </div>
            {rows.length === 0 ? (
              <p className={styles.opsHelp}>발급된 부적이 아직 없습니다.</p>
            ) : (
              <div className={styles.pickList}>
                {rows.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setSelectedTalismanId(row.id)}
                    className={`${styles.pickItem} ${
                      selectedTalismanId === row.id ? styles.pickItemActive : ""
                    }`}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span className={styles.hanjaChip}>{row.hanja}</span>
                      <div>
                        <strong style={{ fontSize: "1em" }}>{row.recipient_name}</strong> ({row.month_id})
                        <div className={styles.memberId}>{row.caution_title}</div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className={styles.panel}>
            {selectedTalisman ? (
              <>
                <div className={styles.panelHeading}>
                  <div>
                    <h2>
                      {selectedTalisman.recipient_name}님 30일 처방 ({selectedTalisman.month_id} · {selectedTalisman.hanja})
                    </h2>
                    <p className={styles.opsHelp}>
                      {selectedTalisman.caution_title} · {selectedTalisman.start_date} ~ {selectedTalisman.end_date}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === selectedTalisman.id}
                    className={`${styles.button} ${styles.buttonPrimary}`}
                    onClick={() => void handleRegenerateAI(selectedTalisman)}
                  >
                    {busyId === selectedTalisman.id ? "AI 재생성 중…" : "30일 전체 AI 재생성"}
                  </button>
                </div>

                {loadingPres ? (
                  <div className={styles.placeholder}>30일 처방 문구를 불러오는 중입니다.</div>
                ) : (
                  <div style={{ display: "grid", gap: 12 }}>
                    {prescriptions.map((p) => {
                      const isEditing = editingId === p.id;
                      return (
                        <article key={p.id} className={styles.dayCard}>
                          <div className={styles.toolbar}>
                            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                              <span className={`${styles.badge} ${styles.badgeMint}`}>{p.day_number}일차</span>
                              <span style={{ fontWeight: 750, fontSize: "1em" }}>{p.target_date}</span>
                              {p.iljin && <span className={styles.memberId}>일진: {p.iljin}</span>}
                              {p.metaphor_tag && (
                                <span className={`${styles.badge} ${styles.badgeMuted}`}>#{p.metaphor_tag}</span>
                              )}
                            </div>
                            {!isEditing && (
                              <button
                                type="button"
                                className={styles.button}
                                onClick={() => {
                                  setEditingId(p.id);
                                  setEditQuote(p.quote);
                                  setEditAction(p.action_tip);
                                }}
                              >
                                문구 수정
                              </button>
                            )}
                          </div>

                          {isEditing ? (
                            <div style={{ display: "grid", gap: 10 }}>
                              <textarea
                                rows={2}
                                value={editQuote}
                                onChange={(e) => setEditQuote(e.target.value)}
                                className={styles.opsTextarea}
                              />
                              <input
                                type="text"
                                value={editAction}
                                onChange={(e) => setEditAction(e.target.value)}
                                placeholder="오늘 실천 한마디"
                                className={styles.opsInput}
                              />
                              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                                <button type="button" className={styles.button} onClick={() => setEditingId("")}>
                                  취소
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === p.id}
                                  className={`${styles.button} ${styles.buttonPrimary}`}
                                  onClick={() => void handleSaveEdit(p.id)}
                                >
                                  저장
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p style={{ margin: 0, fontSize: "1.05em", fontWeight: 700, lineHeight: 1.6 }}>
                                “{p.quote}”
                              </p>
                              <p className={styles.opsHelp} style={{ margin: 0 }}>
                                실천 한마디: {p.action_tip}
                              </p>
                            </>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className={styles.placeholder}>왼쪽 목록에서 검수할 부적을 선택해 주세요.</div>
            )}
          </section>
        </div>
      )}

      {/* 부적 시안 미리보기 (직접 접근 시 호환 유지) */}
      {tab === "preview" && (
        <section className={styles.panel}>
          <div className={styles.previewGrid}>
            <div className={styles.previewPhone}>
              {previewLoading || !previewImg ? (
                <div className={styles.placeholder} style={{ height: "100%" }}>시안 불러오는 중…</div>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewImg}
                    alt="부적 시안 미리보기"
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: "8.5%",
                      right: "8.5%",
                      top: "68%",
                      height: "12.5%",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "6px 12px",
                      borderRadius: 12,
                      textAlign: "center",
                      background:
                        "linear-gradient(180deg, rgba(14,13,11,0.12) 0%, rgba(14,13,11,0.66) 25%, rgba(14,13,11,0.66) 75%, rgba(14,13,11,0.12) 100%)",
                    }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#e8c984" }}>
                      1월 1일 (금) · 1일차
                    </span>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: "#fff7e8",
                        lineHeight: 1.45,
                        marginTop: 4,
                        wordBreak: "keep-all",
                      }}
                    >
                      “{previewQuote}”
                    </span>
                  </div>
                </>
              )}
            </div>

            <div style={{ display: "grid", gap: 20 }}>
              <div>
                <p className={styles.opsLabel}>1. 배경 시안 (bg-talisman1~5)</p>
                <div className={styles.range}>
                  {BG_OPTIONS.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={previewBg === id}
                      onClick={() => setPreviewBg(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.formGrid}>
                <div>
                  <label htmlFor="prev-hanja" className={styles.opsLabel}>대표 한자</label>
                  <input
                    id="prev-hanja"
                    type="text"
                    maxLength={1}
                    value={previewHanja}
                    onChange={(e) => setPreviewHanja(e.target.value.trim() || "榮")}
                    className={styles.opsInput}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end" }}>
                  <label
                    className={`${styles.checkCard} ${previewWatermark ? styles.checkCardActive : ""}`}
                    style={{ width: "100%" }}
                  >
                    <input
                      type="checkbox"
                      checked={previewWatermark}
                      onChange={(e) => setPreviewWatermark(e.target.checked)}
                    />
                    미리보기 워터마크 표시
                  </label>
                </div>
              </div>

              <div>
                <label htmlFor="prev-quote" className={styles.opsLabel}>
                  2. 처방 글귀 배치 테스트 (42~64자 권장)
                </label>
                <textarea
                  id="prev-quote"
                  rows={3}
                  value={previewQuote}
                  onChange={(e) => setPreviewQuote(e.target.value)}
                  className={styles.opsTextarea}
                />
                <p className={styles.opsHelp}>현재 글자 수: {previewQuote.length}자</p>
              </div>
            </div>
          </div>
        </section>
      )}
    </OperationsShell>
  );
}

export default function AdminTalismanPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "var(--ops-bg, #0a1120)" }} />}>
      <AdminTalismanInner />
    </Suspense>
  );
}