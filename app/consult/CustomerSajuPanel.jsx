"use client";

import { useCallback, useEffect, useState } from "react";

const CHAR_INFO = {
  갑: { hanja: "甲", ko: "갑목", el: "wood" },
  甲: { hanja: "甲", ko: "갑목", el: "wood" },
  을: { hanja: "乙", ko: "을목", el: "wood" },
  乙: { hanja: "乙", ko: "을목", el: "wood" },
  병: { hanja: "丙", ko: "병화", el: "fire" },
  丙: { hanja: "丙", ko: "병화", el: "fire" },
  정: { hanja: "丁", ko: "정화", el: "fire" },
  丁: { hanja: "丁", ko: "정화", el: "fire" },
  무: { hanja: "戊", ko: "무토", el: "earth" },
  戊: { hanja: "戊", ko: "무토", el: "earth" },
  기: { hanja: "己", ko: "기토", el: "earth" },
  己: { hanja: "己", ko: "기토", el: "earth" },
  경: { hanja: "庚", ko: "경금", el: "metal" },
  庚: { hanja: "庚", ko: "경금", el: "metal" },
  신: { hanja: "辛", ko: "신금", el: "metal" },
  辛: { hanja: "辛", ko: "신금", el: "metal" },
  임: { hanja: "壬", ko: "임수", el: "water" },
  壬: { hanja: "壬", ko: "임수", el: "water" },
  계: { hanja: "癸", ko: "계수", el: "water" },
  癸: { hanja: "癸", ko: "계수", el: "water" },
  자: { hanja: "子", ko: "자수", el: "water" },
  子: { hanja: "子", ko: "자수", el: "water" },
  축: { hanja: "丑", ko: "축토", el: "earth" },
  丑: { hanja: "丑", ko: "축토", el: "earth" },
  인: { hanja: "寅", ko: "인목", el: "wood" },
  寅: { hanja: "寅", ko: "인목", el: "wood" },
  묘: { hanja: "卯", ko: "묘목", el: "wood" },
  卯: { hanja: "卯", ko: "묘목", el: "wood" },
  진: { hanja: "辰", ko: "진토", el: "earth" },
  辰: { hanja: "辰", ko: "진토", el: "earth" },
  사: { hanja: "巳", ko: "사화", el: "fire" },
  巳: { hanja: "巳", ko: "사화", el: "fire" },
  오: { hanja: "午", ko: "오화", el: "fire" },
  午: { hanja: "午", ko: "오화", el: "fire" },
  미: { hanja: "未", ko: "미토", el: "earth" },
  未: { hanja: "未", ko: "미토", el: "earth" },
  申: { hanja: "申", ko: "신금", el: "metal" },
  유: { hanja: "酉", ko: "유금", el: "metal" },
  酉: { hanja: "酉", ko: "유금", el: "metal" },
  술: { hanja: "戌", ko: "술토", el: "earth" },
  戌: { hanja: "戌", ko: "술토", el: "earth" },
  해: { hanja: "亥", ko: "해수", el: "water" },
  亥: { hanja: "亥", ko: "해수", el: "water" },
};

const EL_COLOR = {
  wood: "#1F6E52",
  fire: "#B84A27",
  earth: "#9A6B16",
  metal: "#475569",
  water: "#23529C",
};

const EL_BG = {
  wood: "#E6F5EE",
  fire: "#FDEEE9",
  earth: "#FCF4E1",
  metal: "#EFF3F8",
  water: "#EBF2FD",
};

const EL_LABEL = {
  wood: "목(木)",
  fire: "화(火)",
  earth: "토(土)",
  metal: "금(金)",
  water: "수(水)",
};

function parseGlyph(raw, isJi = false) {
  const s = String(raw || "").trim();
  if (!s) return { hanja: "-", ko: "미상", el: "metal" };
  const first = s.slice(0, 1);
  if (isJi && first === "신") {
    return { hanja: "申", ko: "신금", el: "metal" };
  }
  return CHAR_INFO[first] || { hanja: first, ko: s, el: "metal" };
}

export function useCustomerSaju(roomId, enabled) {
  const [state, setState] = useState({ loading: false, data: null, error: "" });

  const reload = useCallback(async () => {
    if (!roomId || !enabled) return;
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const res = await fetch(
        `/api/consult/customer-saju?roomId=${encodeURIComponent(roomId)}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "만세력을 불러오지 못했습니다.");
      }
      setState({ loading: false, data: json.data, error: "" });
    } catch (e) {
      setState({
        loading: false,
        data: null,
        error: e instanceof Error ? e.message : "만세력 조회 실패",
      });
    }
  }, [roomId, enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}

export function buildSajuBadgeSummary(sajuData) {
  if (!sajuData?.found || !sajuData?.chart?.day?.gan) return null;
  const bp = sajuData.birthProfile || {};
  const dayGan = parseGlyph(sajuData.chart.day.gan, false);
  const dayJi = parseGlyph(sajuData.chart.day.ji, true);
  const cal = bp.calendarType === "lunar" ? "음" : "양";
  const gen = bp.gender === "female" ? "여" : bp.gender === "male" ? "남" : "";
  return `${bp.profileName || "고객"} (${gen ? gen + "·" : ""}${cal} ${bp.birthDate || ""}) · 일주 ${dayGan.hanja}${dayJi.hanja}(${dayGan.ko})`;
}

export default function CustomerSajuPanel({
  sajuData,
  loading,
  error,
  onReload,
  onClose,
}) {
  const bp = sajuData?.birthProfile || {};
  const ch = sajuData?.chart || {};

  const pillars = [
    { key: "hour", label: "시주", data: ch.hour, isDay: false },
    { key: "day", label: "일주(나)", data: ch.day, isDay: true },
    { key: "month", label: "월주", data: ch.month, isDay: false },
    { key: "year", label: "년주", data: ch.year, isDay: false },
  ].map((p) => ({
    ...p,
    gan: parseGlyph(p.data?.gan, false),
    ji: parseGlyph(p.data?.ji, true),
    hasValue: Boolean(p.data?.gan && p.data?.ji),
  }));

  const counts = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  pillars.forEach((p) => {
    if (!p.hasValue) return;
    counts[p.gan.el] = (counts[p.gan.el] || 0) + 1;
    counts[p.ji.el] = (counts[p.ji.el] || 0) + 1;
  });

  const calLabel = bp.calendarType === "lunar" ? "음력" : "양력";
  const genLabel =
    bp.gender === "female" ? "여성" : bp.gender === "male" ? "남성" : bp.gender || "";

  return (
    <div
      style={{
        background: "#FFFFFF",
        borderBottom: "1px solid #DCE3F0",
        padding: "14px 16px",
        flexShrink: 0,
        boxShadow: "0 6px 18px rgba(14,27,51,0.06)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          marginBottom: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "22px",
              height: "22px",
              borderRadius: "6px",
              background: "#0E1B33",
              color: "#F6C84C",
              fontSize: "12px",
              fontWeight: 800,
            }}
          >
            ✦
          </span>
          <strong style={{ fontSize: "14.5px", color: "#0E1B33" }}>
            고객 만세력 원국표
          </strong>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              color: "#245BC3",
              background: "#EDF3FF",
              padding: "2px 7px",
              borderRadius: "999px",
            }}
          >
            도사님 전용
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <button
            type="button"
            onClick={onReload}
            disabled={loading}
            style={{
              border: "1px solid #D5DDEA",
              background: "#F7F8FC",
              color: "#334155",
              borderRadius: "8px",
              padding: "4px 9px",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {loading ? "조회 중…" : "새로고침"}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              style={{
                border: "1px solid #D5DDEA",
                background: "#FFFFFF",
                color: "#475467",
                borderRadius: "8px",
                padding: "4px 9px",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              접기 ▲
            </button>
          )}
        </div>
      </div>

      {loading && !sajuData ? (
        <p style={{ margin: 0, fontSize: "13px", color: "#667085" }}>
          고객 만세력 원국을 불러오고 있습니다…
        </p>
      ) : error ? (
        <p style={{ margin: 0, fontSize: "13px", color: "#B91C1C" }}>{error}</p>
      ) : !sajuData?.found ? (
        <div
          style={{
            background: "#F7F8FC",
            borderRadius: "10px",
            padding: "10px 12px",
            fontSize: "13px",
            color: "#475467",
            lineHeight: 1.5,
          }}
        >
          이 고객 계정에 아직 저장된 만세력이 없습니다. 고객에게 채팅으로 생년월일시(양력/음력)를
          여쭤보시거나 사주 입력을 안내해 주세요.
        </div>
      ) : (
        <>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "6px",
              fontSize: "13px",
              fontWeight: 700,
              color: "#14233E",
              marginBottom: "10px",
            }}
          >
            <span>
              {bp.profileName || "고객"} {genLabel ? `(${genLabel})` : ""} · {calLabel}{" "}
              {bp.birthDate || "-"} {bp.birthTime ? bp.birthTime : "(시간 미상)"}
              {bp.isLeapMonth ? " · 윤달" : ""}
            </span>
          </div>

          {/* 4주 원국표 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
              gap: "6px",
              textAlign: "center",
            }}
          >
            {pillars.map((p) => (
              <div
                key={p.key}
                style={{
                  borderRadius: "10px",
                  padding: "8px 4px",
                  background: p.isDay ? "#EDF3FF" : "#F7F8FC",
                  border: p.isDay ? "1.5px solid #245BC3" : "1px solid #E4E9F4",
                }}
              >
                <div
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 800,
                    color: p.isDay ? "#245BC3" : "#667085",
                  }}
                >
                  {p.label}
                </div>
                <div
                  style={{
                    fontSize: "18px",
                    fontWeight: 800,
                    color: EL_COLOR[p.gan.el],
                    marginTop: "2px",
                    lineHeight: 1.2,
                  }}
                >
                  {p.gan.hanja}
                </div>
                <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#475467" }}>
                  {p.gan.ko}
                </div>
                <div
                  style={{
                    fontSize: "18px",
                    fontWeight: 800,
                    color: EL_COLOR[p.ji.el],
                    marginTop: "4px",
                    lineHeight: 1.2,
                  }}
                >
                  {p.ji.hanja}
                </div>
                <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#475467" }}>
                  {p.ji.ko}
                </div>
              </div>
            ))}
          </div>

          {/* 오행 5개 분포 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
              gap: "5px",
              marginTop: "8px",
              textAlign: "center",
            }}
          >
            {["wood", "fire", "earth", "metal", "water"].map((k) => (
              <div
                key={k}
                style={{
                  borderRadius: "8px",
                  padding: "5px 2px",
                  background: EL_BG[k],
                  color: EL_COLOR[k],
                }}
              >
                <div style={{ fontSize: "10px", fontWeight: 700 }}>{EL_LABEL[k]}</div>
                <div style={{ fontSize: "13px", fontWeight: 800 }}>{counts[k]}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
