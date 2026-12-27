"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { createPortal } from "react-dom"
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Search,
  UserPlus,
  X,
} from "lucide-react"
import { prepareFreeReadingLogin } from "@/app/lib/saju/chart-storage"
import { createClient } from "@/app/lib/supabase/client"
import { KakaoIcon, NaverIcon, GoogleIcon } from "../common/brand-icons"

const PROVIDER_NAME = {
  google: "Google",
  kakao: "카카오",
  "custom:naver": "네이버",
  naver: "네이버",
  email: "일반 이메일",
}

function formatKoreanPhone(value) {
  const digits = String(value || "").replace(/[^0-9]/g, "").slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
}

function translateAuthError(error, context = "login") {
  const raw = String(error?.message || "").toLowerCase()
  if (raw.includes("invalid login credentials")) {
    return "이메일 또는 비밀번호가 올바르지 않습니다. 다시 확인해 주세요."
  }
  if (raw.includes("email not confirmed")) {
    return "이메일 인증이 아직 완료되지 않았습니다. 메일함에서 인증 링크를 눌러 주세요."
  }
  if (raw.includes("user already registered") || raw.includes("already been registered")) {
    return "이미 가입된 이메일 주소입니다. 로그인하거나 비밀번호 찾기를 이용해 주세요."
  }
  if (raw.includes("password should be at least")) {
    return "비밀번호는 6자 이상으로 입력해 주세요."
  }
  if (raw.includes("unable to validate email") || raw.includes("invalid email")) {
    return "올바른 이메일 주소 형식으로 입력해 주세요."
  }
  if (raw.includes("rate limit") || raw.includes("security purposes") || raw.includes("too many")) {
    return "요청이 잠시 많습니다. 1분 정도 뒤에 다시 시도해 주세요."
  }
  if (context === "signup") {
    return "회원가입 처리 중 오류가 발생했습니다. 입력 내용을 확인 후 다시 시도해 주세요."
  }
  if (context === "reset") {
    return "비밀번호 재설정 메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요."
  }
  return "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요."
}

export function LoginModal({ open, onClose, nextPath }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const pathname = usePathname()

  const [mounted, setMounted] = useState(false)
  const [mode, setMode] = useState("login") // "login" | "signup" | "find-id" | "reset-pw"
  const [workingProvider, setWorkingProvider] = useState(null)
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState("")
  const [infoMessage, setInfoMessage] = useState("")

  // 로그인 / 회원가입 입력값
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [agreedTerms, setAgreedTerms] = useState(true)

  // 아이디 찾기 / 둘 다 분실 복구 상태
  const [findName, setFindName] = useState("")
  const [findPhone, setFindPhone] = useState("")
  const [foundAccounts, setFoundAccounts] = useState(null) // null | Array
  const [oneClickResetBusy, setOneClickResetBusy] = useState(false)

  // 비밀번호 찾기 입력값
  const [resetEmail, setResetEmail] = useState("")

  const onCloseRef = useRef(onClose)
  const historyTokenRef = useRef(null)
  onCloseRef.current = onClose

  const isLocked = Boolean(workingProvider) || busy || oneClickResetBusy

  useEffect(() => {
    if (!open) return
    const token = `login-${Date.now()}-${Math.random()}`
    historyTokenRef.current = token
    window.history.pushState(
      { ...window.history.state, unseLoginModal: token },
      "",
      window.location.href,
    )
    const onPopState = () => {
      if (window.history.state?.unseLoginModal !== token) {
        historyTokenRef.current = null
        onCloseRef.current?.()
      }
    }
    const onPageShow = () => setWorkingProvider(null)
    window.addEventListener("popstate", onPopState)
    window.addEventListener("pageshow", onPageShow)
    return () => {
      window.removeEventListener("popstate", onPopState)
      window.removeEventListener("pageshow", onPageShow)
      if (window.history.state?.unseLoginModal === token) {
        const { unseLoginModal, ...state } = window.history.state
        window.history.replaceState(state, "", window.location.href)
      }
      historyTokenRef.current = null
    }
  }, [open])

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) {
      setMode("login")
      setWorkingProvider(null)
      setBusy(false)
      setOneClickResetBusy(false)
      setErrorMessage("")
      setInfoMessage("")
      setPassword("")
      setShowPassword(false)
      setFoundAccounts(null)
      return undefined
    }

    const previousOverflow = document.body.style.overflow
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !isLocked) closeModal()
    }

    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [open, onClose, isLocked])

  const closeModal = () => {
    if (isLocked) return
    if (historyTokenRef.current && window.history.state?.unseLoginModal === historyTokenRef.current) {
      window.history.back()
    } else {
      onCloseRef.current?.()
    }
  }

  const finishAuthSuccess = () => {
    onCloseRef.current?.()
    const target = typeof nextPath === "string" ? nextPath.trim() : ""
    if (target && target.startsWith("/") && !target.startsWith("//") && target !== pathname) {
      router.push(target)
    } else {
      router.refresh()
    }
  }

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setErrorMessage("")
    setInfoMessage("")
    if (nextMode !== "find-id") setFoundAccounts(null)
  }

  const handleSocialLogin = async (provider) => {
    try {
      setWorkingProvider(provider)
      setErrorMessage("")
      setInfoMessage("")

      prepareFreeReadingLogin()
      const callbackUrl = new URL("/auth/callback", window.location.origin)
      const safeNext =
        typeof nextPath === "string" && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/home?login=complete"
      callbackUrl.searchParams.set("next", safeNext)

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: callbackUrl.toString(),
          ...(provider === "google"
            ? { queryParams: { prompt: "select_account" } }
            : provider === "kakao"
              ? { queryParams: { prompt: "login" } }
              : {}),
        },
      })

      if (error) throw error
    } catch (error) {
      console.error(`${provider} 로그인 오류:`, error)
      setErrorMessage(
        error instanceof Error
          ? error.message
          : `${PROVIDER_NAME[provider] || "소셜"} 로그인 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.`,
      )
      setWorkingProvider(null)
    }
  }

  const handleEmailLogin = async (event) => {
    event.preventDefault()
    setErrorMessage("")
    setInfoMessage("")

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMessage("이메일 주소를 정확히 입력해 주세요.")
      return
    }
    if (!password) {
      setErrorMessage("비밀번호를 입력해 주세요.")
      return
    }

    try {
      setBusy(true)
      prepareFreeReadingLogin()

      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })

      if (error) throw error
      finishAuthSuccess()
    } catch (error) {
      setErrorMessage(translateAuthError(error, "login"))
    } finally {
      setBusy(false)
    }
  }

  const handleEmailSignup = async (event) => {
    event.preventDefault()
    setErrorMessage("")
    setInfoMessage("")

    const cleanName = name.trim()
    const cleanPhoneDigits = phone.replace(/[^0-9]/g, "")
    const cleanEmail = email.trim().toLowerCase()

    if (cleanName.length < 1) {
      setErrorMessage("이름(또는 닉네임)을 입력해 주세요.")
      return
    }
    if (cleanPhoneDigits.length < 10) {
      setErrorMessage("휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)")
      return
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMessage("올바른 이메일 주소를 입력해 주세요.")
      return
    }
    if (password.length < 6) {
      setErrorMessage("비밀번호는 6자 이상으로 입력해 주세요.")
      return
    }
    if (!agreedTerms) {
      setErrorMessage("이용약관 및 개인정보처리방침에 동의해 주세요.")
      return
    }

    try {
      setBusy(true)
      prepareFreeReadingLogin()

      const callbackUrl = new URL("/auth/callback", window.location.origin)
      const safeNext =
        typeof nextPath === "string" && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/home?login=complete"
      callbackUrl.searchParams.set("next", safeNext)

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: callbackUrl.toString(),
          data: {
            full_name: cleanName,
            name: cleanName,
            nickname: cleanName,
            phone: cleanPhoneDigits,
          },
        },
      })

      if (error) throw error

      // 이미 가입된 이메일로 signUp 호출 시 identities가 빈 배열로 반환되는 케이스 대응
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMessage("이미 가입된 이메일 주소입니다. 로그인하거나 비밀번호 찾기를 이용해 주세요.")
        return
      }

      // 가입 직후 즉시 로그인(Confirm email OFF)된 경우 바로 로그인 완료 처리
      if (data?.session) {
        finishAuthSuccess()
        return
      }

      // 혹시 Confirm email이 아직 켜져 있는 경우 안내
      setInfoMessage(
        `${cleanEmail} 로 인증 메일을 보냈습니다. 메일함의 인증 링크를 누르면 바로 로그인됩니다.`,
      )
    } catch (error) {
      setErrorMessage(translateAuthError(error, "signup"))
    } finally {
      setBusy(false)
    }
  }

  const handleFindAccount = async (event) => {
    event.preventDefault()
    setErrorMessage("")
    setInfoMessage("")
    setFoundAccounts(null)

    const cleanName = findName.trim()
    const cleanPhoneDigits = findPhone.replace(/[^0-9]/g, "")
    if (cleanName.length < 1) {
      setErrorMessage("가입 시 입력한 이름을 입력해 주세요.")
      return
    }
    if (cleanPhoneDigits.length < 9) {
      setErrorMessage("가입 시 입력한 휴대폰 번호를 정확히 입력해 주세요.")
      return
    }

    try {
      setBusy(true)
      const { data, error } = await supabase.rpc("find_account_hint", {
        p_name: cleanName,
        p_phone: cleanPhoneDigits,
      })

      if (error) {
        if (
          String(error.message || "").toLowerCase().includes("function") ||
          error.code === "42883" ||
          error.code === "PGRST202"
        ) {
          throw new Error(
            "아이디 찾기 DB 설정이 아직 적용되지 않았습니다. 관리자에게 문의해 주세요.",
          )
        }
        throw error
      }

      const rows = Array.isArray(data) ? data : []
      setFoundAccounts(rows)
      if (rows.length === 0) {
        setErrorMessage(
          "입력하신 이름·휴대폰 번호와 일치하는 일반 계정을 찾지 못했습니다. 카카오·네이버·Google 간편 로그인으로 가입하셨는지 확인해 보세요.",
        )
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "계정 조회 중 오류가 발생했습니다.",
      )
    } finally {
      setBusy(false)
    }
  }

  // 아이디·비밀번호 둘 다 잊어버린 경우: 이름+휴대폰 번호로 찾은 계정 이메일로 바로 재설정 링크 발송
  const handleOneClickRecoveryReset = async () => {
    setErrorMessage("")
    setInfoMessage("")

    try {
      setOneClickResetBusy(true)
      const res = await fetch("/api/auth/recovery-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: findName.trim(),
          phone: findPhone.replace(/[^0-9]/g, ""),
        }),
      })
      const json = await res.json().catch(() => null)

      if (json?.ok) {
        setInfoMessage(
          `${json.maskedEmail} 로 비밀번호 재설정 링크를 바로 보내드렸습니다! 메일함(또는 스팸함)을 열어 새 비밀번호를 설정해 주세요.`,
        )
        return
      }

      if (json?.fallbackToManualEmail) {
        setMode("reset-pw")
        setInfoMessage(
          "위에서 확인하신 이메일 주소를 아래에 입력하시면 비밀번호 재설정 링크를 바로 보내드립니다.",
        )
        return
      }

      setErrorMessage(json?.error || "재설정 링크 발송에 실패했습니다.")
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.")
    } finally {
      setOneClickResetBusy(false)
    }
  }

  const handlePasswordReset = async (event) => {
    event.preventDefault()
    setErrorMessage("")
    setInfoMessage("")

    const cleanEmail = resetEmail.trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMessage("가입하신 이메일 주소를 정확히 입력해 주세요.")
      return
    }

    try {
      setBusy(true)
      const redirectTo = `${window.location.origin}/auth/callback?next=/auth/reset-password`
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      })

      if (error) throw error
      setInfoMessage(
        `${cleanEmail} 로 비밀번호 재설정 링크를 보냈습니다. 메일함(스팸함 포함)에서 링크를 눌러 새 비밀번호를 설정해 주세요.`,
      )
    } catch (error) {
      setErrorMessage(translateAuthError(error, "reset"))
    } finally {
      setBusy(false)
    }
  }

  if (!mounted || !open) return null

  const providerButtonFor = (providerKey) => {
    if (providerKey === "kakao") return { provider: "kakao", label: "카카오로 바로 로그인" }
    if (providerKey === "google") return { provider: "google", label: "Google로 바로 로그인" }
    if (providerKey === "custom:naver" || providerKey === "naver") {
      return { provider: "custom:naver", label: "네이버로 바로 로그인" }
    }
    return null
  }

  return createPortal(
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeModal()
      }}
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-slate-900/55 p-4 backdrop-blur-[3px]"
      style={{
        fontFamily: "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        className="relative my-auto max-h-[92dvh] w-full max-w-[430px] overflow-y-auto rounded-[28px] bg-white px-6 pb-7 pt-7 shadow-[0_25px_70px_rgba(15,23,42,0.28)] sm:px-7"
      >
        {/* 좌상단 뒤로가기 (하위 화면일 때) */}
        {mode !== "login" && (
          <button
            type="button"
            onClick={() => switchMode("login")}
            disabled={isLocked}
            className="absolute left-4 top-4 inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-[14px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>로그인</span>
          </button>
        )}

        {/* 우상단 닫기 */}
        <button
          type="button"
          aria-label="로그인 창 닫기"
          onClick={closeModal}
          disabled={isLocked}
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* ===================== 1. 로그인 화면 ===================== */}
        {mode === "login" && (
          <div>
            <div className="text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/unseinsight-starlight.png"
                width={321}
                height={88}
                alt="운세인사이트"
                className="mx-auto h-[44px] w-auto object-contain"
              />
              <h2
                id="auth-modal-title"
                className="mt-3.5 text-[23px] font-extrabold tracking-[-0.03em] text-slate-900"
              >
                운세인사이트 로그인
              </h2>
              <p className="mt-1 text-[14.5px] text-slate-500">
                간편 로그인 또는 이메일로 바로 시작하세요.
              </p>
            </div>

            {/* 소셜 3종 간편 로그인 */}
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleSocialLogin("kakao")}
                disabled={isLocked}
                aria-busy={workingProvider === "kakao"}
                className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-full bg-[#FEE500] px-5 text-[15px] font-bold text-[#191919] shadow-sm transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <KakaoIcon />
                {workingProvider === "kakao" ? "카카오 연결 중..." : "카카오로 계속하기"}
              </button>

              <button
                type="button"
                onClick={() => handleSocialLogin("custom:naver")}
                disabled={isLocked}
                aria-busy={workingProvider === "custom:naver"}
                className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-full bg-[#03C75A] px-5 text-[15px] font-bold text-white shadow-sm transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <NaverIcon />
                {workingProvider === "custom:naver" ? "네이버 연결 중..." : "네이버로 계속하기"}
              </button>

              <button
                type="button"
                onClick={() => handleSocialLogin("google")}
                disabled={isLocked}
                aria-busy={workingProvider === "google"}
                className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-slate-200 bg-white px-5 text-[15px] font-bold text-slate-800 shadow-sm transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <GoogleIcon />
                {workingProvider === "google" ? "Google 연결 중..." : "Google로 계속하기"}
              </button>
            </div>

            {/* 구분선 */}
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-[13px] font-semibold text-slate-400">
                또는 이메일로 로그인
              </span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            {/* 일반 이메일 로그인 폼 */}
            <form onSubmit={handleEmailLogin} className="space-y-2.5">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="이메일 주소"
                required
                className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
              />

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="비밀번호"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-4 pr-11 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={isLocked}
                className="mt-1 h-[48px] w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white shadow-[0_6px_16px_rgba(33,88,220,0.24)] transition hover:bg-[#1945b5] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "로그인 중..." : "이메일로 로그인"}
              </button>
            </form>

            {/* 하단 회원가입 · 아이디/비번 찾기 링크 */}
            <div className="mt-4 flex items-center justify-center gap-2.5 text-[14px] font-semibold text-slate-600">
              <button
                type="button"
                onClick={() => switchMode("signup")}
                className="font-extrabold text-[#2158dc] hover:underline"
              >
                일반 회원가입
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => switchMode("find-id")}
                className="hover:text-[#2158dc] hover:underline"
              >
                아이디 찾기
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email)
                  switchMode("reset-pw")
                }}
                className="hover:text-[#2158dc] hover:underline"
              >
                비밀번호 찾기
              </button>
            </div>
          </div>
        )}

        {/* ===================== 2. 심플 일반 회원가입 화면 ===================== */}
        {mode === "signup" && (
          <div className="pt-4">
            <div className="text-center">
              <span className="mx-auto grid h-[50px] w-[50px] place-items-center rounded-full bg-[#edf3ff] text-[#2158dc]">
                <UserPlus className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2
                id="auth-modal-title"
                className="mt-3 text-[22px] font-extrabold tracking-[-0.03em] text-slate-900"
              >
                일반 회원가입
              </h2>
              <p className="mt-1 text-[14px] text-slate-500">
                꼭 필요한 정보만 입력하면 가입 직후 바로 시작할 수 있어요.
              </p>
            </div>

            <form onSubmit={handleEmailSignup} className="mt-5 space-y-3">
              <div>
                <label
                  htmlFor="signup-name"
                  className="mb-1 block text-[13.5px] font-bold text-slate-700"
                >
                  이름 (또는 닉네임)
                </label>
                <input
                  id="signup-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  placeholder="예: 홍길동"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="signup-phone"
                    className="text-[13.5px] font-bold text-slate-700"
                  >
                    휴대폰 번호
                  </label>
                  <span className="text-[12px] font-medium text-slate-400">
                    아이디·비번 찾기용
                  </span>
                </div>
                <input
                  id="signup-phone"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(formatKoreanPhone(e.target.value))}
                  autoComplete="tel"
                  placeholder="010-1234-5678"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-email"
                  className="mb-1 block text-[13.5px] font-bold text-slate-700"
                >
                  이메일 주소 (아이디)
                </label>
                <input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="name@example.com"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1 block text-[13.5px] font-bold text-slate-700"
                >
                  비밀번호 (6자 이상)
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="영문·숫자 6자 이상"
                    required
                    minLength={6}
                    className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-4 pr-11 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-[13.5px] font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#2158dc]"
                />
                <span>이용약관 및 개인정보처리방침에 동의합니다 (필수)</span>
              </label>

              <button
                type="submit"
                disabled={isLocked}
                className="mt-1 h-[48px] w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white shadow-[0_6px_16px_rgba(33,88,220,0.24)] transition hover:bg-[#1945b5] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "가입 처리 중..." : "가입하고 바로 시작하기"}
              </button>
            </form>
          </div>
        )}

        {/* ===================== 3. 아이디 찾기 (+ 둘 다 분실 시 원스톱 복구) ===================== */}
        {mode === "find-id" && (
          <div className="pt-4">
            <div className="text-center">
              <span className="mx-auto grid h-[50px] w-[50px] place-items-center rounded-full bg-[#edf3ff] text-[#2158dc]">
                <Search className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2
                id="auth-modal-title"
                className="mt-3 text-[22px] font-extrabold tracking-[-0.03em] text-slate-900"
              >
                아이디(이메일) 찾기
              </h2>
              <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
                아이디·비밀번호가 모두 기억나지 않으셔도
                <br />
                이름과 휴대폰 번호로 바로 찾을 수 있습니다.
              </p>
            </div>

            <form onSubmit={handleFindAccount} className="mt-5 space-y-3">
              <div>
                <label
                  htmlFor="find-name"
                  className="mb-1 block text-[13.5px] font-bold text-slate-700"
                >
                  가입 시 입력한 이름
                </label>
                <input
                  id="find-name"
                  type="text"
                  value={findName}
                  onChange={(e) => setFindName(e.target.value)}
                  placeholder="예: 홍길동"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="find-phone"
                  className="mb-1 block text-[13.5px] font-bold text-slate-700"
                >
                  가입 시 입력한 휴대폰 번호
                </label>
                <input
                  id="find-phone"
                  type="tel"
                  inputMode="numeric"
                  value={findPhone}
                  onChange={(e) => setFindPhone(formatKoreanPhone(e.target.value))}
                  placeholder="010-1234-5678"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={isLocked}
                className="h-[48px] w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white shadow-[0_6px_16px_rgba(33,88,220,0.24)] transition hover:bg-[#1945b5] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "계정 확인 중..." : "내 계정 찾기"}
              </button>
            </form>

            {/* 조회 결과 카드 */}
            {Array.isArray(foundAccounts) && foundAccounts.length > 0 && (
              <div className="mt-5 space-y-3 rounded-2xl border border-[#d6e3f8] bg-[#f5f9ff] p-4">
                <div className="flex items-center gap-2 text-[14.5px] font-extrabold text-[#1843ad]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>가입된 계정을 찾았습니다</span>
                </div>

                {foundAccounts.map((acc, idx) => {
                  const socialBtn = !acc.can_reset_password
                    ? providerButtonFor(acc.provider)
                    : null
                  return (
                    <div
                      key={`${acc.masked_email}-${idx}`}
                      className="rounded-xl border border-[#dce6f7] bg-white p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[16.5px] font-extrabold text-slate-900">
                          {acc.masked_email}
                        </span>
                        <span className="rounded-full bg-[#edf3ff] px-2.5 py-0.5 text-[12px] font-bold text-[#2158dc]">
                          {PROVIDER_NAME[acc.provider] || acc.provider}
                        </span>
                      </div>
                      {acc.created_date && (
                        <p className="mt-1 text-[12.5px] text-slate-400">
                          가입일: {acc.created_date}
                        </p>
                      )}

                      {acc.can_reset_password ? (
                        <div className="mt-3 flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={handleOneClickRecoveryReset}
                            disabled={isLocked}
                            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#2158dc] px-3 text-[13.5px] font-bold text-white transition hover:bg-[#1945b5] disabled:opacity-60"
                          >
                            <Mail className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {oneClickResetBusy
                                ? "재설정 링크 발송 중..."
                                : "비밀번호도 잊으셨나요? 이 메일로 재설정 링크 받기"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => switchMode("login")}
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white text-[13.5px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            로그인 화면으로 가기
                          </button>
                        </div>
                      ) : socialBtn ? (
                        <button
                          type="button"
                          onClick={() => handleSocialLogin(socialBtn.provider)}
                          disabled={isLocked}
                          className="mt-3 h-10 w-full rounded-lg bg-slate-900 text-[13.5px] font-bold text-white hover:bg-slate-800"
                        >
                          {socialBtn.label}
                        </button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}

            {/* 계정을 못 찾았을 때 소셜 로그인 힌트 */}
            {Array.isArray(foundAccounts) && foundAccounts.length === 0 && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center text-[13.5px] text-slate-600">
                <p className="font-bold text-slate-800">
                  카카오 · 네이버 · Google로 가입하셨을 가능성이 높아요
                </p>
                <div className="mt-2.5 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="rounded-lg bg-white px-3.5 py-2 text-[13px] font-bold text-[#2158dc] ring-1 ring-slate-200 hover:bg-[#edf3ff]"
                  >
                    간편 로그인 해보기
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="rounded-lg bg-[#2158dc] px-3.5 py-2 text-[13px] font-bold text-white hover:bg-[#1945b5]"
                  >
                    새로 회원가입
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================== 4. 비밀번호 찾기 (재설정 메일 발송) ===================== */}
        {mode === "reset-pw" && (
          <div className="pt-4">
            <div className="text-center">
              <span className="mx-auto grid h-[50px] w-[50px] place-items-center rounded-full bg-[#edf3ff] text-[#2158dc]">
                <KeyRound className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2
                id="auth-modal-title"
                className="mt-3 text-[22px] font-extrabold tracking-[-0.03em] text-slate-900"
              >
                비밀번호 찾기
              </h2>
              <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
                가입하신 이메일 주소를 입력하시면
                <br />
                새 비밀번호 설정 링크를 바로 보내드립니다.
              </p>
            </div>

            <form onSubmit={handlePasswordReset} className="mt-5 space-y-3">
              <div>
                <label
                  htmlFor="reset-email"
                  className="mb-1 block text-[13.5px] font-bold text-slate-700"
                >
                  가입한 이메일 주소
                </label>
                <input
                  id="reset-email"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="name@example.com"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={isLocked}
                className="h-[48px] w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white shadow-[0_6px_16px_rgba(33,88,220,0.24)] transition hover:bg-[#1945b5] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "재설정 링크 발송 중..." : "비밀번호 재설정 링크 보내기"}
              </button>
            </form>

            <div className="mt-4 text-center text-[13.5px] text-slate-500">
              이메일 주소도 기억나지 않으시나요?{" "}
              <button
                type="button"
                onClick={() => switchMode("find-id")}
                className="font-bold text-[#2158dc] underline underline-offset-4"
              >
                이름·휴대폰으로 찾기
              </button>
            </div>
          </div>
        )}

        {/* 공통 오류 / 성공 알림 메시지 */}
        {errorMessage && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-center text-[13.5px] font-semibold leading-relaxed text-red-600"
          >
            {errorMessage}
          </p>
        )}

        {infoMessage && (
          <p
            role="status"
            className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-center text-[13.5px] font-semibold leading-relaxed text-emerald-700"
          >
            {infoMessage}
          </p>
        )}

        {mode === "login" && (
          <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
            로그인 시 서비스 이용약관 및 개인정보처리방침에 동의하게 됩니다.
          </p>
        )}
      </div>
    </div>,
    document.body,
  )
}
