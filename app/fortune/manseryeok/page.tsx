"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import Daeun from "@/app/components/saju/Daeun";
import SajuTable from "@/app/components/saju/SajuTable";
import SeunSinsalView from "@/app/components/saju/SeunSinsalView";
import WolunSinsalView from "@/app/components/saju/WolunSinsalView";
import {
  clearActiveSajuChart,
  createStoredSajuChart,
  deleteSajuProfile,
  loadActiveSajuChart,
  loadSajuChartById,
  loadSajuChartList,
  persistActiveSajuChart,
  type SajuChart,
  type SavedSajuSummary,
  type StoredSajuChart,
} from "@/app/lib/saju/chart-storage";
import { enrichDaeunSinsal } from "@/app/lib/saju/transit-sinsal-adapter";

type PageStatus = "loading" | "ready" | "error";

const RELATION_OPTIONS = [
  "본인",
  "배우자",
  "연인",
  "자녀",
  "부모",
  "형제·자매",
  "친구",
  "기타",
] as const;

function normalizeGender(value: string) {
  const normalized = value.trim().toLowerCase();
  return normalized === "female" || normalized.startsWith("여") ? "여" : "남";
}

function normalizeCalendarType(value: string) {
  const normalized = value.trim().toLowerCase();
  return normalized === "lunar" || normalized.includes("음") ? "음력" : "양력";
}

function relationToneClasses(label: string) {
  if (label === "본인") return "bg-[#e7ebfd] text-[#35448f]";
  if (["배우자", "연인"].includes(label)) return "bg-[#fde8ea] text-[#9b3343]";
  if (["자녀", "부모"].includes(label)) return "bg-[#fcf0d2] text-[#7d5614]";
  return "bg-[#e8effb] text-[#284f86]";
}

function formFromStoredChart(entry: StoredSajuChart) {
  const [year = "", month = "", day = ""] =
    entry.birthProfile.birthDate.split("-");

  return {
    profileName: entry.birthProfile.profileName || "내 사주",
    relationship: entry.birthProfile.relationship,
    isSelf: entry.birthProfile.isSelf,
    gender: normalizeGender(entry.birthProfile.gender),
    calType: normalizeCalendarType(entry.birthProfile.calendarType),
    year,
    month,
    day,
    hourInput: entry.birthProfile.birthTime.replace(/\D/g, "").slice(0, 4),
    isLeap: entry.birthProfile.isLeapMonth,
    isYajasi: entry.birthProfile.usesEarlyRatHour,
    yajasi: entry.birthProfile.usesEarlyRatHour,
    birthProfileId: entry.birthProfileId,
  };
}

function formatBirthSummary(entry: StoredSajuChart) {
  const calendar = normalizeCalendarType(entry.birthProfile.calendarType);
  const gender = normalizeGender(entry.birthProfile.gender);
  const time = entry.birthProfile.birthTime
    ? entry.birthProfile.birthTime.slice(0, 5)
    : "출생시간 모름";
  return `${entry.birthProfile.birthDate} (${calendar}${entry.birthProfile.isLeapMonth ? " 윤달" : ""}) · ${time} · ${gender}성`;
}

function SajuVaultForm({
  editing,
  selfExists,
  busy,
  onSave,
  onCancel,
}: {
  editing: SavedSajuSummary | null;
  selfExists: boolean;
  busy: boolean;
  onSave: (payload: {
    birthProfileId?: string;
    profileName: string;
    relationLabel: string;
    gender: "여" | "남";
    calType: "양력" | "음력";
    birthDate: string;
    time: string;
    unknownTime: boolean;
    isLeap: boolean;
    yajasi: boolean;
  }) => Promise<void>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(editing?.profileName ?? "");
  const [relation, setRelation] = useState(
    editing?.relationLabel ?? (selfExists ? "" : "본인"),
  );
  const [gender, setGender] = useState<"여" | "남">(
    editing?.gender === "male" ? "남" : "여",
  );
  const [calType, setCalType] = useState<"양력" | "음력">(
    editing?.calendarType === "lunar" ? "음력" : "양력",
  );
  const [birthDate, setBirthDate] = useState(editing?.birthDate ?? "");
  const [unknownTime, setUnknownTime] = useState(
    editing ? !editing.birthTime : false,
  );
  const [time, setTime] = useState(editing?.birthTime?.slice(0, 5) ?? "");
  const [isLeap, setIsLeap] = useState(Boolean(editing?.isLeapMonth));
  const [yajasi, setYajasi] = useState(Boolean(editing?.usesEarlyRatHour));
  const [error, setError] = useState("");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("이름 또는 별명을 입력해 주세요.");
      return;
    }
    if (!relation) {
      setError("나와의 관계를 선택해 주세요.");
      return;
    }
    if (relation === "본인" && selfExists && !editing?.isPrimary) {
      setError("본인 사주는 이미 등록되어 있어요. 본인 카드의 수정 버튼을 눌러주세요.");
      return;
    }

    const [y, m, d] = birthDate.split("-").map(Number);
    if (
      !Number.isInteger(y) ||
      y < 1900 ||
      y > 2099 ||
      !Number.isInteger(m) ||
      m < 1 ||
      m > 12 ||
      !Number.isInteger(d) ||
      d < 1 ||
      d > 31
    ) {
      setError("생년월일을 YYYY-MM-DD 형식으로 정확히 입력해 주세요.");
      return;
    }

    if (calType === "양력") {
      const check = new Date(Date.UTC(y, m - 1, d));
      if (
        check.getUTCFullYear() !== y ||
        check.getUTCMonth() + 1 !== m ||
        check.getUTCDate() !== d
      ) {
        setError("달력에 실제로 존재하는 생년월일을 입력해 주세요.");
        return;
      }
    } else if (d > 30) {
      setError("음력 날짜는 30일까지 입력할 수 있어요.");
      return;
    }

    if (!unknownTime && !/^\d{2}:\d{2}$/.test(time)) {
      setError("태어난 시간을 입력하거나 '태어난 시간 모름'에 체크해 주세요.");
      return;
    }

    try {
      await onSave({
        birthProfileId: editing?.birthProfileId,
        profileName: trimmedName,
        relationLabel: relation,
        gender,
        calType,
        birthDate,
        time: unknownTime ? "" : time,
        unknownTime,
        isLeap: calType === "음력" && isLeap,
        yajasi: !unknownTime && yajasi,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "사주 저장 중 오류가 발생했습니다.");
    }
  };

  return (
    <form onSubmit={handleSubmit} autoComplete="off" className="mt-4">
      <fieldset disabled={busy} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="grid gap-2">
            <span className="text-[16px] font-bold text-[#25344d]">이름 또는 별명</span>
            <input
              type="text"
              maxLength={24}
              required
              placeholder="예: 지우"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-[50px] w-full rounded-xl border border-[#cbd6e6] bg-white px-4 text-[16px] font-medium text-[#10203e] outline-none transition focus:border-[#2158dc] focus:ring-2 focus:ring-[#2158dc]/15"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-[16px] font-bold text-[#25344d]">나와의 관계</span>
            <select
              required
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
              className="h-[50px] w-full rounded-xl border border-[#cbd6e6] bg-white px-4 text-[16px] font-medium text-[#10203e] outline-none transition focus:border-[#2158dc] focus:ring-2 focus:ring-[#2158dc]/15"
            >
              <option value="" disabled>
                관계 선택
              </option>
              {RELATION_OPTIONS.map((opt) => (
                <option
                  key={opt}
                  value={opt}
                  disabled={opt === "본인" && selfExists && !editing?.isPrimary}
                >
                  {opt}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-2">
            <span className="text-[16px] font-bold text-[#25344d]">성별</span>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as "여" | "남")}
              className="h-[50px] w-full rounded-xl border border-[#cbd6e6] bg-white px-4 text-[16px] font-medium text-[#10203e] outline-none transition focus:border-[#2158dc] focus:ring-2 focus:ring-[#2158dc]/15"
            >
              <option value="여">여성</option>
              <option value="남">남성</option>
            </select>
          </label>

          <label className="grid gap-2">
            <span className="text-[16px] font-bold text-[#25344d]">양력 · 음력</span>
            <select
              value={calType}
              onChange={(e) => {
                const next = e.target.value as "양력" | "음력";
                setCalType(next);
                if (next === "양력") setIsLeap(false);
              }}
              className="h-[50px] w-full rounded-xl border border-[#cbd6e6] bg-white px-4 text-[16px] font-medium text-[#10203e] outline-none transition focus:border-[#2158dc] focus:ring-2 focus:ring-[#2158dc]/15"
            >
              <option value="양력">양력</option>
              <option value="음력">음력</option>
            </select>
          </label>

          <label className="grid gap-2">
            <span className="text-[16px] font-bold text-[#25344d]">생년월일</span>
            {calType === "양력" ? (
              <input
                type="date"
                min="1900-01-01"
                max="2099-12-31"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="h-[50px] w-full rounded-xl border border-[#cbd6e6] bg-white px-4 text-[16px] font-medium text-[#10203e] outline-none transition focus:border-[#2158dc] focus:ring-2 focus:ring-[#2158dc]/15"
              />
            ) : (
              <input
                type="text"
                pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}"
                title="YYYY-MM-DD"
                placeholder="예: 1977-12-10"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="h-[50px] w-full rounded-xl border border-[#cbd6e6] bg-white px-4 text-[16px] font-medium text-[#10203e] outline-none transition focus:border-[#2158dc] focus:ring-2 focus:ring-[#2158dc]/15"
              />
            )}
          </label>

          <label className="grid gap-2">
            <span className="text-[16px] font-bold text-[#25344d]">태어난 시간</span>
            <input
              type="time"
              disabled={unknownTime}
              required={!unknownTime}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-[50px] w-full rounded-xl border border-[#cbd6e6] bg-white px-4 text-[16px] font-medium text-[#10203e] outline-none transition focus:border-[#2158dc] focus:ring-2 focus:ring-[#2158dc]/15 disabled:cursor-not-allowed disabled:bg-[#eef2f7] disabled:text-[#8b9ab0]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#e5edf7] pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#d5dfee] bg-white px-4 text-[15px] font-semibold text-[#25344d] has-[:checked]:border-[#2158dc] has-[:checked]:bg-[#edf3ff] has-[:checked]:text-[#1843ad]">
              <input
                type="checkbox"
                checked={unknownTime}
                onChange={(e) => {
                  setUnknownTime(e.target.checked);
                  if (e.target.checked) setYajasi(false);
                }}
                className="h-4 w-4 accent-[#2158dc]"
              />
              <span>태어난 시간 모름</span>
            </label>

            {calType === "음력" && (
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#d5dfee] bg-white px-4 text-[15px] font-semibold text-[#25344d] has-[:checked]:border-[#2158dc] has-[:checked]:bg-[#edf3ff] has-[:checked]:text-[#1843ad]">
                <input
                  type="checkbox"
                  checked={isLeap}
                  onChange={(e) => setIsLeap(e.target.checked)}
                  className="h-4 w-4 accent-[#2158dc]"
                />
                <span>윤달</span>
              </label>
            )}

            {!unknownTime && (
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#d5dfee] bg-white px-4 text-[15px] font-semibold text-[#25344d] has-[:checked]:border-[#2158dc] has-[:checked]:bg-[#edf3ff] has-[:checked]:text-[#1843ad]">
                <input
                  type="checkbox"
                  checked={yajasi}
                  onChange={(e) => setYajasi(e.target.checked)}
                  className="h-4 w-4 accent-[#2158dc]"
                />
                <span>야자시 적용</span>
              </label>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2.5">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[48px] rounded-xl border border-[#cbd6e6] bg-white px-5 text-[15px] font-bold text-[#334461] transition hover:bg-[#f4f7fc]"
              >
                수정 취소
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="min-h-[50px] rounded-xl bg-[#2158dc] px-7 text-[17px] font-extrabold text-white shadow-md shadow-[#2158dc]/25 transition hover:bg-[#1843ad] disabled:opacity-50"
            >
              {busy ? "만세력 계산 중…" : editing ? "수정 내용 저장" : "+ 사주 추가"}
            </button>
          </div>
        </div>
      </fieldset>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[#f0c2cf] bg-[#fff3f6] px-4 py-3 text-[15px] font-semibold text-[#8f1d38]"
        >
          {error}
        </p>
      )}
    </form>
  );
}

export default function ManseryeokPage() {
  const [status, setStatus] = useState<PageStatus>("loading");
  const [list, setList] = useState<SavedSajuSummary[]>([]);
  const [entry, setEntry] = useState<StoredSajuChart | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [switchingId, setSwitchingId] = useState("");
  const [editing, setEditing] = useState<SavedSajuSummary | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SavedSajuSummary | null>(null);
  const [formKey, setFormKey] = useState(0);
  const formSectionRef = useRef<HTMLElement | null>(null);
  const chartSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const loadInitial = async () => {
      try {
        setStatus("loading");
        setErrorMessage("");

        const [listData, activeChart] = await Promise.all([
          loadSajuChartList(controller.signal),
          loadActiveSajuChart({ requirePersisted: true, signal: controller.signal }),
        ]);
        if (cancelled) return;

        setList(listData.items);

        if (activeChart) {
          setEntry(activeChart);
        } else if (listData.items.length > 0) {
          const first = await loadSajuChartById(listData.items[0].chartId, {
            makeActive: true,
            signal: controller.signal,
          });
          if (!cancelled) setEntry(first);
        } else {
          setEntry(null);
        }

        setStatus("ready");
      } catch (error) {
        if (cancelled) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "저장된 만세력을 불러오지 못했습니다.",
        );
        setStatus("error");
      }
    };

    void loadInitial();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const selfExists = useMemo(() => list.some((item) => item.isPrimary), [list]);

  const handleSelectPerson = async (item: SavedSajuSummary) => {
    if (busy || switchingId || item.chartId === entry?.chartId) return;
    setSwitchingId(item.chartId);
    setNotice("");
    try {
      const loaded = await loadSajuChartById(item.chartId, { makeActive: true });
      setEntry(loaded);
      chartSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "만세력을 불러오지 못했습니다.");
    } finally {
      setSwitchingId("");
    }
  };

  const handleSavePerson = async (payload: {
    birthProfileId?: string;
    profileName: string;
    relationLabel: string;
    gender: "여" | "남";
    calType: "양력" | "음력";
    birthDate: string;
    time: string;
    unknownTime: boolean;
    isLeap: boolean;
    yajasi: boolean;
  }) => {
    setBusy(true);
    setNotice("");
    try {
      const [year, month, day] = payload.birthDate.split("-");
      const hourInput = payload.unknownTime ? "" : payload.time.replace(":", "");

      const calcRes = await fetch("/api/saju", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: Number(year),
          month: Number(month),
          day: Number(day),
          gender: payload.gender,
          calType: payload.calType,
          isLeap: payload.isLeap,
          isLeapMonth: payload.isLeap,
          hourInput,
          ...(payload.unknownTime ? { hour: 12 } : { hour: Number(hourInput.slice(0, 2)) }),
          yajasi: payload.yajasi,
        }),
      });

      const calcData = await calcRes.json().catch(() => null);
      if (!calcRes.ok || calcData?.success !== true || !calcData?.saju) {
        throw new Error(calcData?.error || "만세력을 계산하지 못했습니다. 입력 정보를 확인해 주세요.");
      }

      const enrichedChart = enrichDaeunSinsal(calcData.saju, payload.gender) as SajuChart;
      const isSelf = payload.relationLabel === "본인" || Boolean(editing?.isPrimary);
      const isChild = !isSelf && payload.relationLabel === "자녀";

      const stored = createStoredSajuChart(enrichedChart, {
        birthProfileId: payload.birthProfileId,
        profileName: payload.profileName,
        relationship: isSelf ? "self" : "other",
        relationLabel: payload.relationLabel,
        profileKind: isChild ? "child" : "person",
        isSelf,
        gender: payload.gender,
        calType: payload.calType,
        year,
        month,
        day,
        hourInput,
        isLeap: payload.isLeap,
        yajasi: payload.yajasi,
      });

      const saved = await persistActiveSajuChart(stored, { makeActive: true });
      if (!saved.saved || !saved.chartId) {
        throw new Error("로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.");
      }

      const [updatedList, loadedEntry] = await Promise.all([
        loadSajuChartList(),
        loadSajuChartById(saved.chartId, { makeActive: true }),
      ]);

      setList(updatedList.items);
      setEntry(loadedEntry);
      setEditing(null);
      setFormKey((k) => k + 1);
      setNotice(
        payload.birthProfileId
          ? saved.birthChanged
            ? `${payload.profileName}님의 출생정보와 만세력을 수정했어요. 새 만세력 기준으로 운세 풀이가 다시 제공돼요.`
            : `${payload.profileName}님의 이름·관계 정보를 수정했어요.`
          : `${payload.profileName}님의 사주를 보관함에 추가했어요. 이제 모든 운세 서비스에서 바로 선택해 볼 수 있어요.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const target = pendingDelete;
      const wasActive = entry?.birthProfileId === target.birthProfileId;
      const { nextChartId } = await deleteSajuProfile(target.birthProfileId);
      const updatedList = await loadSajuChartList();
      setList(updatedList.items);

      if (editing?.birthProfileId === target.birthProfileId) {
        setEditing(null);
        setFormKey((k) => k + 1);
      }

      if (wasActive) {
        if (nextChartId) {
          const nextEntry = await loadSajuChartById(nextChartId, { makeActive: true });
          setEntry(nextEntry);
        } else {
          clearActiveSajuChart();
          setEntry(null);
        }
      }

      setPendingDelete(null);
      setNotice(`${target.profileName}님의 사주를 보관함에서 삭제했어요.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "사주 삭제 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const form = useMemo(() => (entry ? formFromStoredChart(entry) : null), [entry]);

  if (status === "loading") {
    return (
      <section
        className="grid min-h-[calc(100vh-74px)] place-items-center bg-white px-6 py-16"
        aria-live="polite"
        aria-busy="true"
      >
        <div className="text-center">
          <span className="mx-auto block h-11 w-11 animate-spin rounded-full border-4 border-[#dbe6ff] border-t-[#2e63df]" />
          <p className="mt-5 text-[17px] font-bold text-[#233250]">
            사주 보관함과 만세력을 불러오고 있습니다
          </p>
        </div>
      </section>
    );
  }

  if (status === "error") {
    return (
      <section className="grid min-h-[calc(100vh-74px)] place-items-center bg-white px-6 py-16">
        <div className="max-w-md rounded-3xl border border-[#dce5f5] bg-white px-8 py-9 text-center shadow-sm">
          <h1 className="text-xl font-extrabold text-[#172444]">
            만세력을 불러오지 못했습니다
          </h1>
          <p className="mt-3 text-[15px] leading-7 text-[#667085]">
            {errorMessage || "잠시 후 다시 확인해 주세요."}
          </p>
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-[#2e63df] px-5 py-3 font-bold text-white"
            >
              다시 확인하기
            </button>
          </div>
        </div>
      </section>
    );
  }

  const saju = entry ? enrichDaeunSinsal(entry.chart, entry.birthProfile.gender) : null;

  return (
    <div className="manseryeok-mobile-root min-h-[calc(100vh-74px)] w-full min-w-0 max-w-full bg-white">
      <style jsx global>{`
        @media (max-width: 639px) {
          .manseryeok-mobile-root .saju-mobile-original,
          .manseryeok-mobile-root .saju-mobile-transit {
            min-width: 0;
            max-width: 100%;
          }
          .manseryeok-mobile-root .saju-mobile-original > div,
          .manseryeok-mobile-root .saju-mobile-original > div > div:first-child {
            min-width: 0 !important;
            width: 100% !important;
            max-width: 100%;
          }
          .manseryeok-mobile-root .saju-mobile-original [style*="grid-template-columns"] {
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
          }
          .manseryeok-mobile-root .saju-mobile-original [style*="grid-template-columns"] > div {
            min-width: 0;
            overflow-wrap: anywhere;
          }
          .manseryeok-mobile-root .saju-mobile-original [style*="font-size"] {
            font-size: 13px !important;
            line-height: 1.5 !important;
          }
          .manseryeok-mobile-root .saju-mobile-original > div > div:first-child > div > div {
            padding: 7px 2px !important;
          }
          .manseryeok-mobile-root .saju-mobile-original [style*="width: 84"],
          .manseryeok-mobile-root .saju-mobile-original [style*="width:84"] {
            width: 48px !important;
            max-width: 100% !important;
            height: 48px !important;
            font-size: 28px !important;
            border-radius: 8px !important;
          }
          .manseryeok-mobile-root .saju-mobile-original [style*="dashed"][style*="height"] {
            font-size: 12px !important;
          }
          .manseryeok-mobile-root .saju-mobile-original > div > div[style*="justify-content"] {
            flex-wrap: wrap;
            gap: 8px !important;
            padding: 12px !important;
          }
          .manseryeok-mobile-root .saju-mobile-original button {
            min-height: 44px;
            flex-shrink: 0;
            font-size: 12px !important;
          }
          .manseryeok-mobile-root .saju-mobile-transit > div {
            min-width: 0;
            max-width: 100%;
            padding: 12px !important;
            border-radius: 14px !important;
          }
          .manseryeok-mobile-root .saju-mobile-transit h2 {
            font-size: 17px !important;
            margin-bottom: 12px !important;
            overflow-wrap: anywhere;
          }
          .manseryeok-mobile-root .saju-mobile-transit [style*="overflow-x"] {
            max-width: 100%;
            overflow-x: auto !important;
            overscroll-behavior-x: contain;
          }
          .manseryeok-mobile-root .saju-mobile-transit [style*="min-width: 72"],
          .manseryeok-mobile-root .saju-mobile-transit [style*="min-width:72"] {
            min-width: 64px !important;
            padding: 8px 4px !important;
            font-size: 13px !important;
          }
          .manseryeok-mobile-root .saju-mobile-transit [style*="width: 54"],
          .manseryeok-mobile-root .saju-mobile-transit [style*="width:54"] {
            width: 40px !important;
            height: 40px !important;
            font-size: 24px !important;
          }
        }
      `}</style>

      <div className="mx-auto w-full min-w-0 max-w-[1440px] bg-white px-4 pb-20 pt-7 sm:px-8 sm:pt-10 lg:px-10">
        {/* 상단 타이틀 */}
        <header>
          <span className="text-[15px] font-extrabold text-[#2158dc] sm:text-[17px]">
            내 사주 보관함 &amp; 정밀 만세력
          </span>
          <h1 className="mt-1.5 text-[30px] font-black tracking-tight text-[#102650] sm:text-[40px]">
            만세력
          </h1>
          <p className="mt-2 text-[16px] leading-7 text-[#53637e] sm:text-[18px]">
            나와 가족, 지인의 사주를 인원 제한 없이 등록하고 관리하세요. 여기서 선택한 사주는 사주총평·오늘의 운세·재물운·자녀운까지 바로 연결됩니다.
          </p>
        </header>

        {/* 1. 사주 입력 / 수정 박스 */}
        <section
          ref={formSectionRef}
          aria-labelledby="vault-form-title"
          className={[
            "mt-7 scroll-mt-20 rounded-2xl border-[1.5px] p-5 transition sm:p-7",
            editing
              ? "border-[#2158dc] bg-[#f4f8ff] shadow-[0_0_0_3px_rgba(33,88,220,0.1)]"
              : "border-[#dce5f2] bg-[#fafcff]",
          ].join(" ")}
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2
              id="vault-form-title"
              className="flex items-center gap-2.5 text-[22px] font-extrabold text-[#10203e] sm:text-[25px]"
            >
              <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
              {editing ? `${editing.profileName}님 사주 수정` : "사주 입력"}
            </h2>
            {editing && (
              <span className="rounded-full bg-[#2158dc] px-3 py-1 text-[13px] font-bold text-white">
                수정 중
              </span>
            )}
          </div>
          <p className="mt-2 text-[15px] text-[#52627a]">
            {editing
              ? "이름·관계만 바꾸면 기존 AI 풀이가 유지되며, 생년월일·시간을 바꾸면 새 만세력 기준으로 다시 풀이해 드려요."
              : "관계를 '자녀'로 등록하면 우리 아이 사주(자녀운) 메뉴에서도 바로 확인하실 수 있어요."}
          </p>

          <SajuVaultForm
            key={editing ? `edit-${editing.birthProfileId}` : `new-${formKey}`}
            editing={editing}
            selfExists={selfExists}
            busy={busy}
            onSave={handleSavePerson}
            onCancel={editing ? () => setEditing(null) : undefined}
          />
        </section>

        {/* 2. 등록된 사주 리스트 (가로 전체 넓게) */}
        <section className="mt-10 border-t border-[#e6ecf5] pt-8" aria-labelledby="vault-list-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2
                id="vault-list-title"
                className="flex items-center gap-2.5 text-[22px] font-extrabold text-[#10203e] sm:text-[25px]"
              >
                <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                저장된 사주 목록
              </h2>
              <span className="rounded-full bg-[#edf3ff] px-3.5 py-1 text-[15px] font-bold text-[#1843ad]">
                {list.length}명
              </span>
            </div>
            <p className="text-[15px] text-[#52627a]">
              카드를 누르면 아래 만세력과 전체 운세 서비스가 해당 사주로 전환됩니다.
            </p>
          </div>

          {notice && (
            <p
              role="status"
              className="mt-4 rounded-xl border border-[#cfe0fa] bg-[#f0f6ff] px-4 py-3 text-[15px] font-bold text-[#1843ad]"
            >
              {notice}
            </p>
          )}

          {pendingDelete && (
            <div
              role="group"
              aria-label="사주 삭제 확인"
              className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#ecc0cc] bg-[#fff3f6] px-5 py-4 text-[16px] text-[#5c192a]"
            >
              <p>
                <strong>{pendingDelete.profileName}</strong>님의 사주를 삭제할까요?
                {list.length === 1
                  ? " 마지막 남은 사주이며, 연결된 만세력과 저장된 풀이도 함께 삭제됩니다."
                  : " 연결된 만세력과 저장된 풀이도 함께 삭제됩니다."}
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingDelete(null)}
                  className="min-h-11 rounded-xl border border-[#cbd6e6] bg-white px-4 text-[15px] font-bold text-[#25344d]"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirmDelete()}
                  className="min-h-11 rounded-xl bg-[#b42848] px-5 text-[15px] font-extrabold text-white"
                >
                  {busy ? "삭제 중…" : "삭제 확인"}
                </button>
              </div>
            </div>
          )}

          {list.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f6f8fc] px-6 py-8 text-center text-[17px] font-semibold text-[#52627a]">
              아직 등록된 사주가 없어요. 위 입력창에서 첫 번째 사주를 추가해 보세요.
            </div>
          ) : (
            <ol className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {list.map((item, idx) => {
                const isSelected = entry?.chartId === item.chartId;
                const isEditingThis = editing?.birthProfileId === item.birthProfileId;
                const isSwitchingThis = switchingId === item.chartId;
                return (
                  <li
                    key={item.birthProfileId}
                    className={[
                      "flex flex-col overflow-hidden rounded-2xl border-2 bg-white transition",
                      isSelected
                        ? "border-[#2158dc] bg-[#f4f8ff] shadow-md shadow-[#2158dc]/12"
                        : isEditingThis
                          ? "border-[#d97706] bg-[#fffbf2]"
                          : "border-[#dce5f2] hover:border-[#96b2de]",
                    ].join(" ")}
                  >
                    <button
                      type="button"
                      disabled={busy || Boolean(switchingId)}
                      onClick={() => void handleSelectPerson(item)}
                      className="flex flex-1 flex-col gap-3 p-4 text-left"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="rounded-full bg-[#eef2f8] px-2.5 py-0.5 text-[13px] font-bold text-[#465872]">
                          #{idx + 1}
                        </span>
                        {isSelected ? (
                          <span className="rounded-full bg-[#2158dc] px-3 py-0.5 text-[13px] font-bold text-white">
                            현재 보는 중
                          </span>
                        ) : isSwitchingThis ? (
                          <span className="text-[13px] font-bold text-[#2158dc]">불러오는 중…</span>
                        ) : item.dayPillar ? (
                          <span className="text-[13px] font-bold text-[#52627a]">
                            {item.dayPillar}일주
                          </span>
                        ) : null}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <strong className="truncate text-[21px] font-extrabold text-[#10203e]">
                            {item.profileName}
                          </strong>
                          <span className="shrink-0 text-[14px] font-bold text-[#61718a]">
                            ({item.gender === "female" ? "여" : "남"})
                          </span>
                        </div>
                        <p className="mt-1 text-[15px] font-medium text-[#52627a]">
                          {item.birthDate.replaceAll("-", ".")} ·{" "}
                          {item.calendarType === "lunar" ? "음력" : "양력"}
                          {item.isLeapMonth ? " 윤달" : ""}
                          {item.birthTime ? ` · ${item.birthTime.slice(0, 5)}` : ""}
                        </p>
                        <span
                          className={`mt-2.5 inline-flex rounded-full px-3 py-0.5 text-[13.5px] font-bold ${relationToneClasses(item.relationLabel)}`}
                        >
                          {item.relationLabel}
                        </span>
                      </div>
                    </button>

                    <div className="grid grid-cols-2 border-t border-[#e5ecf6] bg-[#fafcff]">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setPendingDelete(null);
                          setEditing(item);
                          formSectionRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          });
                        }}
                        className="min-h-[44px] border-r border-[#e5ecf6] text-[15px] font-bold text-[#2c4368] transition hover:bg-[#e5efff] hover:text-[#1843ad]"
                      >
                        수정
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditing(null);
                          setPendingDelete(item);
                        }}
                        className="min-h-[44px] text-[15px] font-bold text-[#a62b46] transition hover:bg-[#fde8ee]"
                      >
                        삭제
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* 3. 선택된 사람의 상세 만세력 */}
        {entry && form && saju && (
          <section
            ref={chartSectionRef}
            className="mt-12 scroll-mt-16 border-t border-[#d8e2f0] pt-10"
            aria-label="선택된 만세력 상세"
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <span className="text-[15px] font-extrabold text-[#2e63df] sm:text-[17px]">
                  선택된 만세력
                </span>
                <h2 className="mt-1.5 break-words text-[26px] font-black leading-tight tracking-tight text-[#102650] sm:text-[40px]">
                  {entry.birthProfile.profileName}님의 만세력
                </h2>
                <p className="mt-2.5 text-[15px] font-semibold text-[#53637e] sm:text-[19px]">
                  {formatBirthSummary(entry)}
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/fortune/saju"
                  className="rounded-full bg-[#2158dc] px-6 py-3 text-[16px] font-extrabold text-white shadow-md shadow-[#2158dc]/20 transition hover:bg-[#1843ad]"
                >
                  사주총평 보기 →
                </Link>
                <Link
                  href="/fortune/today"
                  className="rounded-full border border-[#c6d6f0] bg-[#f5f8fe] px-6 py-3 text-[16px] font-extrabold text-[#1843ad] transition hover:bg-[#eaf1fe]"
                >
                  오늘의 운세 보기
                </Link>
              </div>
            </div>

            <div className="saju-mobile-original mx-auto mt-8 w-full min-w-0 max-w-[1040px] pb-5">
              <SajuTable saju={saju} form={form} />
            </div>

            <div className="mx-auto mt-5 flex w-full max-w-[1040px] flex-col gap-5">
              <p className="text-[13px] leading-5 text-[#66758d] sm:hidden">
                대운·세운·월운 표는 좌우로 밀어서 확인하세요.
              </p>
              <section className="saju-mobile-transit w-full min-w-0" aria-label="대운">
                <Daeun
                  daeun={saju.daeun}
                  dayGan={saju.day.gan}
                  birthYear={form.year}
                />
              </section>
              <section className="saju-mobile-transit w-full min-w-0" aria-label="세운">
                <SeunSinsalView saju={saju} birthYear={Number(form.year)} />
              </section>
              <section className="saju-mobile-transit w-full min-w-0" aria-label="월운">
                <WolunSinsalView saju={saju} />
              </section>
            </div>

            <div className="mx-auto mt-12 flex w-full max-w-[1040px] flex-col gap-5 border-t border-[#d8e2f0] py-8 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[19px] font-bold text-[#102650] sm:text-[26px]">
                “{entry.birthProfile.profileName}님의 만세력 흐름을 사주 이야기로 이어서 살펴보세요”
              </p>
              <Link
                href="/fortune/saju"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border-2 border-[#173b7a] bg-white px-7 py-3.5 text-[17px] font-extrabold text-[#173b7a] transition hover:bg-[#f5f8ff]"
              >
                <span>사주총평 보기</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}