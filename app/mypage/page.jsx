"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Smartphone,
} from "lucide-react";
import { SiteHeader } from "@/app/components/layout/site-header";
import { createClient } from "@/app/lib/supabase/client";
import {
  clearWalletCache,
  notifyWalletUpdated,
} from "@/app/lib/billing/wallet-client";
import {
  clearActiveSajuChart,
  clearPendingFortunePath,
  loadSajuChartById,
  loadSajuChartList,
} from "@/app/lib/saju/chart-storage";


const won = (value) => `${Number(value || 0).toLocaleString("ko-KR")}원`;

const dateTimeFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDate(iso) {
  if (!iso) return "";
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? "" : dateTimeFormat.format(parsed);
}

const TX_BADGE = {
  welcome: { label: "웰컴 쿠폰", cls: "bg-[#fef1cf] text-[#7a520d]" },
  charge: { label: "충전", cls: "bg-[#edf3ff] text-[#1843ad]" },
  spend: { label: "풀이 사용", cls: "bg-[#f2f4f8] text-[#45556e]" },
  refund: { label: "자동 복구", cls: "bg-[#e9faf4] text-[#0f766e]" },
  talisman: { label: "부적 결제", cls: "bg-[#fdeef2] text-[#9b2b48]" },
};

const METHOD_LABEL = {
  coupon: "충전금·쿠폰 전액",
  cash: "현금·카드 전액",
  mixed: "충전금·쿠폰 + 추가결제",
};

const CONSULT_STATUS_MAP = {
  waiting: { label: "상담 대기 중", cls: "bg-[#fef3d6] text-[#8a5a0d]" },
  active: { label: "상담 진행 중", cls: "bg-[#e6f7ef] text-[#0f766e]" },
  in_progress: { label: "상담 진행 중", cls: "bg-[#e6f7ef] text-[#0f766e]" },
  open: { label: "상담 진행 중", cls: "bg-[#e6f7ef] text-[#0f766e]" },
  completed: { label: "상담 완료", cls: "bg-[#edf3ff] text-[#1843ad]" },
  closed: { label: "상담 종료", cls: "bg-[#f1f4f9] text-[#52627a]" },
  ended: { label: "상담 종료", cls: "bg-[#f1f4f9] text-[#52627a]" },
};

function relationTone(label) {
  if (label === "본인") return "bg-[#e7ebfd] text-[#35448f]";
  if (["배우자", "연인"].includes(label)) return "bg-[#fde8ea] text-[#9b3343]";
  if (["자녀", "부모"].includes(label)) return "bg-[#fcf0d2] text-[#7d5614]";
  return "bg-[#e8effb] text-[#284f86]";
}

function categoryTone(category) {
  if (category === "사주총평") return "bg-[#edf3ff] text-[#1843ad]";
  if (category === "재물운") return "bg-[#fef3d6] text-[#85540c]";
  if (category === "토정비결") return "bg-[#f3ecff] text-[#5b21b6]";
  if (category === "자녀운") return "bg-[#e9faf4] text-[#0f766e]";
  return "bg-[#f1f5fb] text-[#3a4e6c]";
}

export default function MyPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authState, setAuthState] = useState("loading");

  const [wallet, setWallet] = useState(null);
  const [packages, setPackages] = useState([]);
  const [pricing, setPricing] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [orders, setOrders] = useState([]);
  const [sajuList, setSajuList] = useState([]);
  const [testMode, setTestMode] = useState(true);

  const [readings, setReadings] = useState([]);
  const [compatibility, setCompatibility] = useState([]);
  const [oracleList, setOracleList] = useState([]);
  const [consultations, setConsultations] = useState([]);
  const [livingTalismans, setLivingTalismans] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [chargingCode, setChargingCode] = useState("");
  const [openingKey, setOpeningKey] = useState("");
  const [downloadingId, setDownloadingId] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  // 회원 탈퇴 신청 상태
  const [withdrawalInfo, setWithdrawalInfo] = useState(null);
  const [withdrawalFormOpen, setWithdrawalFormOpen] = useState(false);
  const [withdrawalReason, setWithdrawalReason] = useState("");
  const [withdrawalAgreed, setWithdrawalAgreed] = useState(false);
  const [withdrawalBusy, setWithdrawalBusy] = useState(false);

  const loadWithdrawalStatus = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data, error: wErr } = await supabase.rpc("member_get_withdrawal_status");
      if (wErr) return;
      const row = Array.isArray(data) ? data[0] : data;
      setWithdrawalInfo(row || null);
    } catch {
      // 탈퇴 신청 테이블 미적용 시 무시
    }
  }, []);

  useEffect(() => {
    if (authState === "authed") {
      void loadWithdrawalStatus();
    } else {
      setWithdrawalInfo(null);
    }
  }, [authState, loadWithdrawalStatus]);

  const handleRequestWithdrawal = async (event) => {
    event.preventDefault();
    if (withdrawalBusy) return;
    if (!withdrawalAgreed) {
      setError("탈퇴 안내 사항 동의에 체크해 주세요.");
      return;
    }
    setWithdrawalBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { error: reqErr } = await supabase.rpc("member_request_withdrawal", {
        p_reason: withdrawalReason.trim(),
      });
      if (reqErr) throw reqErr;
      setNotice("회원 탈퇴 신청이 접수되었습니다. 관리자 확인 후 처리됩니다.");
      setWithdrawalFormOpen(false);
      setWithdrawalReason("");
      setWithdrawalAgreed(false);
      await loadWithdrawalStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "탈퇴 신청 처리 중 오류가 발생했습니다.");
    } finally {
      setWithdrawalBusy(false);
    }
  };

  const handleCancelWithdrawal = async () => {
    if (withdrawalBusy) return;
    setWithdrawalBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { error: cancelErr } = await supabase.rpc("member_cancel_withdrawal");
      if (cancelErr) throw cancelErr;
      setNotice("회원 탈퇴 신청을 취소했습니다.");
      await loadWithdrawalStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "탈퇴 신청 취소에 실패했습니다.");
    } finally {
      setWithdrawalBusy(false);
    }
  };

  // 왼쪽 사이드바 메뉴 상태
  const [activeMenu, setActiveMenu] = useState("wallet");
  const [openGroups, setOpenGroups] = useState({ talisman: true, activity: true });

  const applyMenuByHash = useCallback((rawHash) => {
    const hash = String(rawHash || "").replace(/^#/, "");
    if (!hash || hash === "wallet") {
      setActiveMenu("wallet");
    } else if (hash === "saju") {
      setActiveMenu("saju");
    } else if (hash === "talisman" || hash === "talisman-active") {
      setOpenGroups((prev) => ({ ...prev, talisman: true }));
      setActiveMenu("talisman-active");
    } else if (hash === "talisman-history" || hash === "talisman-guide") {
      setOpenGroups((prev) => ({ ...prev, talisman: true }));
      setActiveMenu(hash);
    } else if (["readings", "compatibility", "oracle"].includes(hash)) {
      setOpenGroups((prev) => ({ ...prev, activity: true }));
      setActiveMenu(hash);
    } else if (["consult", "ledger", "support"].includes(hash)) {
      setActiveMenu(hash);
    }
  }, []);

  const selectMenu = useCallback((menuKey) => {
    setActiveMenu(menuKey);
    const hashKey = menuKey === "talisman-active" ? "talisman" : menuKey;
    if (typeof window !== "undefined") {
      window.history.replaceState(window.history.state, "", `/mypage#${hashKey}`);
    }
  }, []);

  // URL 해시(#wallet, #saju, #talisman 등) 및 헤더 드롭다운 즉시 전환 연동
  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash.replace("#", "");
      if (hash) applyMenuByHash(hash);
    };
    const onSelectEvent = (event) => {
      const hash = event?.detail?.hash || "";
      if (hash) applyMenuByHash(hash);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    window.addEventListener("popstate", syncHash);
    window.addEventListener("mypage:select-menu", onSelectEvent);
    return () => {
      window.removeEventListener("hashchange", syncHash);
      window.removeEventListener("popstate", syncHash);
      window.removeEventListener("mypage:select-menu", onSelectEvent);
    };
  }, [applyMenuByHash]);

  const loadMyPageData = useCallback(async () => {
    try {
      setError("");
      const [walletRes, activityRes, talismanRes, sajuData] = await Promise.all([
        fetch("/api/billing/wallet", { cache: "no-store" }),
        fetch("/api/mypage/activity", { cache: "no-store" }).catch(() => null),
        fetch("/api/fortune/talisman/mine", { cache: "no-store" }).catch(() => null),
        loadSajuChartList().catch(() => ({ ownerUserId: "", items: [] })),
      ]);

      if (walletRes.status === 401) {
        setAuthState("guest");
        setWallet(null);
        setSajuList([]);
        return;
      }

      const walletData = await walletRes.json().catch(() => null);
      if (!walletRes.ok || walletData?.success !== true) {
        throw new Error(walletData?.error || "마이페이지 정보를 불러오지 못했습니다.");
      }

      setAuthState("authed");
      setWallet(walletData.wallet);
      notifyWalletUpdated(walletData.wallet);
      setPackages(walletData.packages || []);
      setPricing(walletData.pricing || []);
      setTransactions(walletData.transactions || []);
      setOrders(walletData.talismanOrders || []);
      setTestMode(Boolean(walletData.testMode));
      setSajuList(sajuData?.items || []);

      if (activityRes?.ok) {
        const activityData = await activityRes.json().catch(() => null);
        if (activityData?.success === true) {
          setReadings(activityData.readings || []);
          setCompatibility(activityData.compatibility || []);
          setOracleList(activityData.oracle || []);
          setConsultations(activityData.consultations || []);
        }
      }

      if (talismanRes?.ok) {
        const talismanData = await talismanRes.json().catch(() => null);
        if (talismanData?.success === true) {
          setLivingTalismans(talismanData.items || []);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "마이페이지 정보를 불러오지 못했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMyPageData();
  }, [loadMyPageData]);

  const handleUserChange = useCallback(
    (nextUser) => {
      setUser(nextUser || null);
      if (nextUser) {
        setAuthState("authed");
        void loadMyPageData();
      } else {
        setAuthState("guest");
        setWallet(null);
        setSajuList([]);
        setLoading(false);
      }
    },
    [loadMyPageData],
  );

  const displayName = useMemo(() => {
    const meta = user?.user_metadata || {};
    return (
      meta.name ||
      meta.full_name ||
      meta.nickname ||
      sajuList.find((item) => item.isPrimary)?.profileName ||
      "회원"
    );
  }, [user, sajuList]);

  const providerLabel = useMemo(() => {
    const provider = user?.app_metadata?.provider || "";
    if (provider === "kakao") return "카카오 로그인";
    if (provider === "google") return "구글 로그인";
    if (provider === "naver") return "네이버 로그인";
    return provider ? `${provider} 로그인` : "회원 계정";
  }, [user]);

  const readingPricing = useMemo(
    () => pricing.filter((row) => row.category === "reading"),
    [pricing],
  );

  const activeTalismans = useMemo(
    () => livingTalismans.filter((t) => !t.isExpired && t.status === "active"),
    [livingTalismans],
  );
  const pastTalismans = useMemo(
    () => livingTalismans.filter((t) => t.isExpired || t.status !== "active"),
    [livingTalismans],
  );

  const handleCharge = async (pkg) => {
    if (chargingCode) return;
    setChargingCode(pkg.code);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/billing/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageCode: pkg.code }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success !== true) {
        throw new Error(data?.error || "충전에 실패했습니다.");
      }
      setNotice(
        pkg.bonusAmount > 0
          ? `${pkg.label} 충전이 완료되었어요! (충전금액 ${won(pkg.paidAmount)} + 보너스 쿠폰 ${won(pkg.bonusAmount)})`
          : `${pkg.label} 충전이 완료되었어요! (충전금액 ${won(pkg.paidAmount)})`,
      );
      await loadMyPageData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "충전에 실패했습니다.");
    } finally {
      setChargingCode("");
    }
  };

  const handleDownloadTodayTalisman = async (talisman) => {
    if (downloadingId || !talisman.todayPrescription) return;
    setDownloadingId(talisman.id);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/fortune/talisman", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthId: talisman.monthId,
          hanja: talisman.hanja,
          theme: talisman.theme,
          variant: "download",
          dateLabel: `${talisman.todayPrescription.target_date} · ${talisman.currentDayNumber}일차`,
          quote: talisman.todayPrescription.quote,
        }),
      });
      if (!res.ok) throw new Error("부적 이미지 생성에 실패했습니다.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `운세인사이트_내부적_${talisman.todayPrescription.target_date}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice("오늘의 처방이 새겨진 부적 원본(1080×1920)이 저장되었어요!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "이미지 저장 중 오류가 발생했습니다.");
    } finally {
      setDownloadingId("");
    }
  };

  const handleOpenWithChart = async (chartId, targetPath, key, needsSwitch = true) => {
    if (openingKey) return;
    setOpeningKey(key);
    try {
      if (needsSwitch && chartId) {
        await loadSajuChartById(chartId, { makeActive: true });
      }
      router.push(targetPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "사주 정보를 불러오지 못했습니다.");
      setOpeningKey("");
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      clearActiveSajuChart();
      clearPendingFortunePath();
      clearWalletCache();
      router.replace("/home");
    } catch {
      setError("로그아웃 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
      setLoggingOut(false);
    }
  };

  const navBtnClass = (active) =>
    [
      "flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[15px] font-bold transition",
      active
        ? "bg-[#2158dc] text-white shadow-xs"
        : "text-[#2c3b54] hover:bg-[#edf3ff] hover:text-[#1843ad]",
    ].join(" ");

  const subBtnClass = (active) =>
    [
      "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[14px] font-bold transition",
      active
        ? "bg-[#eaf1ff] text-[#1843ad]"
        : "text-[#52627a] hover:bg-[#f4f7fd] hover:text-[#10203e]",
    ].join(" ");

  return (
    <div className="min-h-screen bg-[#f5f7ff] text-[#10203e]">
      <SiteHeader onUserChange={handleUserChange} />

      <main className="mx-auto w-full max-w-[1320px] px-4 pb-24 pt-7 sm:px-8 sm:pt-9">
        {loading ? (
          <section className="grid min-h-[55vh] place-items-center rounded-3xl border border-[#dce5f2] bg-white p-10">
            <div className="text-center">
              <span className="mx-auto block h-11 w-11 animate-spin rounded-full border-4 border-[#dbe6ff] border-t-[#2158dc]" />
              <p className="mt-5 text-[17px] font-bold text-[#233250]">
                마이페이지 정보를 불러오고 있습니다
              </p>
            </div>
          </section>
        ) : authState === "guest" ? (
          <section className="mx-auto mt-10 max-w-lg rounded-3xl border border-[#dce5f2] bg-white px-7 py-12 text-center shadow-sm">
            <span className="inline-flex rounded-full bg-[#edf3ff] px-3.5 py-1 text-[13.5px] font-extrabold text-[#1843ad]">
              운세인사이트 마이페이지
            </span>
            <h1 className="mt-4 text-[26px] font-black text-[#10203e]">
              로그인 후 이용해 주세요
            </h1>
            <p className="mt-3 text-[16px] leading-7 text-[#52627a]">
              상단의 로그인 버튼을 눌러 로그인하시면 보유 충전금·쿠폰 잔액, 디지털 부적, 열람한 풀이와 사주 보관함을 한눈에 관리하실 수 있어요.
            </p>
            <div className="mt-7 flex justify-center">
              <Link
                href="/home"
                className="inline-flex min-h-12 items-center rounded-xl bg-[#2158dc] px-6 font-bold text-white transition hover:bg-[#1843ad]"
              >
                홈으로 돌아가기
              </Link>
            </div>
          </section>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[276px_minmax(0,1fr)]">
            {/* 왼쪽 마이페이지 메뉴 사이드바 */}
            <aside className="rounded-3xl border border-[#dce5f2] bg-white p-4 shadow-xs lg:sticky lg:top-24">
              {/* 프로필 요약 */}
              <div className="rounded-2xl bg-[#f5f8fe] p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#edf3ff] px-2.5 py-0.5 text-[12px] font-extrabold text-[#1843ad]">
                    {providerLabel}
                  </span>
                  {testMode && (
                    <span className="rounded-full bg-[#fdf5de] px-2 py-0.5 text-[11.5px] font-extrabold text-[#7a5414]">
                      테스트 모드
                    </span>
                  )}
                </div>
                <p className="mt-2 text-[19px] font-black text-[#10203e]">
                  {displayName}님
                </p>
                {user?.email && (
                  <p className="truncate text-[12.5px] text-[#66768f]">{user.email}</p>
                )}
                {wallet && (
                  <div className="mt-3 flex items-baseline justify-between border-t border-[#dde7f7] pt-2.5">
                    <span className="text-[12.5px] font-bold text-[#52627a]">사용 가능 잔액</span>
                    <strong className="text-[16px] font-black tabular-nums text-[#1843ad]">
                      {won(wallet.totalBalance)}
                    </strong>
                  </div>
                )}
              </div>

              {/* 메뉴 목록 */}
              <nav aria-label="마이페이지 메뉴" className="mt-4 space-y-1.5">
                <button
                  type="button"
                  onClick={() => selectMenu("wallet")}
                  className={navBtnClass(activeMenu === "wallet")}
                >
                  <span>충전금 · 보너스 쿠폰</span>
                </button>

                <button
                  type="button"
                  onClick={() => selectMenu("saju")}
                  className={navBtnClass(activeMenu === "saju")}
                >
                  <span>내 사주 보관함</span>
                  <span className="text-[12.5px] opacity-80">{sajuList.length}</span>
                </button>

                {/* 디지털 부적 대메뉴 + 서브메뉴 */}
                <div className="rounded-xl border border-[#e6edf8] bg-[#fafcff] p-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, talisman: !prev.talisman }))
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[15px] font-extrabold text-[#10203e] hover:bg-[#eef4ff]"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#9a6311]" aria-hidden="true" />
                      디지털 부적
                    </span>
                    {openGroups.talisman ? (
                      <ChevronDown className="h-4 w-4 text-[#66768f]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[#66768f]" />
                    )}
                  </button>
                  {openGroups.talisman && (
                    <div className="mt-1 space-y-1 pl-2">
                      <button
                        type="button"
                        onClick={() => selectMenu("talisman-active")}
                        className={subBtnClass(activeMenu === "talisman-active")}
                      >
                        <span>사용 중인 부적</span>
                        <span className="text-[12px]">{activeTalismans.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => selectMenu("talisman-history")}
                        className={subBtnClass(activeMenu === "talisman-history")}
                      >
                        <span>구매 · 지난 부적</span>
                        <span className="text-[12px]">{orders.length + pastTalismans.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => selectMenu("talisman-guide")}
                        className={subBtnClass(activeMenu === "talisman-guide")}
                      >
                        <span>바탕화면 설치 안내</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 내 풀이 · 점괘 대메뉴 + 서브메뉴 */}
                <div className="rounded-xl border border-[#e6edf8] bg-[#fafcff] p-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, activity: !prev.activity }))
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[15px] font-extrabold text-[#10203e] hover:bg-[#eef4ff]"
                  >
                    <span>내 풀이 · 점괘</span>
                    {openGroups.activity ? (
                      <ChevronDown className="h-4 w-4 text-[#66768f]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[#66768f]" />
                    )}
                  </button>
                  {openGroups.activity && (
                    <div className="mt-1 space-y-1 pl-2">
                      <button
                        type="button"
                        onClick={() => selectMenu("readings")}
                        className={subBtnClass(activeMenu === "readings")}
                      >
                        <span>열람한 풀이</span>
                        <span className="text-[12px]">{readings.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => selectMenu("compatibility")}
                        className={subBtnClass(activeMenu === "compatibility")}
                      >
                        <span>저장한 궁합</span>
                        <span className="text-[12px]">{compatibility.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => selectMenu("oracle")}
                        className={subBtnClass(activeMenu === "oracle")}
                      >
                        <span>고민 점괘</span>
                        <span className="text-[12px]">{oracleList.length}</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => selectMenu("consult")}
                  className={navBtnClass(activeMenu === "consult")}
                >
                  <span>1:1 운세상담</span>
                  <span className="text-[12.5px] opacity-80">{consultations.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => selectMenu("ledger")}
                  className={navBtnClass(activeMenu === "ledger")}
                >
                  <span>충전 · 사용 내역</span>
                  <span className="text-[12.5px] opacity-80">{transactions.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => selectMenu("support")}
                  className={navBtnClass(activeMenu === "support")}
                >
                  <span>고객센터 · 환불 안내</span>
                </button>
              </nav>

              <div className="mt-4 space-y-2 border-t border-[#e8eef7] pt-3">
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => void handleLogout()}
                  className="w-full rounded-xl border border-[#d6e0ef] bg-white py-2.5 text-[14px] font-bold text-[#52627a] transition hover:bg-[#f6f8fc] disabled:opacity-50"
                >
                  {loggingOut ? "로그아웃 중…" : "로그아웃"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    selectMenu("support");
                    setWithdrawalFormOpen(true);
                  }}
                  className="w-full rounded-lg py-1.5 text-center text-[12.5px] font-semibold text-[#7a8aa6] transition hover:text-[#b42318] hover:underline"
                >
                  {withdrawalInfo?.status === "pending" ? "회원 탈퇴 신청 대기 중" : "회원 탈퇴 신청"}
                </button>
              </div>
            </aside>

            {/* 오른쪽 선택된 메뉴 콘텐츠 영역 */}
            <div className="min-w-0 space-y-5">
              {error && (
                <p
                  role="alert"
                  className="rounded-2xl border border-[#f0c2cf] bg-[#fff3f6] px-5 py-4 text-[15.5px] font-bold text-[#8f1d38]"
                >
                  {error}
                </p>
              )}

              {notice && (
                <p
                  role="status"
                  className="rounded-2xl border border-[#cfe0fa] bg-[#f0f6ff] px-5 py-4 text-[15.5px] font-bold text-[#1843ad]"
                >
                  {notice}
                </p>
              )}

              {/* 1. 충전금 · 보너스 쿠폰 */}
              {activeMenu === "wallet" && wallet && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                      <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                      내 충전금 · 보너스 쿠폰
                    </h1>
                    <button
                      type="button"
                      onClick={() => selectMenu("ledger")}
                      className="text-[14.5px] font-bold text-[#2158dc] hover:underline"
                    >
                      충전 · 사용 내역 보기 →
                    </button>
                  </div>

                  <div className="mt-5 grid gap-4 rounded-2xl bg-gradient-to-br from-[#142754] via-[#1d3d85] to-[#2656c2] p-6 text-white shadow-md sm:grid-cols-[1.35fr_1fr_1fr] sm:items-center">
                    <div>
                      <p className="text-[14px] font-bold text-white/80">
                        총 사용 가능 잔액 (충전금액 + 보너스 쿠폰)
                      </p>
                      <p className="mt-2 text-[34px] font-black tracking-tight tabular-nums sm:text-[40px]">
                        {won(wallet.totalBalance)}
                      </p>
                      <p className="mt-2 text-[13px] text-white/75">
                        보너스 쿠폰이 먼저 사용되고, 부족분만큼 충전금액에서 차감됩니다.
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/20 bg-white/10 p-4">
                      <p className="text-[13.5px] font-bold text-white/80">충전금액</p>
                      <p className="mt-1.5 text-[22px] font-extrabold tabular-nums">
                        {won(wallet.paidBalance)}
                      </p>
                      <p className="mt-1 text-[12px] text-white/70">미사용분 환불 가능</p>
                    </div>
                    <div className="rounded-2xl border border-white/20 bg-white/10 p-4">
                      <p className="text-[13.5px] font-bold text-[#ffebb3]">보너스 쿠폰</p>
                      <p className="mt-1.5 text-[22px] font-extrabold tabular-nums text-[#ffebb3]">
                        {won(wallet.bonusBalance)}
                      </p>
                      <p className="mt-1 text-[12px] text-white/70">웰컴 · 충전 추가 지급</p>
                    </div>
                  </div>

                  <div className="mt-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-[18.5px] font-extrabold text-[#10203e]">금액 충전하기</h2>
                      <p className="text-[14px] text-[#52627a]">
                        3만원 이상 충전 시 무료 보너스 쿠폰이 자동 적립됩니다.
                      </p>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                      {packages.map((pkg) => {
                        const isBusy = chargingCode === pkg.code;
                        const featured = pkg.code === "pack_50000" || pkg.code === "pack_100000";
                        return (
                          <article
                            key={pkg.code}
                            className={[
                              "flex flex-col justify-between rounded-2xl border-2 p-4 transition",
                              featured
                                ? "border-[#2158dc] bg-[#f5f9ff]"
                                : "border-[#dce5f2] bg-white hover:border-[#9eb7e0]",
                            ].join(" ")}
                          >
                            <div>
                              <div className="flex min-h-[24px] items-center justify-between gap-1">
                                <span className="text-[15px] font-extrabold text-[#25344d]">
                                  {pkg.label}
                                </span>
                                {pkg.badge && (
                                  <span className="rounded-full bg-[#2158dc] px-2 py-0.5 text-[11px] font-extrabold text-white">
                                    {pkg.badge}
                                  </span>
                                )}
                              </div>
                              <p className="mt-2 text-[22px] font-black tracking-tight text-[#10203e]">
                                {won(pkg.paidAmount)}
                              </p>
                              <p className="mt-1 text-[13px] font-semibold text-[#1843ad]">
                                {pkg.bonusAmount > 0
                                  ? `충전 ${won(pkg.paidAmount)} + 쿠폰 ${won(pkg.bonusAmount)}`
                                  : `충전금액 ${won(pkg.paidAmount)} 적립`}
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={Boolean(chargingCode)}
                              onClick={() => void handleCharge(pkg)}
                              className={[
                                "mt-4 min-h-[42px] w-full rounded-xl text-[14.5px] font-extrabold transition disabled:opacity-50",
                                featured
                                  ? "bg-[#2158dc] text-white hover:bg-[#1843ad]"
                                  : "border border-[#bfd3f4] bg-white text-[#1843ad] hover:bg-[#edf3ff]",
                              ].join(" ")}
                            >
                              {isBusy ? "충전 중…" : testMode ? "테스트 충전" : "충전하기"}
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {/* 2. 내 사주 보관함 */}
              {activeMenu === "saju" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                      <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                      내 사주 보관함 ({sajuList.length}명)
                    </h1>
                    <Link
                      href="/fortune/manseryeok"
                      className="inline-flex min-h-10 items-center rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#eaf1fe]"
                    >
                      + 사주 추가 · 수정 · 삭제
                    </Link>
                  </div>

                  {sajuList.length === 0 ? (
                    <div className="mt-5 rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f8faff] px-6 py-10 text-center">
                      <p className="text-[15.5px] font-semibold text-[#52627a]">
                        아직 등록된 사주가 없어요. 만세력에서 나와 가족의 사주를 등록해 보세요.
                      </p>
                      <Link
                        href="/fortune/manseryeok"
                        className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#2158dc] px-5 text-[14.5px] font-extrabold text-white"
                      >
                        첫 사주 등록하기
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      {sajuList.map((item) => {
                        const mKey = `m:${item.chartId}`;
                        const sKey = `s:${item.chartId}`;
                        return (
                          <article
                            key={item.birthProfileId}
                            className="flex flex-col justify-between rounded-2xl border border-[#dce5f2] bg-[#fafcff] p-4"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[12.5px] font-extrabold ${relationTone(item.relationLabel)}`}
                                >
                                  {item.relationLabel}
                                </span>
                                {item.dayPillar && (
                                  <span className="text-[13px] font-bold text-[#52627a]">
                                    {item.dayPillar}일주
                                  </span>
                                )}
                              </div>
                              <h2 className="mt-2.5 text-[18.5px] font-extrabold text-[#10203e]">
                                {item.profileName}{" "}
                                <span className="text-[14px] font-bold text-[#61718a]">
                                  ({item.gender === "female" ? "여" : "남"})
                                </span>
                              </h2>
                              <p className="mt-1 text-[14px] text-[#52627a]">
                                {item.birthDate.replaceAll("-", ".")} ·{" "}
                                {item.calendarType === "lunar" ? "음력" : "양력"}
                                {item.isLeapMonth ? " 윤달" : ""}
                                {item.birthTime ? ` · ${item.birthTime.slice(0, 5)}` : ""}
                              </p>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={Boolean(openingKey)}
                                onClick={() =>
                                  void handleOpenWithChart(item.chartId, "/fortune/manseryeok", mKey, true)
                                }
                                className="min-h-10 rounded-xl border border-[#cdd8ea] bg-white text-[14px] font-bold text-[#25344d] hover:bg-[#eef4ff]"
                              >
                                {openingKey === mKey ? "이동 중…" : "만세력"}
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(openingKey)}
                                onClick={() =>
                                  void handleOpenWithChart(item.chartId, "/fortune/saju", sKey, true)
                                }
                                className="min-h-10 rounded-xl bg-[#eef4ff] text-[14px] font-extrabold text-[#1843ad] hover:bg-[#2158dc] hover:text-white"
                              >
                                {openingKey === sKey ? "이동 중…" : "사주총평"}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* 3-1. 디지털 부적 > 사용 중인 부적 */}
              {activeMenu === "talisman-active" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                        <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                        사용 중인 살아있는 부적
                      </h1>
                      <p className="mt-1 text-[14.5px] text-[#52627a]">
                        매일 아침 오늘의 액운 방어 처방이 새롭게 갱신됩니다.
                      </p>
                    </div>
                    <Link
                      href="/fortune/tojeong/2027"
                      className="inline-flex min-h-10 items-center rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#eaf1fe]"
                    >
                      토정비결 월별 부적 보기 →
                    </Link>
                  </div>

                  {activeTalismans.length === 0 ? (
                    <div className="mt-6 rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f8faff] px-6 py-12 text-center">
                      <p className="text-[16px] font-bold text-[#2c3b54]">
                        현재 활성화되어 있는 30일 살아있는 부적이 없어요.
                      </p>
                      <p className="mt-1.5 text-[14.5px] text-[#52627a]">
                        토정비결 월별 운세에서 이달의 액운을 막아주는 맞춤 부적을 받아보세요.
                      </p>
                      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                        <Link
                          href="/fortune/tojeong/2027"
                          className="inline-flex min-h-11 items-center rounded-xl bg-[#2158dc] px-5 text-[14.5px] font-extrabold text-white"
                        >
                          토정비결 보러 가기
                        </Link>
                        <Link
                          href="/fortune/talisman"
                          className="inline-flex min-h-11 items-center rounded-xl border border-[#c6d6f0] bg-white px-5 text-[14.5px] font-extrabold text-[#1843ad]"
                        >
                          살아있는 부적 미리 체험하기
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 space-y-4">
                      {activeTalismans.map((t) => (
                        <article
                          key={t.id}
                          className="rounded-2xl border border-[#e3d7be] bg-[#fdfaf3] p-5 sm:p-6"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#1c1914] font-serif text-[22px] font-black text-[#f0cf85] shadow-xs">
                                {t.hanja}
                              </span>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-full bg-[#241e16] px-2.5 py-0.5 text-[12px] font-extrabold text-[#f2d692]">
                                    {t.currentDayNumber}일차 / 30일
                                  </span>
                                  <span className="text-[13px] font-bold text-[#7a5b2b]">
                                    {t.monthId} · {t.recipientName}님 수호 부적
                                  </span>
                                </div>
                                <h2 className="mt-1 text-[18px] font-black text-[#1c1711]">
                                  {t.cautionTitle}
                                </h2>
                              </div>
                            </div>
                            <span className="text-[13px] font-bold text-[#66768f]">
                              {t.startDate} ~ {t.endDate}
                            </span>
                          </div>

                          {t.todayPrescription && (
                            <div className="mt-4 rounded-xl border border-[#eadcc0] bg-white p-4">
                              <p className="text-[12.5px] font-extrabold text-[#8a540d]">
                                오늘의 부적 처방 ({t.todayPrescription.target_date}
                                {t.todayPrescription.iljin ? ` · ${t.todayPrescription.iljin}` : ""})
                              </p>
                              <p className="mt-1.5 text-[16.5px] font-extrabold leading-7 text-[#1c1711]">
                                “{t.todayPrescription.quote}”
                              </p>
                              <p className="mt-2 text-[14px] font-semibold text-[#52627a]">
                                실천 한마디: {t.todayPrescription.action_tip}
                              </p>
                            </div>
                          )}

                          <div className="mt-4 flex flex-wrap gap-2.5">
                            <Link
                              href={`/fortune/talisman/${t.id}`}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#2158dc] px-4 text-[14px] font-extrabold text-white hover:bg-[#1843ad]"
                            >
                              <ExternalLink className="h-4 w-4" />
                              내 부적 전체화면 열기
                            </Link>
                            <button
                              type="button"
                              disabled={downloadingId === t.id || !t.todayPrescription}
                              onClick={() => void handleDownloadTodayTalisman(t)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#bfd3f4] bg-white px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#edf3ff] disabled:opacity-50"
                            >
                              <Download className="h-4 w-4" />
                              {downloadingId === t.id ? "이미지 생성 중…" : "오늘 부적 저장 (1080×1920)"}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* 3-2. 디지털 부적 > 구매 · 지난 부적 */}
              {activeMenu === "talisman-history" && (
                <section className="space-y-5">
                  <div className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                    <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                      <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                      부적 결제 · 지난 부적 기록
                    </h1>

                    {pastTalismans.length > 0 && (
                      <div className="mt-5">
                        <h2 className="text-[16px] font-extrabold text-[#2c3b54]">기간이 종료된 부적</h2>
                        <ul className="mt-2.5 divide-y divide-[#e8eef7] rounded-2xl border border-[#dce5f2]">
                          {pastTalismans.map((t) => (
                            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                              <div className="flex items-center gap-3">
                                <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#2a2722] font-serif text-[17px] font-black text-[#e8cf95]">
                                  {t.hanja}
                                </span>
                                <div>
                                  <strong className="text-[15px] text-[#10203e]">{t.cautionTitle}</strong>
                                  <p className="text-[13px] text-[#66768f]">
                                    {t.monthId} · {t.startDate} ~ {t.endDate}
                                  </p>
                                </div>
                              </div>
                              {t.status !== "refunded" && (
                                <Link
                                  href={`/fortune/talisman/${t.id}`}
                                  className="inline-flex min-h-9 items-center rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-3.5 text-[13.5px] font-extrabold text-[#1843ad]"
                                >
                                  지난 처방 보기 →
                                </Link>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="mt-6">
                      <h2 className="text-[16px] font-extrabold text-[#2c3b54]">
                        부적 결제 주문 내역 ({orders.length}건)
                      </h2>
                      {orders.length === 0 ? (
                        <p className="mt-3 rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f8faff] px-5 py-8 text-center text-[15px] text-[#52627a]">
                          아직 결제한 부적 주문 내역이 없어요.
                        </p>
                      ) : (
                        <ul className="mt-3 divide-y divide-[#e8eef7] rounded-2xl border border-[#dce5f2]">
                          {orders.map((order) => (
                            <li
                              key={order.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <strong className="text-[15.5px] font-bold text-[#10203e]">
                                    {order.product_name}
                                  </strong>
                                  <span className="rounded-full bg-[#f0f5ff] px-2.5 py-0.5 text-[12px] font-bold text-[#1843ad]">
                                    {METHOD_LABEL[order.payment_method] || order.payment_method}
                                  </span>
                                </div>
                                <p className="mt-1 text-[13px] text-[#66768f]">
                                  {formatDate(order.created_at)} · 충전금·쿠폰 {won(order.coupon_used)} · 추가결제{" "}
                                  {won(order.cash_amount)}
                                </p>
                              </div>
                              <strong className="text-[17px] font-black tabular-nums text-[#10203e]">
                                {won(order.total_amount)}
                              </strong>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* 3-3. 디지털 부적 > 바탕화면 설치 안내 */}
              {activeMenu === "talisman-guide" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                    <Smartphone className="h-6 w-6 text-[#2158dc]" />
                    바탕화면에 살아있는 부적 놓기 (초경량 설치 안내)
                  </h1>
                  <p className="mt-2 text-[15px] leading-7 text-[#52627a]">
                    별도의 무거운 앱을 설치하지 않고 바탕화면 바로가기(PWA)만 추가하므로 <strong>스마트폰 용량이나 속도에 전혀 부담을 주지 않습니다.</strong>
                  </p>

                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-[#dce5f2] bg-[#f8faff] p-5">
                      <span className="rounded-full bg-[#2158dc] px-3 py-0.5 text-[12.5px] font-extrabold text-white">
                        갤럭시 · 안드로이드
                      </span>
                      <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14.5px] leading-6 text-[#354663]">
                        <li>마이페이지 → <strong>사용 중인 부적</strong>에서 <strong>‘내 부적 전체화면 열기’</strong>를 누릅니다.</li>
                        <li>브라우저 오른쪽 상단 <strong>메뉴(⋮)</strong>를 누릅니다.</li>
                        <li><strong>‘홈 화면에 추가’</strong>를 선택하면 바탕화면에 내 부적 아이콘이 바로 생성됩니다.</li>
                      </ol>
                    </div>

                    <div className="rounded-2xl border border-[#dce5f2] bg-[#f8faff] p-5">
                      <span className="rounded-full bg-[#1d293f] px-3 py-0.5 text-[12.5px] font-extrabold text-white">
                        아이폰 (Safari)
                      </span>
                      <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14.5px] leading-6 text-[#354663]">
                        <li>사파리 브라우저에서 <strong>‘내 부적 전체화면 열기’</strong> 화면을 엽니다.</li>
                        <li>화면 하단 가운데의 <strong>공유 버튼(□↑)</strong>을 누릅니다.</li>
                        <li>아래로 내려 <strong>‘홈 화면에 추가’</strong>를 누르면 바탕화면에 부적 아이콘이 놓입니다.</li>
                      </ol>
                    </div>
                  </div>
                </section>
              )}

              {/* 4-1. 열람한 풀이 */}
              {activeMenu === "readings" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                      <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                      열람한 풀이 ({readings.length})
                    </h1>
                    <p className="text-[14px] text-[#52627a]">한 번 열어본 풀이는 다시 볼 때 차감되지 않습니다.</p>
                  </div>

                  <div className="mt-5">
                    {readings.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f8faff] px-5 py-10 text-center">
                        <p className="text-[15.5px] text-[#52627a]">아직 열람한 AI 운세 풀이가 없어요.</p>
                        <Link
                          href="/fortune/saju"
                          className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-[#2158dc] px-5 text-[14.5px] font-extrabold text-white"
                        >
                          사주총평 보러 가기
                        </Link>
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#e8eef7] rounded-2xl border border-[#dce5f2]">
                        {readings.map((item) => {
                          const rKey = `r:${item.key}`;
                          return (
                            <li
                              key={item.key}
                              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold ${categoryTone(item.category)}`}>
                                    {item.serviceLabel}
                                  </span>
                                  <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${relationTone(item.relationLabel)}`}>
                                    {item.profileName} ({item.relationLabel})
                                  </span>
                                  <span className="rounded-full bg-[#e9faf4] px-2.5 py-0.5 text-[11.5px] font-bold text-[#0f766e]">
                                    재열람 무료
                                  </span>
                                </div>
                                <p className="mt-1.5 truncate text-[15.5px] font-bold text-[#10203e]">{item.title}</p>
                                {item.createdAt && (
                                  <p className="mt-0.5 text-[13px] text-[#66768f]">최근 열람: {formatDate(item.createdAt)}</p>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={Boolean(openingKey)}
                                onClick={() =>
                                  void handleOpenWithChart(item.chartId, item.href, rKey, item.needsChartSwitch)
                                }
                                className="min-h-10 shrink-0 rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#2158dc] hover:text-white"
                              >
                                {openingKey === rKey ? "여는 중…" : "다시 보기 →"}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </section>
              )}

              {/* 4-2. 저장한 궁합 */}
              {activeMenu === "compatibility" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                    <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                    저장한 궁합 ({compatibility.length})
                  </h1>

                  <div className="mt-5">
                    {compatibility.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f8faff] px-5 py-10 text-center">
                        <p className="text-[15.5px] text-[#52627a]">저장된 궁합 결과가 아직 없어요.</p>
                        <Link
                          href="/fortune/compatibility"
                          className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-[#2158dc] px-5 text-[14.5px] font-extrabold text-white"
                        >
                          궁합 보러 가기
                        </Link>
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#e8eef7] rounded-2xl border border-[#dce5f2]">
                        {compatibility.map((item) => (
                          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-[#fdeef2] px-2.5 py-0.5 text-[12px] font-extrabold text-[#9b2b48]">
                                  {item.relationBadge}
                                </span>
                                {item.score !== null && (
                                  <span className="rounded-full bg-[#edf3ff] px-2.5 py-0.5 text-[12px] font-extrabold text-[#1843ad]">
                                    {item.score}점
                                  </span>
                                )}
                                <strong className="text-[15.5px] font-extrabold text-[#10203e]">
                                  {item.names.length === 2 ? `${item.names[0]} ♥ ${item.names[1]}` : "저장된 궁합"}
                                </strong>
                              </div>
                              {item.headline && (
                                <p className="mt-1 truncate text-[14.5px] text-[#45556e]">{item.headline}</p>
                              )}
                            </div>
                            <Link
                              href="/fortune/compatibility#saved-title"
                              className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#2158dc] hover:text-white"
                            >
                              궁합 보기 →
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              )}

              {/* 4-3. 고민 점괘 */}
              {activeMenu === "oracle" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                      <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                      고민 점괘 ({oracleList.length})
                    </h1>
                    <Link href="/fortune/oracle/history" className="text-[14px] font-bold text-[#2158dc] hover:underline">
                      전체 기록 보기 →
                    </Link>
                  </div>

                  <div className="mt-5">
                    {oracleList.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f8faff] px-5 py-10 text-center">
                        <p className="text-[15.5px] text-[#52627a]">아직 저장된 고민 점괘 기록이 없어요.</p>
                        <Link
                          href="/fortune/oracle"
                          className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-[#2158dc] px-5 text-[14.5px] font-extrabold text-white"
                        >
                          고민 점괘 보러 가기
                        </Link>
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#e8eef7] rounded-2xl border border-[#dce5f2]">
                        {oracleList.map((item) => (
                          <li key={item.id || item.createdAt} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                            <div className="min-w-0 flex-1">
                              <strong className="block truncate text-[15.5px] font-bold text-[#10203e]">{item.title}</strong>
                              {item.createdAt && <p className="mt-0.5 text-[13px] text-[#66768f]">{formatDate(item.createdAt)}</p>}
                            </div>
                            <Link
                              href={item.href}
                              className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#2158dc] hover:text-white"
                            >
                              점괘 보기 →
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              )}

              {/* 5. 1:1 운세상담 */}
              {activeMenu === "consult" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                      <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                      1:1 운세상담 ({consultations.length})
                    </h1>
                    <Link
                      href="/consult/general"
                      className="inline-flex min-h-10 items-center rounded-xl bg-[#2158dc] px-4 text-[14px] font-extrabold text-white hover:bg-[#1843ad]"
                    >
                      새 1:1 상담 신청 →
                    </Link>
                  </div>

                  <div className="mt-5">
                    {consultations.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f8faff] px-5 py-10 text-center">
                        <p className="text-[15.5px] text-[#52627a]">진행 중이거나 완료된 1:1 운세상담 내역이 없어요.</p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#e8eef7] rounded-2xl border border-[#dce5f2]">
                        {consultations.map((item) => {
                          const badge = CONSULT_STATUS_MAP[item.status] || {
                            label: item.status || "접수됨",
                            cls: "bg-[#f2f4f8] text-[#45556e]",
                          };
                          return (
                            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold ${badge.cls}`}>
                                    {badge.label}
                                  </span>
                                  <strong className="text-[15.5px] font-bold text-[#10203e]">{item.title}</strong>
                                </div>
                                {item.createdAt && (
                                  <p className="mt-1 text-[13px] text-[#66768f]">최근 활동: {formatDate(item.createdAt)}</p>
                                )}
                              </div>
                              <Link
                                href={item.href}
                                className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#2158dc] hover:text-white"
                              >
                                상담방 열기 →
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </section>
              )}

              {/* 6. 충전 · 사용 내역 */}
              {activeMenu === "ledger" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                    <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                    충전 · 사용 내역 ({transactions.length})
                  </h1>

                  <div className="mt-5 space-y-6">
                    {transactions.length === 0 ? (
                      <p className="rounded-2xl border border-dashed border-[#c4d2e8] bg-[#f8faff] px-5 py-10 text-center text-[15.5px] text-[#52627a]">
                        아직 충전 및 이용 내역이 없어요.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#e8eef7] rounded-2xl border border-[#dce5f2]">
                        {transactions.map((tx) => {
                          const totalDelta = tx.paid_delta + tx.bonus_delta;
                          const badge = TX_BADGE[tx.tx_type] || {
                            label: tx.tx_type,
                            cls: "bg-[#f2f4f8] text-[#45556e]",
                          };
                          return (
                            <li key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold ${badge.cls}`}>
                                    {badge.label}
                                  </span>
                                  <strong className="text-[15.5px] font-bold text-[#10203e]">{tx.description}</strong>
                                </div>
                                <p className="mt-1 text-[13px] text-[#66768f]">
                                  {formatDate(tx.created_at)} · 거래 후 잔액 {won(tx.paid_balance_after + tx.bonus_balance_after)}
                                </p>
                              </div>
                              <span
                                className={`text-[17px] font-black tabular-nums ${
                                  totalDelta >= 0 ? "text-[#1843ad]" : "text-[#a62b46]"
                                }`}
                              >
                                {totalDelta >= 0 ? `+${won(totalDelta)}` : `-${won(Math.abs(totalDelta))}`}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {readingPricing.length > 0 && (
                      <details className="rounded-2xl border border-[#dce5f2] bg-[#fafcff] p-4">
                        <summary className="cursor-pointer text-[15.5px] font-extrabold text-[#10203e]">
                          서비스별 1회 열람 차감 기준 보기
                        </summary>
                        <div className="mt-4 overflow-hidden rounded-xl border border-[#dce5f2]">
                          <table className="w-full border-collapse text-left text-[14.5px]">
                            <thead className="bg-[#f2f6fe] text-[#52627a]">
                              <tr>
                                <th className="px-4 py-2.5 font-bold">서비스</th>
                                <th className="px-4 py-2.5 text-right font-bold">1회 열람 차감</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#e8eef7]">
                              {readingPricing.map((row) => (
                                <tr key={row.service_code} className="bg-white">
                                  <td className="px-4 py-2.5 font-bold text-[#10203e]">{row.label}</td>
                                  <td className="px-4 py-2.5 text-right font-extrabold text-[#1843ad]">
                                    {row.price === 0 ? "무료 (가격 준비 중)" : won(row.price)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    )}
                  </div>
                </section>
              )}

              {/* 7. 고객센터 · 환불 안내 */}
              {activeMenu === "support" && (
                <section className="rounded-3xl border border-[#dce5f2] bg-white p-6 shadow-xs sm:p-8">
                  <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold text-[#10203e]">
                    <span className="h-6 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                    고객센터 · 환불 및 이용 안내
                  </h1>

                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-[#e3eaf5] bg-[#fafcff] p-5">
                      <h2 className="text-[16.5px] font-extrabold text-[#10203e]">
                        유료 충전금액 · 보너스 쿠폰 환불 기준
                      </h2>
                      <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-6 text-[#4b5c77]">
                        <li>직접 결제하여 충전한 <strong>미사용 유료 충전금액</strong>은 결제일로부터 7일 이내 전액 청약철회 및 잔액 환불이 가능합니다.</li>
                        <li>가입 웰컴 쿠폰 및 충전 시 무료로 추가 지급된 <strong>보너스 쿠폰</strong>은 현금 환불 대상에서 제외됩니다.</li>
                        <li>AI 풀이 생성 중 일시적 서버 오류가 발생한 경우, 차감된 충전금·쿠폰은 <strong>자동으로 즉시 복구</strong>됩니다.</li>
                        <li>이미 열람을 완료한 동일한 사주 풀이는 재열람 시 추가 차감되지 않으며, 디지털 콘텐츠 특성상 열람 완료분은 환불이 제한됩니다.</li>
                      </ul>
                    </div>

                    <div className="flex flex-col justify-between rounded-2xl border border-[#e3eaf5] bg-[#fafcff] p-5">
                      <div>
                        <h2 className="text-[16.5px] font-extrabold text-[#10203e]">문의 및 계정 관리</h2>
                        <p className="mt-2 text-[14px] leading-6 text-[#4b5c77]">
                          결제·환불 요청, 사주 생년월일 오입력, 서비스 이용 중 불편한 점이 있으시면 1:1 상담을 통해 안내받으실 수 있어요.
                        </p>
                        <dl className="mt-4 space-y-1.5 text-[14px]">
                          <div className="flex gap-2">
                            <dt className="font-bold text-[#25344d]">운영 시간:</dt>
                            <dd className="text-[#52627a]">평일 10:00 ~ 18:00 (주말·공휴일 휴무)</dd>
                          </div>
                          <div className="flex gap-2">
                            <dt className="font-bold text-[#25344d]">계정·탈퇴:</dt>
                            <dd className="text-[#52627a]">회원 탈퇴 시 저장된 사주·풀이 기록과 미사용 보너스 쿠폰은 복구할 수 없습니다.</dd>
                          </div>
                        </dl>
                      </div>

                      <div className="mt-5 flex flex-wrap gap-2">
                        <Link
                          href="/consult/general"
                          className="inline-flex min-h-10 items-center rounded-xl border border-[#c6d6f0] bg-white px-4 text-[14px] font-extrabold text-[#1843ad] hover:bg-[#edf3ff]"
                        >
                          1:1 상담 · 문의하기
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* 회원 탈퇴 신청 (관리자 확인 후 승인 처리) */}
                  <div className="mt-5 rounded-2xl border border-[#f2d6dc] bg-[#fff9fa] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-[16.5px] font-extrabold text-[#8f1d38]">
                          회원 탈퇴 신청
                        </h2>
                        <p className="mt-1 text-[14px] leading-6 text-[#5c4c52]">
                          진행 중인 1:1 상담·미정산 환불 내역을 관리자가 확인한 뒤 영업일 기준 1~3일 이내 탈퇴 처리됩니다.
                        </p>
                      </div>
                      {withdrawalInfo?.status === "pending" ? (
                        <span className="rounded-full border border-[#fed7aa] bg-[#fff7ed] px-3 py-1 text-[13px] font-extrabold text-[#c2410c]">
                          탈퇴 확인 대기 중
                        </span>
                      ) : !withdrawalFormOpen ? (
                        <button
                          type="button"
                          onClick={() => setWithdrawalFormOpen(true)}
                          className="min-h-10 rounded-xl border border-[#eab6c2] bg-white px-4 text-[14px] font-extrabold text-[#8f1d38] transition hover:bg-[#fdeef2]"
                        >
                          탈퇴 신청하기
                        </button>
                      ) : null}
                    </div>

                    {withdrawalInfo?.status === "pending" ? (
                      <div className="mt-4 rounded-xl border border-[#fed7aa] bg-white p-4">
                        <p className="text-[14.5px] font-bold text-[#9a3412]">
                          탈퇴 신청이 접수되어 관리자 확인을 기다리고 있습니다.
                        </p>
                        <p className="mt-1 text-[13.5px] text-[#52627a]">
                          신청일시: {formatDate(withdrawalInfo.requested_at)}
                          {withdrawalInfo.reason ? ` · 사유: ${withdrawalInfo.reason}` : ""}
                        </p>
                        <div className="mt-3">
                          <button
                            type="button"
                            disabled={withdrawalBusy}
                            onClick={() => void handleCancelWithdrawal()}
                            className="min-h-9 rounded-xl border border-[#cdd8ea] bg-white px-4 text-[13.5px] font-bold text-[#344054] transition hover:bg-[#f6f8fc] disabled:opacity-50"
                          >
                            {withdrawalBusy ? "취소 중…" : "탈퇴 신청 취소하기"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {withdrawalInfo?.status === "rejected" && (
                          <div className="mt-3 rounded-xl border border-[#dce5f2] bg-white px-4 py-3 text-[13.5px] text-[#45556e]">
                            <strong className="text-[#10203e]">이전 탈퇴 신청 반려 안내:</strong>{" "}
                            {withdrawalInfo.admin_note || "진행 중인 내역 확인이 필요하여 반려되었습니다."}
                          </div>
                        )}

                        {withdrawalFormOpen && (
                          <form onSubmit={handleRequestWithdrawal} className="mt-4 space-y-3 border-t border-[#f2d6dc] pt-4">
                            <ul className="list-disc space-y-1 pl-5 text-[13.5px] leading-6 text-[#5c4c52]">
                              <li>관리자 승인 시 계정이 비활성화되어 재로그인이 차단됩니다.</li>
                              <li>저장된 사주·풀이 기록과 미사용 보너스 쿠폰은 탈퇴 처리 후 복구할 수 없습니다.</li>
                              <li>관련 법령에 따라 결제·상담 이력은 정해진 기간 동안 안전하게 보관됩니다.</li>
                            </ul>

                            <div>
                              <label
                                htmlFor="mypage-withdrawal-reason"
                                className="mb-1 block text-[13.5px] font-bold text-[#25344d]"
                              >
                                탈퇴 사유 (선택)
                              </label>
                              <textarea
                                id="mypage-withdrawal-reason"
                                rows={2}
                                maxLength={500}
                                value={withdrawalReason}
                                onChange={(e) => setWithdrawalReason(e.target.value)}
                                placeholder="불편하셨던 점이나 탈퇴 사유를 남겨주시면 서비스 개선에 참고하겠습니다."
                                className="w-full rounded-xl border border-[#e3cdd2] bg-white px-3.5 py-2.5 text-[14.5px] text-[#10203e] outline-none focus:border-[#8f1d38]"
                              />
                            </div>

                            <label className="flex cursor-pointer items-center gap-2 text-[14px] font-bold text-[#25344d]">
                              <input
                                type="checkbox"
                                checked={withdrawalAgreed}
                                onChange={(e) => setWithdrawalAgreed(e.target.checked)}
                                className="h-4 w-4 rounded accent-[#8f1d38]"
                              />
                              <span>위 안내 사항을 모두 확인했으며 회원 탈퇴를 신청합니다.</span>
                            </label>

                            <div className="flex flex-wrap gap-2 pt-1">
                              <button
                                type="submit"
                                disabled={withdrawalBusy}
                                className="min-h-10 rounded-xl bg-[#b42318] px-5 text-[14px] font-extrabold text-white transition hover:bg-[#912018] disabled:opacity-50"
                              >
                                {withdrawalBusy ? "신청 중…" : "탈퇴 신청 접수"}
                              </button>
                              <button
                                type="button"
                                disabled={withdrawalBusy}
                                onClick={() => {
                                  setWithdrawalFormOpen(false);
                                  setWithdrawalAgreed(false);
                                }}
                                className="min-h-10 rounded-xl border border-[#cdd8ea] bg-white px-4 text-[14px] font-bold text-[#52627a] hover:bg-[#f6f8fc]"
                              >
                                닫기
                              </button>
                            </div>
                          </form>
                        )}
                      </>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}