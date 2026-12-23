import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/app/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      supabase,
      user: null,
      error: Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 }),
    };
  }

  const { data: adminRow } = await supabase
    .from("consult_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRow) {
    return {
      supabase,
      user: null,
      error: Response.json({ success: false, error: "관리자 권한이 없습니다." }, { status: 403 }),
    };
  }

  return { supabase, user, error: null };
}

function getOptionalServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !serviceRoleKey) return null;

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function getStatelessPublicClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !publicKey) return null;

  return createSupabaseClient(supabaseUrl, publicKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// POST: 관리자가 새 회원을 직접 등록 (서비스 키 없어도 관리자 세션을 유지한 채 바로 생성 + 권한 부여)
export async function POST(request) {
  const { supabase, error } = await requireAdmin();
  if (error) return error;

  try {
    const body = await request.json().catch(() => null);
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const name = String(body?.name || "").trim();
    const phoneDigits = String(body?.phone || "").replace(/[^0-9]/g, "");
    const grantAdmin = Boolean(body?.grantAdmin);
    const grantAdviser = Boolean(body?.grantAdviser);
    const adviserDisplayName = String(body?.adviserDisplayName || "").trim() || name;
    const adviserSpecialty = String(body?.adviserSpecialty || "").trim();
    const adviserBio = String(body?.adviserBio || "").trim();
    const adviserChannel = body?.adviserChannel === "vip" ? "vip" : "general";

    if (!name) {
      return Response.json(
        { success: false, error: "회원 이름(또는 닉네임)을 입력해 주세요." },
        { status: 400 },
      );
    }
    if (!email || !email.includes("@")) {
      return Response.json(
        { success: false, error: "올바른 이메일 주소를 입력해 주세요." },
        { status: 400 },
      );
    }
    if (password.length < 6) {
      return Response.json(
        { success: false, error: "초기 비밀번호는 6자 이상으로 입력해 주세요." },
        { status: 400 },
      );
    }

    let newUserId = null;
    let createdEmail = email;

    const serviceClient = getOptionalServiceClient();
    if (serviceClient) {
      const { data: created, error: createErr } = await serviceClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: name,
          name,
          nickname: name,
          phone: phoneDigits,
        },
      });
      if (createErr || !created?.user?.id) {
        const msg = String(createErr?.message || "").toLowerCase();
        const friendly =
          msg.includes("already") || msg.includes("exists") || msg.includes("registered")
            ? "이미 등록된 이메일 주소입니다."
            : createErr?.message || "회원 등록에 실패했습니다.";
        return Response.json({ success: false, error: friendly }, { status: 400 });
      }
      newUserId = created.user.id;
      createdEmail = created.user.email || email;
    } else {
      const statelessClient = getStatelessPublicClient();
      if (!statelessClient) {
        return Response.json(
          { success: false, error: "Supabase 공개 환경변수가 설정되지 않았습니다." },
          { status: 500 },
        );
      }

      const { data: signedUp, error: signUpErr } = await statelessClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name,
            name,
            nickname: name,
            phone: phoneDigits,
          },
        },
      });

      if (signUpErr) {
        const msg = String(signUpErr.message || "").toLowerCase();
        const friendly =
          msg.includes("already") || msg.includes("registered")
            ? "이미 등록된 이메일 주소입니다."
            : msg.includes("rate")
              ? "짧은 시간에 너무 많은 계정을 등록했습니다. 1분 정도 뒤에 다시 시도해 주세요."
              : signUpErr.message || "회원 등록에 실패했습니다.";
        return Response.json({ success: false, error: friendly }, { status: 400 });
      }

      if (
        signedUp?.user &&
        Array.isArray(signedUp.user.identities) &&
        signedUp.user.identities.length === 0
      ) {
        return Response.json(
          { success: false, error: "이미 등록된 이메일 주소입니다." },
          { status: 400 },
        );
      }

      if (!signedUp?.user?.id) {
        return Response.json(
          { success: false, error: "회원 계정을 생성하지 못했습니다." },
          { status: 400 },
        );
      }

      newUserId = signedUp.user.id;
      createdEmail = signedUp.user.email || email;
    }

    const { error: finalizeErr } = await supabase.rpc("admin_finalize_created_member", {
      p_target_user_id: newUserId,
      p_grant_admin: grantAdmin,
      p_grant_adviser: grantAdviser,
      p_display_name: adviserDisplayName,
      p_specialty: adviserSpecialty,
      p_bio: adviserBio,
      p_consult_channel: adviserChannel,
    });

    if (finalizeErr) {
      console.error("회원 후처리 RPC 오류:", finalizeErr);
      return Response.json(
        {
          success: true,
          warning:
            "회원은 등록되었으나 권한/이메일 확정 후처리에 실패했습니다. SQL(supabase_admin_members_withdrawal.sql) 적용 여부를 확인해 주세요.",
          user: { id: newUserId, email: createdEmail, name },
        },
        { status: 200 },
      );
    }

    return Response.json({
      success: true,
      user: {
        id: newUserId,
        email: createdEmail,
        name,
      },
    });
  } catch (err) {
    console.error("회원 등록 예외:", err);
    return Response.json(
      { success: false, error: "회원 등록 처리 중 오류가 발생했습니다." },
      { status: 500 },
    );
  }
}
