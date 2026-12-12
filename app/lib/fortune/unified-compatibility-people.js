import "server-only";

import {
  compatibilityRelations,
  normalizeCompatibilityPerson,
} from "./compatibility-history.js";

const LEGACY_PEOPLE_TABLE = "fortune_compatibility_people";
const VAULT_SELECT =
  "id, birth_profile_id, calculated_at, chart_data, birth_profiles!inner(id, profile_name, relationship, is_primary, profile_kind, gender, calendar_type, birth_date, birth_time, birth_time_unknown, is_leap_month)";

function normalizeGenderKo(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return ["female", "여", "여자", "여성", "woman", "f"].includes(normalized) ? "여" : "남";
}

function normalizeCalTypeKo(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return ["lunar", "음력", "l"].includes(normalized) ? "음력" : "양력";
}

function personSignature(person) {
  return [
    String(person.name || "").trim().toLowerCase(),
    String(person.birth?.date || "").trim(),
    String(person.birth?.calType || "").trim(),
    String(person.gender || "").trim(),
  ].join("|");
}

/** 통합 사주 보관함(birth_profiles + saju_charts) 행을 궁합 대상자 형식으로 변환 */
export function convertVaultRowToPerson(row) {
  const profile = Array.isArray(row?.birth_profiles)
    ? row.birth_profiles[0]
    : row?.birth_profiles;
  const rawChart = row?.chart_data?.chart || row?.chart_data;
  if (!profile?.id || !rawChart) return null;

  const gender = normalizeGenderKo(profile.gender);
  const calType = normalizeCalTypeKo(profile.calendar_type);
  const rawLabel = typeof rawChart?.relationLabel === "string" ? rawChart.relationLabel.trim() : "";

  let relation = "기타";
  if (profile.is_primary) {
    relation = "본인";
  } else if (compatibilityRelations.includes(rawLabel) && rawLabel !== "본인") {
    relation = rawLabel;
  } else if (profile.profile_kind === "child") {
    relation = "자녀";
  }

  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(profile.birth_time ?? "").trim());
  const unknownTime = Boolean(profile.birth_time_unknown) || !timeMatch;
  const time = unknownTime ? "" : `${timeMatch[1]}:${timeMatch[2]}`;
  const birthDate = String(profile.birth_date ?? "").trim().slice(0, 10);

  const normalized = normalizeCompatibilityPerson({
    id: profile.id,
    name: String(profile.profile_name || "내 사주").trim().slice(0, 24),
    gender,
    relation,
    birth: {
      date: birthDate,
      calType,
      isLeap: calType === "음력" && Boolean(profile.is_leap_month),
      unknownTime,
      time,
      yajasi: !unknownTime && Boolean(rawChart?.usesEarlyRatHour || rawChart?.yajasi),
    },
    chart: {
      unknownTime,
      saju: rawChart,
    },
  });

  return normalized ? { ...normalized, source: "vault" } : null;
}

/** 통합 보관함 목록 + 미이관 기존 궁합 대상자를 중복 없이 합쳐서 반환 */
export async function listUnifiedCompatibilityPeople(db, userId) {
  const { data: vaultRows, error: vaultError } = await db
    .from("saju_charts")
    .select(VAULT_SELECT)
    .eq("user_id", userId)
    .order("calculated_at", { ascending: true });

  if (vaultError) throw vaultError;

  const vaultPeople = (vaultRows || []).map(convertVaultRowToPerson).filter(Boolean);
  const vaultIds = new Set(vaultPeople.map((p) => p.id.toLowerCase()));
  const vaultSignatures = new Set(vaultPeople.map(personSignature));
  const vaultHasSelf = vaultPeople.some((p) => p.relation === "본인");

  let legacyPeople = [];
  const { data: legacyRows, error: legacyError } = await db
    .from(LEGACY_PEOPLE_TABLE)
    .select("id, profile")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (legacyError && !["42P01", "PGRST205"].includes(legacyError?.code)) {
    throw legacyError;
  }

  if (Array.isArray(legacyRows)) {
    legacyPeople = legacyRows
      .map((row) => normalizeCompatibilityPerson({ ...row.profile, id: row.id }))
      .filter(Boolean)
      .filter((person) => {
        if (vaultIds.has(person.id.toLowerCase())) return false;
        if (person.relation === "본인" && vaultHasSelf) return false;
        if (vaultSignatures.has(personSignature(person))) return false;
        return true;
      })
      .map((person) => ({ ...person, source: "legacy" }));
  }

  return [...vaultPeople, ...legacyPeople].sort(
    (a, b) => Number(b.relation === "본인") - Number(a.relation === "본인"),
  );
}

/** ID 배열로 통합 보관함(우선) + 기존 궁합 대상자(폴백) 조회 */
export async function findUnifiedCompatibilityPeopleByIds(db, userId, ids) {
  const normalizedIds = [...new Set((ids || []).map((id) => String(id || "").toLowerCase()).filter(Boolean))];
  if (!normalizedIds.length) return [];

  const found = new Map();

  const { data: vaultRows, error: vaultError } = await db
    .from("saju_charts")
    .select(VAULT_SELECT)
    .eq("user_id", userId)
    .in("birth_profile_id", normalizedIds);

  if (vaultError) throw vaultError;

  for (const row of vaultRows || []) {
    const person = convertVaultRowToPerson(row);
    if (person) found.set(person.id.toLowerCase(), person);
  }

  const missingIds = normalizedIds.filter((id) => !found.has(id));
  if (missingIds.length > 0) {
    const { data: legacyRows, error: legacyError } = await db
      .from(LEGACY_PEOPLE_TABLE)
      .select("id, profile")
      .eq("user_id", userId)
      .in("id", missingIds);

    if (legacyError && !["42P01", "PGRST205"].includes(legacyError?.code)) {
      throw legacyError;
    }

    for (const row of legacyRows || []) {
      const person = normalizeCompatibilityPerson({ ...row.profile, id: row.id });
      if (person) found.set(person.id.toLowerCase(), { ...person, source: "legacy" });
    }
  }

  return normalizedIds.map((id) => found.get(id)).filter(Boolean);
}