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
        .limit(500);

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
      .map((r) => ({ ...r, reason: stripAllowPrefix(r.reason) || "관리자 정상 처리" }));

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
    const rawItems = Array.isArray(body?.items) ? body.items : body ? [body] : [];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { success: false, error: "처리할 대상이 없습니다." },
        { status: 400 },
      );
    }

    const adminIp = (extractClientIp(request) || "").toLowerCase();
    const adminName = (extractUserDisplayName(ctx.user, "") || "").toLowerCase();
    const adminEmail = String(ctx.user.email || "").toLowerCase();
    const adminUid = String(ctx.user.id || "").toLowerCase();

    const isSelfTarget = (tType, val) => {
      const lv = String(val || "").trim().toLowerCase();
      if (!lv) return false;
      return (
        (tType === "ip" && adminIp && lv === adminIp) ||
        (tType === "user_id" && lv === adminUid) ||
        (tType === "email" && adminEmail && lv === adminEmail) ||
        (tType === "name" && adminName && lv === adminName)
      );
    };

    // 중복 제거 및 정규화
    const dedupMap = new Map();
    let skippedSelfCount = 0;

    for (const item of rawItems.slice(0, 300)) {
      const actionType =
        String(item?.actionType || body?.actionType || "block").trim().toLowerCase() === "allow"
          ? "allow"
          : "block";
      const targetType = String(item?.targetType || "").trim().toLowerCase();
      const targetValue = String(item?.targetValue || "").trim();
      const displayLabel = String(item?.displayLabel || "").trim().slice(0, 140) || null;
      const rawReason = String(
        item?.reason ||
          body?.reason ||
          (actionType === "allow" ? "관리자 정상 확인" : "관리자 차단"),
      )
        .trim()
        .slice(0, 220);

      if (!ALLOWED_TYPES.has(targetType) || !targetValue || targetValue.length > 160) {
        continue;
      }

      if (actionType === "block" && isSelfTarget(targetType, targetValue)) {
        skippedSelfCount += 1;
        continue;
      }

      const storedReason =
        actionType === "allow"
          ? `${ALLOW_REASON_PREFIX} ${stripAllowPrefix(rawReason) || "관리자 정상 확인"}`
          : stripAllowPrefix(rawReason) || "관리자 차단";

      const dedupKey = `${targetType}:${targetValue.toLowerCase()}`;
      dedupMap.set(dedupKey, {
        actionType,
        targetType,
        targetValue,
        displayLabel,
        storedReason,
        nextActive: actionType === "block",
      });
    }

    const normalizedItems = Array.from(dedupMap.values());
    if (normalizedItems.length === 0) {
      if (skippedSelfCount > 0) {
        return NextResponse.json(
          {
            success: false,
            error: "실수 방지를 위해 현재 로그인한 관리자 본인의 IP·아이디·이름은 차단할 수 없습니다.",
          },
          { status: 400 },
        );
      }
      return NextResponse.json(
        { success: false, error: "유효한 차단·정상 처리 대상이 없습니다." },
        { status: 400 },
      );
    }

    const upsertOne = async (client, entry) => {
      const { data: existing, error: selErr } = await client
        .from("service_access_blocks")
        .select("id")
        .eq("target_type", entry.targetType)
        .ilike("target_value", entry.targetValue)
        .maybeSingle();

      if (selErr) return { data: null, error: selErr };

      if (existing?.id) {
        return client
          .from("service_access_blocks")
          .update({
            target_value: entry.targetValue,
            display_label: entry.displayLabel,
            reason: entry.storedReason,
            active: entry.nextActive,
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
          target_type: entry.targetType,
          target_value: entry.targetValue,
          display_label: entry.displayLabel,
          reason: entry.storedReason,
          active: entry.nextActive,
          blocked_by: ctx.user.id,
        })
        .select()
        .single();
    };

    const savedRows = [];
    let blockedProcessed = 0;
    let allowedProcessed = 0;

    for (const entry of normalizedItems) {
      let { data, error } = await upsertOne(ctx.db, entry);
      if (error && ctx.adminDb) {
        const fb = await upsertOne(ctx.sessionSupabase, entry);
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

      if (data) savedRows.push(data);
      if (entry.actionType === "block") blockedProcessed += 1;
      else allowedProcessed += 1;
    }

    await recordServiceLog(request, {
      category: "security",
      severity: blockedProcessed > 0 ? "warn" : "info",
      event: blockedProcessed > 0 ? "admin.block_added" : "admin.anomaly_dismissed",
      user: ctx.user,
      path: "/api/admin/blocks",
      meta: {
        totalProcessed: savedRows.length,
        blockedProcessed,
        allowedProcessed,
        skippedSelfCount,
        sampleTargets: normalizedItems.slice(0, 5).map((i) => `${i.targetType}:${i.targetValue}`),
      },
      supabaseClient: ctx.sessionSupabase,
    });

    return NextResponse.json({
      success: true,
      processedCount: savedRows.length,
      blockedProcessed,
      allowedProcessed,
      skippedSelfCount,
      blocks: savedRows,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: extractErrorMessage(error, "차단·정상 처리 중 오류가 발생했습니다.") },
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
    const idsParam = searchParams.get("ids");
    const targetType = (searchParams.get("targetType") || "").trim().toLowerCase();
    const targetValue = (searchParams.get("targetValue") || "").trim();
    const mode = (searchParams.get("mode") || "block").trim().toLowerCase();

    const parsedIds = [];
    if (idsParam) {
      for (const part of idsParam.split(",")) {
        const n = Number(part.trim());
        if (Number.isInteger(n) && n > 0) parsedIds.push(n);
      }
    }
    if (idParam) {
      const n = Number(idParam.trim());
      if (Number.isInteger(n) && n > 0 && !parsedIds.includes(n)) parsedIds.push(n);
    }

    if (parsedIds.length === 0 && (!ALLOWED_TYPES.has(targetType) || !targetValue)) {
      return NextResponse.json(
        { success: false, error: "복원할 대상 정보가 부족합니다." },
        { status: 400 },
      );
    }

    const doDelete = (client) => {
      if (parsedIds.length > 0) {
        return client
          .from("service_access_blocks")
          .delete()
          .in("id", parsedIds);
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
      meta: {
        ids: parsedIds,
        targetType: targetType || null,
        targetValue: targetValue || null,
        mode,
      },
      supabaseClient: ctx.sessionSupabase,
    });

    return NextResponse.json({ success: true, restoredCount: parsedIds.length || 1 });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: extractErrorMessage(error, "복원 처리 중 오류가 발생했습니다.") },
      { status: 500 },
    );
  }
}
