"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Smartphone,
  Sparkles,
} from "lucide-react";

type TalismanDetail = {
  id: string;
  recipientName: string;
  monthId: string;
  hanja: string;
  theme: string;
  cautionTitle: string;
  startDate: string;
  endDate: string;
  alarmTime: string;
  alarmEnabled: boolean;
  status: string;
};

type DayPrescription = {
  id: string;
  day_number: number;
  target_date: string;
  iljin: string;
  quote: string;
  action_tip: string;
};

function formatDateKo(dateStr: string) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(dt);
}

export default function CustomerLivingTalismanPage() {
  const params = useParams<{ id: string }>();
  const talismanId = typeof params?.id === "string" ? params.id : "";

  const [talisman, setTalisman] = useState<TalismanDetail | null>(null);
  const [prescriptions, setPrescriptions] = useState<DayPrescription[]>([]);
  const [currentDayNumber, setCurrentDayNumber] = useState<number>(1);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [isExpired, setIsExpired] = useState<boolean>(false);

  const [baseImageUrl, setBaseImageUrl] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingImage, setLoadingImage] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const [alarmTime, setAlarmTime] = useState<string>("08:00");
  const [alarmEnabled, setAlarmEnabled] = useState<boolean>(true);
  const [savingAlarm, setSavingAlarm] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [installGuideOpen, setInstallGuideOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? "" : prev));
    }, 3200);
  };

  const loadTalisman = useCallback(async () => {
    if (!talismanId) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/fortune/talisman/${encodeURIComponent(talismanId)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) {
        throw new Error(data?.error || "내 부적을 불러오지 못했습니다.");
      }

      setTalisman(data.talisman);
      setPrescriptions(data.prescriptions || []);
      setCurrentDayNumber(Number(data.currentDayNumber || 1));
      setSelectedDay(Number(data.currentDayNumber || 1));
      setIsExpired(Boolean(data.isExpired));
      setAlarmTime(data.talisman?.alarmTime || "08:00");
      setAlarmEnabled(Boolean(data.talisman?.alarmEnabled ?? true));
    } catch (err) {
      setError(err instanceof Error ? err.message : "내 부적을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [talismanId]);

  useEffect(() => {
    void loadTalisman();
  }, [loadTalisman]);

  // 고객의 구매 부적 원본 배경(워터마크 제거) 로드
  useEffect(() => {
    if (!talisman) return;
    let cancelled = false;
    let objectUrl = "";

    const fetchBaseImage = async () => {
      setLoadingImage(true);
      try {
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId: talisman.monthId,
            hanja: talisman.hanja,
            theme: talisman.theme,
            variant: "download",
          }),
        });
        if (!res.ok) throw new Error("부적 이미지를 불러오지 못했습니다.");
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBaseImageUrl(objectUrl);
      } catch {
        if (!cancelled) setBaseImageUrl("");
      } finally {
        if (!cancelled) setLoadingImage(false);
      }
    };

    void fetchBaseImage();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [talisman]);

  const activePrescription = useMemo(() => {
    return (
      prescriptions.find((p) => p.day_number === selectedDay) ||
      prescriptions[prescriptions.length - 1] ||
      null
    );
  }, [prescriptions, selectedDay]);

  const dateLabel = activePrescription
    ? `${formatDateKo(activePrescription.target_date)} · ${activePrescription.day_number}일차`
    : "";

  const handleSaveAlarm = async (nextTime: string, nextEnabled: boolean) => {
    if (!talisman || savingAlarm) return;
    setAlarmTime(nextTime);
    setAlarmEnabled(nextEnabled);
    setSavingAlarm(true);
    try {
      const res = await fetch(`/api/fortune/talisman/${encodeURIComponent(talisman.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alarmTime: nextTime, alarmEnabled: nextEnabled }),
      });
      if (!res.ok) throw new Error("저장 실패");
      showToast(
        nextEnabled
          ? `매일 오전 ${nextTime}에 오늘의 처방 알림을 받도록 저장했어요.`
          : "아침 알림을 잠시 꺼두었어요.",
      );
    } catch {
      showToast("알림 설정 저장 중 오류가 발생했습니다.");
    } finally {
      setSavingAlarm(false);
    }
  };

  const handleDownloadWallpaper = async () => {
    if (!talisman || !activePrescription || downloading) return;
    setDownloading(true);
    try {
      const res = await fetch("/api/fortune/talisman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthId: talisman.monthId,
          hanja: talisman.hanja,
          theme: talisman.theme,
          variant: "download",
          dateLabel,
          quote: activePrescription.quote,
        }),
      });
      if (!res.ok) throw new Error("이미지 생성에 실패했습니다.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `운세인사이트_내부적_${activePrescription.target_date}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("오늘 글귀가 새겨진 부적 원본(1080×1920)이 저장되었어요!");
    } catch {
      showToast("이미지 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="grid min-h-[70vh] place-items-center bg-white px-4">
        <div className="text-center">
          <span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-[#dce5f2] border-t-[#2158dc]" />
          <p className="mt-4 text-[16px] font-bold text-[#25344d]">
            오늘의 부적 처방을 열고 있습니다
          </p>
        </div>
      </div>
    );
  }

  if (error || !talisman) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#dce5f2] bg-white p-8 shadow-xs">
          <p className="text-[18px] font-extrabold text-[#10203e]">
            {error || "부적을 찾을 수 없습니다."}
          </p>
          <Link
            href="/mypage"
            className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-[#2158dc] px-6 text-[15px] font-extrabold text-white"
          >
            마이페이지로 이동
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-74px)] w-full bg-[#f6f8fd] text-[#10203e]">
      <div className="mx-auto w-full max-w-[1040px] px-4 pb-24 pt-6 sm:px-8 sm:pt-9">
        {/* 상단 바 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fdf3df] px-3 py-1 text-[13px] font-extrabold text-[#8a540d]">
              <Sparkles className="h-3.5 w-3.5" />
              {talisman.recipientName}님의 30일 살아있는 개운 부적
            </span>
            <h1 className="mt-2 text-[24px] font-black tracking-tight text-[#10203e] sm:text-[30px]">
              {talisman.cautionTitle}
            </h1>
          </div>

          <Link
            href="/mypage"
            className="inline-flex min-h-10 items-center rounded-xl border border-[#c6d6f0] bg-white px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#edf3ff]"
          >
            내 부적 보관함
          </Link>
        </div>

        {toast && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-2xl border border-[#cfe0fa] bg-[#eef5ff] px-4 py-3 text-[14.5px] font-bold text-[#1843ad]"
          >
            <Check className="h-4 w-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {isExpired && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f0d89d] bg-[#fdf5de] px-5 py-4">
            <p className="text-[14.5px] font-bold text-[#7a520d]">
              30일 수호 기간({talisman.startDate} ~ {talisman.endDate})이 마무리되었습니다. 다음 달 운세에 맞춘 새 부적으로 이어가 보세요.
            </p>
            <Link
              href="/fortune/tojeong/2027"
              className="inline-flex min-h-10 items-center rounded-xl bg-[#8a540d] px-4 text-[14px] font-extrabold text-white"
            >
              다음 달 부적 보기 →
            </Link>
          </div>
        )}

        {/* 본문: 왼쪽 실제 부적 카드 / 오른쪽 오늘 실천 & 알림 설정 */}
        <div className="mt-6 grid gap-7 lg:grid-cols-[400px_1fr] lg:items-start">
          {/* 왼쪽: 9:16 실제 고객 전용 부적 */}
          <div className="flex flex-col items-center">
            <div className="relative aspect-[9/16] w-full max-w-[390px] overflow-hidden rounded-[26px] border border-[#2d2922] bg-[#161512] shadow-[0_22px_50px_rgba(14,18,28,0.28)]">
              {loadingImage || !baseImageUrl ? (
                <div className="grid h-full w-full place-items-center text-[#e8d4aa]">
                  <span className="h-9 w-9 animate-spin rounded-full border-4 border-[#e8d4aa]/25 border-t-[#e8c984]" />
                </div>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={baseImageUrl}
                    alt={`${talisman.recipientName}님의 개운 부적`}
                    className="h-full w-full object-cover"
                  />
                  {activePrescription && (
                    <div
                      className="pointer-events-none absolute inset-x-[8.5%] top-[68%] flex h-[12.5%] flex-col items-center justify-center rounded-2xl px-3.5 text-center"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(14,13,11,0.12) 0%, rgba(14,13,11,0.66) 24%, rgba(14,13,11,0.66) 76%, rgba(14,13,11,0.12) 100%)",
                      }}
                    >
                      <p className="text-[11px] font-bold tracking-wider text-[#e8c984] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                        {dateLabel}
                      </p>
                      <p
                        className="mt-1.5 text-[14px] font-semibold leading-[1.48] text-[#fff7e8] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
                        style={{ wordBreak: "keep-all" }}
                      >
                        “{activePrescription.quote}”
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 지나온 날짜 복습 컨트롤 (오늘 이후는 잠금) */}
            <div className="mt-4 flex w-full max-w-[390px] items-center justify-between rounded-2xl border border-[#dce5f2] bg-white px-3.5 py-2.5">
              <button
                type="button"
                disabled={selectedDay <= 1}
                onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
                className="inline-flex min-h-9 items-center gap-1 rounded-xl px-2.5 text-[13.5px] font-bold text-[#25344d] hover:bg-[#f0f5ff] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                이전 날
              </button>

              <span className="flex items-center gap-1.5 text-[14px] font-extrabold text-[#10203e]">
                <Calendar className="h-4 w-4 text-[#2158dc]" />
                {selectedDay}일차 / 30일
              </span>

              <button
                type="button"
                disabled={selectedDay >= currentDayNumber}
                onClick={() => setSelectedDay((d) => Math.min(currentDayNumber, d + 1))}
                className="inline-flex min-h-9 items-center gap-1 rounded-xl px-2.5 text-[13.5px] font-bold text-[#25344d] hover:bg-[#f0f5ff] disabled:opacity-35"
              >
                {selectedDay >= currentDayNumber && currentDayNumber < 30 ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    내일 열림
                  </>
                ) : (
                  <>
                    다음 날
                    <ChevronRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>

            {/* 핵심 고객 액션 2버튼 */}
            <div className="mt-3 grid w-full max-w-[390px] gap-2.5">
              <button
                type="button"
                disabled={downloading || !activePrescription}
                onClick={() => void handleDownloadWallpaper()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#2158dc] px-4 text-[15px] font-extrabold text-white shadow-sm hover:bg-[#1843ad] disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {downloading ? "고화질 부적 생성 중…" : "오늘 부적 배경화면 저장 (1080×1920)"}
              </button>

              <button
                type="button"
                onClick={() => setInstallGuideOpen((v) => !v)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#bfd3f4] bg-white px-4 text-[14.5px] font-extrabold text-[#1843ad] hover:bg-[#edf3ff]"
              >
                <Smartphone className="h-4 w-4" />
                내 바탕화면에 부적 아이콘 놓기
              </button>
            </div>

            {installGuideOpen && (
              <div className="mt-3 w-full max-w-[390px] rounded-2xl border border-[#cfe0fa] bg-white p-4 text-[13.5px] leading-6 text-[#354663]">
                <p className="font-extrabold text-[#10203e]">
                  용량 부담 없이 바탕화면에 부적 두는 방법
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>
                    <strong>갤럭시:</strong> 브라우저 메뉴(⋮) → <strong>‘홈 화면에 추가’</strong>
                  </li>
                  <li>
                    <strong>아이폰:</strong> 사파리 하단 공유(□↑) → <strong>‘홈 화면에 추가’</strong>
                  </li>
                  <li>
                    내일 아침 바탕화면 아이콘을 누르면 오늘의 새 처방이 담긴 부적이 바로 열립니다.
                  </li>
                </ul>
              </div>
            )}
          </div>

          {/* 오른쪽: 오늘 처방 전문 + 실천 한마디 + 알림 설정 */}
          <div className="space-y-5">
            {activePrescription && (
              <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-[#1e1a14] px-3 py-1 text-[12.5px] font-extrabold text-[#f2d692]">
                    {activePrescription.day_number}일차 처방 · {formatDateKo(activePrescription.target_date)}
                  </span>
                  {activePrescription.iljin && (
                    <span className="text-[13px] font-bold text-[#66768f]">
                      오늘 일진: {activePrescription.iljin}
                    </span>
                  )}
                </div>

                <p className="mt-4 text-[21px] font-black leading-9 text-[#1c1711] sm:text-[23px]">
                  “{activePrescription.quote}”
                </p>

                <div className="mt-5 rounded-2xl border border-[#ebdcb9] bg-[#fdfaf2] px-4 py-4">
                  <p className="text-[13px] font-extrabold text-[#8a540d]">
                    오늘 바로 실천할 한마디
                  </p>
                  <p className="mt-1 text-[16px] font-bold text-[#2b241c]">
                    {activePrescription.action_tip}
                  </p>
                </div>
              </section>
            )}

            {/* 아침 처방 알림 설정 */}
            <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-[17.5px] font-extrabold text-[#10203e]">
                  <Bell className="h-5 w-5 text-[#2158dc]" />
                  매일 아침 처방 알림 시간
                </h2>
                <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] font-bold text-[#45556e]">
                  <input
                    type="checkbox"
                    checked={alarmEnabled}
                    onChange={(e) => void handleSaveAlarm(alarmTime, e.target.checked)}
                    className="h-4 w-4 accent-[#2158dc]"
                  />
                  알림 받기
                </label>
              </div>

              <p className="mt-1.5 text-[14px] text-[#52627a]">
                선택하신 시각에 맞춰 오늘의 액운 방어 처방이 준비됩니다.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {["07:00", "07:30", "08:00", "08:30", "09:00"].map((time) => (
                  <button
                    key={time}
                    type="button"
                    disabled={savingAlarm || !alarmEnabled}
                    onClick={() => void handleSaveAlarm(time, true)}
                    className={`min-h-10 rounded-xl px-4 text-[14px] font-extrabold transition disabled:opacity-45 ${
                      alarmTime === time && alarmEnabled
                        ? "bg-[#2158dc] text-white"
                        : "border border-[#d0dcf0] bg-[#f7faff] text-[#354663] hover:bg-[#e8f0fe]"
                    }`}
                  >
                    오전 {time}
                  </button>
                ))}
              </div>
            </section>

            {/* 부적 보호 기간 요약 */}
            <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs">
              <h2 className="text-[16px] font-extrabold text-[#10203e]">내 부적 이용 정보</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-[14px]">
                <div className="rounded-xl bg-[#f8faff] p-3">
                  <dt className="text-[#66768f]">보호 기간</dt>
                  <dd className="mt-0.5 font-extrabold text-[#10203e]">
                    {talisman.startDate} ~ {talisman.endDate}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#f8faff] p-3">
                  <dt className="text-[#66768f]">진행 일차</dt>
                  <dd className="mt-0.5 font-extrabold text-[#1843ad]">
                    {currentDayNumber}일차 / 총 30일
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}