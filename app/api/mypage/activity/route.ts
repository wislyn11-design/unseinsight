import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

type ReadingItem = {
  key: string;
  id: string;
  chartId: string;
  profileName: string;
  relationLabel: string;
  serviceLabel: string;
  category: string;
  title: string;
  href: string;
  needsChartSwitch: boolean;
  createdAt: string;
};

type CompatibilityItem = {
  id: string;
  names: string[];
  relationBadge: string;
  score: number | null;
  headline: string;
  createdAt: string;
};

type OracleItem = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  href: string;
};

type ConsultationItem = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  href: string;
};

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function classifyInterpretation(row: {
  saju_chart_id: string;
  interpretation_type: string | null;
  period_key: string | null;
}) {
  const periodKey = String(row.period_key || "");
  const type = String(row.interpretation_type || "");

  if (type === "daily") {
    return {
      dedupKey: `daily:${row.saju_chart_id}:${periodKey}`,
      serviceLabel: periodKey ? `오늘의 운세 (${periodKey})` : "오늘의 운세",
      category: "오늘의 운세",
      href: "/fortune/today",
      needsChartSwitch: true,
    };
  }
  if (periodKey.startsWith("lifetime:children")) {
    return {
      dedupKey: `children:${row.saju_chart_id}`,
      serviceLabel: "우리 아이 사주",
      category: "자녀운",
      href: "/fortune/children",
      needsChartSwitch: false,
    };
  }
  if (periodKey.startsWith("lifetime:wealth")) {
    return {
      dedupKey: `wealth:${row.saju_chart_id}`,
      serviceLabel: "평생 재물사주",
      category: "재물운",
      href: "/fortune/wealth",
      needsChartSwitch: true,
    };
  }
  if (periodKey.startsWith("yearly:tojeong:")) {
    const yearMatch = periodKey.match(/yearly:tojeong:(\d{4})/);
    const year = yearMatch?.[1] || "2027";
    return {
      dedupKey: `tojeong:${row.saju_chart_id}:${year}`,
      serviceLabel: `${year}년 토정비결`,
      category: "토정비결",
      href: "/fortune/tojeong/2027",
      needsChartSwitch: true,
    };
  }
  return {
    dedupKey: `saju:${row.saju_chart_id}`,
    serviceLabel: "사주총평",
    category: "사주총평",
    href: "/fortune/saju",
    needsChartSwitch: true,
  };
}

function pickString(record: Record<string, unknown>, keys: string[], fallback = "") {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return fallback;
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return json({ success: false, error: "로그인이 필요합니다." }, 401);
    }

    // 1. 차트 ID -> 인물 이름/관계 매핑
    const chartMetaMap = new Map<string, { profileName: string; relationLabel: string }>();
    try {
      const { data: charts } = await supabase
        .from("saju_charts")
        .select("id, chart_data, birth_profiles(profile_name, is_primary, profile_kind)")
        .eq("user_id", user.id);

      for (const row of charts || []) {
        const profile = Array.isArray(row.birth_profiles)
          ? row.birth_profiles[0]
          : row.birth_profiles;
        const chartObj = (row.chart_data as any)?.chart || row.chart_data || {};
        const isPrimary = Boolean(profile?.is_primary);
        const rawLabel =
          typeof chartObj?.relationLabel === "string" ? chartObj.relationLabel.trim() : "";
        const relationLabel =
          rawLabel || (isPrimary ? "본인" : profile?.profile_kind === "child" ? "자녀" : "가족·지인");
        chartMetaMap.set(String(row.id), {
          profileName: String(profile?.profile_name || "내 사주"),
          relationLabel,
        });
      }
    } catch (err) {
      console.warn("마이페이지 차트 매핑 조회 건너뜀:", err);
    }

    // 2~5. 열람 완료 풀이 / 저장한 궁합 / 고민 점괘 / 1:1 상담 병렬 조회
    const [readings, compatibility, oracle, consultations] = await Promise.all([
      // [A] 열람 완료한 AI 풀이 목록 (중복 섹션 정리)
      (async (): Promise<ReadingItem[]> => {
        try {
          const { data, error } = await supabase
            .from("saju_interpretations")
            .select("id, saju_chart_id, interpretation_type, period_key, title, created_at")
            .eq("user_id", user.id)
            .eq("generation_status", "completed")
            .order("created_at", { ascending: false })
            .limit(80);
          if (error || !Array.isArray(data)) return [];

          const seen = new Set<string>();
          const items: ReadingItem[] = [];

          for (const row of data) {
            const chartId = String(row.saju_chart_id || "");
            if (!chartId) continue;
            const info = classifyInterpretation({
              saju_chart_id: chartId,
              interpretation_type: row.interpretation_type,
              period_key: row.period_key,
            });
            if (seen.has(info.dedupKey)) continue;
            seen.add(info.dedupKey);

            const meta = chartMetaMap.get(chartId) || {
              profileName: "저장된 사주",
              relationLabel: "사주",
            };
            items.push({
              key: info.dedupKey,
              id: String(row.id),
              chartId,
              profileName: meta.profileName,
              relationLabel: meta.relationLabel,
              serviceLabel: info.serviceLabel,
              category: info.category,
              title: String(row.title || info.serviceLabel),
              href: info.href,
              needsChartSwitch: info.needsChartSwitch,
              createdAt: String(row.created_at || ""),
            });
          }
          return items.slice(0, 30);
        } catch {
          return [];
        }
      })(),

      // [B] 저장한 궁합 목록
      (async (): Promise<CompatibilityItem[]> => {
        try {
          const { data, error } = await supabase
            .from("fortune_compatibility_readings")
            .select("id, created_at, reading")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(20);
          if (error || !Array.isArray(data)) return [];

          return data.map((row: any) => {
            const reading = row?.reading || {};
            const analysis = reading?.analysis || {};
            const names = Array.isArray(reading?.names)
              ? reading.names.map((n: unknown) => String(n || "")).filter(Boolean)
              : [];
            return {
              id: String(row.id),
              names,
              relationBadge: String(analysis.relationBadge || "두 사람 궁합"),
              score: Number.isFinite(Number(analysis.score)) ? Number(analysis.score) : null,
              headline: String(analysis.headline || ""),
              createdAt: String(row.created_at || ""),
            };
          });
        } catch {
          return [];
        }
      })(),

      // [C] 고민 점괘 기록
      (async (): Promise<OracleItem[]> => {
        try {
          const { data, error } = await supabase
            .from("oracle_readings")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(15);
          if (error || !Array.isArray(data)) return [];

          return data.map((raw) => {
            const row = raw as Record<string, unknown>;
            const id = String(row.id || "");
            const title = pickString(
              row,
              ["question", "concern", "title", "topic", "summary", "headline"],
              "고민 점괘 풀이",
            );
            const status = pickString(row, ["status", "generation_status"], "completed");
            const createdAt = pickString(row, ["created_at", "updated_at"], "");
            return {
              id,
              title,
              status,
              createdAt,
              href: id ? `/fortune/oracle/history/${id}` : "/fortune/oracle/history",
            };
          });
        } catch {
          return [];
        }
      })(),

      // [D] 1:1 운세상담 내역
      (async (): Promise<ConsultationItem[]> => {
        try {
          const { data, error } = await supabase
            .from("dosa_chat_rooms")
            .select("*")
            .eq("customer_id", user.id)
            .order("created_at", { ascending: false })
            .limit(15);
          if (error || !Array.isArray(data)) return [];

          return data.map((raw) => {
            const row = raw as Record<string, unknown>;
            const id = String(row.id || "");
            const title = pickString(
              row,
              ["title", "topic", "subject", "category", "room_type"],
              "1:1 운세상담",
            );
            const status = pickString(row, ["status"], "waiting");
            const createdAt = pickString(row, ["updated_at", "created_at"], "");
            return {
              id,
              title,
              status,
              createdAt,
              href: "/consult/general",
            };
          });
        } catch {
          return [];
        }
      })(),
    ]);

    return json({
      success: true,
      readings,
      compatibility,
      oracle,
      consultations,
    });
  } catch (error) {
    console.error("GET /api/mypage/activity 오류:", error);
    return json(
      { success: false, error: "마이페이지 활동 내역을 불러오지 못했습니다." },
      500,
    );
  }
}