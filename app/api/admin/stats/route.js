import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

function estimateReadingCostKrw(periodKey, modelName) {
  const model = String(modelName || "").toLowerCase();
  if (model.includes("pro")) return 50;
  const pk = String(periodKey || "").toLowerCase();
  if (pk.includes("summary")) return 8;
  if (pk.startsWith("today") || pk.startsWith("daily")) return 7;
  if (pk.startsWith("wealth") || pk.startsWith("yearly:tojeong") || pk.includes("children")) return 19;
  return 15;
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
    const daysParam = (searchParams.get("days") || "all").trim();
    const rawStart = (searchParams.get("startDate") || "").trim();
    const rawEnd = (searchParams.get("endDate") || "").trim();

    let sinceIso = null;
    let untilIso = null;
    let startDate = "";
    let endDate = "";
    const todayKst = toKstDate(new Date().toISOString());

    if (DATE_RE.test(rawStart) && DATE_RE.test(rawEnd)) {
      startDate = rawStart <= rawEnd ? rawStart : rawEnd;
      endDate = rawStart <= rawEnd ? rawEnd : rawStart;
      sinceIso = new Date(`${startDate}T00:00:00+09:00`).toISOString();
      untilIso = new Date(`${endDate}T23:59:59.999+09:00`).toISOString();
    } else if (daysParam === "today") {
      startDate = todayKst;
      endDate = todayKst;
      sinceIso = new Date(`${todayKst}T00:00:00+09:00`).toISOString();
      untilIso = new Date(`${todayKst}T23:59:59.999+09:00`).toISOString();
    } else if (["7", "30", "90"].includes(daysParam)) {
      const n = Number(daysParam);
      startDate = toKstDate(new Date(Date.now() - (n - 1) * 24 * 60 * 60 * 1000).toISOString());
      endDate = todayKst;
      sinceIso = new Date(`${startDate}T00:00:00+09:00`).toISOString();
      untilIso = new Date(`${todayKst}T23:59:59.999+09:00`).toISOString();
    }

    const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    const usedServiceRole = Boolean(url && serviceKey);
    const db = usedServiceRole
      ? createSupabaseClient(url, serviceKey, { auth: { persistSession: false } })
      : supabase;

    const buildQuery = (client) => {
      let q = client
        .from("saju_interpretations")
        .select("id, user_id, saju_chart_id, interpretation_type, period_key, model_name, created_at")
        .eq("generation_status", "completed")
        .order("created_at", { ascending: false })
        .limit(5000);
      if (sinceIso) q = q.gte("created_at", sinceIso);
      if (untilIso) q = q.lte("created_at", untilIso);
      return q;
    };

    let { data: rows, error: rowsError } = await buildQuery(db);
    let activeDb = db;
    let activeUsedServiceRole = usedServiceRole;
    if (rowsError && usedServiceRole) {
      const fb = await buildQuery(supabase);
      if (!fb.error) {
        rows = fb.data;
        rowsError = null;
        activeDb = supabase;
        activeUsedServiceRole = false;
      }
    }
    if (rowsError) throw rowsError;

    const list = Array.isArray(rows) ? rows : [];

    const nameMap = new Map();
    try {
      const { data: profiles } = await activeDb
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
    let estimatedApiCostKrw = 0;

    for (const row of list) {
      const uid = row.user_id || "unknown";
      allUsers.add(uid);
      estimatedApiCostKrw += estimateReadingCostKrw(row.period_key, row.model_name);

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
        usedServiceRole: activeUsedServiceRole,
        days: daysParam,
        startDate,
        endDate,
        summary: {
          totalReadings,
          uniqueUsers: allUsers.size,
          last7DaysReadings,
          last30DaysReadings,
          estimatedApiCostKrw,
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
