"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { ChevronDown } from "lucide-react";
import { DAILY_PROMPT_VERSION } from "@/app/lib/fortune/daily-content-version";
import { usePathname } from "next/navigation";
import {
  readPendingSajuChart,
  clearPendingSajuChart,
  clearActiveSajuChart,
} from "@/app/lib/saju/chart-storage";
import type { User } from "@supabase/supabase-js";
import { LoginModal } from "@/app/components/layout/login-modal";
import { createClient } from "@/app/lib/supabase/client";

type LoginButtonProps = {
  onUserChange?: (user: User | null) => void;
  walletBalance?: number | null;
};

type StaffRoles = {
  uid: string;
  adviser: boolean;
  admin: boolean;
};

const todayFortunePreloadTasks = new Map<string, Promise<void>>();

function getTodayInKorea() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) return "";
  return `${year}-${month}-${day}`;
}

function preloadTodayFortune(userId: string) {
  if (readPendingSajuChart()) return;
  const today = getTodayInKorea();
  if (!today) return;

  const preloadKey = `unseinsight:today-preloaded-v2:${DAILY_PROMPT_VERSION}:${userId}:${today}`;

  try {
    if (sessionStorage.getItem(preloadKey) === "completed") return;
  } catch {
    // 저장소를 사용할 수 없어도 사전 생성은 계속 진행합니다.
  }

  if (todayFortunePreloadTasks.has(preloadKey)) return;

  const task = (async () => {
    try {
      const chartResponse = await fetch("/api/saju-charts", {
        method: "GET",
        cache: "no-store",
      });
      const chartData = await chartResponse.json().catch(() => null);
      const chartId = chartData?.entry?.chartId;

      if (!chartResponse.ok || !chartData?.success || !chartId) return;

      if (readPendingSajuChart()) return;
      try {
        sessionStorage.setItem(
          "unseinsight:lastSaju",
          JSON.stringify(chartData.entry),
        );
      } catch {
        // 만세력 브라우저 저장에 실패해도 DB 조회는 계속 진행합니다.
      }

      const fortuneResponse = await fetch("/api/fortune/today", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chartId, date: today }),
      });

      if (!fortuneResponse.ok) return;

      const responseText = await fortuneResponse.text();
      let completedEvent: any = null;

      for (const line of responseText.split("\n").filter(Boolean)) {
        try {
          const event = JSON.parse(line);
          if (event?.type === "complete" && event?.fortune) {
            completedEvent = event;
          }
        } catch {
          // 완성 이벤트가 아닌 손상된 한 줄은 건너뜁니다.
        }
      }

      if (!completedEvent || completedEvent.promptVersion !== DAILY_PROMPT_VERSION) return;

      const fortuneCacheKey = `unseinsight:today-fortune:${chartId}:${today}`;

      try {
        sessionStorage.setItem(
          fortuneCacheKey,
          JSON.stringify({
            fortune: completedEvent.fortune,
            promptVersion: completedEvent.promptVersion,
            interpretationId: String(completedEvent.interpretationId || ""),
            chartId,
            date: today,
            cachedAt: Date.now(),
          }),
        );
        sessionStorage.setItem(preloadKey, "completed");
      } catch {
        // 저장에 실패해도 DB에 저장된 운세 결과는 그대로 사용할 수 있습니다.
      }
    } catch (error) {
      console.error("오늘의 운세 사전 생성 오류:", error);
    }
  })().finally(() => {
    todayFortunePreloadTasks.delete(preloadKey);
  });

  todayFortunePreloadTasks.set(preloadKey, task);
}

export default function LoginButton({ onUserChange, walletBalance = null }: LoginButtonProps) {
  const pathname = usePathname();
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<StaffRoles | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;

    const checkUser = async () => {
      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();

      if (!isMounted) return;
      setUser(currentUser);
      onUserChange?.(currentUser);
      setIsLoading(false);

      if (currentUser) preloadTodayFortune(currentUser.id);
    };

    void checkUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;

      const nextUser = session?.user ?? null;
      setUser(nextUser);
      onUserChange?.(nextUser);
      setIsLoading(false);

      if (nextUser) {
        setIsModalOpen(false);
        preloadTodayFortune(nextUser.id);
      } else {
        setRoles(null);
        setMenuOpen(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [onUserChange, supabase]);

  // 관계자 권한(운영 관리 · 상담 관리) 확인
  useEffect(() => {
    if (!user?.id) {
      setRoles(null);
      return;
    }

    let live = true;
    const uid = user.id;

    const refreshRoles = async () => {
      try {
        const [adviserRes, adminRes] = await Promise.all([
          supabase
            .from("dosa_chat_advisers")
            .select("user_id")
            .eq("user_id", uid)
            .eq("active", true)
            .maybeSingle(),
          supabase
            .from("consult_admins")
            .select("user_id")
            .eq("user_id", uid)
            .maybeSingle(),
        ]);

        if (live) {
          setRoles({
            uid,
            adviser: Boolean(adviserRes.data),
            admin: Boolean(adminRes.data),
          });
        }
      } catch {
        // 권한 조회 실패 시 일반 회원 메뉴만 표시
      }
    };

    void refreshRoles();
    window.addEventListener("focus", refreshRoles);
    return () => {
      live = false;
      window.removeEventListener("focus", refreshRoles);
    };
  }, [supabase, user?.id]);

  // 페이지 이동 시 드롭다운 닫기
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // 바깥 클릭 또는 ESC 키로 드롭다운 닫기
  useEffect(() => {
    if (!menuOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      setMenuOpen(false);
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      clearPendingSajuChart();
      clearActiveSajuChart();
      setUser(null);
      setRoles(null);
      onUserChange?.(null);
    } catch (error) {
      console.error("로그아웃 오류:", error);
      alert("로그아웃 중 오류가 발생했습니다.");
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (isLoading) {
    return (
      <button
        type="button"
        disabled
        className="h-11 rounded-xl border border-[#b9c8de] bg-white px-5 text-[15px] font-semibold text-[#7b879a]"
      >
        확인 중...
      </button>
    );
  }

  if (user) {
    const userName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.user_metadata?.nickname ||
      user.email?.split("@")[0] ||
      "사용자";

    const isAdmin = roles?.uid === user.id && roles.admin;
    const isAdviser = roles?.uid === user.id && roles.adviser;
    const canSeeAdminPage = isAdmin;
    const canSeeConsultManage = isAdmin || isAdviser;
    const hasStaffMenu = canSeeAdminPage || canSeeConsultManage;

    const commonMenus = [
      { label: "내 사주 관리", href: "/mypage#saju", mypageHash: "saju" },
      { label: "내 부적함", href: "/mypage#talisman", mypageHash: "talisman" },
      { label: "사이트맵", href: "/site-map", mypageHash: null },
    ] as const;

    const handleMyPageShortcut = (
      event: ReactMouseEvent<HTMLAnchorElement>,
      hash: string | null,
      href: string,
    ) => {
      setMenuOpen(false);
      if (
        !hash ||
        pathname !== "/mypage" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      ) {
        return;
      }
      event.preventDefault();
      window.history.replaceState(window.history.state, "", href);
      window.dispatchEvent(new CustomEvent("mypage:select-menu", { detail: { hash } }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    return (
      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* 사용자 이름 드롭다운 (충전금 요약 + 공통 메뉴 + 관계자 전용 메뉴) */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            title={user.email ?? ""}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-[15px] font-bold text-[#1e2d4a] transition hover:bg-[#f1f5fe] hover:text-[#2158dc] sm:px-3"
          >
            <span className="max-w-[110px] truncate sm:max-w-[140px]">
              {userName}님
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#5c6f8e] transition-transform ${
                menuOpen ? "rotate-180 text-[#2158dc]" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label={`${userName}님 메뉴`}
              className="unse-user-dropdown"
              style={{
                position: "absolute",
                left: 0,
                top: "calc(100% + 10px)",
                zIndex: 50,
                width: "256px",
                maxWidth: "calc(100vw - 24px)",
                borderRadius: "20px",
                border: "1px solid #d7e2f2",
                backgroundColor: "#ffffff",
                padding: "10px",
                boxShadow: "0 18px 40px rgba(16, 32, 62, 0.16)",
              }}
            >
              {/* 상단 보유 충전금 요약 카드 */}
              <Link
                href="/mypage#wallet"
                role="menuitem"
                onClick={(event) => handleMyPageShortcut(event, "wallet", "/mypage#wallet")}
                className="unse-user-wallet-box"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  borderRadius: "14px",
                  border: "1px solid #dbe6fa",
                  backgroundColor: "#f4f8ff",
                  padding: "12px 14px",
                  marginBottom: "8px",
                  textDecoration: "none",
                  transition: "background-color 0.15s ease, border-color 0.15s ease",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "#526584",
                  }}
                >
                  <span>보유 충전금</span>
                  <span style={{ color: "#2158dc", fontWeight: 800 }}>충전 ›</span>
                </div>
                <div
                  style={{
                    fontSize: "21px",
                    fontWeight: 900,
                    color: "#153d9e",
                    letterSpacing: "-0.02em",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {walletBalance === null
                    ? "확인 중..."
                    : `${walletBalance.toLocaleString("ko-KR")}원`}
                </div>
              </Link>

              {/* 모든 로그인 회원 공통 메뉴 */}
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                {commonMenus.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      onClick={(event) => handleMyPageShortcut(event, item.mypageHash, item.href)}
                      className="unse-user-menu-item"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        minHeight: "48px",
                        borderRadius: "12px",
                        padding: "0 14px",
                        fontSize: "19px",
                        fontWeight: 700,
                        letterSpacing: "-0.02em",
                        textDecoration: "none",
                        backgroundColor: active ? "#edf3ff" : "transparent",
                        color: active ? "#1843ad" : "#1e2d4a",
                        transition: "background-color 0.15s ease, color 0.15s ease",
                      }}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>

              {/* 관계자 전용 메뉴 (관리자 / 도사 권한 계정에게만 표시) */}
              {hasStaffMenu && (
                <>
                  <div
                    style={{
                      margin: "10px 6px 8px",
                      height: "1px",
                      backgroundColor: "#e6edf7",
                    }}
                    aria-hidden="true"
                  />
                  <p
                    style={{
                      margin: "0 0 4px",
                      padding: "2px 14px",
                      fontSize: "14px",
                      fontWeight: 700,
                      color: "#7a8aa6",
                    }}
                  >
                    관계자 메뉴
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    {canSeeAdminPage && (
                      <Link
                        href="/admin/operations"
                        prefetch={false}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="unse-user-staff-item"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          minHeight: "48px",
                          borderRadius: "12px",
                          padding: "0 14px",
                          fontSize: "19px",
                          fontWeight: 700,
                          letterSpacing: "-0.02em",
                          textDecoration: "none",
                          backgroundColor: pathname?.startsWith("/admin/operations")
                            ? "#eef2ff"
                            : "transparent",
                          color: "#2b388f",
                          transition: "background-color 0.15s ease, color 0.15s ease",
                        }}
                      >
                        관리자페이지
                      </Link>
                    )}
                    {canSeeConsultManage && (
                      <Link
                        href="/consult/me"
                        prefetch={false}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="unse-user-staff-item"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          minHeight: "48px",
                          borderRadius: "12px",
                          padding: "0 14px",
                          fontSize: "19px",
                          fontWeight: 700,
                          letterSpacing: "-0.02em",
                          textDecoration: "none",
                          backgroundColor: pathname?.startsWith("/consult/me")
                            ? "#eef2ff"
                            : "transparent",
                          color: "#2b388f",
                          transition: "background-color 0.15s ease, color 0.15s ease",
                        }}
                      >
                        상담관리
                      </Link>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="h-11 whitespace-nowrap rounded-xl border border-[#b9c8de] bg-white px-3.5 text-[15px] font-semibold text-[#26344e] transition hover:bg-[#f7f9fc] disabled:cursor-not-allowed disabled:opacity-60 sm:px-[17px]"
        >
          {isLoggingOut ? "처리 중..." : "로그아웃"}
        </button>

        <style>{`
          .unse-user-wallet-box:hover {
            background-color: #eaf2ff !important;
            border-color: #b7cff8 !important;
          }
          .unse-user-menu-item:hover {
            background-color: #f3f7fe !important;
            color: #2158dc !important;
          }
          .unse-user-staff-item:hover {
            background-color: #eef2ff !important;
            color: #1e2875 !important;
          }
          @media (max-width: 1023px) {
            .unse-user-dropdown {
              width: 232px !important;
            }
            .unse-user-menu-item,
            .unse-user-staff-item {
              font-size: 16.5px !important;
              min-height: 44px !important;
            }
          }
        `}</style>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="h-11 rounded-xl border border-[#b9c8de] bg-white px-5 text-[15px] font-semibold text-[#26344e]"
      >
        로그인
      </button>

      <LoginModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        nextPath={pathname === "/home" || pathname === "/" ? "/home?login=complete" : ""}
      />
    </>
  );
}