"use client";

import { useCallback, useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";
import CollapsibleSection from "../CollapsibleSection";

const GROUP_COLS = ["재물운", "직업운", "토정비결", "사주총평", "자녀운", "오늘의 운세"];
const PRESET_OPTIONS = [
  { key: "all", label: "전체 기간" },
  { key: "today", label: "오늘" },
  { key: "7", label: "최근 7일" },
  { key: "30", label: "최근 30일" },
  { key: "90", label: "최근 90일" },
];

function getTodayKstString() {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function getDaysAgoKstString(daysBack) {
  const kst = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000 + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return d.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminServiceStatsPage() {
  const access = useOperator();
  const [preset, setPreset] = useState("all");
  const [draftStartDate, setDraftStartDate] = useState(() => getDaysAgoKstString(29));
  const [draftEndDate, setDraftEndDate] = useState(() => getTodayKstString());
  const [appliedRange, setAppliedRange] = useState({ days: "all", startDate: "", endDate: "" });

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [openSections, setOpenSections] = useState({
    preference: false,
    daily: false,
    users: false,
    detail: false,
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllSections = (nextOpen) => {
    setOpenSections({
      preference: nextOpen,
      daily: nextOpen,
      users: nextOpen,
      detail: nextOpen,
    });
  };

  const applyPreset = (key) => {
    setPreset(key);
    const today = getTodayKstString();
    if (key === "all") {
      setAppliedRange({ days: "all", startDate: "", endDate: "" });
      return;
    }
    const start = key === "today" ? today : getDaysAgoKstString(Math.max(0, Number(key) - 1));
    setDraftStartDate(start);
    setDraftEndDate(today);
    setAppliedRange({ days: key, startDate: start, endDate: today });
  };

  const handleApplyCustomDates = (e) => {
    e.preventDefault();
    if (!draftStartDate || !draftEndDate) return;
    const start = draftStartDate <= draftEndDate ? draftStartDate : draftEndDate;
    const end = draftStartDate <= draftEndDate ? draftEndDate : draftStartDate;
    setPreset("custom");
    setDraftStartDate(start);
    setDraftEndDate(end);
    setAppliedRange({ days: "custom", startDate: start, endDate: end });
  };

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (appliedRange.startDate && appliedRange.endDate) {
        qs.set("startDate", appliedRange.startDate);
        qs.set("endDate", appliedRange.endDate);
      } else {
        qs.set("days", appliedRange.days || "all");
      }
      const res = await fetch("/api/admin/stats?" + qs.toString(), { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "통계를 불러오지 못했습니다.");
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "통계 조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [appliedRange]);

  useEffect(() => {
    if (access.status !== "ready") return;
    void loadStats();
  }, [access.status, loadStats]);

  const maxDaily = Math.max(
    1,
    ...(data?.dailyTrend || []).map((item) => Number(item.readings) || 0),
  );

  return (
    <OperationsShell section="stats" subSection="ai" title="서비스 통계 · AI 풀이" access={access}>
      <div
        style={{
          width: "100%",
          maxWidth: "1460px",
          minWidth: 0,
          margin: 0,
          padding: "4px 0 64px",
          boxSizing: "border-box",
          color: "#132240",
          fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', sans-serif",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        {/* 기간 검색 및 펼치기/접기 컨트롤 */}
        <section
          style={{
            padding: "20px 24px",
            borderRadius: "18px",
            border: "1px solid #dce5f3",
            backgroundColor: "#ffffff",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <p style={{ margin: 0, fontSize: "18.5px", color: "#475467", fontWeight: 600 }}>
              AI 사주·운세 풀이 생성 건수, 고객 선호 분야, 추정 API 원가를 한눈에 확인합니다.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setAllSections(true)}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#f7f9fd",
                  color: "#1e355e",
                  fontSize: "16.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                모두 펼치기
              </button>
              <button
                type="button"
                onClick={() => setAllSections(false)}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#ffffff",
                  color: "#475467",
                  fontSize: "16.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                모두 접기
              </button>
              <button
                type="button"
                onClick={() => void loadStats()}
                disabled={loading}
                style={{
                  padding: "10px 18px",
                  borderRadius: "10px",
                  border: "1px solid #245bc3",
                  backgroundColor: "#245bc3",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "16.5px",
                  cursor: "pointer",
                }}
              >
                {loading ? "불러오는 중..." : "새로고침"}
              </button>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              paddingTop: "14px",
              borderTop: "1px solid #edf2f9",
            }}
          >
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {PRESET_OPTIONS.map((opt) => {
                const active = preset === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => applyPreset(opt.key)}
                    style={{
                      padding: "11px 18px",
                      borderRadius: "10px",
                      border: active ? "1.5px solid #245bc3" : "1px solid #d5dfef",
                      backgroundColor: active ? "#245bc3" : "#ffffff",
                      color: active ? "#ffffff" : "#2b3b5c",
                      fontWeight: 800,
                      fontSize: "17px",
                      cursor: "pointer",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleApplyCustomDates}
              style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}
            >
              <span style={{ fontSize: "17px", fontWeight: 700, color: "#344054" }}>기간 지정</span>
              <input
                type="date"
                aria-label="조회 시작일"
                value={draftStartDate}
                max={getTodayKstString()}
                onChange={(e) => setDraftStartDate(e.target.value)}
                style={{
                  height: "46px",
                  padding: "0 12px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "#132240",
                }}
              />
              <span style={{ fontSize: "18px", fontWeight: 700, color: "#667085" }}>~</span>
              <input
                type="date"
                aria-label="조회 종료일"
                value={draftEndDate}
                max={getTodayKstString()}
                onChange={(e) => setDraftEndDate(e.target.value)}
                style={{
                  height: "46px",
                  padding: "0 12px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "#132240",
                }}
              />
              <button
                type="submit"
                style={{
                  height: "46px",
                  padding: "0 20px",
                  borderRadius: "10px",
                  border: 0,
                  backgroundColor: "#132240",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "17px",
                  cursor: "pointer",
                }}
              >
                기간 조회
              </button>
            </form>
          </div>
        </section>

        {data && !data.usedServiceRole && (
          <div
            style={{
              padding: "16px 20px",
              borderRadius: "12px",
              border: "1px solid #f5d38e",
              backgroundColor: "#fffaf0",
              color: "#7a4b00",
              fontSize: "17px",
              lineHeight: 1.6,
            }}
          >
            <strong>안내:</strong> Vercel 환경변수에 <code>SUPABASE_SERVICE_ROLE_KEY</code>가 없어 현재
            관리자 계정의 풀이 범위만 표시될 수 있습니다. 전체 회원 AI 풀이 통계를 보려면{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code>를 등록해 주세요.
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              padding: "18px 22px",
              borderRadius: "12px",
              border: "1px solid #fecaca",
              backgroundColor: "#fef2f2",
              color: "#991b1b",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            {error}
          </div>
        )}

        {loading && !data && (
          <div
            style={{
              padding: "48px 24px",
              textAlign: "center",
              borderRadius: "16px",
              border: "1px solid #e2e8f4",
              backgroundColor: "#ffffff",
              color: "#52607a",
              fontSize: "20px",
            }}
          >
            통계 데이터를 집계하고 있습니다...
          </div>
        )}

        {data && (
          <>
            {/* 핵심 요약 카드 4개 (항상 표시) */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "16px",
              }}
            >
              {[
                {
                  label: "이용 회원 수",
                  value: data.summary.uniqueUsers.toLocaleString("ko-KR") + "명",
                  sub: "중복 제외 고유 회원",
                  accent: "#2158dc",
                },
                {
                  label: "총 AI 풀이 생성",
                  value: data.summary.totalReadings.toLocaleString("ko-KR") + "건",
                  sub: `최근 7일 ${data.summary.last7DaysReadings}건 · 30일 ${data.summary.last30DaysReadings}건`,
                  accent: "#132240",
                },
                {
                  label: "가장 인기 있는 서비스",
                  value: data.summary.topService ? data.summary.topService.group : "-",
                  sub: data.summary.topService
                    ? `회원 ${data.summary.topService.uniqueUsers}명 · 비중 ${data.summary.topService.sharePercent}%`
                    : "데이터 없음",
                  accent: "#0f766e",
                },
                {
                  label: "추정 AI API 원가",
                  value: `약 ${(data.summary.estimatedApiCostKrw || 0).toLocaleString("ko-KR")}원`,
                  sub: "Flash 기준 생성 건수 추정치",
                  accent: "#8c2d45",
                },
              ].map((card) => (
                <div
                  key={card.label}
                  style={{
                    padding: "22px 24px",
                    borderRadius: "18px",
                    border: "1px solid #dce5f3",
                    backgroundColor: "#ffffff",
                  }}
                >
                  <div style={{ fontSize: "18px", fontWeight: 700, color: "#52607a" }}>{card.label}</div>
                  <div style={{ marginTop: "8px", fontSize: "36px", fontWeight: 800, color: card.accent, lineHeight: 1.2 }}>
                    {card.value}
                  </div>
                  <div style={{ marginTop: "8px", fontSize: "16.5px", color: "#52607a", fontWeight: 500 }}>
                    {card.sub}
                  </div>
                </div>
              ))}
            </div>

            {/* 접이식 섹션 1: 전체 고객 서비스별 선호도 */}
            <CollapsibleSection
              id="stats-preference"
              title="1. 전체 고객 서비스별 선호도"
              description="이용 회원 수와 AI 풀이 생성 건수를 함께 비교해 실제 인기 순위를 확인합니다."
              badges={[{ text: `${(data.byGroup || []).length}개 분야`, tone: "blue" }]}
              open={openSections.preference}
              onToggle={() => toggleSection("preference")}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {(data.byGroup || []).map((row) => (
                  <div key={row.group}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "8px",
                        marginBottom: "7px",
                        fontSize: "19.5px",
                      }}
                    >
                      <span style={{ fontWeight: 800, color: "#132240" }}>{row.group}</span>
                      <span style={{ color: "#344054", fontWeight: 600 }}>
                        회원 <strong style={{ color: "#2158dc" }}>{row.uniqueUsers}명</strong> · 생성{" "}
                        <strong>{row.count.toLocaleString("ko-KR")}건</strong> ({row.sharePercent}%)
                      </span>
                    </div>
                    <div
                      style={{
                        width: "100%",
                        height: "16px",
                        borderRadius: "999px",
                        backgroundColor: "#eef2f8",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: Math.max(4, row.sharePercent) + "%",
                          height: "100%",
                          borderRadius: "999px",
                          backgroundColor: "#245bc3",
                        }}
                      />
                    </div>
                  </div>
                ))}
                {(!data.byGroup || data.byGroup.length === 0) && (
                  <p style={{ margin: 0, color: "#667085", fontSize: "18px" }}>집계된 풀이 데이터가 없습니다.</p>
                )}
              </div>
            </CollapsibleSection>

            {/* 접이식 섹션 2: 일자별 이용 추이 */}
            <CollapsibleSection
              id="stats-daily"
              title="2. 일자별 AI 풀이 생성 추이 (최대 30일)"
              description="날짜별 활성 회원 수와 생성된 AI 풀이 건수 변화를 확인합니다."
              badges={[{ text: `${(data.dailyTrend || []).length}일`, tone: "blue" }]}
              open={openSections.daily}
              onToggle={() => toggleSection("daily")}
            >
              {data.dailyTrend && data.dailyTrend.length > 0 ? (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18.5px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                        <th style={{ padding: "14px 12px" }}>날짜 (KST)</th>
                        <th style={{ padding: "14px 12px" }}>활성 회원</th>
                        <th style={{ padding: "14px 12px" }}>풀이 생성 건수</th>
                        <th style={{ padding: "14px 12px", width: "45%" }}>추이</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.dailyTrend.map((item) => (
                        <tr key={item.date} style={{ borderBottom: "1px solid #f0f3f8" }}>
                          <td style={{ padding: "14px 12px", fontWeight: 700 }}>{item.date}</td>
                          <td style={{ padding: "14px 12px" }}>{item.activeUsers}명</td>
                          <td style={{ padding: "14px 12px", fontWeight: 800 }}>{item.readings}건</td>
                          <td style={{ padding: "14px 12px" }}>
                            <div
                              style={{
                                height: "14px",
                                borderRadius: "999px",
                                backgroundColor: "#eef2f8",
                                overflow: "hidden",
                              }}
                            >
                              <div
                                style={{
                                  width: Math.max(4, Math.round((item.readings / maxDaily) * 100)) + "%",
                                  height: "100%",
                                  borderRadius: "999px",
                                  backgroundColor: "#3b82f6",
                                }}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ margin: 0, color: "#667085", fontSize: "18px" }}>일자별 이용 데이터가 없습니다.</p>
              )}
            </CollapsibleSection>

            {/* 접이식 섹션 3: 고객별 주요 이용 서비스 */}
            <CollapsibleSection
              id="stats-users"
              title="3. 고객별 주요 관심 서비스 (상위 50명)"
              description="각 고객이 어떤 운세 분야에 관심이 높은지 파악해 맞춤 부적·상담 추천에 활용합니다."
              badges={[{ text: `${(data.topUsers || []).length}명`, tone: "blue" }]}
              open={openSections.users}
              onToggle={() => toggleSection("users")}
            >
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "14px 10px" }}>회원</th>
                      <th style={{ padding: "14px 10px" }}>주력 관심</th>
                      <th style={{ padding: "14px 10px" }}>총 건수</th>
                      {GROUP_COLS.map((col) => (
                        <th key={col} style={{ padding: "10px 6px", textAlign: "center" }}>
                          {col.replace("오늘의 운세", "오늘")}
                        </th>
                      ))}
                      <th style={{ padding: "14px 10px" }}>최근 이용</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.topUsers || []).map((u) => (
                      <tr key={u.userId} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "14px 10px" }}>
                          <div style={{ fontWeight: 700, color: "#132240" }}>{u.displayName}</div>
                          <div style={{ fontSize: "15px", color: "#8896ad" }}>{String(u.userId).slice(0, 12)}...</div>
                        </td>
                        <td style={{ padding: "14px 10px" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "5px 12px",
                              borderRadius: "999px",
                              backgroundColor: "#edf3ff",
                              color: "#245bc3",
                              fontWeight: 800,
                              fontSize: "16.5px",
                            }}
                          >
                            {u.primaryService}
                          </span>
                        </td>
                        <td style={{ padding: "14px 10px", fontWeight: 800 }}>{u.totalReadings}</td>
                        {GROUP_COLS.map((col) => (
                          <td
                            key={col}
                            style={{
                              padding: "10px 6px",
                              textAlign: "center",
                              color: u.groups?.[col] ? "#132240" : "#cbd5e1",
                              fontWeight: u.groups?.[col] ? 800 : 400,
                            }}
                          >
                            {u.groups?.[col] || 0}
                          </td>
                        ))}
                        <td style={{ padding: "14px 10px", color: "#52607a", whiteSpace: "nowrap" }}>
                          {formatDateTime(u.lastUsedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CollapsibleSection>

            {/* 접이식 섹션 4: 세부 항목별 상세 집계 */}
            <CollapsibleSection
              id="stats-detail"
              title="4. 세부 항목(period_key)별 상세 집계"
              description="사주총평 1~4단계·토정비결 장별 생성 비율과 이탈 구간을 세밀하게 확인합니다."
              badges={[{ text: `${(data.byDetail || []).length}개 항목`, tone: "muted" }]}
              open={openSections.detail}
              onToggle={() => toggleSection("detail")}
            >
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "12px 10px" }}>서비스 분류</th>
                      <th style={{ padding: "12px 10px" }}>세부 키 (period_key)</th>
                      <th style={{ padding: "12px 10px" }}>회원 수</th>
                      <th style={{ padding: "12px 10px" }}>건수</th>
                      <th style={{ padding: "12px 10px" }}>비중</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.byDetail || []).map((d) => (
                      <tr key={d.key} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "12px 10px", fontWeight: 700 }}>{d.group}</td>
                        <td style={{ padding: "12px 10px", fontFamily: "monospace", fontSize: "16.5px", color: "#344054" }}>
                          {d.key}
                        </td>
                        <td style={{ padding: "12px 10px" }}>{d.uniqueUsers}명</td>
                        <td style={{ padding: "12px 10px", fontWeight: 800 }}>{d.count}건</td>
                        <td style={{ padding: "12px 10px" }}>{d.sharePercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CollapsibleSection>
          </>
        )}
      </div>
    </OperationsShell>
  );
}
