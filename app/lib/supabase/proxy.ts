import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const STATIC_EXT_RE =
  /\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|mjs|map|woff|woff2|ttf|otf|mp4|webm|json|xml|txt)$/i;

function extractRequestIp(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp =
    request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-vercel-forwarded-for");
  return realIp ? realIp.trim().slice(0, 64) : "";
}

function escapeHtml(text: string) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildBlockedHtml(reason: string) {
  const safeReason = escapeHtml(reason || "관리자 보안 정책에 의해 접근이 제한되었습니다.");
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>접근이 제한되었습니다 — 운세인사이트</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f4f7fc; color: #132240; font-family: Pretendard, "Noto Sans KR", sans-serif; }
    .box { max-width: 480px; width: 100%; background: #ffffff; border: 1.5px solid #fecaca; border-radius: 20px; padding: 34px 28px; text-align: center; box-shadow: 0 18px 48px rgba(19, 34, 64, 0.10); }
    .icon { width: 58px; height: 58px; margin: 0 auto 16px; border-radius: 999px; background: #fef2f2; color: #b42318; display: grid; place-items: center; font-size: 28px; font-weight: 800; }
    h1 { margin: 0; font-size: 24px; font-weight: 800; color: #991b1b; }
    p { margin: 14px 0 0; font-size: 16.5px; line-height: 1.65; color: #475467; word-break: keep-all; }
    .reason { margin-top: 16px; padding: 12px 16px; border-radius: 12px; background: #fff5f5; border: 1px solid #fecaca; color: #7f1d1d; font-size: 15px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="box">
    <div class="icon">!</div>
    <h1>접근이 제한되었습니다</h1>
    <p>비정상적인 접근 또는 보안 정책에 따라 현재 접속이 차단된 상태입니다.<br/>정상적인 이용자라면 관리자에게 문의해 주세요.</p>
    <div class="reason">사유: ${safeReason}</div>
  </div>
</body>
</html>`;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },

        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          supabaseResponse = NextResponse.next({
            request,
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const { data: claimsData } = await supabase.auth.getClaims();

  // 실시간 차단 체크 (정적 파일·Cron·로그수집·관리자 경로는 제외, SQL 미적용 시 자동 통과)
  const pathname = request.nextUrl.pathname || "/";
  const skipCheck =
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/api/logs/collect") ||
    pathname.startsWith("/api/admin/") ||
    STATIC_EXT_RE.test(pathname);

  if (!skipCheck) {
    try {
      const claims = (claimsData?.claims || {}) as Record<string, unknown>;
      const userMeta = (claims.user_metadata || {}) as Record<string, unknown>;
      const ip = extractRequestIp(request);
      const userId = typeof claims.sub === "string" ? claims.sub : null;
      const email = typeof claims.email === "string" ? claims.email : null;
      const userName = String(
        userMeta.display_name ||
          userMeta.full_name ||
          userMeta.name ||
          userMeta.nickname ||
          "",
      ).trim() || null;

      if (ip || userId || email || userName) {
        const { data: checkRows, error: checkErr } = await supabase.rpc(
          "check_service_access_block",
          {
            p_ip: ip || null,
            p_user_id: userId,
            p_email: email,
            p_name: userName,
          },
        );
        if (!checkErr) {
          const matched = Array.isArray(checkRows) ? checkRows[0] : checkRows;
          if (matched?.blocked === true) {
            const reason = String(matched.reason || "관리자 보안 정책 차단");
            if (pathname.startsWith("/api/")) {
              return NextResponse.json(
                { success: false, error: "접근이 제한되었습니다.", reason },
                { status: 403 },
              );
            }
            return new NextResponse(buildBlockedHtml(reason), {
              status: 403,
              headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "private, no-store",
              },
            });
          }
        }
      }
    } catch {
      // 차단 테이블 미설치 또는 일시 오류 시 서비스 정상 통과
    }
  }

  return supabaseResponse;
}
