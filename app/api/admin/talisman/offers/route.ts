import { randomBytes } from "node:crypto";
import { createClient } from "@/app/lib/supabase/server";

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
      error: Response.json({ success: false, error: "관리자 권한이 필요합니다." }, { status: 403 }),
    };
  }

  return { supabase, user, error: null };
}

function generateShareCode() {
  return `TL${randomBytes(4).toString("hex").toUpperCase()}`;
}

export async function GET(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const lookupEmail = String(searchParams.get("lookupEmail") || "").trim();

    // 이메일로 가입 회원 조회 요청인 경우
    if (lookupEmail) {
      const { data: memberRows, error: rpcErr } = await supabase.rpc(
        "admin_lookup_user_by_email",
        { p_email: lookupEmail },
      );
      if (rpcErr) throw new Error(rpcErr.message);
      const member = Array.isArray(memberRows) && memberRows.length > 0 ? memberRows[0] : null;
      return Response.json(
        { success: true, member },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const { data, error: dbErr } = await supabase
      .from("personal_talisman_offers")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (dbErr) throw new Error(dbErr.message);
    return Response.json(
      { success: true, offers: data || [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "발송 내역 조회 실패" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user, error } = await requireAdmin();
    if (error || !user) return error!;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return Response.json({ success: false, error: "요청 데이터가 올바르지 않습니다." }, { status: 400 });
    }

    const recipient_email = String(body.recipient_email || "").trim().toLowerCase();
    const recipient_name = String(body.recipient_name || "").trim().slice(0, 40);
    const recipient_phone = String(body.recipient_phone || "").trim().slice(0, 30);
    const title = String(body.title || "").trim().slice(0, 120);
    const subtitle = String(body.subtitle || "").trim().slice(0, 160);
    const dosa_message = String(body.dosa_message || "").trim().slice(0, 1000);

    const background_url = String(body.background_url || "").trim().slice(0, 1000);
    const template_theme = /^bg-talisman[1-5]$/.test(String(body.template_theme || ""))
      ? String(body.template_theme)
      : "bg-talisman1";
    const hanja_text = String(body.hanja_text || "吉").trim().slice(0, 8) || "吉";
    const hanja_image_url = String(body.hanja_image_url || "").trim().slice(0, 1000);

    const seal_enabled = Boolean(body.seal_enabled);
    const seal_url = String(body.seal_url || "").trim().slice(0, 1000);
    const seal_x = Math.max(5, Math.min(95, Math.round(Number(body.seal_x) || 50)));
    const seal_y = Math.max(5, Math.min(95, Math.round(Number(body.seal_y) || 84)));
    const seal_size = Math.max(50, Math.min(320, Math.round(Number(body.seal_size) || 110)));

    const date_label = String(body.date_label || "도사님 특별 수호 부적").trim().slice(0, 40);
    const quote = String(body.quote || "").trim().slice(0, 90);
    const price = Math.max(0, Math.round(Number(body.price) || 0));
    const duration_days = Math.max(1, Math.min(3650, Math.round(Number(body.duration_days) || 30)));
    const is_living_talisman = Boolean(body.is_living_talisman);

    if (!recipient_name) {
      return Response.json({ success: false, error: "받으실 고객 이름을 입력해 주세요." }, { status: 400 });
    }
    if (!title) {
      return Response.json({ success: false, error: "부적 제목을 입력해 주세요." }, { status: 400 });
    }

    // 이메일이 입력된 경우 가입 회원이면 user_id 자동 연결
    let recipient_user_id: string | null = null;
    if (recipient_email) {
      const { data: memberRows } = await supabase.rpc("admin_lookup_user_by_email", {
        p_email: recipient_email,
      });
      if (Array.isArray(memberRows) && memberRows.length > 0 && memberRows[0]?.user_id) {
        recipient_user_id = String(memberRows[0].user_id);
      }
    }

    const share_code = generateShareCode();

    const { data, error: insErr } = await supabase
      .from("personal_talisman_offers")
      .insert({
        share_code,
        recipient_user_id,
        recipient_email,
        recipient_name,
        recipient_phone,
        title,
        subtitle,
        dosa_message,
        background_url,
        template_theme,
        hanja_text,
        hanja_image_url,
        seal_enabled,
        seal_url,
        seal_x,
        seal_y,
        seal_size,
        date_label,
        quote,
        price,
        duration_days,
        is_living_talisman,
        status: "pending",
        created_by: user.id,
      })
      .select("*")
      .single();

    if (insErr) throw new Error(insErr.message);

    return Response.json({
      success: true,
      offer: data,
      matchedMember: Boolean(recipient_user_id),
      sharePath: `/fortune/talisman/offer/${share_code}`,
    });
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "1:1 부적 발송 실패" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const id = String(body?.id || "").trim();
    const status = String(body?.status || "").trim();

    if (!id || !["pending", "cancelled", "expired"].includes(status)) {
      return Response.json({ success: false, error: "변경할 정보가 올바르지 않습니다." }, { status: 400 });
    }

    const { data, error: upErr } = await supabase
      .from("personal_talisman_offers")
      .update({ status })
      .eq("id", id)
      .select("*")
      .single();

    if (upErr) throw new Error(upErr.message);
    return Response.json({ success: true, offer: data });
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "상태 변경 실패" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return Response.json({ success: false, error: "삭제할 발송 ID가 필요합니다." }, { status: 400 });
    }

    const { error: delErr } = await supabase
      .from("personal_talisman_offers")
      .delete()
      .eq("id", id);

    if (delErr) throw new Error(delErr.message);
    return Response.json({ success: true });
  } catch (err) {
    return Response.json(
      { success: false, error: err instanceof Error ? err.message : "발송 기록 삭제 실패" },
      { status: 500 },
    );
  }
}