import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";

export function createServiceRoleClient() {
  const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceRoleKey) return null;

  return createSupabaseJsClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function extractErrorMessage(error, fallback = "처리 중 오류가 발생했습니다.") {
  if (!error) return fallback;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object") {
    const code = error.code ? `[${error.code}] ` : "";
    const msg = error.message || error.error_description || error.error || "";
    const hint = error.hint ? ` (${error.hint})` : "";
    if (msg) return `${code}${msg}${hint}`.trim();
  }
  const str = String(error || "").trim();
  return str && str !== "[object Object]" ? str : fallback;
}

export async function verifyAdminSession(sessionSupabase) {
  const {
    data: { user },
    error: authError,
  } = await sessionSupabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, status: 401, error: "관리자 로그인이 필요합니다.", user: null };
  }

  // 1) 신규 로그 관리자 검증 RPC 우선 확인
  const { data: isLogAdmin, error: logAdminErr } = await sessionSupabase.rpc(
    "is_service_log_admin",
  );
  if (!logAdminErr && isLogAdmin === true) {
    return { ok: true, status: 200, user };
  }

  // 2) 기존 운영 관리자 RPC 보조 확인
  const { error: legacyAdminErr } = await sessionSupabase.rpc("admin_member_summary");
  if (!legacyAdminErr) {
    return { ok: true, status: 200, user };
  }

  return { ok: false, status: 403, error: "관리자 권한이 없습니다.", user };
}
