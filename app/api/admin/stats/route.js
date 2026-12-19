import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      supabase,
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
      error: Response.json({ success: false, error: "관리자 권한이 없습니다." }, { status: 403 }),
    };
  }

  return { supabase, user, error: null };
}

function classifyService(periodKey, interpretationType) {
  const pk = String(periodKey || "").trim();
  const type = String(interpretationType || "").trim();

  if (pk.startsWith("wealth")) {
    const label =
      pk === "wealth-lifetime"
        ? "재물운 · 평생 재물사주"
        : pk.startsWith("wealth-timing")
          ? "재물운 · 돈복 타이밍"
          : "재물운 · 기타";
    return { group: "재물운", label };
  }
  if (pk.startsWith("career")) {
    return { group: "직업운", label: pk.replace(/^career-base:/, "직업운 · ") || "직업운" };
  }
  if (pk.startsWith("yearly:tojeong")) {
    return { group: "토정비결", label: "2027 토정비결" };
  }
  if (pk.includes("children")) {
    return { group: "자녀운", label: "자녀운" };
  }
  if (pk.startsWith("today") || pk.startsWith("daily") || type === "daily") {
    return { group: "오늘의 운세", label: "오늘의 운세" };
  }
  if (pk.includes("compat")) {
    return { group: "궁합", label: "궁합" };
  }
  return { group: "사주총평", label: pk || type || "사주총평" };
}

function toKstDate(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

export async function GET(request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const daysParam = searchParams.get("days") || "all";
    const days = daysParam === "7" ? 7 : daysParam === "30" ? 30 : 0;

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const usedServiceRole = Boolean(url && serviceKey);
    const db = usedServiceRole
      ? createSupabaseClient(url, serviceKey, { auth: { persistSession: false } })
      : supabase;

    let query = db
      .from("saju_interpretations")
      .select("id, user_id, saju_chart_id, interpretation_type, period_key, model_name, created_at")
      .eq("generation_status", "completed")
      .order("created_at", { ascending: false })
      .limit(5000);

    if (days > 0) {
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
      query = query.gte("created_at", since);
    }

    const { data: rows, error: rowsError } = await query;
    if (rowsError) throw rowsError;

    const list = Array.isArray(rows) ? rows : [];

    // 고객 이름 매핑 (조회 실패 시에도 통계는 정상 동작)
    const nameMap = new Map();
    try {
      const { data: profiles } = await db
        .from("birth_profiles")
        .select("user_id, profile_name")
        .limit(3000);
      for (const p of profiles || []) {
        const uid = p?.user_id;
        const pname = typeof p?.profile_name === "string" ? p.profile_name.trim() : "";
        if (!uid || !pname) continue;
        const isGeneric = pname === "내 사주" || pname === "다른 사람";
        if (
          !nameMap.has(uid) ||
          (!isGeneric && (nameMap.get(uid) === "내 사주" || nameMap.get(uid) === "다른 사람"))
        ) {
          nameMap.set(uid, pname);
        }
      }
    } catch {
      // ignore profile lookup errors
    }

    const allUsers = new Set();
    const groupMap = new Map();
    const detailMap = new Map();
    const dailyMap = new Map();
    const userMap = new Map();

    const nowMs = Date.now();
    const day7Ms = 7 * 24 * 60 * 60 * 1000;
    const day30Ms = 30 * 24 * 60 * 60 * 1000;
    let last7DaysReadings = 0;
    let last30DaysReadings = 0;

    for (const row of list) {
      const uid = row.user_id || "unknown";
      allUsers.add(uid);

      const ts = new Date(row.created_at).getTime();
      if (Number.isFinite(ts)) {
        if (nowMs - ts <= day7Ms) last7DaysReadings += 1;
        if (nowMs - ts <= day30Ms) last30DaysReadings += 1;
      }

      const { group, label } = classifyService(row.period_key, row.interpretation_type);

      if (!groupMap.has(group)) {
        groupMap.set(group, { group, count: 0, users: new Set() });
      }
      const gItem = groupMap.get(group);
      gItem.count += 1;
      gItem.users.add(uid);

      const detailKey = row.period_key || row.interpretation_type || "기타";
      if (!detailMap.has(detailKey)) {
        detailMap.set(detailKey, { key: detailKey, label, group, count: 0, users: new Set() });
      }
      const dItem = detailMap.get(detailKey);
      dItem.count += 1;
      dItem.users.add(uid);

      const dateStr = toKstDate(row.created_at);
      if (dateStr) {
        if (!dailyMap.has(dateStr)) {
          dailyMap.set(dateStr, { date: dateStr, readings: 0, users: new Set() });
        }
        const dayItem = dailyMap.get(dateStr);
        dayItem.readings += 1;
        dayItem.users.add(uid);
      }

      if (!userMap.has(uid)) {
        userMap.set(uid, {
          userId: uid,
          displayName: nameMap.get(uid) || ("회원 " + String(uid).slice(0, 8)),
          totalReadings: 0,
          groups: {},
          lastUsedAt: row.created_at || "",
        });
      }
      const uItem = userMap.get(uid);
      uItem.totalReadings += 1;
      uItem.groups[group] = (uItem.groups[group] || 0) + 1;
      if (row.created_at && row.created_at > uItem.lastUsedAt) {
        uItem.lastUsedAt = row.created_at;
      }
    }

    const totalReadings = list.length;

    const byGroup = Array.from(groupMap.values())
      .map((item) => ({
        group: item.group,
        count: item.count,
        uniqueUsers: item.users.size,
        sharePercent: totalReadings > 0 ? Math.round((item.count / totalReadings) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.uniqueUsers - a.uniqueUsers || b.count - a.count);

    const byDetail = Array.from(detailMap.values())
      .map((item) => ({
        key: item.key,
        label: item.label,
        group: item.group,
        count: item.count,
        uniqueUsers: item.users.size,
        sharePercent: totalReadings > 0 ? Math.round((item.count / totalReadings) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 40);

    const dailyTrend = Array.from(dailyMap.values())
      .map((item) => ({
        date: item.date,
        readings: item.readings,
        activeUsers: item.users.size,
      }))
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 30);

    const topUsers = Array.from(userMap.values())
      .map((u) => {
        const entries = Object.entries(u.groups).sort((a, b) => b[1] - a[1]);
        const primaryService = entries[0]?.[0] || "기타";
        return {
          userId: u.userId,
          displayName: u.displayName,
          totalReadings: u.totalReadings,
          primaryService,
          groups: u.groups,
          lastUsedAt: u.lastUsedAt,
        };
      })
      .sort((a, b) => b.totalReadings - a.totalReadings)
      .slice(0, 50);

    return Response.json(
      {
        success: true,
        usedServiceRole,
        days: daysParam,
        summary: {
          totalReadings,
          uniqueUsers: allUsers.size,
          last7DaysReadings,
          last30DaysReadings,
          topService: byGroup[0] || null,
        },
        byGroup,
        byDetail,
        dailyTrend,
        topUsers,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("관리자 서비스 통계 조회 오류:", err);
    return Response.json(
      { success: false, error: err?.message || "통계 데이터를 불러오지 못했습니다." },
      { status: 500 },
    );
  }
}
