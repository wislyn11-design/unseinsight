"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  createStoredSajuChart,
  persistActiveSajuChart,
  saveActiveSajuChart,
  savePendingFortunePath,
} from "../../lib/saju/chart-storage";

import SajuTable from "./SajuTable";
import Daeun from "./Daeun";
import SeunSinsalView from "./SeunSinsalView";
import WolunSinsalView from "./WolunSinsalView";
import AIResult from "./AIResult";
import { enrichDaeunSinsal } from "../../lib/saju/transit-sinsal-adapter";

function safeNextPath(value) {
  if (
    typeof value === "string" &&
    value.startsWith("/fortune/") &&
    !value.startsWith("//")
  ) {
    return value;
  }

  return "/home";
}

function destinationName(path) {
  const names = {
    "/fortune/today": "오늘의 운세",
    "/fortune/today#today-fortune": "오늘의 운세",
    "/fortune/today#today-plan": "오늘 일정 점보기",
    "/fortune/manseryeok": "만세력",
    "/fortune/saju": "사주총평",
    "/fortune/wealth": "재물운",
    "/fortune/love": "연애운",
    "/fortune/compatibility": "궁합",
    "/fortune/tojeong": "토정비결",
  };

  return names[path] || "운세 서비스";
}

export function ManseryeokResult({
  data,
  currentUser = null,
  nextPath = "/home",
  onReset,
  onRequireLogin,
}) {
  const router = useRouter();

  // 만세력을 유지한 채 우측 슬라이드 상담 창으로 사주풀이를 띄우는 상태
  const [readingOpen, setReadingOpen] = useState(false);
  const [readingExpanded, setReadingExpanded] = useState(false);
  const readingTriggerRef = useRef(null);

  const [saju, setSaju] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [aiInterpretation, setAiInterpretation] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStreaming, setAiStreaming] = useState(false);
  const [aiError, setAiError] = useState(null);

  const savedChartKeyRef = useRef("");
  const chartSavePromiseRef = useRef(null);
  const savedChartCompletedRef = useRef(false);
  const redirectedRef = useRef(false);
  const [chartSaving, setChartSaving] = useState(false);
  const [chartSaveError, setChartSaveError] = useState("");
  const [chartSaveNotice, setChartSaveNotice] = useState("");
  const destination = useMemo(() => safeNextPath(nextPath), [nextPath]);

  // 홈페이지 경로 미리 로드하여 클릭 즉시 전환되도록 준비
  useEffect(() => {
    if (!saju) return;
    router.prefetch("/home");
    if (destination && destination !== "/home") {
      router.prefetch(destination);
    }
  }, [saju, destination, router]);

  // ESC 키로 사주풀이 슬라이드 창 닫기
  useEffect(() => {
    if (!readingOpen) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setReadingOpen(false);
        readingTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [readingOpen]);

  useEffect(() => {
    const fetchSaju = async () => {
      try {
        setLoading(true);
        setError(null);
        setReadingOpen(false);
        setAiInterpretation("");
        setAiError(null);
        setAiLoading(false);
        setAiStreaming(false);

        const response = await fetch("/api/saju", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });

        const result = await response.json();

        if (result.success) {
          setSaju(enrichDaeunSinsal(result.saju, data?.gender));
        } else {
          setError(result.error || "계산 중 오류가 발생했습니다.");
        }
      } catch {
        setError("서버와 통신할 수 없습니다.");
      } finally {
        setLoading(false);
      }
    };

    if (data) fetchSaju();
  }, [data]);

  const enrichedSaju = useMemo(() => {
    if (!saju || !data) return null;

    return {
      ...saju,
      profileName: data.profileName || "내 사주",
      gender: data.gender === "여" ? "여성" : "남성",
      birthTime: data.hourInput
        ? `${data.hourInput.slice(0, 2)}:${data.hourInput.slice(2)}`
        : "",
      solarDate: saju.solarDate,
      lunarDate: saju.lunarDate,
      lunarIsLeap: saju.lunarIsLeap,
    };
  }, [saju, data]);

  const chartSessionKey = useMemo(() => {
    if (!enrichedSaju) return "";
    return `${enrichedSaju.profileName}:${enrichedSaju.solarDate}:${enrichedSaju.birthTime}:${enrichedSaju.gender}`;
  }, [enrichedSaju]);

  useEffect(() => {
    if (!saju || !data) return;

    const chartKey = JSON.stringify({
      userId: currentUser?.id || null,
      birthProfileId: data.birthProfileId || null,
      relationship: data.relationship || null,
      isSelf: data.isSelf ?? null,
      profileName: data.profileName || "",
      year: saju.year,
      month: saju.month,
      day: saju.day,
      hour: saju.hour,
      yearInput: data.year,
      monthInput: data.month,
      dayInput: data.day,
      hourInput: data.hourInput,
    });

    if (savedChartKeyRef.current === chartKey) return;
    savedChartKeyRef.current = chartKey;
    savedChartCompletedRef.current = false;

    const saveCalculatedChart = async () => {
      try {
        setChartSaving(true);
        setChartSaveError("");
        setChartSaveNotice("");
        const entry = createStoredSajuChart(saju, data);
        saveActiveSajuChart(entry);

        if (!currentUser) {
          return;
        }

        const savePromise = persistActiveSajuChart(entry);
        chartSavePromiseRef.current = savePromise;
        const saveResult = await savePromise;

        if (!saveResult.saved) {
          chartSavePromiseRef.current = null;
          setChartSaveNotice("로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.");
          return;
        }

        savedChartCompletedRef.current = true;

        if (destination !== "/home" && !redirectedRef.current) {
          redirectedRef.current = true;
          router.replace(destination);
        }
      } catch (saveError) {
        savedChartKeyRef.current = "";
        chartSavePromiseRef.current = null;
        savedChartCompletedRef.current = false;
        setChartSaveError(
          saveError instanceof Error
            ? saveError.message
            : "만세력을 저장하지 못했습니다.",
        );
        console.error("만세력 저장 실패:", saveError);
      } finally {
        setChartSaving(false);
      }
    };

    void saveCalculatedChart();
  }, [saju, data, currentUser, destination, router]);

  const handleAiRequest = useCallback(async () => {
    if (!enrichedSaju) return;
    try {
      setAiLoading(true);
      setAiStreaming(true);
      setAiError(null);
      setAiInterpretation("");

      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saju: enrichedSaju }),
      });

      if (!response.ok) {
        throw new Error("AI 서버와 연결할 수 없습니다.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let done = false;
      let currentText = "";
      let firstChunk = true;

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;

        if (value) {
          if (firstChunk) {
            setAiLoading(false);
            firstChunk = false;
          }
          currentText += decoder.decode(value, { stream: true });
          setAiInterpretation(currentText);
        }
      }

      setAiLoading(false);
      setAiStreaming(false);
    } catch {
      setAiError("사주풀이를 불러오는 중 일시적인 오류가 발생했어요. 다시 시도해 주세요.");
      setAiLoading(false);
      setAiStreaming(false);
    }
  }, [enrichedSaju]);

  const handleGoHome = async (requestedDestination) => {
    if (!saju || !data) return;
    const target =
      typeof requestedDestination === "string"
        ? safeNextPath(requestedDestination)
        : destination;

    try {
      setChartSaveError("");
      setChartSaveNotice("");

      const entry = createStoredSajuChart(saju, data);
      saveActiveSajuChart(entry);

      if (!currentUser) {
        savePendingFortunePath(target);
        setChartSaveNotice(
          target === "/home"
            ? "운세 서비스를 이용하려면 로그인해 주세요. 로그인하면 방금 계산한 만세력이 자동으로 저장됩니다."
            : `${destinationName(target)}를 이용하려면 로그인해 주세요. 로그인 후 바로 이어서 볼 수 있습니다.`,
        );
        onRequireLogin?.();
        return;
      }

      // 이미 백그라운드 저장이 끝난 상태라면 중복 네트워크 호출 없이 즉시 이동
      if (!savedChartCompletedRef.current) {
        setChartSaving(true);
        const savePromise =
          chartSavePromiseRef.current || persistActiveSajuChart(entry);
        chartSavePromiseRef.current = savePromise;
        const saveResult = await savePromise;

        if (!saveResult.saved) {
          chartSavePromiseRef.current = null;
          savePendingFortunePath(target);
          setChartSaveNotice("로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.");
          onRequireLogin?.();
          return;
        }

        savedChartCompletedRef.current = true;
      }

      router.push(target);
    } catch (saveError) {
      chartSavePromiseRef.current = null;
      savedChartCompletedRef.current = false;
      setChartSaveError(
        saveError instanceof Error
          ? saveError.message
          : "만세력을 저장하지 못했습니다. 다시 시도해 주세요.",
      );
      console.error("만세력 저장 실패:", saveError);
    } finally {
      setChartSaving(false);
    }
  };

  const openReadingDrawer = () => {
    setReadingOpen(true);
  };

  const closeReadingDrawer = () => {
    setReadingOpen(false);
    readingTriggerRef.current?.focus();
  };

  if (loading) {
    return (
      <div className="pt-20 text-center font-bold text-primary">
        운명의 흐름을 읽고 있습니다...
      </div>
    );
  }

  if (error) {
    return <div className="pt-20 text-center text-red-500">{error}</div>;
  }

  if (!saju || !enrichedSaju) return null;

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1400px] px-4 pb-20 pt-7 sm:px-8 sm:pt-10">
      {/* 만세력 본문 (사주풀이 창을 열어도 배경에 그대로 유지) */}
      <section
        id="free-reading-chart"
        aria-label="내 만세력"
        className="mx-auto w-full min-w-0 max-w-[1040px]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="scroll-mt-24 text-[24px] font-extrabold text-[#152849] sm:text-[30px]">
            내 만세력
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReset}
              className="min-h-11 rounded-xl border border-[#cdd8ed] bg-white px-4 py-2.5 text-sm font-bold text-[#152849] transition hover:bg-[#f4f7fc]"
            >
              사주입력
            </button>
            <button
              type="button"
              disabled={chartSaving}
              onClick={() => handleGoHome("/home")}
              className="min-h-11 rounded-xl border border-[#cdd8ed] bg-white px-4 py-2.5 text-sm font-bold text-[#152849] transition hover:bg-[#f4f7fc] disabled:opacity-50"
            >
              {chartSaving ? "이동 중…" : "홈페이지"}
            </button>
            <button
              ref={readingTriggerRef}
              type="button"
              onClick={openReadingDrawer}
              aria-haspopup="dialog"
              aria-expanded={readingOpen}
              className="min-h-11 rounded-xl bg-[#2158dc] px-5 py-2.5 text-sm font-extrabold text-white shadow-md shadow-[#2158dc]/25 transition hover:bg-[#1945b0]"
            >
              무료 사주풀이 보기
            </button>
          </div>
        </div>

        {chartSaveError && (
          <p role="alert" className="mb-3 rounded-xl bg-red-50 p-4 text-sm text-red-600">
            {chartSaveError}
          </p>
        )}
        {chartSaveNotice && (
          <p role="status" className="mb-3 rounded-xl bg-[#f2f7ff] p-4 text-sm text-[#2456bd]">
            {chartSaveNotice}
          </p>
        )}

        <div className="min-w-0">
          <SajuTable saju={saju} form={data} />
        </div>
        <p className="mt-4 text-[14px] leading-6 text-[#53617a]">
          대운·세운·월운 표는 좌우로 밀어서 확인하세요.
        </p>
        <div className="mt-3 min-w-0 space-y-3">
          <div className="min-w-0 overflow-hidden">
            <Daeun daeun={saju.daeun} dayGan={saju.day.gan} birthYear={data.year} />
          </div>
          <div className="min-w-0 overflow-hidden">
            <SeunSinsalView saju={saju} />
          </div>
          <div className="min-w-0 overflow-hidden">
            <WolunSinsalView saju={saju} />
          </div>
        </div>
      </section>

      {/* 우측 하단 빠른 열기 플로팅 버튼 */}
      {!readingOpen && (
        <button
          type="button"
          onClick={openReadingDrawer}
          className="fixed bottom-6 right-5 z-30 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#152a5c] px-5 py-3 text-[15px] font-extrabold text-white shadow-xl shadow-[#152a5c]/30 transition hover:-translate-y-0.5 hover:bg-[#2158dc] sm:right-8"
        >
          <span>{aiInterpretation ? "사주풀이 다시 열기" : "내 무료 사주풀이 보기 →"}</span>
        </button>
      )}

      {/* A안: 만세력 위에 부드럽게 떠오르는 우측 슬라이드 상담 창 */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="나의 무료 사주풀이"
        aria-hidden={!readingOpen}
        className={[
          "fixed inset-0 z-50 transition-opacity duration-300",
          readingOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        ].join(" ")}
      >
        <div
          onClick={closeReadingDrawer}
          className="absolute inset-0 bg-[#0f1d3a]/30 backdrop-blur-[1.5px]"
        />

        <div
          className={[
            "absolute bottom-0 right-0 flex h-[93dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-[#f5f7fc] shadow-2xl transition-all duration-300 ease-out sm:top-0 sm:h-full sm:rounded-l-3xl sm:rounded-tr-none",
            readingExpanded ? "sm:max-w-[940px]" : "sm:max-w-[660px]",
            readingOpen
              ? "translate-y-0 sm:translate-x-0"
              : "translate-y-full sm:translate-y-0 sm:translate-x-full",
          ].join(" ")}
        >
          <AIResult
            key={chartSessionKey}
            saju={enrichedSaju}
            interpretation={aiInterpretation}
            loading={aiLoading}
            streaming={aiStreaming}
            error={aiError}
            onRequest={handleAiRequest}
            onRequireLogin={onRequireLogin}
            onExplore={handleGoHome}
            currentUser={currentUser}
            chartSaving={chartSaving}
            autoStart
            isActive={readingOpen}
            isDrawer
            isExpanded={readingExpanded}
            onToggleExpand={() => setReadingExpanded((prev) => !prev)}
            onClose={closeReadingDrawer}
          />
        </div>
      </div>
    </div>
  );
}