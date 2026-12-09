import { createHash } from "node:crypto";
import { createClient } from "@/app/lib/supabase/server";
import { normalizeSavedCompatibility } from "@/app/lib/fortune/compatibility-history.js";

const pageSize = 20;
const table = "fortune_compatibility_readings";

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function getContext() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  return { db, user };
}

export async function GET(request) {
  const page = Number(new URL(request.url).searchParams.get("page") ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) return json({ error: "페이지 번호가 올바르지 않습니다." }, 400);
  try {
    const { db, user } = await getContext();
    if (!user) return json({ error: "로그인한 뒤 저장한 궁합을 확인해 주세요." }, 401);
    const { data, error } = await db.from(table)
      .select("id, created_at, reading").eq("user_id", user.id)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize);
    if (error) throw error;
    return json({ records: data.slice(0, pageSize), hasMore: data.length > pageSize });
  } catch {
    return json({ error: "저장한 궁합을 불러오지 못했습니다." }, 500);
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
    if (body.length > 24000) return json({ error: "저장할 풀이가 너무 깁니다." }, 413);
    let input;
    try { input = JSON.parse(body); } catch { return json({ error: "요청 형식이 올바르지 않습니다." }, 400); }
    const reading = normalizeSavedCompatibility(input);
    if (!reading) return json({ error: "궁합 결과 형식이 올바르지 않습니다." }, 400);
    const fingerprint = createHash("sha256").update(JSON.stringify(reading)).digest("hex");
    const { error } = await db.from(table).upsert({ user_id: user.id, fingerprint, reading }, {
      onConflict: "user_id,fingerprint",
      ignoreDuplicates: true,
    });
    if (error) throw error;
    return json({ saved: true });
  } catch {
    return json({ error: "궁합 결과를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 500);
  }
}
