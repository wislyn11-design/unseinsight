"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Search,
  UserPlus,
} from "lucide-react";
import { SiteHeader } from "@/app/components/layout/site-header";
import { KakaoIcon, NaverIcon, GoogleIcon } from "@/app/components/common/brand-icons";
import { prepareFreeReadingLogin } from "@/app/lib/saju/chart-storage";
import { createClient } from "@/app/lib/supabase/client";

const PROVIDER_NAME: Record<string, string> = {
  google: "Google",
  kakao: "카카오",
  "custom:naver": "네이버",
  naver: "네이버",
  email: "일반 이메일",
};

function formatKoreanPhone(value: string) {
  const digits = String(value || "").replace(/[^0-9]/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function translateAuthError(error: unknown, context = "login") {
  const raw = String((error as { message?: string })?.message || "").toLowerCase();
  if (raw.includes("invalid login credentials")) {
    return "이메일 또는 비밀번호가 올바르지 않습니다. 다시 확인해 주세요.";
  }
  if (raw.includes("email not confirmed")) {
    return "이메일 인증이 아직 완료되지 않았습니다. 메일함에서 인증 링크를 눌러 주세요.";
  }
  if (raw.includes("user already registered") || raw.includes("already been registered")) {
    return "이미 가입된 이메일 주소입니다. 로그인하거나 비밀번호 찾기를 이용해 주세요.";
  }
  if (raw.includes("password should be at least")) {
    return "비밀번호는 6자 이상으로 입력해 주세요.";
  }
  if (raw.includes("unable to validate email") || raw.includes("invalid email")) {
    return "올바른 이메일 주소 형식으로 입력해 주세요.";
  }
  if (raw.includes("rate limit") || raw.includes("security purposes") || raw.includes("too many")) {
    return "요청이 잠시 많습니다. 1분 정도 뒤에 다시 시도해 주세요.";
  }
  if (context === "signup") {
    return "회원가입 처리 중 오류가 발생했습니다. 입력 내용을 확인 후 다시 시도해 주세요.";
  }
  if (context === "reset") {
    return "비밀번호 재설정 메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.";
  }
  return "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.";
}

type FoundAccount = {
  masked_email: string;
  provider: string;
  created_date?: string;
  can_reset_password?: boolean;
};

function LoginPageContent() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawNext = searchParams.get("next") || "";
  const safeNext =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/login")
      ? rawNext
      : "/home?login=complete";

  const [mode, setMode] = useState<"login" | "signup" | "find-id" | "reset-pw">("login");
  const [workingProvider, setWorkingProvider] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const signupNameInputRef = useRef<HTMLInputElement | null>(null);
  const [phone, setPhone] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(true);

  const [findName, setFindName] = useState("");
  const [findPhone, setFindPhone] = useState("");
  const [foundAccounts, setFoundAccounts] = useState<FoundAccount[] | null>(null);
  const [oneClickResetBusy, setOneClickResetBusy] = useState(false);
  const [resetEmail, setResetEmail] = useState("");

  const isLocked = Boolean(workingProvider) || busy || oneClickResetBusy;

  // 이미 로그인된 상태라면 바로 목적지로 이동
  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active && data?.user) {
        router.replace(safeNext);
      }
    });
    return () => {
      active = false;
    };
  }, [supabase, router, safeNext]);

  const switchMode = (nextMode: "login" | "signup" | "find-id" | "reset-pw") => {
    setMode(nextMode);
    setErrorMessage("");
    setInfoMessage("");
    if (nextMode !== "find-id") setFoundAccounts(null);
  };

  const handleSocialLogin = async (provider: string) => {
    try {
      setWorkingProvider(provider);
      setErrorMessage("");
      setInfoMessage("");

      prepareFreeReadingLogin();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", safeNext);

      const { error } = await supabase.auth.signInWithOAuth({
        provider: provider as "google" | "kakao",
        options: {
          redirectTo: callbackUrl.toString(),
          ...(provider === "google"
            ? { queryParams: { prompt: "select_account" } }
            : provider === "kakao"
              ? { queryParams: { prompt: "login" } }
              : {}),
        },
      });
      if (error) throw error;
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : `${PROVIDER_NAME[provider] || "소셜"} 로그인 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.`,
      );
      setWorkingProvider(null);
    }
  };

  const handleEmailLogin = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMessage("이메일 주소를 정확히 입력해 주세요.");
      return;
    }
    if (!password) {
      setErrorMessage("비밀번호를 입력해 주세요.");
      return;
    }

    try {
      setBusy(true);
      prepareFreeReadingLogin();
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) throw error;
      window.location.assign(safeNext);
    } catch (error) {
      setErrorMessage(translateAuthError(error, "login"));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignup = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");

    const cleanName = name.trim();
    const cleanPhoneDigits = phone.replace(/[^0-9]/g, "");
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 1) {
      const msg = "이름 또는 닉네임을 입력해 주세요.";
      setErrorMessage(msg);
      window.alert(msg);
      signupNameInputRef.current?.focus();
      return;
    }
    if (cleanPhoneDigits.length < 10) {
      setErrorMessage("휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMessage("올바른 이메일 주소를 입력해 주세요.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage("비밀번호는 6자 이상으로 입력해 주세요.");
      return;
    }
    if (!agreedTerms) {
      setErrorMessage("이용약관 및 개인정보처리방침에 동의해 주세요.");
      return;
    }

    try {
      setBusy(true);
      prepareFreeReadingLogin();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", safeNext);

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: callbackUrl.toString(),
          data: {
            display_name: cleanName,
            full_name: cleanName,
            name: cleanName,
            nickname: cleanName,
            phone: cleanPhoneDigits,
          },
        },
      });
      if (error) throw error;

      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMessage("이미 가입된 이메일 주소입니다. 로그인하거나 비밀번호 찾기를 이용해 주세요.");
        return;
      }
      if (data?.session) {
        window.location.assign(safeNext);
        return;
      }
      setInfoMessage(
        `${cleanEmail} 로 인증 메일을 보냈습니다. 메일함의 인증 링크를 누르면 바로 로그인됩니다.`,
      );
    } catch (error) {
      setErrorMessage(translateAuthError(error, "signup"));
    } finally {
      setBusy(false);
    }
  };

  const handleFindAccount = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");
    setFoundAccounts(null);

    const cleanName = findName.trim();
    const cleanPhoneDigits = findPhone.replace(/[^0-9]/g, "");
    if (cleanName.length < 1) {
      setErrorMessage("가입 시 입력한 이름을 입력해 주세요.");
      return;
    }
    if (cleanPhoneDigits.length < 9) {
      setErrorMessage("가입 시 입력한 휴대폰 번호를 정확히 입력해 주세요.");
      return;
    }

    try {
      setBusy(true);
      const { data, error } = await supabase.rpc("find_account_hint", {
        p_name: cleanName,
        p_phone: cleanPhoneDigits,
      });
      if (error) throw error;
      const rows = Array.isArray(data) ? (data as FoundAccount[]) : [];
      setFoundAccounts(rows);
      if (rows.length === 0) {
        setErrorMessage(
          "입력하신 이름·휴대폰 번호와 일치하는 일반 계정을 찾지 못했습니다. 카카오·네이버·Google 간편 로그인으로 가입하셨는지 확인해 보세요.",
        );
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "계정 조회 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const handleOneClickRecoveryReset = async () => {
    setErrorMessage("");
    setInfoMessage("");
    try {
      setOneClickResetBusy(true);
      const res = await fetch("/api/auth/recovery-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: findName.trim(),
          phone: findPhone.replace(/[^0-9]/g, ""),
        }),
      });
      const json = await res.json().catch(() => null);
      if (json?.ok) {
        setInfoMessage(
          `${json.maskedEmail} 로 비밀번호 재설정 링크를 바로 보내드렸습니다! 메일함(또는 스팸함)을 열어 새 비밀번호를 설정해 주세요.`,
        );
        return;
      }
      if (json?.fallbackToManualEmail) {
        setMode("reset-pw");
        setInfoMessage("확인하신 이메일 주소를 아래에 입력하시면 비밀번호 재설정 링크를 보내드립니다.");
        return;
      }
      setErrorMessage(json?.error || "재설정 링크 발송에 실패했습니다.");
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setOneClickResetBusy(false);
    }
  };

  const handlePasswordReset = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");
    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMessage("가입하신 이메일 주소를 정확히 입력해 주세요.");
      return;
    }
    try {
      setBusy(true);
      const redirectTo = `${window.location.origin}/auth/callback?next=/auth/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      if (error) throw error;
      setInfoMessage(
        `${cleanEmail} 로 비밀번호 재설정 링크를 보냈습니다. 메일함(스팸함 포함)에서 링크를 눌러 새 비밀번호를 설정해 주세요.`,
      );
    } catch (error) {
      setErrorMessage(translateAuthError(error, "reset"));
    } finally {
      setBusy(false);
    }
  };

  const providerButtonFor = (providerKey: string) => {
    if (providerKey === "kakao") return { provider: "kakao", label: "카카오로 바로 로그인" };
    if (providerKey === "google") return { provider: "google", label: "Google로 바로 로그인" };
    if (providerKey === "custom:naver" || providerKey === "naver") {
      return { provider: "custom:naver", label: "네이버로 바로 로그인" };
    }
    return null;
  };

  return (
    <div
      className="min-h-screen bg-[#f5f8fe] text-slate-900"
      style={{
        fontFamily: "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <SiteHeader />

      <main className="mx-auto flex max-w-[480px] flex-col px-4 py-8 sm:py-14">
        <div className="mb-4">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && window.history.length > 1) {
                router.back();
              } else {
                router.push("/home");
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14.5px] font-bold text-slate-600 transition hover:bg-white hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>이전으로 돌아가기</span>
          </button>
        </div>

        <section className="relative rounded-[28px] border border-[#dce6f7] bg-white px-6 pb-8 pt-8 shadow-[0_18px_46px_rgba(16,32,62,0.08)] sm:px-8">
          {mode !== "login" && (
            <button
              type="button"
              onClick={() => switchMode("login")}
              disabled={isLocked}
              className="mb-3 inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-[14px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>로그인으로</span>
            </button>
          )}

          {mode === "login" && (
            <div>
              <div className="text-center">
                <h1 className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/unseinsight-starlight.png"
                    width={321}
                    height={88}
                    alt="운세인사이트 로그인"
                    className="h-[34px] w-auto object-contain"
                  />
                </h1>
                <p className="mt-3 text-[15px] text-slate-500">
                  간편 로그인 또는 이메일로 바로 시작하세요.
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleSocialLogin("kakao")}
                  disabled={isLocked}
                  className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-[#FEE500] px-5 text-[15.5px] font-bold text-[#191919] shadow-sm transition hover:-translate-y-0.5 disabled:opacity-60"
                >
                  <KakaoIcon />
                  {workingProvider === "kakao" ? "카카오 연결 중..." : "카카오로 계속하기"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSocialLogin("custom:naver")}
                  disabled={isLocked}
                  className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-[#03C75A] px-5 text-[15.5px] font-bold text-white shadow-sm transition hover:-translate-y-0.5 disabled:opacity-60"
                >
                  <NaverIcon />
                  {workingProvider === "custom:naver" ? "네이버 연결 중..." : "네이버로 계속하기"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSocialLogin("google")}
                  disabled={isLocked}
                  className="flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full border border-slate-200 bg-white px-5 text-[15.5px] font-bold text-slate-800 shadow-sm transition hover:-translate-y-0.5 disabled:opacity-60"
                >
                  <GoogleIcon />
                  {workingProvider === "google" ? "Google 연결 중..." : "Google로 계속하기"}
                </button>
              </div>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-[13px] font-semibold text-slate-400">또는 이메일로 로그인</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <form onSubmit={handleEmailLogin} className="space-y-2.5">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="이메일 주소"
                  required
                  className="h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
                />
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="비밀번호"
                    required
                    className="h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-4 pr-11 text-[15.5px] font-medium text-slate-900 outline-none transition focus:border-[#2158dc] focus:bg-white"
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
                  className="mt-1 h-[50px] w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white shadow-[0_6px_16px_rgba(33,88,220,0.24)] transition hover:bg-[#1945b5] disabled:opacity-60"
                >
                  {busy ? "로그인 중..." : "이메일로 로그인"}
                </button>
              </form>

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
                    setResetEmail(email);
                    switchMode("reset-pw");
                  }}
                  className="hover:text-[#2158dc] hover:underline"
                >
                  비밀번호 찾기
                </button>
              </div>
            </div>
          )}

          {mode === "signup" && (
            <div>
              <div className="text-center">
                <span className="mx-auto grid h-[50px] w-[50px] place-items-center rounded-full bg-[#edf3ff] text-[#2158dc]">
                  <UserPlus className="h-6 w-6" aria-hidden="true" />
                </span>
                <h1 className="mt-3 text-[22px] font-extrabold text-slate-900">일반 회원가입</h1>
                <p className="mt-1 text-[14px] text-slate-500">
                  꼭 필요한 정보만 입력하면 가입 직후 바로 시작할 수 있어요.
                </p>
              </div>
              <form onSubmit={handleEmailSignup} noValidate className="mt-5 space-y-3">
                <input
                  ref={signupNameInputRef}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="이름 또는 닉네임 (필수)"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(formatKoreanPhone(e.target.value))}
                  placeholder="휴대폰 번호 (010-1234-5678)"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="이메일 주소 (아이디)"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="비밀번호 (6자 이상)"
                  required
                  minLength={6}
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <label className="flex cursor-pointer items-center gap-2 pt-1 text-[13.5px] text-slate-600">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => setAgreedTerms(e.target.checked)}
                    className="h-4 w-4 accent-[#2158dc]"
                  />
                  <span>이용약관 및 개인정보처리방침에 동의합니다 (필수)</span>
                </label>
                <button
                  type="submit"
                  disabled={isLocked}
                  className="h-[48px] w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white hover:bg-[#1945b5] disabled:opacity-60"
                >
                  {busy ? "가입 처리 중..." : "가입하고 바로 시작하기"}
                </button>
              </form>
            </div>
          )}

          {mode === "find-id" && (
            <div>
              <div className="text-center">
                <span className="mx-auto grid h-[50px] w-[50px] place-items-center rounded-full bg-[#edf3ff] text-[#2158dc]">
                  <Search className="h-6 w-6" aria-hidden="true" />
                </span>
                <h1 className="mt-3 text-[22px] font-extrabold text-slate-900">아이디(이메일) 찾기</h1>
                <p className="mt-1 text-[14px] text-slate-500">
                  가입 시 입력한 이름과 휴대폰 번호로 바로 찾을 수 있습니다.
                </p>
              </div>
              <form onSubmit={handleFindAccount} className="mt-5 space-y-3">
                <input
                  type="text"
                  value={findName}
                  onChange={(e) => setFindName(e.target.value)}
                  placeholder="가입 시 입력한 이름"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={findPhone}
                  onChange={(e) => setFindPhone(formatKoreanPhone(e.target.value))}
                  placeholder="가입 시 입력한 휴대폰 번호"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={isLocked}
                  className="h-[48px] w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white hover:bg-[#1945b5] disabled:opacity-60"
                >
                  {busy ? "계정 확인 중..." : "내 계정 찾기"}
                </button>
              </form>

              {Array.isArray(foundAccounts) && foundAccounts.length > 0 && (
                <div className="mt-5 space-y-3 rounded-2xl border border-[#d6e3f8] bg-[#f5f9ff] p-4">
                  <div className="flex items-center gap-2 text-[14.5px] font-extrabold text-[#1843ad]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>가입된 계정을 찾았습니다</span>
                  </div>
                  {foundAccounts.map((acc, idx) => {
                    const socialBtn = !acc.can_reset_password ? providerButtonFor(acc.provider) : null;
                    return (
                      <div key={idx} className="rounded-xl border border-[#dce6f7] bg-white p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[16px] font-extrabold text-slate-900">{acc.masked_email}</span>
                          <span className="rounded-full bg-[#edf3ff] px-2.5 py-0.5 text-[12px] font-bold text-[#2158dc]">
                            {PROVIDER_NAME[acc.provider] || acc.provider}
                          </span>
                        </div>
                        {acc.can_reset_password ? (
                          <button
                            type="button"
                            onClick={() => void handleOneClickRecoveryReset()}
                            disabled={isLocked}
                            className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#2158dc] px-3 text-[13.5px] font-bold text-white"
                          >
                            <Mail className="h-4 w-4" aria-hidden="true" />
                            <span>{oneClickResetBusy ? "발송 중..." : "비밀번호 재설정 링크 받기"}</span>
                          </button>
                        ) : socialBtn ? (
                          <button
                            type="button"
                            onClick={() => void handleSocialLogin(socialBtn.provider)}
                            disabled={isLocked}
                            className="mt-3 h-10 w-full rounded-lg bg-slate-900 text-[13.5px] font-bold text-white"
                          >
                            {socialBtn.label}
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {mode === "reset-pw" && (
            <div>
              <div className="text-center">
                <span className="mx-auto grid h-[50px] w-[50px] place-items-center rounded-full bg-[#edf3ff] text-[#2158dc]">
                  <KeyRound className="h-6 w-6" aria-hidden="true" />
                </span>
                <h1 className="mt-3 text-[22px] font-extrabold text-slate-900">비밀번호 찾기</h1>
                <p className="mt-1 text-[14px] text-slate-500">
                  가입하신 이메일 주소를 입력하시면 재설정 링크를 보내드립니다.
                </p>
              </div>
              <form onSubmit={handlePasswordReset} className="mt-5 space-y-3">
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="가입한 이메일 주소"
                  required
                  className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-[15.5px] outline-none focus:border-[#2158dc] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={isLocked}
                  className="h-[48px] w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white hover:bg-[#1945b5] disabled:opacity-60"
                >
                  {busy ? "재설정 링크 발송 중..." : "비밀번호 재설정 링크 보내기"}
                </button>
              </form>
            </div>
          )}

          {errorMessage && (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-center text-[13.5px] font-semibold text-red-600">
              {errorMessage}
            </p>
          )}
          {infoMessage && (
            <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-center text-[13.5px] font-semibold text-emerald-700">
              {infoMessage}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-[#f5f8fe] text-slate-600">
          로그인 화면을 불러오고 있습니다…
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
