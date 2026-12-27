"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import {
  ACTIVE_SAJU_CHANGED_EVENT,
  readActiveSajuChart,
} from "@/app/lib/saju/chart-storage";

const BG_OPTIONS = [
  { id: "bg-talisman1", label: "부적 디자인 1" },
  { id: "bg-talisman2", label: "부적 디자인 2" },
  { id: "bg-talisman3", label: "부적 디자인 3" },
  { id: "bg-talisman4", label: "부적 디자인 4" },
  { id: "bg-talisman5", label: "부적 디자인 5" },
] as const;

type CautionPreset = {
  id: string;
  label: string;
  caution: string;
  prescriptions: { quote: string; action: string }[];
};

// 토정비결 월별 액운 유형별 30일 처방 샘플
const CAUTION_PRESETS: CautionPreset[] = [
  {
    id: "speech",
    label: "구설 · 말실수 방어",
    caution: "이달 액운 주의: 감정적인 말다툼과 뜻밖의 오해",
    prescriptions: [
      { quote: "급히 내뱉은 한마디보다 삼킨 한마디가 오늘의 나를 지킵니다.", action: "답장·대화 전 속으로 세 번만 세고 말하기" },
      { quote: "상대의 말투가 거칠어도 내 마음까지 함께 흔들릴 이유는 없습니다.", action: "서운한 순간 바로 따지지 않고 10분 숨 고르기" },
      { quote: "설명하려 애쓰지 않아도 시간이 지나면 진심은 제자리를 찾습니다.", action: "변명하고 싶은 순간 한 줄만 남기고 멈추기" },
      { quote: "오늘 들은 남의 이야기는 내 선에서 조용히 덮어두는 것이 복입니다.", action: "험담 자리에서는 미소만 짓고 화제 바꾸기" },
      { quote: "가까운 사이일수록 당연하다는 마음을 내려놓으면 다툼이 비켜갑니다.", action: "가족·동료에게 고맙다는 인사 먼저 건네기" },
      { quote: "확신 없는 추측은 입 밖으로 꺼내지 않을 때 가장 안전합니다.", action: "확인되지 않은 소식은 전달하지 않기" },
      { quote: "오늘 나의 침착함은 어떤 날카로운 말도 튕겨내는 단단한 방패입니다.", action: "목소리 톤을 한 단계 낮춰 천천히 말하기" },
      { quote: "억울한 마음이 들수록 감정을 가라앉힌 뒤에 꺼내는 말이 힘을 얻습니다.", action: "감정이 올라올 땐 메모장에 적고 밤에 다시 읽기" },
      { quote: "말을 줄이고 듣는 시간을 늘리면 놓쳤던 상대의 진심이 보입니다.", action: "상대 말이 끝난 뒤 2초 쉬었다 대답하기" },
      { quote: "농담처럼 던진 가벼운 말도 오늘은 무겁게 돌아올 수 있습니다.", action: "외모·돈·가족 이야기는 가벼운 농담도 피하기" },
      { quote: "침묵은 회피가 아니라 상황을 내 편으로 만드는 가장 지혜로운 선택입니다.", action: "논쟁이 길어지면 생각해 보고 말씀드리겠다고 하기" },
      { quote: "화난 상태에서 내린 결론은 마음이 풀린 뒤 반드시 후회를 남깁니다.", action: "화나는 일이 생겨도 오늘 자정 전엔 결론 내리지 않기" },
      { quote: "부드러운 거절이 억지 수락보다 서로의 관계를 오래 지킵니다.", action: "무리한 부탁엔 가능한 범위만 정중히 말하기" },
      { quote: "좋은 소식은 조용히 간직할수록 단단하게 익어갑니다.", action: "확정되지 않은 계획은 주변에 미리 알리지 않기" },
      { quote: "말의 온도를 조금만 높이면 차가웠던 분위기도 금세 녹아내립니다.", action: "요청할 때 부탁드린다는 한마디 꼭 붙이기" },
    ],
  },
  {
    id: "wealth",
    label: "재물 누수 · 지출 방어",
    caution: "이달 액운 주의: 충동 소비와 확인 없는 금전 약속",
    prescriptions: [
      { quote: "장바구니에 담은 물건은 하루만 재워두면 꼭 필요한 것만 남습니다.", action: "오늘 결제 버튼 누르기 전 내일 아침까지 보류하기" },
      { quote: "체면 때문에 쓰는 돈은 고마움보다 뒤늦은 후회를 남기기 쉽습니다.", action: "무리해서 한턱내거나 과한 선물 결제하지 않기" },
      { quote: "작은 새는 구멍을 막아야 큰 재물이 담길 그릇이 단단해집니다.", action: "어제 쓴 카드 내역 3줄만 눈으로 확인하기" },
      { quote: "남의 수익 이야기에 조급해하지 마세요. 내 속도로 지키는 돈이 내 돈입니다.", action: "확인되지 않은 추천·투자 정보엔 송금하지 않기" },
      { quote: "피곤하고 허기질 때 하는 쇼핑은 필요한 것이 아니라 위로를 사는 것입니다.", action: "배고플 때 마트·배달 앱 열지 않기" },
      { quote: "할인율에 끌려 산 물건은 결국 쓰지 않는 짐이 되어 자리를 차지합니다.", action: "오늘만 특가 문구가 보이면 앱 바로 닫기" },
      { quote: "돈의 흐름을 기록하는 순간, 새어나가던 기운이 제자리로 돌아옵니다.", action: "오늘 지출한 금액 합계 한 번만 적어보기" },
      { quote: "공짜나 과한 혜택을 약속하는 제안 뒤에는 반드시 숨은 조건이 있습니다.", action: "계약서·약관의 작은 글씨 한 번 더 확인하기" },
      { quote: "서두르는 계약에는 빈틈이 생깁니다. 하루 늦추면 더 좋은 조건이 보입니다.", action: "큰 금액 결제는 신뢰하는 사람과 한 번 상의하기" },
      { quote: "감정이 흔들릴 때는 지갑을 닫고 몸을 움직이는 편이 훨씬 이롭습니다.", action: "스트레스 쇼핑 대신 20분 가볍게 걷기" },
      { quote: "말로만 하는 금전 약속은 훗날 오해의 씨앗이 됩니다.", action: "돈과 관련된 약속은 반드시 문자로 남기기" },
      { quote: "불안해서 급히 움직이는 돈은 방향을 잃기 쉽습니다.", action: "오늘 하루는 자산 이동이나 해지 결정 미루기" },
      { quote: "오늘 아낀 만 원은 내일의 선택권을 넓히는 든든한 씨앗입니다.", action: "습관적인 간식·커피 결제 한 번만 건너뛰기" },
      { quote: "집 안의 묵은 물건을 비워내면 새로운 재물운이 들어올 자리가 열립니다.", action: "지갑 속 오래된 영수증과 안 쓰는 쿠폰 정리하기" },
      { quote: "복잡한 계산보다 지금 꼭 필요한가라는 질문 하나면 충분합니다.", action: "결제 전 없어도 일주일 살 수 있는지 묻기" },
    ],
  },
  {
    id: "decision",
    label: "성급함 · 판단 실수 방어",
    caution: "이달 액운 주의: 조급한 결정과 준비 없는 방향 전환",
    prescriptions: [
      { quote: "안개가 짙을 때는 빨리 달리는 것보다 잠시 멈춰 길을 확인하는 것이 빠릅니다.", action: "오늘 중요한 결정은 24시간만 보류하기" },
      { quote: "남들이 서두른다고 내 걸음까지 덩달아 급해질 필요는 없습니다.", action: "일정표에서 가장 중요한 일 1가지만 먼저 끝내기" },
      { quote: "작은 빈틈을 미리 살피는 꼼꼼함이 나중에 큰 수고를 덜어줍니다.", action: "보내는 문서·숫자 제출 전 한 번 더 확인하기" },
      { quote: "상대의 재촉에 떠밀려 내린 선택은 결국 내 몫의 책임으로 남습니다.", action: "지금 바로 결정하라는 말에 휘둘리지 않기" },
      { quote: "컨디션이 떨어진 날은 판단력도 흐려집니다. 오늘은 쉬어가는 것이 최선입니다.", action: "중요한 판단은 미루고 오늘 밤 30분 일찍 자기" },
      { quote: "오늘의 신중함은 망설임이 아니라 더 단단한 도약을 위한 도움닫기입니다.", action: "결정 전 장점 2가지와 단점 2가지 나란히 적기" },
      { quote: "혼자 고민하면 길어지는 문제도 믿을 만한 사람의 한마디에 길이 열립니다.", action: "고민되는 사안을 믿는 지인에게 짧게 묻기" },
      { quote: "성급한 약속은 신뢰를 깎지만, 지킬 수 있는 약속은 믿음을 쌓습니다.", action: "마감 기한을 말할 때 여유 시간 하루 더 잡기" },
      { quote: "눈앞의 작은 이익에 흔들리지 않으면 더 큰 기회가 제 발로 찾아옵니다.", action: "조건이 지나치게 급한 제안은 한 발 물러서기" },
      { quote: "말보다 기록이 정확합니다. 중요한 내용은 반드시 글로 남겨두세요.", action: "회의나 통화 후 핵심 내용 3줄 메모하기" },
      { quote: "조급함을 내려놓은 자리에 비로소 맑은 판단력이 찾아옵니다.", action: "점심 식사 후 10분간 스마트폰 없이 걷기" },
      { quote: "내가 통제할 수 없는 일은 내려놓고 내가 할 수 있는 일에만 힘을 모으세요.", action: "걱정 목록에서 내가 바꿀 수 없는 일 지우기" },
      { quote: "한 번 더 확인하는 습관이 당신을 가장 믿음직한 사람으로 만듭니다.", action: "약속 시간과 장소 출발 전 다시 확인하기" },
      { quote: "방향이 맞다면 속도는 조금 느려도 결국 원하는 곳에 도착합니다.", action: "지난주보다 나아진 점 한 가지 떠올리기" },
      { quote: "지금까지 걸어온 경험이 이미 당신 안에 충분한 나침반이 되어 있습니다.", action: "내 직관과 경험을 믿고 차분히 한 걸음 내딛기" },
    ],
  },
];

function getCurrentMonthId() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  return `${y}-${m}`;
}

function formatKoreanDateByOffset(dayIndex: number) {
  const target = new Date();
  target.setDate(target.getDate() + dayIndex);
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).formatToParts(target);

  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  return {
    full: `${year} ${month} ${day} (${weekday})`,
    short: `${month} ${day} (${weekday})`,
  };
}

export default function LivingTalismanExperiencePage() {
  const [selectedBg, setSelectedBg] = useState<string>("bg-talisman1");
  const [hanja, setHanja] = useState<string>("榮");
  const [presetId, setPresetId] = useState<string>(CAUTION_PRESETS[0].id);
  const [dayIndex, setDayIndex] = useState<number>(0);
  const [showWatermark, setShowWatermark] = useState<boolean>(false);
  const [recipientName, setRecipientName] = useState<string>("나");
  const [alarmTime, setAlarmTime] = useState<string>("08:00");
  const [installGuideOpen, setInstallGuideOpen] = useState<boolean>(false);

  const [baseImageUrl, setBaseImageUrl] = useState<string>("");
  const [loadingBase, setLoadingBase] = useState<boolean>(true);
  const [baseError, setBaseError] = useState<string>("");
  const [downloading, setDownloading] = useState<boolean>(false);
  const [toast, setToast] = useState<string>("");

  const monthId = useMemo(() => getCurrentMonthId(), []);

  useEffect(() => {
    const syncActiveProfile = () => {
      const active = readActiveSajuChart();
      const name = active?.birthProfile?.profileName?.trim();
      if (name && name !== "내 사주") {
        setRecipientName(name);
      }
    };
    syncActiveProfile();
    window.addEventListener(ACTIVE_SAJU_CHANGED_EVENT, syncActiveProfile);
    return () => {
      window.removeEventListener(ACTIVE_SAJU_CHANGED_EVENT, syncActiveProfile);
    };
  }, []);

  // 실제 제작하신 부적 원본 이미지(/api/fortune/talisman)를 불러옵니다.
  useEffect(() => {
    let cancelled = false;
    let createdUrl = "";

    const loadRealTalisman = async () => {
      setLoadingBase(true);
      setBaseError("");
      try {
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId,
            hanja,
            theme: selectedBg,
            variant: showWatermark ? "preview" : "download",
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || "부적 이미지를 불러오지 못했습니다.");
        }
        const blob = await res.blob();
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setBaseImageUrl(createdUrl);
      } catch (err) {
        if (!cancelled) {
          setBaseImageUrl("");
          setBaseError(
            err instanceof Error ? err.message : "부적 이미지를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (!cancelled) setLoadingBase(false);
      }
    };

    void loadRealTalisman();
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [monthId, hanja, selectedBg, showWatermark]);

  const preset = useMemo(
    () => CAUTION_PRESETS.find((item) => item.id === presetId) ?? CAUTION_PRESETS[0],
    [presetId],
  );

  const safeDayIndex = Math.max(0, Math.min(29, dayIndex));
  const daily = preset.prescriptions[safeDayIndex % preset.prescriptions.length];
  const dateInfo = useMemo(() => formatKoreanDateByOffset(safeDayIndex), [safeDayIndex]);
  const overlayDateLabel = `${dateInfo.short} · ${preset.label}`;

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? "" : prev));
    }, 3500);
  };

  // 실제 서버(/api/fortune/talisman)에서 처방 글귀가 합성된 1080×1920 고화질 PNG 다운로드
  const handleDownloadRealTalisman = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await fetch("/api/fortune/talisman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthId,
          hanja,
          theme: selectedBg,
          variant: "download",
          dateLabel: overlayDateLabel,
          quote: daily.quote,
        }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || "부적 이미지 생성에 실패했습니다.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `운세인사이트_토정비결부적_${safeDayIndex + 1}일차.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showToast(`${safeDayIndex + 1}일차 처방 글귀가 새겨진 원본 부적(1080×1920)이 저장되었어요!`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "이미지 저장 중 오류가 발생했습니다.",
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-74px)] w-full bg-white text-[#10203e]">
      <div className="mx-auto w-full max-w-[1320px] px-4 pb-24 pt-8 sm:px-8 sm:pt-10">
        {/* 상단 헤더 */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fdf3df] px-3.5 py-1 text-[13.5px] font-extrabold text-[#8a540d]">
                <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-current opacity-85" aria-hidden="true" />
                토정비결 월별 액운 방어 · 살아있는 디지털 부적
              </span>
              <span className="rounded-full bg-[#edf3ff] px-3 py-1 text-[13px] font-bold text-[#1843ad]">
                실제 부적 디자인 연동
              </span>
            </div>
            <h1 className="mt-2.5 text-[28px] font-black tracking-tight text-[#10203e] sm:text-[36px]">
              우리 부적에 매일 처방 글귀가 나타나는 모습
            </h1>
            <p className="mt-2 max-w-3xl text-[16px] leading-7 text-[#52627a]">
              토정비결에서 구매한 실제 금박 부적의 <strong>원형 빛 아래 · 붉은 낙관 위 빈 공간</strong>에 매일 아침 이달의 액운을 이겨낼 한 줄 처방이 자동으로 바뀌어 표시됩니다.
            </p>
          </div>

          <Link
            href="/fortune/tojeong/2027"
            className="inline-flex min-h-11 items-center rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-4 text-[14.5px] font-extrabold text-[#1843ad] transition hover:bg-[#eaf1fe]"
          >
            토정비결로 돌아가기 →
          </Link>
        </header>

        {toast && (
          <div
            role="status"
            className="mt-5 flex items-center gap-2 rounded-2xl border border-[#cfe0fa] bg-[#f0f6ff] px-5 py-3.5 text-[15.5px] font-bold text-[#1843ad]"
          >
            <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{toast}</span>
          </div>
        )}

        {/* 상단 옵션: 실제 부적 배경 1~5 & 액운 유형 선택 */}
        <section className="mt-7 grid gap-4 rounded-3xl border border-[#dce5f2] bg-[#f8faff] p-5 sm:grid-cols-2 sm:p-6">
          <div>
            <p className="text-[14.5px] font-extrabold text-[#10203e]">
              1. 실제 부적 배경 시안 선택 (bg-talisman1~5)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {BG_OPTIONS.map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => setSelectedBg(bg.id)}
                  className={`min-h-10 rounded-xl px-3.5 text-[14px] font-bold transition ${
                    selectedBg === bg.id
                      ? "bg-[#2158dc] text-white shadow-xs"
                      : "border border-[#cfdbee] bg-white text-[#354663] hover:bg-[#edf3ff]"
                  }`}
                >
                  {bg.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[13.5px]">
              <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-[#45556e]">
                <input
                  type="checkbox"
                  checked={showWatermark}
                  onChange={(e) => setShowWatermark(e.target.checked)}
                  className="h-4 w-4 accent-[#2158dc]"
                />
                구매 전 미리보기 워터마크 켜기
              </label>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[#52627a]">한자:</span>
                <input
                  type="text"
                  maxLength={1}
                  value={hanja}
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    if (val) setHanja(val);
                  }}
                  aria-label="부적 한자"
                  className="h-8 w-12 rounded-lg border border-[#cbd6e6] bg-white text-center text-[15px] font-extrabold text-[#10203e]"
                />
              </div>
            </div>
          </div>

          <div>
            <p className="text-[14.5px] font-extrabold text-[#10203e]">
              2. 토정비결 이달의 액운 처방 테마 선택
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {CAUTION_PRESETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPresetId(item.id)}
                  className={`min-h-10 rounded-xl px-3.5 text-[14px] font-bold transition ${
                    presetId === item.id
                      ? "bg-[#1a2c54] text-white shadow-xs"
                      : "border border-[#cfdbee] bg-white text-[#354663] hover:bg-[#edf3ff]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-[13.5px] font-semibold text-[#6a5228]">
              {preset.caution}
            </p>
          </div>
        </section>

        {/* 메인: 왼쪽 실제 9:16 부적 프리뷰 / 오른쪽 잠금화면 알림 + 실천 가이드 */}
        <section className="mt-8 grid gap-8 lg:grid-cols-[440px_1fr] lg:items-start">
          {/* 왼쪽: 실제 부적 이미지 + 실시간 처방 글귀 오버레이 */}
          <div className="flex flex-col items-center">
            <div className="mb-3 flex w-full max-w-[390px] items-center justify-between text-[14px]">
              <span className="font-extrabold text-[#1843ad]">
                실제 부적 + 매일 바뀌는 처방 글귀
              </span>
              <span className="rounded-full bg-[#fdf3df] px-2.5 py-0.5 text-[12.5px] font-extrabold text-[#8a540d]">
                {safeDayIndex + 1}일차 / 30일
              </span>
            </div>

            {/* 9:16 실제 부적 카드 */}
            <div className="relative aspect-[9/16] w-full max-w-[390px] overflow-hidden rounded-[26px] border border-[#2d2922] bg-[#161512] shadow-[0_22px_50px_rgba(14,18,28,0.28)]">
              {loadingBase ? (
                <div className="grid h-full w-full place-items-center text-center text-[#e8d4aa]">
                  <div>
                    <span className="mx-auto block h-9 w-9 animate-spin rounded-full border-4 border-[#e8d4aa]/25 border-t-[#e8c984]" />
                    <p className="mt-3 text-[14px] font-bold">
                      실제 부적 이미지를 불러오는 중…
                    </p>
                  </div>
                </div>
              ) : baseError ? (
                <div className="grid h-full w-full place-items-center p-6 text-center text-[#f7d8b5]">
                  <p className="text-[14.5px] font-bold leading-6">{baseError}</p>
                </div>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={baseImageUrl}
                    alt={`${hanja} 토정비결 월별 액운 방어 부적`}
                    className="h-full w-full object-cover"
                  />

                  {/* 금빛 원 아래 ~ 붉은 낙관 위(68% ~ 80.5%) 빈 공간에 들어가는 처방 글귀 */}
                  <div
                    className="pointer-events-none absolute inset-x-[8.5%] top-[68%] flex h-[12.5%] flex-col items-center justify-center rounded-2xl px-3.5 text-center"
                    style={{
                      background:
                        "linear-gradient(180deg, rgba(14,13,11,0.12) 0%, rgba(14,13,11,0.64) 24%, rgba(14,13,11,0.64) 76%, rgba(14,13,11,0.12) 100%)",
                    }}
                  >
                    <p className="text-[11px] font-bold tracking-wider text-[#e8c984] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                      {overlayDateLabel}
                    </p>
                    <p
                      className="mt-1.5 text-[14px] font-semibold leading-[1.48] text-[#fff7e8] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
                      style={{ wordBreak: "keep-all" }}
                    >
                      “{daily.quote}”
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* 1일차 ~ 30일차 날짜 넘겨보기 */}
            <div className="mt-5 w-full max-w-[390px] rounded-2xl border border-[#dce5f2] bg-[#f8faff] p-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={safeDayIndex === 0}
                  onClick={() => setDayIndex((d) => Math.max(0, d - 1))}
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[#cbd6e6] bg-white px-3 text-[13.5px] font-bold text-[#25344d] hover:bg-[#edf3ff] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  이전 날
                </button>
                <span className="flex items-center gap-1.5 text-[14.5px] font-extrabold text-[#10203e]">
                  <Calendar className="h-4 w-4 text-[#2158dc]" />
                  {safeDayIndex + 1}일차 ({dateInfo.short})
                </span>
                <button
                  type="button"
                  disabled={safeDayIndex === 29}
                  onClick={() => setDayIndex((d) => Math.min(29, d + 1))}
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[#cbd6e6] bg-white px-3 text-[13.5px] font-bold text-[#25344d] hover:bg-[#edf3ff] disabled:opacity-40"
                >
                  다음 날
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={29}
                value={safeDayIndex}
                onChange={(e) => setDayIndex(Number(e.target.value))}
                aria-label="부적 일차 선택"
                className="mt-3 w-full accent-[#2158dc]"
              />
            </div>

            {/* 실제 1080×1920 합성 PNG 저장 & 바탕화면 설치 안내 */}
            <div className="mt-3.5 grid w-full max-w-[390px] grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={downloading || Boolean(baseError)}
                onClick={() => void handleDownloadRealTalisman()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#2158dc] px-4 text-[15px] font-extrabold text-white shadow-sm transition hover:bg-[#1843ad] disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {downloading
                  ? "고화질 부적 합성 중…"
                  : "이 글귀가 새겨진 부적 이미지 저장 (1080×1920)"}
              </button>

              <button
                type="button"
                onClick={() => setInstallGuideOpen((prev) => !prev)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#bfd3f4] bg-white px-4 text-[14.5px] font-extrabold text-[#1843ad] transition hover:bg-[#edf3ff]"
              >
                <Smartphone className="h-4 w-4" />
                바탕화면에 살아있는 부적 놓기 (설치 안내)
              </button>
            </div>

            {installGuideOpen && (
              <div className="mt-3 w-full max-w-[390px] rounded-2xl border border-[#cfe0fa] bg-[#f8faff] p-4 text-[13.5px] leading-6 text-[#354663]">
                <p className="font-extrabold text-[#10203e]">
                  앱 설치 없이 가볍게 바탕화면에 두는 방법
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>
                    <strong>갤럭시:</strong> 상단 ‘홈 화면에 추가’ 버튼 한 번으로 부적 아이콘 생성
                  </li>
                  <li>
                    <strong>아이폰:</strong> 사파리 하단 공유(□↑) → ‘홈 화면에 추가’
                  </li>
                  <li>
                    매일 아침 푸시로 오늘 글귀가 도착하고, 아이콘을 누르면 오늘 글귀가 담긴 부적이 바로 열립니다.
                  </li>
                </ul>
              </div>
            )}
          </div>

          {/* 오른쪽: 오늘 실천 한마디 + 스마트폰 잠금화면 알림 미리보기 */}
          <div className="space-y-6">
            {/* 오늘의 액운 방어 실천 한마디 */}
            <div className="rounded-3xl border border-[#dce5f2] bg-[#fdfaf2] p-6 sm:p-7">
              <span className="inline-flex rounded-full bg-[#241e16] px-3 py-1 text-[12.5px] font-extrabold text-[#f2d692]">
                {safeDayIndex + 1}일차 · 오늘의 액운 방어 처방
              </span>
              <p className="mt-3.5 text-[22px] font-black leading-9 text-[#1c1711]">
                “{daily.quote}”
              </p>
              <div className="mt-4 rounded-2xl border border-[#ebdcb9] bg-white px-4 py-3.5">
                <p className="text-[13px] font-extrabold text-[#8a540d]">
                  오늘 바로 실천할 작은 행동
                </p>
                <p className="mt-1 text-[15.5px] font-bold text-[#2b241c]">
                  {daily.action}
                </p>
              </div>
            </div>

            {/* 잠금화면 푸시 미리보기 */}
            <div className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[15.5px] font-extrabold text-[#1843ad]">
                  매일 아침 스마트폰 잠금화면 알림 예시
                </span>
                <span className="rounded-full bg-[#edf3ff] px-3 py-0.5 text-[13px] font-extrabold text-[#1843ad]">
                  매일 오전 {alarmTime} 발송
                </span>
              </div>

              <div className="mt-4 rounded-3xl bg-gradient-to-br from-[#172544] via-[#203563] to-[#294682] p-5 text-white shadow-md sm:p-6">
                <div className="text-center">
                  <p className="text-[13px] font-semibold text-white/75">
                    {dateInfo.full}
                  </p>
                  <p className="mt-1 text-[40px] font-black tracking-tight tabular-nums leading-none">
                    {alarmTime}
                  </p>
                </div>

                <div className="mt-5 rounded-2xl border border-white/25 bg-white/95 p-4 text-[#10203e] shadow-lg">
                  <div className="flex items-center justify-between text-[12.5px] text-[#5c6d88]">
                    <span className="font-extrabold text-[#1843ad]">
                      운세인사이트 · {recipientName}님의 이달 액운 방어 부적
                    </span>
                    <span>방금 전</span>
                  </div>
                  <p className="mt-1.5 text-[15px] font-extrabold text-[#10203e]">
                    [{safeDayIndex + 1}일차] {preset.label}
                  </p>
                  <p className="mt-1 text-[14.5px] leading-6 text-[#2c3b54]">
                    {daily.quote}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f5f8fe] px-4 py-3">
                <span className="flex items-center gap-2 text-[14.5px] font-extrabold text-[#10203e]">
                  <Bell className="h-4 w-4 text-[#2158dc]" />
                  아침 알림 시간
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {["07:30", "08:00", "08:30", "09:00"].map((time) => (
                    <button
                      key={time}
                      type="button"
                      onClick={() => {
                        setAlarmTime(time);
                        showToast(`매일 오전 ${time}에 부적 처방 알림이 도착하도록 설정되었어요.`);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-[13.5px] font-extrabold transition ${
                        alarmTime === time
                          ? "bg-[#2158dc] text-white"
                          : "bg-white text-[#45556e] hover:bg-[#e6effc]"
                      }`}
                    >
                      {time}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 실제 유료 상품 적용 흐름 */}
            <div className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-7">
              <h2 className="flex items-center gap-2 text-[18.5px] font-extrabold text-[#10203e]">
                <ShieldCheck className="h-5 w-5 text-[#2158dc]" />
                토정비결 월별 부적 구매 고객 이용 흐름
              </h2>
              <ol className="mt-3.5 list-decimal space-y-2 pl-5 text-[14.5px] leading-6 text-[#45556e]">
                <li>
                  고객이 토정비결에서 <strong>이달의 액운 방어 부적</strong>을 구매하면 워터마크가 없는 전용 부적이 활성화됩니다.
                </li>
                <li>
                  부적을 <strong>배경화면 이미지로 바로 저장</strong>할 수도 있고, <strong>바탕화면 부적 아이콘</strong>으로 추가해 매일 새 처방 글귀를 받아볼 수 있습니다.
                </li>
                <li>
                  한 달 동안 매일 아침 그달의 액운을 이겨낼 한 줄 처방이 도착하고, 마음에 드는 날에는 해당 글귀가 새겨진 부적을 1080×1920 고화질로 다시 저장할 수 있습니다.
                </li>
              </ol>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
