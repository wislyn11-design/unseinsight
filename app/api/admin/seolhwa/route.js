import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/app/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const SERVICE_LABELS = {
  today: "오늘의 운세",
  today_plan: "오늘 일정 점보기",
  saju: "사주총평",
  tojeong: "2027 토정비결",
  wealth: "재물운",
  career: "직업운",
  children: "자녀운",
  compatibility: "궁합",
  oracle: "고민 점괘",
  manseryeok: "만세력",
  general: "일반 상담",
};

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

function toKstDate(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function toKstDateTime(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().replace("T", " ").slice(0, 19);
}

function isMissingRelationOrColumn(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST204" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find")
  );
}

function hasNonEmptyContext(ctx) {
  if (!ctx || typeof ctx !== "object" || Array.isArray(ctx)) return false;
  return Object.keys(ctx).length > 0 && Boolean(ctx.dayPillar || ctx.pillarsLabel || ctx.dayGan);
}

function computeQualityTier(row) {
  const sig = String(row.user_feedback_signal || "none");
  if (sig === "mismatch" || sig === "fact_correction") return "review_needed";
  if (row.is_admin_test) return "admin_test";
  if (row.is_clean_pair && (sig === "confirmed" || sig === "outcome_report")) return "gold";
  if (row.is_clean_pair) return "silver";
  return "excluded";
}

function buildFallbackPairs(messages, sessionMap, adminIdSet) {
  const bySession = new Map();
  for (const m of messages) {
    const sid = String(m.session_id || "");
    if (!sid) continue;
    if (!bySession.has(sid)) bySession.set(sid, []);
    bySession.get(sid).push(m);
  }

  const pairs = [];
  for (const [sid, list] of bySession.entries()) {
    list.sort((a, b) => {
      const ta = Date.parse(a.created_at || "") || 0;
      const tb = Date.parse(b.created_at || "") || 0;
      if (ta !== tb) return ta - tb;
      const ra = a.role === "user" ? 0 : 1;
      const rb = b.role === "user" ? 0 : 1;
      return ra - rb;
    });

    const sess = sessionMap.get(sid) || {};
    for (let i = 0; i < list.length - 1; i += 1) {
      const u = list[i];
      const a = list[i + 1];
      if (u.role !== "user" || a.role !== "seolhwa") continue;
      const isAdmin = adminIdSet.has(String(u.user_id || ""));
      const sig = String(u.user_feedback_signal || "none");
      const question = String(u.content || "");
      const reason = String(a.reason || "");
      const dayPillar = String(u.day_pillar || a.day_pillar || "");
      const isClean =
        question.trim().length >= 5 &&
        dayPillar.trim().length > 0 &&
        reason.trim().length > 0 &&
        sig !== "mismatch" &&
        sig !== "fact_correction";
      const sajuContext = hasNonEmptyContext(u.saju_context)
        ? u.saju_context
        : hasNonEmptyContext(a.saju_context)
          ? a.saju_context
          : {};

      const item = {
        message_id: u.id,
        reply_id: a.id,
        session_id: sid,
        user_id: u.user_id,
        saju_chart_id: u.saju_chart_id || "",
        created_at: u.created_at,
        is_admin_test: isAdmin,
        service_key: String(u.service_key || "general"),
        topic_category: String(u.topic_category || "일상·운세"),
        emotion_tag: String(u.emotion_tag || "궁금"),
        day_pillar: dayPillar,
        age_group: String(u.age_group || "미상"),
        gender: String(u.gender || "미지정"),
        saju_context: sajuContext,
        user_feedback_signal: sig,
        extracted_trait_memo: String(u.extracted_trait_memo || ""),
        personal_memory: String(sess.personal_memory || ""),
        question,
        answer_headline: String(a.headline || ""),
        answer: String(a.content || ""),
        reason,
        is_clean_pair: isClean,
      };
      item.quality_tier = computeQualityTier(item);
      pairs.push(item);
    }
  }

  pairs.sort((a, b) => (Date.parse(b.created_at || "") || 0) - (Date.parse(a.created_at || "") || 0));
  return pairs;
}

function csvCell(val) {
  const s = String(val ?? "").replace(/\r\n/g, "\n");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function aggregateBy(rows, getter, labeler = (k) => k) {
  const map = new Map();
  for (const r of rows) {
    const key = String(getter(r) || "미분류").trim() || "미분류";
    const cur = map.get(key) || {
      key,
      label: labeler(key),
      total: 0,
      confirmed: 0,
      outcome: 0,
      reviewNeeded: 0,
    };
    cur.total += 1;
    const sig = String(r.user_feedback_signal || "none");
    if (sig === "confirmed") cur.confirmed += 1;
    if (sig === "outcome_report") cur.outcome += 1;
    if (sig === "mismatch" || sig === "fact_correction") cur.reviewNeeded += 1;
    map.set(key, cur);
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export async function GET(request) {
  try {
    const { supabase, error } = await requireAdmin();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const daysParam = (searchParams.get("days") || "all").trim();
    const rawStart = (searchParams.get("startDate") || "").trim();
    const rawEnd = (searchParams.get("endDate") || "").trim();
    const excludeAdmin = searchParams.get("excludeAdmin") === "1";
    const serviceFilter = (searchParams.get("serviceKey") || "all").trim();
    const signalFilter = (searchParams.get("signal") || "all").trim();
    const tierFilter = (searchParams.get("tier") || "all").trim();
    const queryText = (searchParams.get("q") || "").trim().toLowerCase();
    const format = (searchParams.get("format") || "json").trim().toLowerCase();
    const exportScope = (searchParams.get("scope") || "filtered").trim().toLowerCase();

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

    // [1] 관리자 ID 목록 + 최근 세션 조회
    const [{ data: adminRows }, sessionsRes] = await Promise.all([
      db.from("consult_admins").select("user_id"),
      (async () => {
        let res = await db
          .from("seolhwa_chat_sessions")
          .select("id, user_id, saju_chart_id, last_service_key, rolling_summary, personal_memory, last_checkin_at, message_count, is_active, updated_at")
          .order("updated_at", { ascending: false })
          .limit(80);
        if (res.error && isMissingRelationOrColumn(res.error)) {
          res = await db
            .from("seolhwa_chat_sessions")
            .select("id, user_id, saju_chart_id, last_service_key, rolling_summary, message_count, is_active, updated_at")
            .order("updated_at", { ascending: false })
            .limit(80);
        }
        return res;
      })(),
    ]);

    const adminIdSet = new Set((adminRows || []).map((r) => String(r.user_id || "")));
    const sessionRows = Array.isArray(sessionsRes?.data) ? sessionsRes.data : [];
    const sessionMap = new Map(sessionRows.map((s) => [String(s.id), s]));

    // [2] 정제 뷰(seolhwa_training_pairs_v) 우선 조회, 미생성 시 원본 테이블 폴백 페어링
    let viewReady = true;
    let sajuContextReady = true;
    let allPairs = [];

    let viewQuery = db
      .from("seolhwa_training_pairs_v")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(2000);
    if (sinceIso) viewQuery = viewQuery.gte("created_at", sinceIso);
    if (untilIso) viewQuery = viewQuery.lte("created_at", untilIso);

    const viewRes = await viewQuery;
    if (!viewRes.error && Array.isArray(viewRes.data)) {
      allPairs = viewRes.data.map((r) => ({
        ...r,
        saju_context: r.saju_context && typeof r.saju_context === "object" ? r.saju_context : {},
        is_admin_test: Boolean(r.is_admin_test || adminIdSet.has(String(r.user_id || ""))),
      }));
    } else {
      viewReady = false;
      let msgQuery = db
        .from("seolhwa_chat_messages")
        .select("id, session_id, user_id, saju_chart_id, role, headline, content, reason, service_key, topic_category, emotion_tag, day_pillar, age_group, gender, user_feedback_signal, extracted_trait_memo, saju_context, created_at")
        .order("created_at", { ascending: false })
        .limit(4000);
      if (sinceIso) msgQuery = msgQuery.gte("created_at", sinceIso);
      if (untilIso) msgQuery = msgQuery.lte("created_at", untilIso);

      let msgRes = await msgQuery;
      if (msgRes.error && isMissingRelationOrColumn(msgRes.error)) {
        sajuContextReady = false;
        let fallbackQ = db
          .from("seolhwa_chat_messages")
          .select("id, session_id, user_id, saju_chart_id, role, headline, content, reason, service_key, topic_category, emotion_tag, day_pillar, age_group, gender, user_feedback_signal, extracted_trait_memo, created_at")
          .order("created_at", { ascending: false })
          .limit(4000);
        if (sinceIso) fallbackQ = fallbackQ.gte("created_at", sinceIso);
        if (untilIso) fallbackQ = fallbackQ.lte("created_at", untilIso);
        msgRes = await fallbackQ;
      }
      if (msgRes.error) {
        throw new Error(msgRes.error.message || "설화 대화 데이터를 불러오지 못했습니다.");
      }
      allPairs = buildFallbackPairs(msgRes.data || [], sessionMap, adminIdSet);
    }

    // [3] 관리자 테스트 제외 토글 기준 통계 베이스
    const adminTestPairs = allPairs.filter((r) => r.is_admin_test).length;
    const realPairs = allPairs.length - adminTestPairs;
    const scopedBase = excludeAdmin ? allPairs.filter((r) => !r.is_admin_test) : allPairs;

    // [4] 세부 필터 적용 (목록 · 내보내기용)
    const filtered = scopedBase.filter((r) => {
      if (serviceFilter !== "all" && r.service_key !== serviceFilter) return false;
      if (signalFilter === "review_needed") {
        if (r.user_feedback_signal !== "mismatch" && r.user_feedback_signal !== "fact_correction") {
          return false;
        }
      } else if (signalFilter !== "all" && r.user_feedback_signal !== signalFilter) {
        return false;
      }
      if (tierFilter === "trainable") {
        if (r.quality_tier !== "gold" && r.quality_tier !== "silver") return false;
      } else if (tierFilter !== "all" && r.quality_tier !== tierFilter) {
        return false;
      }
      if (queryText) {
        const hay = [
          r.question,
          r.answer_headline,
          r.answer,
          r.reason,
          r.day_pillar,
          r.topic_category,
          r.emotion_tag,
          r.extracted_trait_memo,
          r.personal_memory,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(queryText)) return false;
      }
      return true;
    });

    // [5] JSONL / CSV 다운로드 요청 처리
    if (format === "jsonl") {
      const targetRows =
        exportScope === "trainable"
          ? allPairs.filter((r) => r.quality_tier === "gold" || r.quality_tier === "silver")
          : filtered;

      const lines = targetRows.map((r) =>
        JSON.stringify({
          kst_time: toKstDateTime(r.created_at),
          service_key: r.service_key,
          topic_category: r.topic_category,
          emotion_tag: r.emotion_tag,
          quality_tier: r.quality_tier,
          feedback_signal: r.user_feedback_signal,
          day_pillar: r.day_pillar,
          age_group: r.age_group,
          gender: r.gender,
          saju_context: r.saju_context || {},
          extracted_trait_memo: r.extracted_trait_memo || "",
          question: r.question,
          answer_headline: r.answer_headline || "",
          answer: r.answer,
          reason: r.reason || "",
        }),
      );
      const stamp = todayKst.replace(/-/g, "");
      const filename = `seolhwa-${exportScope === "trainable" ? "training" : "filtered"}-${stamp}.jsonl`;
      return new Response(lines.join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (format === "csv") {
      const headers = [
        "시각(KST)",
        "등급",
        "테스트여부",
        "메뉴",
        "주제",
        "감정",
        "반응신호",
        "일주",
        "연령대",
        "성별",
        "추출성향메모",
        "질문",
        "답변헤드라인",
        "설화답변",
        "명리근거",
        "원국스냅샷JSON",
      ];
      const csvLines = [
        headers.map(csvCell).join(","),
        ...filtered.map((r) =>
          [
            toKstDateTime(r.created_at),
            r.quality_tier,
            r.is_admin_test ? "관리자테스트" : "일반회원",
            SERVICE_LABELS[r.service_key] || r.service_key,
            r.topic_category,
            r.emotion_tag,
            r.user_feedback_signal,
            r.day_pillar,
            r.age_group,
            r.gender,
            r.extracted_trait_memo,
            r.question,
            r.answer_headline,
            r.answer,
            r.reason,
            hasNonEmptyContext(r.saju_context) ? JSON.stringify(r.saju_context) : "",
          ]
            .map(csvCell)
            .join(","),
        ),
      ];
      const stamp = todayKst.replace(/-/g, "");
      return new Response("\uFEFF" + csvLines.join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="seolhwa-chats-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // [6] 요약 지표 및 GIGO 품질 계산
    const tiers = { gold: 0, silver: 0, review_needed: 0, admin_test: 0, excluded: 0 };
    const signals = {
      confirmed: 0,
      partial: 0,
      mismatch: 0,
      fact_correction: 0,
      outcome_report: 0,
      none: 0,
    };
    const sessionIdSet = new Set();
    const userIdSet = new Set();
    let hasDayPillar = 0;
    let hasReason = 0;
    let hasSajuContext = 0;
    let shortNoiseCount = 0;
    let traitMemoCount = 0;
    const dailyMap = new Map();

    for (const r of scopedBase) {
      if (tiers[r.quality_tier] !== undefined) tiers[r.quality_tier] += 1;
      if (signals[r.user_feedback_signal] !== undefined) {
        signals[r.user_feedback_signal] += 1;
      } else {
        signals.none += 1;
      }
      if (r.session_id) sessionIdSet.add(r.session_id);
      if (r.user_id) userIdSet.add(r.user_id);
      if (String(r.day_pillar || "").trim()) hasDayPillar += 1;
      if (String(r.reason || "").trim()) hasReason += 1;
      if (hasNonEmptyContext(r.saju_context)) hasSajuContext += 1;
      if (String(r.question || "").trim().length < 5) shortNoiseCount += 1;
      if (String(r.extracted_trait_memo || "").trim()) traitMemoCount += 1;

      const dKey = toKstDate(r.created_at);
      if (dKey) {
        const cur = dailyMap.get(dKey) || { date: dKey, turns: 0, confirmed: 0, reviewNeeded: 0 };
        cur.turns += 1;
        if (r.user_feedback_signal === "confirmed" || r.user_feedback_signal === "outcome_report") {
          cur.confirmed += 1;
        }
        if (r.user_feedback_signal === "mismatch" || r.user_feedback_signal === "fact_correction") {
          cur.reviewNeeded += 1;
        }
        dailyMap.set(dKey, cur);
      }
    }

    const total = scopedBase.length;
    const pct = (n) => (total > 0 ? Math.round((n * 1000) / total) / 10 : 0);

    const sessions = sessionRows
      .map((s) => ({
        id: s.id,
        user_id: s.user_id,
        is_admin_test: adminIdSet.has(String(s.user_id || "")),
        last_service_key: s.last_service_key || "general",
        last_service_label: SERVICE_LABELS[s.last_service_key] || s.last_service_key || "일반 상담",
        message_count: Number(s.message_count || 0),
        personal_memory: String(s.personal_memory || ""),
        rolling_summary: String(s.rolling_summary || ""),
        last_checkin_at: s.last_checkin_at || null,
        updated_at: s.updated_at || null,
      }))
      .filter((s) => (!excludeAdmin ? true : !s.is_admin_test))
      .slice(0, 40);

    return Response.json({
      success: true,
      range: { days: daysParam, startDate, endDate },
      status: {
        viewReady,
        sajuContextReady,
        usedServiceRole,
      },
      summary: {
        totalPairs: total,
        allPairsCount: allPairs.length,
        realPairs,
        adminTestPairs,
        filteredCount: filtered.length,
        uniqueSessions: sessionIdSet.size,
        uniqueUsers: userIdSet.size,
        tiers,
        signals,
        gigo: {
          dayPillarCount: hasDayPillar,
          dayPillarRate: pct(hasDayPillar),
          reasonCount: hasReason,
          reasonRate: pct(hasReason),
          sajuContextCount: hasSajuContext,
          sajuContextRate: pct(hasSajuContext),
          shortNoiseCount,
          traitMemoCount,
        },
      },
      breakdowns: {
        byService: aggregateBy(scopedBase, (r) => r.service_key, (k) => SERVICE_LABELS[k] || k),
        byTopic: aggregateBy(scopedBase, (r) => r.topic_category),
        byEmotion: aggregateBy(scopedBase, (r) => r.emotion_tag),
        byDayPillar: aggregateBy(
          scopedBase.filter((r) => String(r.day_pillar || "").trim()),
          (r) => r.day_pillar,
        ).slice(0, 15),
        dailyTrend: Array.from(dailyMap.values())
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(-30),
      },
      items: filtered.slice(0, 150).map((r) => ({
        ...r,
        service_label: SERVICE_LABELS[r.service_key] || r.service_key || "일반 상담",
      })),
      sessions,
    });
  } catch (err) {
    console.error("관리자 설화 통계 API 오류:", err);
    return Response.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "설화 상담 데이터를 불러오지 못했습니다.",
      },
      { status: 500 },
    );
  }
}
