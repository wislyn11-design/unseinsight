import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import {
  extractClientIp,
  recordServiceLog,
} from "@/app/lib/logging/service-logger";

export const runtime = "nodejs";

// 간단한 메모리 기반 IP 속도 제한(분당 150건 초과 시 해킹·크롤링 의심 경고 기록)
const ipCounters = new Map();
const WINDOW_MS = 60_000;
const MAX_PER_MINUTE = 150;

function checkIpRateLimit(ip) {
  const now = Date.now();
  const entry = ipCounters.get(ip);
  if (!entry || now - entry.windowStart > WINDOW_MS) {
    ipCounters.set(ip, { count: 1, windowStart: now, warned: false });
    if (ipCounters.size > 5000) {
      const oldestKey = ipCounters.keys().next().value;
      if (oldestKey) ipCounters.delete(oldestKey);
    }
    return { allowed: true, shouldWarn: false, count: 1 };
  }
  entry.count += 1;
  if (entry.count > MAX_PER_MINUTE) {
    const shouldWarn = !entry.warned;
    entry.warned = true;
    return { allowed: false, shouldWarn, count: entry.count };
  }
  return { allowed: true, shouldWarn: false, count: entry.count };
}

const ALLOWED_EVENTS = new Set([
  "page_enter",
  "page_leave",
  "service_click",
  "cta_click",
  "auth_event",
  "auth.session_timeout",
]);

export async function POST(request) {
  try {
    const ip = extractClientIp(request);
    const rate = checkIpRateLimit(ip);
    const supabase = await createClient();

    let user = null;
    try {
      const { data } = await supabase.auth.getUser();
      user = data?.user || null;
    } catch {
      user = null;
    }

    // getUser()가 일시적 지연·토큰 갱신 직전에 실패해도 쿠키 JWT 클레임으로 2차 확인해 비회원 오기록 방지
    if (!user && typeof supabase.auth.getClaims === "function") {
      try {
        const { data: claimsData } = await supabase.auth.getClaims();
        const claims = claimsData?.claims;
        if (claims?.sub) {
          user = {
            id: claims.sub,
            email: typeof claims.email === "string" ? claims.email : null,
            user_metadata:
              claims.user_metadata && typeof claims.user_metadata === "object"
                ? claims.user_metadata
                : {},
          };
        }
      } catch {
        // 무시
      }
    }

    if (!rate.allowed) {
      if (rate.shouldWarn) {
        await recordServiceLog(request, {
          category: "security",
          severity: "critical",
          event: "security.rate_limit_exceeded",
          user,
          path: "/api/logs/collect",
          meta: { requestsInWindow: rate.count, windowSec: 60 },
          supabaseClient: supabase,
        });
      }
      return NextResponse.json({ ok: false, error: "Too many requests" }, { status: 429 });
    }

    const rawText = await request.text();
    if (!rawText || rawText.length > 8000) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    let body;
    try {
      body = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const rawEvent = String(body?.event || "page_enter").trim();
    const event = ALLOWED_EVENTS.has(rawEvent) ? rawEvent : "service_click";
    const path = typeof body?.path === "string" ? body.path.trim().slice(0, 240) : "/";
    const prevPath =
      typeof body?.prevPath === "string" && body.prevPath.trim()
        ? body.prevPath.trim().slice(0, 240)
        : null;
    const sessionId =
      typeof body?.sessionId === "string" ? body.sessionId.trim().slice(0, 64) : null;
    const dwellMs =
      body?.dwellMs !== undefined && body?.dwellMs !== null ? Number(body.dwellMs) : null;

    // 보안 이벤트는 우선 security로 기록, 그 외 관리자 화면 이동은 admin으로 분리
    const category =
      body?.category === "security"
        ? "security"
        : path.startsWith("/admin")
          ? "admin"
          : "activity";
    const severity = body?.severity === "warn" ? "warn" : "info";

    await recordServiceLog(request, {
      category,
      severity,
      event,
      sessionId,
      user,
      path,
      prevPath,
      dwellMs,
      meta: body?.meta && typeof body.meta === "object" ? body.meta : {},
      supabaseClient: supabase,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
