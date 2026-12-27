import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import {
  createServiceRoleClient,
  extractErrorMessage,
  verifyAdminSession,
} from "@/app/lib/logging/supabase-admin";
import {
  extractClientIp,
  extractUserDisplayName,
  recordServiceLog,
} from "@/app/lib/logging/service-logger";

export const runtime = "nodejs";
export const maxDuration = 30;

const ALLOWED_TYPES = new Set(["ip", "email", "user_id", "name"]);
const ALLOW_REASON_PREFIX = "[정상허용]";

function isAllowRow(row) {
  return row && row.active === false && String(row.reason || "").startsWith(ALLOW_REASON_PREFIX);
}

function stripAllowPrefix(reason) {
  return String(reason || "")
    .replace(/^\[정상허용\]\s*/u, "")
    .trim();
}

function isMissingBlocksTable(error) {
  const code = String(error?.code || "");
  const msg = String(error?.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    (msg.includes("service_access_blocks") &&
      (msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("not found")))
  );
}

async function getAdminDbContext() {
  const sessionSupabase = await createClient();
  const auth = await verifyAdminSession(sessionSupabase);
  if (!auth.ok) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: auth.error }, { status: auth.status }),
    };
  }
  const adminDb = createServiceRoleClient();
  return {
    ok: true,
    user: auth.user,
    sessionSupabase,
    adminDb,
    db: adminDb || sessionSupabase,
  };
}

export async function GET() {
  try {
    const ctx = await getAdminDbContext();
    if (!ctx.ok) return ctx.response;

    const run = (client) =>
      client
        .from("service_access_blocks")
        .select("id, created_at, updated_at, target_type, target_value, display_label, reason, active, blocked_by")
        .order("updated_at", { ascending: false })
        .limit(400);

    let { data, error } = await run(ctx.db);
    if (error && ctx.adminDb) {
      const fb = await run(ctx.sessionSupabase);
      if (!fb.error) {
        data = fb.data;
        error = null;
      }
    }

    if (error) {
      if (isMissingBlocksTable(error)) {
        return NextResponse.json(
          {
            success: false,
            needsBlockSqlSetup: true,
            error:
              "차단 관리 테이블(service_access_blocks)이 아직 생성되지 않았습니다. Supabase SQL Editor에서 supabase_security_blocks.sql을 실행해 주세요.",
          },
          { status: 503 },
        );
      }
      throw error;
    }

    const rows = Array.isArray(data) ? data : [];
    const blocks = rows.filter((r) => r.active === true);
    const allows = rows
      .filter((r) => isAllowRow(r))
      .map((r) => ({ ...r, reason: stripAllowPrefix(r.reason) || "관리자 이상감지 해제" }));

    return NextResponse.json({ success: true, blocks, allows });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: extractErrorMessage(error, "차단·허용 목록을 불러오지 못했습니다.") },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const ctx = await getAdminDbContext();
    if (!ctx.ok) return ctx.response;

    const body = await request.json().catch(() => null);
    const actionType = String(body?.actionType || "block").trim().toLowerCase() === "allow" ? "allow" : "block";
    const targetType = String(body?.targetType || "").trim().toLowerCase();
    const targetValue = String(body?.targetValue || "").trim();
    const displayLabel = String(body?.displayLabel || "").trim().slice(0, 120) || null;
    const rawReason = String(
      body?.reason || (actionType === "allow" ? "관리자 정상 확인 (이상감지 해제)" : "관리자 수동 차단"),
    )
      .trim()
      .slice(0, 220);

    const storedReason =
      actionType === "allow"
        ? `${ALLOW_REASON_PREFIX} ${stripAllowPrefix(rawReason) || "관리자 정상 확인"}`
        : stripAllowPrefix(rawReason) || "관리자 수동 차단";
    const nextActive = actionType === "block";

    if (!ALLOWED_TYPES.has(targetType)) {
      return NextResponse.json(
        { success: false, error: "대상 유형은 IP, 이메일(아이디), 회원 UID, 이름 중 하나여야 합니다." },
        { status: 400 },
      );
    }
    if (!targetValue || targetValue.length > 160) {
      return NextResponse.json(
        { success: false, error: "대상 값을 정확히 입력해 주세요." },
        { status: 400 },
      );
    }

    // 차단(block)일 때만 관리자 본인 실수 차단 방지 (정상 허용 allow는 본인 IP/이메일도 등록 가능)
    if (actionType === "block") {
      const adminIp = extractClientIp(request);
      const adminName = extractUserDisplayName(ctx.user, "");
      const lowerVal = targetValue.toLowerCase();
      if (
        (targetType === "ip" && adminIp && lowerVal === adminIp.toLowerCase()) ||
        (targetType === "user_id" && lowerVal === String(ctx.user.id || "").toLowerCase()) ||
        (targetType === "email" && ctx.user.email && lowerVal === ctx.user.email.toLowerCase()) ||
        (targetType === "name" && adminName && lowerVal === adminName.toLowerCase())
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "실수 방지를 위해 현재 로그인한 관리자 본인의 IP·아이디·이름은 차단할 수 없습니다.",
          },
          { status: 400 },
        );
      }
    }

    const doUpsert = async (client) => {
      const { data: existing, error: selErr } = await client
        .from("service_access_blocks")
        .select("id")
        .eq("target_type", targetType)
        .ilike("target_value", targetValue)
        .maybeSingle();

      if (selErr) return { data: null, error: selErr };

      if (existing?.id) {
        return client
          .from("service_access_blocks")
          .update({
            target_value: targetValue,
            display_label: displayLabel,
            reason: storedReason,
            active: nextActive,
            blocked_by: ctx.user.id,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id)
          .select()
          .single();
      }

      return client
        .from("service_access_blocks")
        .insert({
          target_type: targetType,
          target_value: targetValue,
          display_label: displayLabel,
          reason: storedReason,
          active: nextActive,
          blocked_by: ctx.user.id,
        })
        .select()
        .single();
    };

    let { data, error } = await doUpsert(ctx.db);
    if (error && ctx.adminDb) {
      const fb = await doUpsert(ctx.sessionSupabase);
      if (!fb.error) {
        data = fb.data;
        error = null;
      }
    }

    if (error) {
      if (isMissingBlocksTable(error)) {
        return NextResponse.json(
          {
            success: false,
            needsBlockSqlSetup: true,
            error:
              "차단 관리 테이블이 아직 없습니다. Supabase SQL Editor에서 supabase_security_blocks.sql을 먼저 실행해 주세요.",
          },
          { status: 503 },
        );
      }
      throw error;
    }

    await recordServiceLog(request, {
      category: "security",
      severity: actionType === "block" ? "warn" : "info",
      event: actionType === "block" ? "admin.block_added" : "admin.anomaly_dismissed",
      user: ctx.user,
      path: "/api/admin/blocks",
      meta: { actionType, targetType, targetValue, reason: storedReason },
      supabaseClient: ctx.sessionSupabase,
    });

    return NextResponse.json({ success: true, actionType, block: data });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: extractErrorMessage(error, "차단·허용 등록 중 오류가 발생했습니다.") },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  try {
    const ctx = await getAdminDbContext();
    if (!ctx.ok) return ctx.response;

    const { searchParams } = new URL(request.url);
    const idParam = searchParams.get("id");
    const targetType = (searchParams.get("targetType") || "").trim().toLowerCase();
    const targetValue = (searchParams.get("targetValue") || "").trim();
    const mode = (searchParams.get("mode") || "block").trim().toLowerCase();

    if (!idParam && (!ALLOWED_TYPES.has(targetType) || !targetValue)) {
      return NextResponse.json(
        { success: false, error: "해제할 대상 정보가 부족합니다." },
        { status: 400 },
      );
    }

    const doDelete = (client) => {
      if (idParam) {
        return client
          .from("service_access_blocks")
          .delete()
          .eq("id", Number(idParam));
      }
      return client
        .from("service_access_blocks")
        .delete()
        .eq("target_type", targetType)
        .ilike("target_value", targetValue);
    };

    let { error } = await doDelete(ctx.db);
    if (error && ctx.adminDb) {
      const fb = await doDelete(ctx.sessionSupabase);
      if (!fb.error) error = null;
    }

    if (error) {
      if (isMissingBlocksTable(error)) {
        return NextResponse.json(
          {
            success: false,
            needsBlockSqlSetup: true,
            error: "차단 관리 테이블이 아직 없습니다. supabase_security_blocks.sql을 실행해 주세요.",
          },
          { status: 503 },
        );
      }
      throw error;
    }

    await recordServiceLog(request, {
      category: "security",
      severity: "info",
      event: mode === "allow" ? "admin.anomaly_restored" : "admin.block_removed",
      user: ctx.user,
      path: "/api/admin/blocks",
      meta: { id: idParam || null, targetType: targetType || null, targetValue: targetValue || null, mode },
      supabaseClient: ctx.sessionSupabase,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: extractErrorMessage(error, "해제 처리 중 오류가 발생했습니다.") },
      { status: 500 },
    );
  }
}
