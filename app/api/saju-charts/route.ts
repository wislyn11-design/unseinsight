import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

type BirthProfile = {
  profileKind?: "person" | "child";
  profileName?: string;
  relationship?: string;
  relationLabel?: string;
  isSelf?: boolean;
  gender?: string;
  calendarType?: string;
  birthDate?: string;
  birthTime?: string;
  isLeapMonth?: boolean;
  usesEarlyRatHour?: boolean;
};

type Relationship = "self" | "other";

function validPillar(value: unknown) {
  if (!value || typeof value !== "object") return false;
  const pillar = value as Record<string, unknown>;
  return typeof pillar.gan === "string" && typeof pillar.ji === "string";
}

function normalizeCalendarType(value: unknown): "solar" | "lunar" {
  const calendarType = String(value ?? "").trim().toLowerCase();
  if (["lunar", "음력", "l"].includes(calendarType)) return "lunar";
  return "solar";
}

function normalizeGender(value: unknown): "male" | "female" {
  const gender = String(value ?? "").trim().toLowerCase();
  if (["female", "여", "여자", "여성", "woman", "f"].includes(gender)) return "female";
  if (["male", "남", "남자", "남성", "man", "m"].includes(gender)) return "male";
  throw new Error("성별 값이 올바르지 않습니다.");
}

function normalizeRelationship(
  relationship: unknown,
  isSelf: unknown,
): Relationship {
  const normalized = String(relationship ?? "").trim().toLowerCase();
  if (normalized === "self" || normalized === "본인") return "self";
  if (normalized === "other") return "other";
  return isSelf === true ? "self" : "other";
}

function normalizeRelationLabel(
  relationLabel: unknown,
  isPrimary: boolean,
  profileKind?: string | null,
) {
  const label = typeof relationLabel === "string" ? relationLabel.trim() : "";
  if (label) return label;
  if (isPrimary) return "본인";
  if (profileKind === "child") return "자녀";
  return "가족·지인";
}

function validateEntry(entry: unknown) {
  if (!entry || typeof entry !== "object") throw new Error("저장할 만세력 데이터가 없습니다.");
  const value = entry as Record<string, any>;
  if (!value.chart || !validPillar(value.chart.year) || !validPillar(value.chart.month) || !validPillar(value.chart.day)) {
    throw new Error("만세력의 연주·월주·일주 정보가 올바르지 않습니다.");
  }
  if (JSON.stringify(value).length > 200_000) throw new Error("만세력 데이터가 너무 큽니다.");
  return value;
}

function unwrapChart(chartData: any) {
  return chartData?.chart || chartData || null;
}

function chartEntry(data: any, userId: string) {
  const profile = Array.isArray(data.birth_profiles) ? data.birth_profiles[0] : data.birth_profiles;
  const chart = unwrapChart(data.chart_data);
  const isPrimary = Boolean(profile?.is_primary || profile?.relationship === "self");
  const relationLabel = normalizeRelationLabel(chart?.relationLabel, isPrimary, profile?.profile_kind);

  return {
    schemaVersion: 1,
    ownerUserId: userId,
    birthProfileId: data.birth_profile_id,
    chartId: data.id,
    engineVersion: data.engine_version,
    calculatedAt: data.calculated_at,
    birthProfile: {
      profileName: profile?.profile_name || "내 사주",
      relationship: isPrimary ? "self" : normalizeRelationship(profile?.relationship, false),
      relationLabel,
      isSelf: isPrimary,
      ...(profile?.profile_kind ? { profileKind: profile.profile_kind } : {}),
      gender: normalizeGender(profile?.gender),
      calendarType: profile?.calendar_type || "solar",
      birthDate: profile?.birth_date || "",
      birthTime: profile?.birth_time || "",
      isLeapMonth: Boolean(profile?.is_leap_month),
      usesEarlyRatHour: Boolean(chart?.usesEarlyRatHour || chart?.yajasi),
    },
    chart,
  };
}

function chartSummary(data: any) {
  const profile = Array.isArray(data.birth_profiles) ? data.birth_profiles[0] : data.birth_profiles;
  const chart = unwrapChart(data.chart_data);
  const isPrimary = Boolean(profile?.is_primary);
  const relationship: Relationship = isPrimary ? "self" : "other";
  const relationLabel = normalizeRelationLabel(chart?.relationLabel, isPrimary, profile?.profile_kind);
  const dayPillar = chart?.day?.gan && chart?.day?.ji ? `${chart.day.gan}${chart.day.ji}` : "";

  return {
    birthProfileId: data.birth_profile_id as string,
    chartId: data.id as string,
    profileName: (profile?.profile_name || "내 사주") as string,
    relationship,
    relationLabel,
    isSelf: relationship === "self",
    isPrimary,
    profileKind: (profile?.profile_kind || "person") as "person" | "child",
    gender: normalizeGender(profile?.gender),
    calendarType: normalizeCalendarType(profile?.calendar_type),
    birthDate: (profile?.birth_date || "") as string,
    birthTime: (profile?.birth_time || "") as string,
    isLeapMonth: Boolean(profile?.is_leap_month),
    usesEarlyRatHour: Boolean(chart?.usesEarlyRatHour || chart?.yajasi),
    dayPillar,
    calculatedAt: data.calculated_at as string,
  };
}

function normalizeTimeForCompare(value: unknown) {
  const raw = String(value ?? "").replace(/\D/g, "").slice(0, 4);
  return raw;
}

function didBirthInfoChange(
  prevProfile: Record<string, any> | null,
  prevChart: Record<string, any> | null,
  nextPayload: Record<string, any>,
  nextChart: Record<string, any>,
) {
  if (!prevProfile) return false;
  if (normalizeGender(prevProfile.gender) !== nextPayload.gender) return true;
  if (normalizeCalendarType(prevProfile.calendar_type) !== nextPayload.calendar_type) return true;
  if (String(prevProfile.birth_date || "") !== String(nextPayload.birth_date || "")) return true;
  if (normalizeTimeForCompare(prevProfile.birth_time) !== normalizeTimeForCompare(nextPayload.birth_time)) return true;
  if (Boolean(prevProfile.is_leap_month) !== Boolean(nextPayload.is_leap_month)) return true;
  if (Boolean(prevChart?.usesEarlyRatHour || prevChart?.yajasi) !== Boolean(nextChart?.usesEarlyRatHour || nextChart?.yajasi)) {
    return true;
  }

  for (const key of ["year", "month", "day", "hour"] as const) {
    const prevPillar = prevChart?.[key];
    const nextPillar = nextChart?.[key];
    if ((prevPillar?.gan || "") !== (nextPillar?.gan || "") || (prevPillar?.ji || "") !== (nextPillar?.ji || "")) {
      return true;
    }
  }
  return false;
}

async function clearStaleReadingsForChart(supabase: any, userId: string, chartId: string) {
  const tables = ["saju_interpretations", "saju_feature_snapshots", "daily_plan_analyses"];
  await Promise.all(
    tables.map(async (table) => {
      try {
        await supabase.from(table).delete().eq("chart_id", chartId).eq("user_id", userId);
      } catch (err) {
        console.warn(`캐시 정리 건너뜀 (${table}):`, err);
      }
    }),
  );
}

function childrenDatabaseError(error: { code?: string; message?: string }) {
  return error.code === "42703" || error.code === "PGRST204"
    ? "자녀 등록용 DB 설정이 필요합니다. 20261112_child_profile_kind.sql을 먼저 실행해 주세요."
    : error.message || "자녀 사주 조회에 실패했습니다.";
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });

  const url = new URL(request.url);
  const view = url.searchParams.get("view");

  // 통합 사주 보관함 경량 목록 조회 (만세력 리스트 · 공통 전환 바 공용)
  if (view === "list") {
    const { data, error } = await supabase
      .from("saju_charts")
      .select("id, birth_profile_id, calculated_at, chart_data, birth_profiles!inner(profile_name, relationship, is_primary, profile_kind, gender, calendar_type, birth_date, birth_time, is_leap_month)")
      .eq("user_id", user.id)
      .order("calculated_at", { ascending: false });

    if (error) {
      return Response.json({ success: false, error: error.message }, { status: 500 });
    }

    const items = (data || [])
      .map(chartSummary)
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));

    return Response.json(
      { success: true, ownerUserId: user.id, items },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (view === "children") {
    const { data, error } = await supabase
      .from("saju_charts")
      .select("id, birth_profile_id, engine_version, calculated_at, chart_data, birth_profiles!inner(profile_name, relationship, is_primary, profile_kind, gender, calendar_type, birth_date, birth_time, is_leap_month)")
      .eq("user_id", user.id)
      .eq("birth_profiles.profile_kind", "child")
      .eq("birth_profiles.is_primary", false)
      .eq("birth_profiles.relationship", "other")
      .order("calculated_at", { ascending: false });
    if (error) return Response.json({ success: false, error: childrenDatabaseError(error) }, { status: 500 });
    return Response.json(
      { success: true, ownerUserId: user.id, entries: (data || []).map((row) => chartEntry(row, user.id)) },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (view === "profiles") {
    const { data: profiles, error: profilesError } = await supabase
      .from("birth_profiles")
      .select("id, profile_name, relationship, is_primary, gender, calendar_type, birth_date, birth_time, is_leap_month")
      .eq("user_id", user.id)
      .order("is_primary", { ascending: false })
      .order("profile_name", { ascending: true });

    if (profilesError) {
      return Response.json({ success: false, error: profilesError.message }, { status: 500 });
    }

    return Response.json(
      {
        success: true,
        profiles: (profiles || []).map((profile) => {
          const relationship: Relationship = profile.is_primary ? "self" : "other";
          return {
            id: profile.id,
            profileName: profile.profile_name,
            relationship,
            isSelf: relationship === "self",
            isPrimary: Boolean(profile.is_primary),
            gender: normalizeGender(profile.gender),
            calendarType: normalizeCalendarType(profile.calendar_type),
            birthDate: profile.birth_date,
            birthTime: profile.birth_time || "",
            isLeapMonth: Boolean(profile.is_leap_month),
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // 단건 차트 조회 (선택된 chartId 우선 → 없으면 대표 본인 → 없으면 가장 최근 차트)
  const requestedChartId = url.searchParams.get("chartId");
  const columns =
    "id, birth_profile_id, engine_version, calculated_at, chart_data, birth_profiles(profile_name, relationship, is_primary, profile_kind, gender, calendar_type, birth_date, birth_time, is_leap_month)";

  let data: any = null;
  if (requestedChartId) {
    const selected = await supabase
      .from("saju_charts")
      .select(columns)
      .eq("user_id", user.id)
      .eq("id", requestedChartId)
      .maybeSingle();
    if (selected.error) return Response.json({ success: false, error: selected.error.message }, { status: 500 });
    data = selected.data;
  }

  if (!data) {
    const primary = await supabase
      .from("birth_profiles")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_primary", true)
      .limit(1)
      .maybeSingle();
    if (primary.error) return Response.json({ success: false, error: primary.error.message }, { status: 500 });

    if (primary.data) {
      const ownChart = await supabase
        .from("saju_charts")
        .select(columns)
        .eq("user_id", user.id)
        .eq("birth_profile_id", primary.data.id)
        .order("calculated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (ownChart.error) return Response.json({ success: false, error: ownChart.error.message }, { status: 500 });
      data = ownChart.data;
    } else {
      const legacy = await supabase
        .from("saju_charts")
        .select(columns)
        .eq("user_id", user.id)
        .order("calculated_at", { ascending: false });
      if (legacy.error) return Response.json({ success: false, error: legacy.error.message }, { status: 500 });
      data =
        (legacy.data || []).find((item: any) => {
          const profile = Array.isArray(item.birth_profiles) ? item.birth_profiles[0] : item.birth_profiles;
          return profile?.relationship === "self";
        }) ||
        legacy.data?.[0] ||
        null;
    }
  }

  if (!data) return Response.json({ success: true, entry: null }, { headers: { "Cache-Control": "no-store" } });

  return Response.json(
    { success: true, entry: chartEntry(data, user.id) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  try {
    const entry = validateEntry(await request.json());
    const profile = (entry.birthProfile || {}) as BirthProfile;
    if (!profile.birthDate) throw new Error("생년월일 정보가 없습니다.");
    const cleanProfileName =
      typeof profile.profileName === "string" ? profile.profileName.trim() : "";
    if (!cleanProfileName) {
      throw new Error("이름 또는 닉네임을 입력해 주세요.");
    }

    const relationLabel = typeof profile.relationLabel === "string" ? profile.relationLabel.trim() : "";
    const isChild = profile.profileKind === "child" || relationLabel === "자녀";
    const relationship = isChild ? "other" : normalizeRelationship(profile.relationship, profile.isSelf);

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });

    const profilePayload = {
      user_id: user.id,
      profile_name: cleanProfileName,
      relationship,
      gender: normalizeGender(profile.gender),
      calendar_type: normalizeCalendarType(profile.calendarType),
      birth_date: profile.birthDate,
      birth_time: profile.birthTime || null,
      birth_time_unknown: !profile.birthTime,
      is_leap_month: Boolean(profile.isLeapMonth),
      timezone: "Asia/Seoul",
      is_primary: relationship === "self",
      profile_kind: isChild ? "child" : "person",
    };

    const chartWithMeta = {
      ...entry.chart,
      usesEarlyRatHour: Boolean(profile.usesEarlyRatHour),
      ...(relationLabel ? { relationLabel } : {}),
    };

    const findExistingByBirthInfo = async (relaxed = false) => {
      let query = supabase
        .from("birth_profiles")
        .select("id, is_primary, relationship")
        .eq("user_id", user.id)
        .eq("calendar_type", profilePayload.calendar_type)
        .eq("birth_date", profilePayload.birth_date)
        .eq("is_leap_month", profilePayload.is_leap_month);

      if (!relaxed) {
        query = query
          .eq("gender", profilePayload.gender)
          .eq("birth_time_unknown", profilePayload.birth_time_unknown)
          .eq("timezone", profilePayload.timezone);
      }

      query = profilePayload.birth_time
        ? query.eq("birth_time", profilePayload.birth_time)
        : query.is("birth_time", null);

      const { data, error } = await query.limit(1).maybeSingle();
      if (error) throw error;
      return data;
    };

    const { data: existingPrimary, error: primaryLookupError } = await supabase
      .from("birth_profiles")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_primary", true)
      .limit(1);

    if (primaryLookupError) throw primaryLookupError;
    const primaryId = existingPrimary?.[0]?.id ?? null;

    // 기존 대상자 수정 시 이전 출생정보·차트 스냅샷을 미리 읽어 변경 여부를 판별합니다.
    let previousProfile: Record<string, any> | null = null;
    let previousChartRow: { id: string; chart_data: any } | null = null;

    if (typeof entry.birthProfileId === "string" && entry.birthProfileId) {
      const { data: prev } = await supabase
        .from("birth_profiles")
        .select("id, is_primary, relationship, gender, calendar_type, birth_date, birth_time, is_leap_month")
        .eq("id", entry.birthProfileId)
        .eq("user_id", user.id)
        .maybeSingle();
      previousProfile = prev || null;

      if (previousProfile) {
        const { data: prevChart } = await supabase
          .from("saju_charts")
          .select("id, chart_data")
          .eq("birth_profile_id", entry.birthProfileId)
          .eq("user_id", user.id)
          .maybeSingle();
        previousChartRow = prevChart || null;
      }
    }

    const existingMatch = await findExistingByBirthInfo(false);
    if (isChild && existingMatch?.is_primary && existingMatch.id !== entry.birthProfileId) {
      throw new Error("본인의 대표 사주는 자녀로 변경할 수 없습니다.");
    }

    let savedProfile: { id: string } | null = null;
    let profileError: { code?: string; message?: string } | null = null;

    if (typeof entry.birthProfileId === "string" && entry.birthProfileId && previousProfile) {
      // 명시적 수정 모드: 선택한 대상자 행을 직접 갱신합니다.
      const keepPrimary =
        Boolean(previousProfile.is_primary) || (relationship === "self" && !primaryId);
      const result = await supabase
        .from("birth_profiles")
        .update({
          ...profilePayload,
          is_primary: keepPrimary,
          relationship: keepPrimary ? "self" : profilePayload.relationship,
          profile_kind: keepPrimary ? "person" : profilePayload.profile_kind,
        })
        .eq("id", entry.birthProfileId)
        .eq("user_id", user.id)
        .select("id")
        .single();

      savedProfile = result.data;
      profileError = result.error;
    } else if (existingMatch) {
      // 동일한 출생정보 행이 이미 있으면 해당 행을 안전하게 갱신합니다.
      const keepPrimary = Boolean(existingMatch.is_primary) || (relationship === "self" && !primaryId);
      const result = await supabase
        .from("birth_profiles")
        .update({
          ...profilePayload,
          is_primary: keepPrimary,
          relationship: keepPrimary ? "self" : profilePayload.relationship,
          profile_kind: keepPrimary ? "person" : profilePayload.profile_kind,
        })
        .eq("id", existingMatch.id)
        .eq("user_id", user.id)
        .select("id")
        .single();

      savedProfile = result.data;
      profileError = result.error;
    } else if (relationship === "self" && primaryId) {
      // 본인 사주는 대표 행 하나만 유지합니다.
      const result = await supabase
        .from("birth_profiles")
        .update({ ...profilePayload, profile_kind: "person" })
        .eq("id", primaryId)
        .eq("user_id", user.id)
        .select("id")
        .single();

      savedProfile = result.data;
      profileError = result.error;
    } else {
      const result = await supabase
        .from("birth_profiles")
        .insert(profilePayload)
        .select("id")
        .single();

      savedProfile = result.data;
      profileError = result.error;
    }

    if (profileError?.code === "23505") {
      const fallbackMatch = await findExistingByBirthInfo(true);
      if (fallbackMatch) {
        if (isChild && fallbackMatch.is_primary) {
          throw new Error("본인의 대표 사주는 자녀로 변경할 수 없습니다.");
        }
        const keepPrimary = Boolean(fallbackMatch.is_primary) || (relationship === "self" && !primaryId);
        const retryResult = await supabase
          .from("birth_profiles")
          .update({
            ...profilePayload,
            is_primary: keepPrimary,
            relationship: keepPrimary ? "self" : profilePayload.relationship,
            profile_kind: keepPrimary ? "person" : profilePayload.profile_kind,
          })
          .eq("id", fallbackMatch.id)
          .eq("user_id", user.id)
          .select("id")
          .single();

        savedProfile = retryResult.data;
        profileError = retryResult.error;
      }
    }

    if (profileError) throw profileError;
    if (!savedProfile) throw new Error("사주 대상자 정보를 저장하지 못했습니다.");

    const birthChanged = didBirthInfoChange(
      previousProfile,
      unwrapChart(previousChartRow?.chart_data),
      profilePayload,
      chartWithMeta,
    );

    const { data: savedChart, error: chartError } = await supabase
      .from("saju_charts")
      .upsert(
        {
          user_id: user.id,
          birth_profile_id: savedProfile.id,
          engine_version: String(entry.engineVersion || "manseryeok-v1"),
          calculated_at: birthChanged || !previousChartRow
            ? (entry.calculatedAt || new Date().toISOString())
            : undefined,
          chart_data: chartWithMeta,
        },
        { onConflict: "birth_profile_id" },
      )
      .select("id")
      .single();

    if (chartError) throw chartError;

    // 이름·관계만 바뀐 경우엔 기존 풀이를 유지하고, 출생정보가 바뀐 경우에만 옛날 AI 풀이 캐시를 정리합니다.
    if (birthChanged && savedChart?.id) {
      await clearStaleReadingsForChart(supabase, user.id, savedChart.id);
    }

    // 소셜 가입 등으로 회원정보 이름이 비어 있는 경우, 본인 사주에 입력한 이름/닉네임을 계정 정보에도 자동 반영합니다.
    const existingMeta = (user.user_metadata || {}) as Record<string, unknown>;
    const existingAccountName = String(
      existingMeta.display_name ||
        existingMeta.full_name ||
        existingMeta.name ||
        existingMeta.nickname ||
        "",
    ).trim();
    if (
      relationship === "self" &&
      !existingAccountName &&
      cleanProfileName &&
      cleanProfileName !== "내 사주" &&
      cleanProfileName !== "다른 사람"
    ) {
      try {
        await supabase.auth.updateUser({
          data: {
            display_name: cleanProfileName,
            full_name: cleanProfileName,
            name: cleanProfileName,
            nickname: cleanProfileName,
          },
        });
      } catch {
        // 계정 이름 동기화 실패가 사주 저장을 막지 않도록 무시
      }
    }

    return Response.json({
      success: true,
      birthProfileId: savedProfile.id,
      chartId: savedChart.id,
      birthChanged,
    });
  } catch (reason: unknown) {
    console.error("POST /api/saju-charts 저장 오류:", reason);

    const error =
      reason && typeof reason === "object"
        ? (reason as Record<string, unknown>)
        : null;

    const message =
      reason instanceof Error
        ? reason.message
        : typeof error?.message === "string"
          ? error.message
          : typeof error?.details === "string"
            ? error.details
            : typeof reason === "string"
              ? reason
              : "만세력 저장 중 오류가 발생했습니다.";

    return Response.json(
      {
        success: false,
        error: message,
        code: error?.code ?? null,
        details: error?.details ?? null,
        hint: error?.hint ?? null,
      },
      { status: 400 },
    );
  }
}

// 저장된 가족/지인 중 사용자가 직접 선택한 대상만 자녀로 분류합니다.
export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const id = String(body?.birthProfileId || "").trim();
    if (!id || body?.profileKind !== "child") {
      return Response.json({ success: false, error: "자녀로 등록할 사주를 선택해 주세요." }, { status: 400 });
    }
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });

    const { data: target, error } = await supabase
      .from("birth_profiles")
      .select("id, is_primary")
      .eq("user_id", user.id)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!target) return Response.json({ success: false, error: "이 계정의 사주를 찾지 못했습니다." }, { status: 404 });
    if (target.is_primary) {
      return Response.json({ success: false, error: "본인의 대표 사주는 자녀로 변경할 수 없습니다." }, { status: 409 });
    }

    const { data: chart, error: chartError } = await supabase
      .from("saju_charts")
      .select("id")
      .eq("user_id", user.id)
      .eq("birth_profile_id", id)
      .maybeSingle();
    if (chartError) throw chartError;
    if (!chart) {
      return Response.json({ success: false, error: "저장된 만세력이 없습니다. 자녀 정보를 입력해 먼저 계산해 주세요." }, { status: 409 });
    }

    const { data: saved, error: updateError } = await supabase
      .from("birth_profiles")
      .update({ profile_kind: "child", relationship: "other", is_primary: false })
      .eq("user_id", user.id)
      .eq("id", id)
      .eq("is_primary", false)
      .select("id")
      .single();
    if (updateError) throw updateError;

    return Response.json({ success: true, birthProfileId: saved.id, chartId: chart.id });
  } catch (reason: any) {
    return Response.json({ success: false, error: childrenDatabaseError(reason) }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const birthProfileId = String(body?.birthProfileId ?? "").trim();

    if (!birthProfileId) {
      return Response.json({ success: false, error: "삭제할 사주 대상자를 선택해 주세요." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ success: false, error: "로그인이 필요합니다." }, { status: 401 });

    const { data: target, error: targetError } = await supabase
      .from("birth_profiles")
      .select("id, profile_name, relationship, is_primary")
      .eq("id", birthProfileId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (targetError) throw targetError;
    if (!target) {
      return Response.json({ success: false, error: "삭제할 사주를 찾지 못했습니다." }, { status: 404 });
    }

    // 사주 차트를 먼저 지우면 연결된 풀이와 특징 스냅샷은 FK CASCADE로 함께 삭제됩니다.
    const { error: chartDeleteError } = await supabase
      .from("saju_charts")
      .delete()
      .eq("birth_profile_id", birthProfileId)
      .eq("user_id", user.id);

    if (chartDeleteError) throw chartDeleteError;

    const { data: deletedProfile, error: profileDeleteError } = await supabase
      .from("birth_profiles")
      .delete()
      .eq("id", birthProfileId)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (profileDeleteError) throw profileDeleteError;
    if (!deletedProfile) {
      return Response.json({ success: false, error: "사주 대상자를 삭제하지 못했습니다." }, { status: 409 });
    }

    // 남은 사주를 조회해 안전하게 전환할 다음 차트 ID를 돌려줍니다.
    const { data: remainingCharts } = await supabase
      .from("saju_charts")
      .select("id, birth_profile_id, birth_profiles!inner(id, is_primary, profile_kind)")
      .eq("user_id", user.id)
      .order("calculated_at", { ascending: false });

    const remaining = remainingCharts || [];
    let nextChartId: string | null = null;

    if (remaining.length > 0) {
      // 삭제한 사주가 대표(is_primary)였다면 남은 사주 중 하나를 대표로 승계합니다.
      if (target.is_primary) {
        const promoteTarget =
          remaining.find((row: any) => {
            const p = Array.isArray(row.birth_profiles) ? row.birth_profiles[0] : row.birth_profiles;
            return p?.profile_kind !== "child";
          }) || remaining[0];

        if (promoteTarget) {
          await supabase
            .from("birth_profiles")
            .update({ is_primary: true, relationship: "self" })
            .eq("id", promoteTarget.birth_profile_id)
            .eq("user_id", user.id);
          nextChartId = promoteTarget.id;
        }
      } else {
        const currentPrimary = remaining.find((row: any) => {
          const p = Array.isArray(row.birth_profiles) ? row.birth_profiles[0] : row.birth_profiles;
          return p?.is_primary;
        });
        nextChartId = (currentPrimary || remaining[0])?.id || null;
      }
    }

    return Response.json({
      success: true,
      deletedBirthProfileId: deletedProfile.id,
      deletedProfileName: target.profile_name,
      nextChartId,
    });
  } catch (reason: unknown) {
    console.error("DELETE /api/saju-charts 삭제 오류:", reason);

    const error =
      reason && typeof reason === "object"
        ? (reason as Record<string, unknown>)
        : null;

    const message =
      reason instanceof Error
        ? reason.message
        : typeof error?.message === "string"
          ? error.message
          : "저장된 사주를 삭제하는 중 오류가 발생했습니다.";

    return Response.json(
      {
        success: false,
        error: message,
        code: error?.code ?? null,
        details: error?.details ?? null,
        hint: error?.hint ?? null,
      },
      { status: 500 },
    );
  }
}