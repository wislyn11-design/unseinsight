"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { User } from "@supabase/supabase-js"
import { SiteHeader } from "@/app/components/layout/site-header"
import { HeroSection } from "@/app/components/layout/hero-section"
import { SocialLoginCta } from "@/app/components/layout/social-login-cta"
import { LoginModal } from "@/app/components/layout/login-modal"
import { ManseryeokResult } from "@/app/components/saju/ManseryeokResult"
import SeolhwaMobileFunnel from "@/app/components/mobile/SeolhwaMobileFunnel"
import {
  clearPendingFortunePath,
  persistActiveSajuChart,
  readActiveSajuChart,
  readPendingFortunePath,
  readPendingSajuChart,
  clearPendingSajuChart,
} from "@/app/lib/saju/chart-storage"

const READING_FORM_KEY = "unseinsight:free-reading-form:v1"
const READING_CHAT_KEY = "unseinsight:free-reading-chat:v1"
const RETURN_HOME_KEY = "unseinsight:free-reading-return-home:v1"

function isReturningToHome() {
  try { return sessionStorage.getItem(RETURN_HOME_KEY) === "1" } catch { return false }
}

export default function Page() {
  const [loginOpen, setLoginOpen] = useState(false)
  const [sajuResult, setSajuResult] = useState<any>(null)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [isResuming, setIsResuming] = useState(false)
  const [resumeError, setResumeError] = useState("")
  const [nextPath, setNextPath] = useState("/home")
  const loginResumeKeyRef = useRef("")
  const previousUserRef = useRef<User | null>(null)

  useEffect(() => {
    const readSavedForm = () => {
      try {
        const value = JSON.parse(sessionStorage.getItem(READING_FORM_KEY) || "null")
        return value && typeof value === "object" && !Array.isArray(value) ? value : null
      } catch { return null }
    }
    const restoreStep = () => {
      clearPendingSajuChart()
      const state = window.history.state || {}
      setLoginOpen(false)
      setResumeError("")
      clearPendingFortunePath()
      try { sessionStorage.removeItem(RETURN_HOME_KEY) } catch { /* 저장소 접근 실패 무시 */ }
      if (state.unseSajuStep === "reading") {
        setSajuResult(readSavedForm() ? state.unseSajuForm || readSavedForm() : null)
      } else {
        setSajuResult(null)
      }
    }

    const state = window.history.state || {}
    if (state.unseSajuStep === "reading") {
      setSajuResult(readSavedForm() ? state.unseSajuForm || readSavedForm() : null)
    } else if (new URLSearchParams(window.location.search).get("resume") === "home" && isReturningToHome()) {
      // 로그인 복귀에서만 저장된 입력을 복원하며 새 입력으로 초기화하지 않습니다.
      const data = readSavedForm()
      setSajuResult(data)
      window.history.replaceState({ ...state, unseSajuStep: data ? "reading" : "input", unseSajuForm: data }, "", window.location.href)
    } else if (state.unseSajuStep !== "input") {
      // 메인에서 새로 들어온 방문은 저장된 풀이가 있어도 입력부터 시작합니다.
      try {
        sessionStorage.removeItem(READING_FORM_KEY)
        sessionStorage.removeItem(READING_CHAT_KEY)
      } catch { /* 저장소 접근 실패 무시 */ }
      clearPendingFortunePath()
      try { sessionStorage.removeItem(RETURN_HOME_KEY) } catch { /* 저장소 접근 실패 무시 */ }
      window.history.replaceState({ ...state, unseSajuStep: "input", unseSajuForm: null }, "", window.location.href)
      setSajuResult(null)
    }
    window.addEventListener("popstate", restoreStep)
    return () => window.removeEventListener("popstate", restoreStep)
  }, [])

  const handleSajuSubmit = (data: any) => {
    clearPendingSajuChart()
    try {
      sessionStorage.removeItem(READING_CHAT_KEY)
      sessionStorage.setItem(READING_FORM_KEY, JSON.stringify(data))
    } catch { /* 저장소 접근 실패가 풀이 시작을 막지 않도록 합니다. */ }
    window.history.pushState({ ...window.history.state, unseSajuStep: "reading", unseSajuForm: data }, "", window.location.href)
    setSajuResult(data)
  }

  const handleReset = () => {
    clearPendingSajuChart()
    try {
      sessionStorage.removeItem(READING_FORM_KEY)
      sessionStorage.removeItem(READING_CHAT_KEY)
    } catch { /* 저장소 접근 실패 무시 */ }
    clearPendingFortunePath()
    try { sessionStorage.removeItem(RETURN_HOME_KEY) } catch { /* 저장소 접근 실패 무시 */ }
    window.history.pushState({ ...window.history.state, unseSajuStep: "input", unseSajuForm: null }, "", window.location.href)
    setSajuResult(null)
  }

  const handleOpenLogin = useCallback(() => {
    // 무료풀이에서 로그인하면 기존 계산 결과를 저장한 뒤 메인으로 이동합니다.
    if (sajuResult) {
      try { sessionStorage.setItem(RETURN_HOME_KEY, "1") } catch { /* 저장소 접근 실패 무시 */ }
    }
    setLoginOpen(true)
  }, [sajuResult])

  const handleMobileLogin = useCallback((concernHref: string) => {
    if (concernHref === "/home") {
      try { sessionStorage.setItem(RETURN_HOME_KEY, "1") } catch { /* 저장소 접근 실패 무시 */ }
    } else {
      try { sessionStorage.removeItem(RETURN_HOME_KEY) } catch { /* 저장소 접근 실패 무시 */ }
    }
    setLoginOpen(true)
  }, [])

  const handleCloseLogin = useCallback(() => {
    clearPendingFortunePath()
    try { sessionStorage.removeItem(RETURN_HOME_KEY) } catch { /* 저장소 접근 실패 무시 */ }
    clearPendingSajuChart()
    setLoginOpen(false)
  }, [])

  useEffect(() => {
    const requestedPath = new URLSearchParams(window.location.search).get("next")

    if (
      requestedPath &&
      requestedPath.startsWith("/fortune/") &&
      !requestedPath.startsWith("//")
    ) {
      setNextPath(requestedPath)
    }
  }, [])

  useEffect(() => {
    if (!currentUser) return

    const returnHome = isReturningToHome()
    const pendingPath = returnHome ? "/home" : readPendingFortunePath()
    if (!pendingPath) {
      setIsResuming(false)
      return
    }

    const activeSaju = readPendingSajuChart() || readActiveSajuChart()
    if (!activeSaju) {
      setIsResuming(false)
      if (returnHome) setResumeError("사주 저장 정보를 확인하지 못했습니다. 다시 시도해 주세요.")
      return
    }

    const resumeKey = `${currentUser.id}:${pendingPath}:${activeSaju.calculatedAt}`
    if (loginResumeKeyRef.current === resumeKey) return
    loginResumeKeyRef.current = resumeKey

    const saveAndResume = async () => {
      try {
        setIsResuming(true)
        setResumeError("")

        if (readPendingSajuChart() || !activeSaju.birthProfileId || !activeSaju.chartId) {
          // OAuth 직후 발급된 JWT가 Data API에 전파될 짧은 시간을 확보합니다.
          await new Promise((resolve) => setTimeout(resolve, 1_500))
          const result = await persistActiveSajuChart(activeSaju)
          if (!result.saved) {
            throw new Error("로그인 상태를 확인하지 못했습니다.")
          }
        }

        clearPendingSajuChart()
        clearPendingFortunePath()
        try { sessionStorage.removeItem(RETURN_HOME_KEY) } catch { /* 저장소 접근 실패 무시 */ }
        window.location.replace(pendingPath)
      } catch (error) {
        loginResumeKeyRef.current = ""
        setIsResuming(false)
        setResumeError(
          error instanceof Error
            ? error.message
            : "로그인 후 만세력을 저장하지 못했습니다.",
        )
        console.error("로그인 후 만세력 저장 오류:", error)
      }
    }

    void saveAndResume()
  }, [currentUser])

  const handleUserChange = useCallback((nextUser: User | null) => {
    setCurrentUser(nextUser)
    setAuthReady(true)

    const shouldResume = Boolean(
      nextUser && (isReturningToHome() || readPendingFortunePath()) && readActiveSajuChart(),
    )
    setIsResuming(shouldResume)

    // 최초 비회원 확인과 실제 로그아웃을 구분합니다.
    if (previousUserRef.current && !nextUser) {
      clearPendingSajuChart()
      window.history.replaceState({ ...window.history.state, unseSajuStep: "input", unseSajuForm: null }, "", window.location.href)
      setResumeError("")
      setSajuResult(null)
      clearPendingFortunePath()
      try { sessionStorage.removeItem(RETURN_HOME_KEY) } catch { /* 저장소 접근 실패 무시 */ }
      try {
        sessionStorage.removeItem(READING_FORM_KEY)
        sessionStorage.removeItem(READING_CHAT_KEY)
      } catch { /* 저장소 접근 실패 무시 */ }
    }
    previousUserRef.current = nextUser
  }, [])

  return (
    <main className="min-h-screen w-full min-w-0 max-w-full bg-background text-foreground">
      <div className={sajuResult ? "block" : "hidden md:block"}>
        <SiteHeader
          onUserChange={handleUserChange}
        />
      </div>

      {authReady && !isResuming && !currentUser && (
        <div className={`${sajuResult ? "flex" : "hidden md:flex"} mx-auto w-full max-w-[1400px] justify-end px-4 pt-4 sm:px-8`}>
          <button type="button" onClick={handleOpenLogin} className="inline-flex min-h-11 items-center rounded-full bg-[#edf3ff] px-5 text-sm font-bold text-[#245bc3] transition hover:bg-[#dfeaff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2862e3]">간편 로그인창 열기 →</button>
        </div>
      )}

      {!authReady || isResuming ? (
        <section
          className="grid min-h-[calc(100vh-74px)] place-items-center px-6 py-16"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="text-center">
            <span className="mx-auto block h-11 w-11 animate-spin rounded-full border-4 border-[#dbe6ff] border-t-[#2e63df]" />
            <p className="mt-5 text-[17px] font-bold text-[#233250]">
              로그인 정보를 확인하고 만세력을 연결하고 있습니다
            </p>
          </div>
        </section>
      ) : resumeError ? (
        <section className="grid min-h-[calc(100vh-74px)] place-items-center px-6 py-16">
          <div className="max-w-md rounded-3xl border border-red-100 bg-white px-8 py-9 text-center shadow-sm">
            <h2 className="text-xl font-extrabold text-[#172444]">
              만세력을 저장하지 못했습니다
            </h2>
            <p className="mt-3 text-[15px] leading-7 text-[#667085]">
              {resumeError}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-xl bg-[#2e63df] px-6 py-3 font-bold text-white"
            >
              다시 시도하기
            </button>
          </div>
        </section>
      ) : sajuResult ? (
        <>
        <ManseryeokResult
          data={sajuResult}
          currentUser={currentUser as any}
          nextPath={nextPath}
          onReset={handleReset}
          onRequireLogin={handleOpenLogin}
        />
        {!currentUser && <SocialLoginCta onLogin={handleOpenLogin} showButton={false} />}
        </>
      ) : (
        <>
          <div className="md:hidden">
            <SeolhwaMobileFunnel
              currentUser={currentUser}
              onRequireLogin={handleMobileLogin}
              onShowFullManseryeok={handleSajuSubmit}
            />
          </div>
          <div className="hidden md:block">
            <HeroSection
              currentUser={currentUser}
              onSajuSubmit={handleSajuSubmit}
            />
            {!currentUser && <SocialLoginCta onLogin={handleOpenLogin} showButton={false} />}
          </div>
        </>
      )}
      {/* @ts-ignore */}
      <LoginModal open={loginOpen} onClose={handleCloseLogin} nextPath="/home?login=complete" />
    </main>
  )
}