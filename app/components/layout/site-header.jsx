"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import MobileBottomNavigation from "./mobile-bottom-navigation"
import LoginButton from "@/app/components/common/LoginButton"
import { clearActiveSajuChart, clearPendingFortunePath } from "@/app/lib/saju/chart-storage"
import {
  WALLET_UPDATED_EVENT,
  clearWalletCache,
  fetchWalletSummary,
  getCachedWallet,
} from "@/app/lib/billing/wallet-client"

const navigation = [
  { label: "고민 점괘", href: "/fortune/oracle" },
  { label: "만세력", href: "/fortune/manseryeok" },
  { label: "운세 캘린더", href: "/fortune/calendar" },
  { label: "소원함", href: "/fortune/wish-box" },
  { label: "1:1 상담", href: "/consult/general" },
  { label: "쇼핑몰", href: "/store" },
]

/**
- @param {{ onUserChange?: (user: any) => void }} [props]
 */
export function SiteHeader({ onUserChange } = {}) {
  const pathname = usePathname()
  const router = useRouter()
  const [currentUser, setCurrentUser] = useState(null)
  const [walletBalance, setWalletBalance] = useState(() => getCachedWallet()?.totalBalance ?? null)
  const previousUserRef = useRef(null)
  const authResolvedRef = useRef(false)
  const primaryCtaHref = currentUser ? "/fortune/saju" : "/saju/input"

  useEffect(() => {
    if (typeof document === "undefined") return
    if (!document.getElementById("unse-font-pretendard")) {
      const link = document.createElement("link")
      link.id = "unse-font-pretendard"
      link.rel = "stylesheet"
      link.href = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css"
      document.head.appendChild(link)
    }
  }, [])

  const handleUserChange = useCallback(
    (nextUser) => {
      if (authResolvedRef.current && previousUserRef.current && !nextUser) {
        clearActiveSajuChart()
        clearPendingFortunePath()
        clearWalletCache()
        setWalletBalance(null)
        try {
          sessionStorage.removeItem("unseinsight:free-reading-form:v1")
          sessionStorage.removeItem("unseinsight:free-reading-chat:v1")
        } catch { /* 저장소 접근 실패 무시 */ }
        if (typeof window !== "undefined") {
          window.location.replace("/home")
        } else {
          router.replace("/home")
        }
      }

      previousUserRef.current = nextUser
      authResolvedRef.current = true
      setCurrentUser(nextUser)
      onUserChange?.(nextUser)
    },
    [onUserChange, pathname, router],
  )

  useEffect(() => {
    if (!currentUser) {
      setWalletBalance(null)
      return
    }

    let cancelled = false
    const syncBalance = (force = false) => {
      void fetchWalletSummary({ force }).then((snapshot) => {
        if (!cancelled && snapshot) {
          setWalletBalance(snapshot.totalBalance)
        }
      })
    }

    const onWalletUpdated = (event) => {
      const detail = event?.detail
      setWalletBalance(detail ? Number(detail.totalBalance ?? 0) : null)
    }

    const onFocus = () => syncBalance(true)

    syncBalance(false)
    window.addEventListener(WALLET_UPDATED_EVENT, onWalletUpdated)
    window.addEventListener("focus", onFocus)

    return () => {
      cancelled = true
      window.removeEventListener(WALLET_UPDATED_EVENT, onWalletUpdated)
      window.removeEventListener("focus", onFocus)
    }
  }, [currentUser, pathname])

  return (
    <>
      <header
        className="unse-site-header"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          borderBottom: "1px solid #e4ebf5",
          backgroundColor: "rgba(255, 255, 255, 0.96)",
          backdropFilter: "blur(12px)",
          fontFamily: "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        <div
          className="unse-site-header-inner"
          style={{
            position: "relative",
            marginLeft: "auto",
            marginRight: "auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "20px",
            width: "100%",
            maxWidth: "1840px",
            height: "100px",
            paddingLeft: "clamp(20px, 3vw, 56px)",
            paddingRight: "clamp(20px, 3vw, 56px)",
          }}
        >
          {/* 운세인사이트 메인 로고 이미지 + 원 3개 비밀 심볼 */}
          <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
            <Link
              href="/home"
              aria-label="운세인사이트 메인으로"
              style={{
                display: "inline-flex",
                alignItems: "center",
                flexShrink: 0,
                textDecoration: "none",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/unseinsight-starlight.png"
                width={321}
                height={88}
                alt="운세인사이트"
                className="unse-brand-logo-img"
                style={{
                  display: "block",
                  height: "58px",
                  width: "auto",
                  objectFit: "contain",
                }}
              />
            </Link>
          </div>

          {/* 가운데 주요 메뉴 — 왼쪽 대메뉴와 동일한 25px 볼드 */}
          <nav className="unse-top-nav" aria-label="주요 서비스">
            {navigation.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`unse-top-nav-link ${active ? "is-active" : ""}`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          {/* 오른쪽 로그인 · 잔액 영역 */}
          <div
            className="mobile-header-auth unse-header-auth"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexShrink: 0,
            }}
          >
            <LoginButton onUserChange={handleUserChange} walletBalance={walletBalance} />

            {currentUser ? (
              <Link
                href="/mypage"
                title="마이페이지"
                className="unse-wallet-pill"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  height: "48px",
                  padding: "0 24px",
                  borderRadius: "9999px",
                  backgroundColor: "#2158dc",
                  color: "#ffffff",
                  fontSize: "19px",
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  textDecoration: "none",
                  boxShadow: "0 5px 14px rgba(33, 88, 220, 0.24)",
                }}
              >
                마이페이지
              </Link>
            ) : (
              <Link
                href={primaryCtaHref}
                className="unse-start-cta"
                style={{
                  alignItems: "center",
                  justifyContent: "center",
                  height: "48px",
                  padding: "0 26px",
                  borderRadius: "9999px",
                  backgroundColor: "#2158dc",
                  color: "#ffffff",
                  fontSize: "19px",
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  textDecoration: "none",
                  boxShadow: "0 5px 14px rgba(33, 88, 220, 0.24)",
                }}
              >
                무료로 시작하기
              </Link>
            )}
          </div>
        </div>
      </header>

      <MobileBottomNavigation
        navigation={navigation}
        pathname={pathname || ""}
        primaryCtaHref={primaryCtaHref}
      />

      <style>{`
        .unse-top-nav {
          display: none;
          align-items: center;
          gap: clamp(18px, 2.3vw, 46px);
        }
        .unse-top-nav-link {
          position: relative;
          white-space: nowrap;
          padding: 10px 4px;
          font-size: clamp(19px, 1.65vw, 25px);
          font-weight: 700;
          letter-spacing: -0.02em;
          color: #1f2e4b;
          text-decoration: none;
          transition: color 0.16s ease;
        }
        .unse-top-nav-link:hover,
        .unse-top-nav-link.is-active {
          color: #2158dc;
        }
        .unse-top-nav-link.is-active::after {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          bottom: -2px;
          height: 3px;
          border-radius: 9999px;
          background-color: #2158dc;
        }
        .unse-wallet-pill:hover,
        .unse-start-cta:hover {
          background-color: #1945b5 !important;
        }
        .unse-start-cta {
          display: none;
        }
        @media (min-width: 1024px) {
          .unse-top-nav {
            display: flex;
          }
          .unse-start-cta {
            display: inline-flex;
          }
          .unse-header-auth button:not(.unse-dropdown-btn),
          .unse-header-auth a[href="/login"] {
            height: 48px !important;
            min-height: 48px !important;
            padding-left: 18px !important;
            padding-right: 18px !important;
            font-size: 19px !important;
            font-weight: 700 !important;
            border-radius: 9999px !important;
          }
        }
        @media (max-width: 1280px) and (min-width: 1024px) {
          .unse-brand-logo-img {
            height: 48px !important;
          }
        }
        @media (max-width: 1023px) {
          .unse-site-header-inner {
            height: 74px !important;
          }
          .unse-brand-logo-img {
            height: 42px !important;
          }
          .unse-wallet-pill {
            height: 42px !important;
            padding: 0 16px !important;
            font-size: 15.5px !important;
          }
          body:not(:has(#fortune-content)) {
            padding-bottom: calc(94px + env(safe-area-inset-bottom, 0px));
          }
          #fortune-content {
            padding-bottom: calc(94px + env(safe-area-inset-bottom, 0px));
            scroll-padding-bottom: calc(94px + env(safe-area-inset-bottom, 0px));
          }
          .mobile-header-auth > button,
          .mobile-header-auth > div > button {
            min-height: 42px;
            padding-left: 12px;
            padding-right: 12px;
            font-size: 15px;
            white-space: nowrap;
          }
          body { padding-bottom: calc(78px + env(safe-area-inset-bottom, 0px)); }
          body:has(#fortune-content) { padding-bottom: 0; }
        }
        @media (max-width: 767px) {
          .unse-site-header-inner {
            height: 56px !important;
            padding-left: 16px !important;
            padding-right: 16px !important;
            gap: 8px !important;
          }
          .unse-brand-logo-img {
            height: 32px !important;
          }
          .unse-wallet-pill {
            height: 36px !important;
            padding: 0 12px !important;
            font-size: 13.5px !important;
          }
          .mobile-header-auth > button,
          .mobile-header-auth > div > button {
            min-height: 36px !important;
            padding-left: 10px !important;
            padding-right: 10px !important;
            font-size: 14px !important;
          }
          .unse-auth-dropdown {
            position: fixed !important;
            top: 62px !important;
            right: 12px !important;
            left: auto !important;
            width: min(296px, calc(100vw - 24px)) !important;
            max-width: calc(100vw - 24px) !important;
            max-height: calc(100dvh - 148px) !important;
            overflow-y: auto !important;
            transform: none !important;
            z-index: 9995 !important;
          }
        }
      `}</style>
    </>
  )
}
