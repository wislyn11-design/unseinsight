import { NextResponse } from "next/server";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

function resolveSafeOrigin(request: Request) {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  if (process.env.NODE_ENV === "development" || !forwardedHost) {
    return url.origin;
  }
  return `${forwardedProto}://${forwardedHost}`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const name = String(body?.name ?? "").trim();
    const phoneDigits = String(body?.phone ?? "").replace(/[^0-9]/g, "");

    if (name.length < 1 || phoneDigits.length < 9) {
      return NextResponse.json(
        { ok: false, error: "이름과 휴대폰 번호를 정확히 입력해 주세요." },
        { status: 400 },
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        {
          ok: false,
          fallbackToManualEmail: true,
          error:
            "원클릭 자동 발송을 위해 이메일을 직접 입력해 비밀번호 재설정을 진행해 주세요.",
        },
        { status: 200 },
      );
    }

    const adminClient = createSupabaseAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data, error } = await adminClient.rpc("resolve_recovery_email_server", {
      p_name: name,
      p_phone: phoneDigits,
    });

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          fallbackToManualEmail: true,
          error: "계정 조회 중 오류가 발생했습니다. 이메일로 직접 재설정을 진행해 주세요.",
        },
        { status: 200 },
      );
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || !row.email) {
      return NextResponse.json(
        { ok: false, error: "입력하신 이름과 휴대폰 번호로 등록된 계정을 찾지 못했습니다." },
        { status: 404 },
      );
    }

    if (!row.can_reset_password) {
      return NextResponse.json(
        {
          ok: false,
          socialOnly: true,
          provider: row.provider,
          maskedEmail: row.masked_email,
          error: "소셜 간편 로그인으로 가입된 계정입니다. 해당 소셜 로그인으로 접속해 주세요.",
        },
        { status: 200 },
      );
    }

    const origin = resolveSafeOrigin(request);
    const redirectTo = `${origin}/auth/callback?next=/auth/reset-password`;

    // 쿠키 기반 SSR 클라이언트로 호출하여 PKCE code_verifier가 브라우저 쿠키에 안전하게 저장되도록 처리
    const serverSupabase = await createClient();
    const { error: resetError } = await serverSupabase.auth.resetPasswordForEmail(
      String(row.email),
      { redirectTo },
    );

    if (resetError) {
      return NextResponse.json(
        {
          ok: false,
          error:
            resetError.message.toLowerCase().includes("rate")
              ? "요청이 잠시 많습니다. 1분 정도 뒤에 다시 시도해 주세요."
              : "재설정 메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.",
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      maskedEmail: row.masked_email,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "요청 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." },
      { status: 500 },
    );
  }
}
