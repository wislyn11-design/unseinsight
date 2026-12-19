import { createHash } from "node:crypto";
import { createClient } from "@/app/lib/supabase/server";
import {
  compatibilityDuplicateMessage, normalizeCompatibilityPair, normalizeCompatibilityPerson,
  normalizeSavedCompatibility, validCompatibilityPersonId,
} from "@/app/lib/fortune/compatibility-history.js";
import {
  findUnifiedCompatibilityPeopleByIds,
  listUnifiedCompatibilityPeople,
} from "@/app/lib/fortune/unified-compatibility-people.js";

const pageSize = 20;
const table = "fortune_compatibility_readings";
const peopleTable = "fortune_compatibility_people";

function isPeopleRequest(request) {
  return new URL(request.url).searchParams.get("kind") === "people";
}

function databaseError(error, fallback) {
  if (["42P01", "PGRST205"].includes(error?.code)) {
    return json({ error: "궁합 저장에 필요한 DB 테이블이 없어요. 궁합 저장용 SQL을 확인해 주세요." }, 503);
  }
  if (error?.code === "23505") return json({ error: "‘본인’ 사주는 한 명만 등록할 수 있어요." }, 409);
  return json({ error: fallback }, 500);
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function getContext() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  return { db, user };
}

function hash(input) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function pairFingerprint(personIds, relationType = "", question = "") {
  const rel = typeof relationType === "string" ? relationType.trim() : "";
  const q = typeof question === "string" ? question.replace(/\s+/g, " ").trim() : "";
  if (!rel && !q) {
    return hash({ compatibilityPair: personIds });
  }
  return hash({ compatibilityPair: personIds, relationType: rel, question: q });
}

async function findPairReading(db, userId, fingerprint) {
  const { data, error } = await db.from(table).select("reading")
    .eq("user_id", userId).eq("fingerprint", fingerprint);
  if (error) throw error;
  return data[0]?.reading;
}

async function hasLegacyReading(db, userId, names) {
  const target = JSON.stringify([...names].sort());
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.from(table).select("reading")
      .eq("user_id", userId).contains("reading", { names })
      .order("id", { ascending: true }).range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (data.some(({ reading }) =>
      !reading.personIds && Array.isArray(reading.names) && JSON.stringify([...reading.names].sort()) === target
    )) return true;
    if (data.length < pageSize) return false;
  }
}

function duplicateResponse() {
  return json({ error: compatibilityDuplicateMessage }, 409);
}

export async function GET(request) {
  const page = Number(new URL(request.url).searchParams.get("page") ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) return json({ error: "페이지 번호가 올바르지 않습니다." }, 400);
  try {
    const { db, user } = await getContext();
    if (!user) return json({ error: "로그인한 뒤 저장한 궁합을 확인해 주세요." }, 401);
    if (isPeopleRequest(request)) {
      const people = await listUnifiedCompatibilityPeople(db, user.id);
      return json({ people });
    }
    const { data, error, count } = await db.from(table)
      .select("id, created_at, reading", { count: "exact" }).eq("user_id", user.id)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize);
    if (error) throw error;
    return json({ records: data.slice(0, pageSize), hasMore: data.length > pageSize, total: count, offset: page * pageSize });
  } catch (error) {
    return databaseError(error, isPeopleRequest(request) ? "사주 목록을 불러오지 못했어요." : "저장한 궁합을 불러오지 못했습니다.");
  }
}

export async function POST(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return json({ error: "요청 형식이 올바르지 않습니다." }, 415);
  }
  try {
    const { db, user } = await getContext();
    if (!user) return json({ error: "로그인한 뒤 궁합 결과를 저장해 주세요." }, 401);
    const body = await request.text();
    if (body.length > 32000) return json({ error: "저장할 풀이가 너무 깁니다." }, 413);
    let input;
    try { input = JSON.parse(body); } catch { return json({ error: "요청 형식이 올바르지 않습니다." }, 400); }
    if (isPeopleRequest(request)) {
      const person = normalizeCompatibilityPerson(input);
      if (!person) return json({ error: "저장할 사주 정보가 올바르지 않아요." }, 400);
      const { id, ...profile } = person;
      const { error } = await db.from(peopleTable).upsert({ user_id: user.id, id, profile }, { onConflict: "user_id,id" });
      if (error) throw error;
      return json({ person });
    }
    const checkOnly = new URL(request.url).searchParams.get("kind") === "pair";
    const reading = checkOnly ? null : normalizeSavedCompatibility(input);
    if (!checkOnly && !reading) return json({ error: "궁합 결과 형식이 올바르지 않습니다." }, 400);
    const personIds = checkOnly ? normalizeCompatibilityPair(input?.personIds) : reading.personIds;
    if (checkOnly && !personIds) return json({ error: "궁합 볼 두 사람을 다시 선택해 주세요." }, 400);

    const relationType = checkOnly
      ? (typeof input?.relationType === "string" ? input.relationType.trim() : "")
      : (reading.analysis.relationBadge === "두 사람 궁합" ? "" : reading.analysis.relationBadge.replace(/ 궁합$/, ""));
    const question = checkOnly
      ? (typeof input?.question === "string" ? input.question.replace(/\s+/g, " ").trim().slice(0, 300) : "")
      : (reading.analysis.question ?? "");

    const fingerprint = personIds ? pairFingerprint(personIds, relationType, question) : hash(reading);
    if (personIds) {
      const people = await findUnifiedCompatibilityPeopleByIds(db, user.id, personIds);
      if (people.length !== 2) return json({ error: "등록된 사주 두 사람을 다시 선택해 주세요." }, 400);

      const existing = await findPairReading(db, user.id, fingerprint);
      if (existing) {
        if (!checkOnly && reading.requestId && existing.requestId === reading.requestId) return json({ saved: true });
        return duplicateResponse();
      }
      if (!relationType && !question && await hasLegacyReading(db, user.id, people.map((p) => p.name))) {
        return duplicateResponse();
      }
      if (checkOnly) return json({ available: true });
      if (!reading.requestId) return json({ error: "궁합 요청 번호를 확인할 수 없어요." }, 400);
    }

    const { error } = await db.from(table).upsert({ user_id: user.id, fingerprint, reading }, {
      onConflict: "user_id,fingerprint",
      ignoreDuplicates: true,
    });
    if (error) throw error;
    if (personIds) {
      const saved = await findPairReading(db, user.id, fingerprint);
      if (saved && saved.requestId !== reading.requestId) return duplicateResponse();
      if (!saved) return json({ error: "궁합 결과가 저장되지 않았어요." }, 500);
    }
    return json({ saved: true });
  } catch (error) {
    return databaseError(error, isPeopleRequest(request) ? "사주를 저장하지 못했어요." : "궁합 결과를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
}

async function deleteAllReadings() {
  try {
    const { db, user } = await getContext();
    if (!user) return json({ error: "로그인한 뒤 저장한 궁합을 삭제해 주세요." }, 401);
    const { data: deleted, error } = await db.from(table).delete().eq("user_id", user.id).select("id");
    if (error) throw error;
    const { data: remaining, error: checkError } = await db.from(table).select("id").eq("user_id", user.id).limit(1);
    if (checkError) throw checkError;
    if (remaining.length) return json({ error: "저장한 궁합이 아직 남아 있어요. 궁합 결과 삭제용 SQL을 확인해 주세요." }, 409);
    return json({ deleted: true, count: deleted.length });
  } catch (error) {
    if (error?.code === "42501") return json({ error: "궁합 결과 삭제용 SQL을 Supabase에 적용해 주세요." }, 403);
    return databaseError(error, "저장한 궁합을 삭제하지 못했어요.");
  }
}

export async function DELETE(request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  const people = isPeopleRequest(request);
  if (!people && params.get("all") === "1") return deleteAllReadings();
  const subject = people ? "사주" : "궁합 결과";
  if (!validCompatibilityPersonId(id)) return json({ error: `삭제할 ${subject} 정보를 확인해 주세요.` }, 400);
  try {
    const { db, user } = await getContext();
    if (!user) return json({ error: `로그인한 뒤 ${subject}를 삭제해 주세요.` }, 401);
    const { error } = await db.from(people ? peopleTable : table).delete().eq("user_id", user.id).eq("id", id);
    if (error && !(people && ["42P01", "PGRST205"].includes(error?.code))) throw error;
    return json({ deleted: true });
  } catch (error) {
    if (!people && error?.code === "42501") return json({ error: "궁합 결과 삭제용 SQL을 Supabase에 적용해 주세요." }, 403);
    return databaseError(error, `${subject}를 삭제하지 못했어요.`);
  }
}
