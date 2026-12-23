"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { createClient } from "@/app/lib/supabase/client";
import { SiteHeader } from "@/app/components/layout/site-header";

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [accountEmail, setAccountEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showPwConfirm, setShowPwConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [done, setDone] = useState(false);

  // 링크 만료 시 바로 재발송할 수 있는 입력 상태
  const [resendEmail, setResendEmail] = useState("");
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  useEffect(() => {
    let mounted = true;

    const initRecoverySession = async () => {
      try {
        // 해시(#access_token=...&refresh_token=...) 기반 복구 링크 호환 처리
        if (typeof window !== "undefined" && window.location.hash) {
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
          const accessToken = hashParams.get("access_token");
          const refreshToken = hashParams.get("refresh_token");
          if (accessToken && refreshToken) {
            await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            window.history.replaceState(null, "", window.location.pathname);
          }
        }

        // /auth/callback 에서 교환된 세션 확인
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!mounted) return;
        if (session?.user) {
          setHasSession(true);
          setAccountEmail(session.user.email || "");
        } else {
          setHasSession(false);
        }
      } catch {
        if (mounted) setHasSession(false);
      } finally {
        if (mounted) setChecking(false);
      }
    };

    void initRecoverySession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if ((event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") && session?.user) {
        setHasSession(true);
        setAccountEmail(session.user.email || "");
        setChecking(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const handleUpdatePassword = async (event) => {
    event.preventDefault();
    setErrorMsg("");

    if (password.length < 6) {
      setErrorMsg("새 비밀번호는 6자 이상 입력해 주세요.");
      return;
    }
    if (password !== passwordConfirm) {
      setErrorMsg("비밀번호가 서로 일치하지 않습니다. 다시 확인해 주세요.");
      return;
    }

    try {
      setSubmitting(true);
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        const raw = String(error.message || "").toLowerCase();
        if (raw.includes("different from the old password") || raw.includes("same password")) {
          throw new Error("이전과 다른 새 비밀번호를 입력해 주세요.");
        }
        throw new Error("비밀번호 변경에 실패했습니다. 링크가 만료되었다면 다시 요청해 주세요.");
      }

      setDone(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "비밀번호 변경 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendLink = async (event) => {
    event.preventDefault();
    setErrorMsg("");
    setResendMessage("");

    const email = resendEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      setErrorMsg("올바른 이메일 주소를 입력해 주세요.");
      return;
    }

    try {
      setResendBusy(true);
      const redirectTo = `${window.location.origin}/auth/callback?next=/auth/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      setResendMessage(`${email} 로 새 비밀번호 재설정 링크를 보냈습니다. 메일함을 확인해 주세요.`);
    } catch {
      setErrorMsg("재설정 메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setResendBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#f5f8fd] text-[#111f3c]"
      style={{
        fontFamily: "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <SiteHeader />

      <main className="mx-auto flex max-w-lg flex-col items-center px-4 py-14 sm:py-20">
        <div className="w-full rounded-[28px] border border-[#dce6f7] bg-white p-7 shadow-[0_20px_50px_rgba(17,31,60,0.08)] sm:p-9">
          {checking ? (
            <div className="py-12 text-center">
              <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#dce6f7] border-t-[#2158dc]" />
              <p className="mt-4 text-[16px] font-semibold text-[#526584]">
                비밀번호 재설정 링크를 확인하고 있습니다...
              </p>
            </div>
          ) : done ? (
            <div className="py-4 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
              </div>
              <h1 className="mt-5 text-[24px] font-extrabold tracking-tight text-[#111f3c]">
                비밀번호가 변경되었습니다
              </h1>
              <p className="mt-2 text-[15.5px] leading-relaxed text-[#526584]">
                새 비밀번호로 바로 로그인된 상태입니다.
                <br />
                지금 바로 운세인사이트를 이용해 보세요.
              </p>
              <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => router.push("/home")}
                  className="h-12 flex-1 rounded-xl bg-[#2158dc] px-5 text-[16px] font-bold text-white shadow-sm transition hover:bg-[#1945b5]"
                >
                  홈으로 이동
                </button>
                <Link
                  href="/consult/general"
                  className="inline-flex h-12 flex-1 items-center justify-center rounded-xl border border-[#cddaf0] bg-white px-5 text-[16px] font-bold text-[#1f2e4b] transition hover:bg-[#f4f8ff]"
                >
                  1:1 상담 보러가기
                </Link>
              </div>
            </div>
          ) : hasSession ? (
            <div>
              <div className="text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#edf3ff] text-[#2158dc]">
                  <KeyRound className="h-7 w-7" aria-hidden="true" />
                </span>
                <h1 className="mt-4 text-[24px] font-extrabold tracking-tight text-[#111f3c]">
                  새 비밀번호 설정
                </h1>
                {accountEmail && (
                  <p className="mt-1.5 text-[14.5px] font-semibold text-[#2158dc]">
                    {accountEmail}
                  </p>
                )}
                <p className="mt-1 text-[15px] text-[#5c6f8e]">
                  앞으로 사용하실 새 비밀번호를 입력해 주세요.
                </p>
              </div>

              <form onSubmit={handleUpdatePassword} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="new-password"
                    className="mb-1.5 block text-[14.5px] font-bold text-[#1f2e4b]"
                  >
                    새 비밀번호 (6자 이상)
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="새 비밀번호를 입력해 주세요"
                      required
                      minLength={6}
                      className="h-12 w-full rounded-xl border border-[#cddaf0] bg-[#f8fafd] pl-4 pr-11 text-[16px] font-medium text-[#111f3c] outline-none transition focus:border-[#2158dc] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "비밀번호 숨기기" : "비밀번호 보기"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#667794] hover:bg-[#edf2fa]"
                    >
                      {showPw ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="mb-1.5 block text-[14.5px] font-bold text-[#1f2e4b]"
                  >
                    새 비밀번호 확인
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-password"
                      type={showPwConfirm ? "text" : "password"}
                      value={passwordConfirm}
                      onChange={(e) => setPasswordConfirm(e.target.value)}
                      autoComplete="new-password"
                      placeholder="새 비밀번호를 한 번 더 입력해 주세요"
                      required
                      minLength={6}
                      className="h-12 w-full rounded-xl border border-[#cddaf0] bg-[#f8fafd] pl-4 pr-11 text-[16px] font-medium text-[#111f3c] outline-none transition focus:border-[#2158dc] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwConfirm((v) => !v)}
                      aria-label={showPwConfirm ? "비밀번호 숨기기" : "비밀번호 보기"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#667794] hover:bg-[#edf2fa]"
                    >
                      {showPwConfirm ? (
                        <EyeOff className="h-5 w-5" />
                      ) : (
                        <Eye className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <p
                    role="alert"
                    className="rounded-xl bg-red-50 px-4 py-3 text-[14.5px] font-semibold text-red-600"
                  >
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 h-12 w-full rounded-xl bg-[#2158dc] text-[16.5px] font-bold text-white shadow-sm transition hover:bg-[#1945b5] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "변경 중..." : "새 비밀번호 저장하기"}
                </button>
              </form>
            </div>
          ) : (
            <div>
              <div className="text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-600">
                  <Mail className="h-7 w-7" aria-hidden="true" />
                </span>
                <h1 className="mt-4 text-[22px] font-extrabold tracking-tight text-[#111f3c]">
                  재설정 링크가 만료되었거나 유효하지 않습니다
                </h1>
                <p className="mt-2 text-[15px] leading-relaxed text-[#5c6f8e]">
                  보안을 위해 비밀번호 재설정 링크는 1회용이며 일정 시간이 지나면 만료됩니다.
                  <br />
                  아래에 이메일을 입력해 새 링크를 다시 받아 주세요.
                </p>
              </div>

              <form onSubmit={handleResendLink} className="mt-6 space-y-3.5">
                <input
                  type="email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="가입하신 이메일 주소 (예: name@example.com)"
                  required
                  className="h-12 w-full rounded-xl border border-[#cddaf0] bg-[#f8fafd] px-4 text-[16px] font-medium text-[#111f3c] outline-none transition focus:border-[#2158dc] focus:bg-white"
                />

                {errorMsg && (
                  <p
                    role="alert"
                    className="rounded-xl bg-red-50 px-4 py-3 text-[14.5px] font-semibold text-red-600"
                  >
                    {errorMsg}
                  </p>
                )}
                {resendMessage && (
                  <p className="rounded-xl bg-emerald-50 px-4 py-3 text-[14.5px] font-semibold text-emerald-700">
                    {resendMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={resendBusy}
                  className="h-12 w-full rounded-xl bg-[#2158dc] text-[16px] font-bold text-white shadow-sm transition hover:bg-[#1945b5] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {resendBusy ? "발송 중..." : "재설정 링크 다시 받기"}
                </button>
              </form>

              <div className="mt-5 text-center">
                <Link
                  href="/home"
                  className="text-[14.5px] font-bold text-[#526584] underline underline-offset-4 hover:text-[#2158dc]"
                >
                  홈으로 돌아가기
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
