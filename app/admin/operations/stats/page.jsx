"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";

const GROUP_COLS = ["재물운", "직업운", "토정비결", "사주총평", "자녀운", "오늘의 운세"];

function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return d.toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminServiceStatsPage() {
  const access = useOperator();
  const [days, setDays] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStats = useCallback(async (selectedDays) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/stats?days=" + encodeURIComponent(selectedDays), {
        cache: "no-store",
      });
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
  }, []);

  useEffect(() => {
    if (access.status !== "ready") return;
    void loadStats(days);
  }, [access.status, days, loadStats]);

  const maxDaily = Math.max(
    1,
    ...(data?.dailyTrend || []).map((item) => Number(item.readings) || 0),
  );

  const content = (
    <div style={{ maxWidth: "1360px", margin: "0 auto", padding: "12px 16px 64px", color: "#172444" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          marginBottom: "24px",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: "30px", fontWeight: 800, color: "#132240" }}>
            서비스 이용 통계
          </h1>
          <p style={{ margin: "6px 0 0", fontSize: "19px", color: "#52607a" }}>
            전체 고객의 운세 메뉴 선호도와 고객별 주요 관심 서비스를 한눈에 확인합니다.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {[
            { key: "all", label: "전체 기간" },
            { key: "30", label: "최근 30일" },
            { key: "7", label: "최근 7일" },
          ].map((opt) => {
            const active = days === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDays(opt.key)}
                style={{
                  padding: "11px 20px",
                  borderRadius: "10px",
                  border: active ? "1px solid #245bc3" : "1px solid #d5dfef",
                  backgroundColor: active ? "#245bc3" : "#ffffff",
                  color: active ? "#ffffff" : "#2b3b5c",
                  fontWeight: 700,
                  fontSize: "17px",
                  cursor: "pointer",
                }}
              >
                {opt.label}
              </button>
            );
          })}
          <Link
            href="/admin/operations/logs"
            style={{
              padding: "11px 20px",
              borderRadius: "10px",
              border: "1px solid #245bc3",
              backgroundColor: "#edf3ff",
              color: "#1843ad",
              fontWeight: 800,
              fontSize: "17px",
              textDecoration: "none",
            }}
          >
            로그 · 동선 · 보안 / 파일 보관함 →
          </Link>
          <button
            type="button"
            onClick={() => void loadStats(days)}
            disabled={loading}
            style={{
              padding: "11px 20px",
              borderRadius: "10px",
              border: "1px solid #d5dfef",
              backgroundColor: "#f4f7fc",
              color: "#172444",
              fontWeight: 700,
              fontSize: "17px",
              cursor: "pointer",
            }}
          >
            {loading ? "불러오는 중..." : "새로고침"}
          </button>
        </div>
      </div>

      {data && !data.usedServiceRole && (
        <div
          style={{
            marginBottom: "18px",
            padding: "14px 18px",
            borderRadius: "12px",
            border: "1px solid #f5d38e",
            backgroundColor: "#fffaf0",
            color: "#7a4b00",
            fontSize: "17px",
            lineHeight: 1.6,
          }}
        >
          <strong>안내:</strong> 서버 환경변수에 <code>SUPABASE_SERVICE_ROLE_KEY</code>가 없어
          현재 로그인한 계정의 접근 권한 범위 데이터만 표시될 수 있습니다. 전체 회원 통계를 보려면
          Vercel 및 <code>.env.local</code>에 <code>SUPABASE_SERVICE_ROLE_KEY</code>를 등록해 주세요.
        </div>
      )}

      {error && (
        <div
          style={{
            marginBottom: "20px",
            padding: "16px 20px",
            borderRadius: "12px",
            border: "1px solid #fecaca",
            backgroundColor: "#fef2f2",
            color: "#991b1b",
            fontWeight: 600,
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
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
              gap: "16px",
              marginBottom: "24px",
            }}
          >
            {[
              {
                label: "총 풀이 생성 건수",
                value: data.summary.totalReadings.toLocaleString("ko-KR") + "건",
                sub: "완료된 AI 풀이 기준",
              },
              {
                label: "이용 회원 수",
                value: data.summary.uniqueUsers.toLocaleString("ko-KR") + "명",
                sub: "중복 제외 고유 회원",
              },
              {
                label: "최근 7일 생성",
                value: data.summary.last7DaysReadings.toLocaleString("ko-KR") + "건",
                sub: "최근 30일: " + data.summary.last30DaysReadings.toLocaleString("ko-KR") + "건",
              },
              {
                label: "가장 인기 있는 서비스",
                value: data.summary.topService ? data.summary.topService.group : "-",
                sub: data.summary.topService
                  ? "이용 회원 " + data.summary.topService.uniqueUsers + "명 · 비중 " + data.summary.topService.sharePercent + "%"
                  : "데이터 없음",
              },
            ].map((card) => (
              <div
                key={card.label}
                style={{
                  padding: "20px 22px",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f4",
                  backgroundColor: "#ffffff",
                }}
              >
                <div style={{ fontSize: "17px", fontWeight: 700, color: "#52607a" }}>{card.label}</div>
                <div style={{ marginTop: "8px", fontSize: "36px", fontWeight: 800, color: "#132240" }}>
                  {card.value}
                </div>
                <div style={{ marginTop: "6px", fontSize: "16px", color: "#667085" }}>{card.sub}</div>
              </div>
            ))}
          </div>

          <section
            style={{
              padding: "24px",
              borderRadius: "16px",
              border: "1px solid #e2e8f4",
              backgroundColor: "#ffffff",
              marginBottom: "24px",
            }}
          >
            <h2 style={{ margin: "0 0 6px", fontSize: "24px", fontWeight: 800 }}>
              1. 전체 고객 서비스별 선호도
            </h2>
            <p style={{ margin: "0 0 18px", fontSize: "17px", color: "#52607a" }}>
              토정비결 등은 항목별로 나뉘어 저장되므로 <strong>이용 회원 수</strong>와{" "}
              <strong>풀이 생성 건수</strong>를 함께 보시면 실제 인기 순위가 정확히 보입니다.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {(data.byGroup || []).map((row) => (
                <div key={row.group}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "6px",
                      fontSize: "19px",
                    }}
                  >
                    <span style={{ fontWeight: 800, color: "#172444" }}>{row.group}</span>
                    <span style={{ color: "#344054", fontWeight: 600 }}>
                      회원 <strong>{row.uniqueUsers}명</strong> · 생성{" "}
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
                        width: Math.max(3, row.sharePercent) + "%",
                        height: "100%",
                        borderRadius: "999px",
                        backgroundColor: "#245bc3",
                      }}
                    />
                  </div>
                </div>
              ))}
              {(!data.byGroup || data.byGroup.length === 0) && (
                <p style={{ margin: 0, color: "#667085" }}>아직 집계된 풀이 데이터가 없습니다.</p>
              )}
            </div>
          </section>

          <section
            style={{
              padding: "24px",
              borderRadius: "16px",
              border: "1px solid #e2e8f4",
              backgroundColor: "#ffffff",
              marginBottom: "24px",
            }}
          >
            <h2 style={{ margin: "0 0 16px", fontSize: "24px", fontWeight: 800 }}>
              2. 최근 일자별 이용 추이 (최대 30일)
            </h2>
            {data.dailyTrend && data.dailyTrend.length > 0 ? (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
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
                        <td style={{ padding: "14px 12px", fontWeight: 700 }}>{item.readings}건</td>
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
              <p style={{ margin: 0, color: "#667085" }}>일자별 이용 데이터가 없습니다.</p>
            )}
          </section>

          <section
            style={{
              padding: "24px",
              borderRadius: "16px",
              border: "1px solid #e2e8f4",
              backgroundColor: "#ffffff",
              marginBottom: "24px",
            }}
          >
            <h2 style={{ margin: "0 0 6px", fontSize: "24px", fontWeight: 800 }}>
              3. 고객별 주요 이용 서비스 (상위 50명)
            </h2>
            <p style={{ margin: "0 0 16px", fontSize: "17px", color: "#52607a" }}>
              각 고객이 어떤 운세 분야에 가장 관심이 많은지 확인해 맞춤 부적·상담 추천에 활용할 수 있습니다.
            </p>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "14px 12px" }}>회원</th>
                    <th style={{ padding: "14px 12px" }}>주력 관심</th>
                    <th style={{ padding: "14px 12px" }}>총 건수</th>
                    {GROUP_COLS.map((col) => (
                      <th key={col} style={{ padding: "10px 6px", textAlign: "center" }}>
                        {col.replace("오늘의 운세", "오늘")}
                      </th>
                    ))}
                    <th style={{ padding: "14px 12px" }}>최근 이용</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.topUsers || []).map((u) => (
                    <tr key={u.userId} style={{ borderBottom: "1px solid #f0f3f8" }}>
                      <td style={{ padding: "14px 12px" }}>
                        <div style={{ fontWeight: 700, color: "#172444" }}>{u.displayName}</div>
                        <div style={{ fontSize: "14px", color: "#8896ad" }}>{String(u.userId).slice(0, 12)}...</div>
                      </td>
                      <td style={{ padding: "14px 12px" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "4px 10px",
                            borderRadius: "999px",
                            backgroundColor: "#edf3ff",
                            color: "#245bc3",
                            fontWeight: 700,
                            fontSize: "16px",
                          }}
                        >
                          {u.primaryService}
                        </span>
                      </td>
                      <td style={{ padding: "14px 12px", fontWeight: 800 }}>{u.totalReadings}</td>
                      {GROUP_COLS.map((col) => (
                        <td
                          key={col}
                          style={{
                            padding: "10px 6px",
                            textAlign: "center",
                            color: u.groups?.[col] ? "#172444" : "#cbd5e1",
                            fontWeight: u.groups?.[col] ? 700 : 400,
                          }}
                        >
                          {u.groups?.[col] || 0}
                        </td>
                      ))}
                      <td style={{ padding: "14px 12px", color: "#52607a", whiteSpace: "nowrap" }}>
                        {formatDateTime(u.lastUsedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <details
            style={{
              padding: "20px 24px",
              borderRadius: "16px",
              border: "1px solid #e2e8f4",
              backgroundColor: "#ffffff",
            }}
          >
            <summary style={{ fontSize: "20px", fontWeight: 800, cursor: "pointer", color: "#172444" }}>
              세부 항목(DB period_key)별 상세 집계 보기
            </summary>
            <div style={{ overflowX: "auto", marginTop: "14px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "8px" }}>서비스 분류</th>
                    <th style={{ padding: "8px" }}>세부 키 (period_key)</th>
                    <th style={{ padding: "8px" }}>회원 수</th>
                    <th style={{ padding: "8px" }}>건수</th>
                    <th style={{ padding: "8px" }}>비중</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.byDetail || []).map((d) => (
                    <tr key={d.key} style={{ borderBottom: "1px solid #f0f3f8" }}>
                      <td style={{ padding: "8px", fontWeight: 700 }}>{d.group}</td>
                      <td style={{ padding: "8px", fontFamily: "monospace", color: "#344054" }}>{d.key}</td>
                      <td style={{ padding: "8px" }}>{d.uniqueUsers}명</td>
                      <td style={{ padding: "8px", fontWeight: 700 }}>{d.count}건</td>
                      <td style={{ padding: "8px" }}>{d.sharePercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );

  return (
    <OperationsShell section="stats" title="서비스 이용 통계" access={access}>
      {content}
    </OperationsShell>
  );
}
