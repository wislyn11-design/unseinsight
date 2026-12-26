import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const STATIC_EXT_RE =
  /\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|mjs|map|woff|woff2|ttf|otf|mp4|webm|json|xml|txt)$/i;

const EXPLOIT_PATH_RE =
  /(\/\.env($|[/.])|\/\.git($|\/)|\/wp-admin(\/|$)|\/wp-login\.php|\/wp-content\/|\/xmlrpc\.php|\/phpmyadmin|\/etc\/passwd|\/cgi-bin\/|\.php$|\.asp$|\.aspx$|\.jsp$|\.sql$|\.bak$)/i;

const INJECTION_PAYLOAD_RE =
  /(\bunion\s+(all\s+)?select\b|\bor\s+1\s*=\s*1\b|\band\s+1\s*=\s*1\b|\bsleep\s*\(\s*\d|\bbenchmark\s*\(|<\s*script\b|javascript:|(\.\.\/){2,}|%2e%2e%2f)/i;

const HACK_TOOL_UA_RE =
  /(sqlmap|nikto|nmap|nuclei|masscan|dirbuster|gobuster|ffuf|wfuzz|acunetix|netsparker|burpsuite|zgrab|wpscan|hydra|metasploit)/i;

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

function detectAttackSignature(pathname: string, search: string, userAgent: string) {
  if (userAgent && HACK_TOOL_UA_RE.test(userAgent)) {
    return { type: "hack_tool", detail: `해킹 스캐너 도구 감지 (${userAgent.slice(0, 60)})` };
  }
  if (EXPLOIT_PATH_RE.test(pathname)) {
    return { type: "exploit_path", detail: `취약점 파일·경로 스캔 (${pathname.slice(0, 80)})` };
  }
  let decodedTarget = `${pathname}${search}`;
  try {
    decodedTarget = decodeURIComponent(decodedTarget);
  } catch {
    // 디코딩 불가 시 원문 검사
  }
  if (INJECTION_PAYLOAD_RE.test(decodedTarget)) {
    return { type: "injection_payload", detail: `SQL 인젝션·XSS 의심 구문 (${decodedTarget.slice(0, 80)})` };
  }
  return null;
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

  const pathname = request.nextUrl.pathname || "/";
  const search = request.nextUrl.search || "";
  const userAgent = request.headers.get("user-agent") || "";
  const ip = extractRequestIp(request);

  // 1) 실시간 해킹·취약점 공격 시그니처 즉시 감지 (JS 미실행 봇/curl 공격도 포착 후 차단)
  if (!pathname.startsWith("/_next") && !pathname.startsWith("/api/cron/")) {
    const attack = detectAttackSignature(pathname, search, userAgent);
    if (attack) {
      try {
        await supabase.rpc("insert_service_log", {
          p_category: "security",
          p_severity: "critical",
          p_event: "security.attack_probe",
          p_session_id: null,
          p_user_id: null,
          p_user_name: "비회원",
          p_user_email: null,
          p_ip_address: ip || "unknown",
          p_device_type: /Mobile|Android|iPhone|iPad/i.test(userAgent) ? "mobile" : "pc",
          p_path: `${pathname}${search}`.slice(0, 240),
          p_prev_path: null,
          p_dwell_ms: null,
          p_user_agent: userAgent.slice(0, 320),
          p_meta: { attackType: attack.type, detail: attack.detail },
        });
      } catch {
        // 로그 기록 실패 시에도 차단은 유지
      }

      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { success: false, error: "비정상적인 요청이 차단되었습니다." },
          { status: 403 },
        );
      }
      return new NextResponse(buildBlockedHtml(attack.detail), {
        status: 403,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, no-store",
        },
      });
    }
  }

  const { data: claimsData } = await supabase.auth.getClaims();

  // 2) 실시간 차단 목록 체크 (정적 파일·Cron·로그수집·관리자 API 제외)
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
      const userId = typeof claims.sub === "string" ? claims.sub : null;
      const email = typeof claims.email === "string" ? claims.email : null;
      const userName =
        String(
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
