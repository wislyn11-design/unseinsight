import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

function extractSajuTraits(sajuData: any): string {
  if (!sajuData?.found || !sajuData?.chart) return "";
  const ch = sajuData.chart;
  const parts: string[] = [];
  if (ch.day?.gan && ch.day?.ji) {
    parts.push(`일주 ${ch.day.gan}${ch.day.ji}`);
  }
  if (ch.month?.ji) {
    parts.push(`월지 ${ch.month.ji}`);
  }
  if (ch.year?.gan && ch.year?.ji) {
    parts.push(`년주 ${ch.year.gan}${ch.year.ji}`);
  }
  return parts.join(" · ");
}

function parseJsonSafe(raw: string): any[] {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned);
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed?.items)) return parsed.items;
  return [];
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const roomId = String(body?.roomId || "").trim();
    const since = body?.since ? String(body.since) : null;

    if (!roomId) {
      return NextResponse.json(
        { success: false, error: "roomId가 필요합니다." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "로그인이 필요합니다." },
        { status: 401 },
      );
    }

    const [ctxRes, sajuRes] = await Promise.all([
      supabase.rpc("consult_get_ai_context", {
        p_room: roomId,
        p_since: since,
        p_limit: 60,
      }),
      supabase.rpc("consult_customer_saju", {
        p_room: roomId,
      }),
    ]);

    if (ctxRes.error) {
      return NextResponse.json(
        { success: false, error: ctxRes.error.message },
        { status: 403 },
      );
    }

    const ctx = ctxRes.data as any;
    const room = ctx?.room;
    const adviser = ctx?.adviser;
    const messages = Array.isArray(ctx?.messages) ? ctx.messages : [];

    if (user.id !== room?.adviser_id) {
      return NextResponse.json(
        { success: false, error: "담당 도사님만 상담 지식을 저장할 수 있습니다." },
        { status: 403 },
      );
    }

    const customerMsgs = messages.filter((m: any) => m.sender_id !== room.adviser_id);
    const adviserMsgs = messages.filter((m: any) => m.sender_id === room.adviser_id);

    if (customerMsgs.length === 0 || adviserMsgs.length === 0) {
      return NextResponse.json({
        success: true,
        savedCount: 0,
        reason: "저장할 질의응답 대화가 충분하지 않습니다.",
      });
    }

    const sajuTraits = extractSajuTraits(sajuRes.data);
    const transcript = messages
      .map(
        (m: any) =>
          `${m.sender_id === room.adviser_id ? "[도사님]" : "[고객]"}: ${m.body}`,
      )
      .join("\n");

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    let extractedItems: Array<{
      category: string;
      saju_traits?: string;
      question_summary: string;
      adviser_answer: string;
    }> = [];

    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const prompt = [
          "다음 1:1 사주 상담 대화에서 향후 유사 질문 자동답변에 재사용할 수 있는 핵심 Q&A 쌍을 1~3개 추출해 JSON 배열로만 반환하세요.",
          "",
          "필수 규칙:",
          "1. 고객 실명, 전화번호, 계좌번호, 정확한 생년월일 숫자, 직장명·주소 등 개인식별정보(PII)는 모두 제거하고 일반화하세요.",
          "2. '안녕하세요', '감사합니다', '네 알겠습니다' 같은 단순 인사나 짧은 추임새는 절대 포함하지 마세요.",
          "3. 도사님의 실제 말투와 명리학적 풀이 핵심을 최대한 살려 adviser_answer에 정리하세요.",
          "4. category는 다음 중 하나로 지정하세요: 종합사주, 재물·사업, 직업·이직, 연애·궁합, 자녀·가정, 토정·신년, 건강·기타",
          "5. 출력 형식은 반드시 순수 JSON 배열만 출력하세요:",
          '[{"category":"재물·사업","saju_traits":"정화 일간 · 화기 강세","question_summary":"...","adviser_answer":"..."}]',
          "추출할 유의미한 상담 내용이 없으면 빈 배열 []을 반환하세요.",
          "",
          `참고 사주 특징(비식별): ${sajuTraits || "없음"}`,
          "",
          "=== 상담 대화 ===",
          transcript.slice(0, 12000),
        ].join("\n");

        const response = await ai.models.generateContent({
          model: MODEL,
          contents: prompt,
          config: {
            temperature: 0.2,
            ...(MODEL.includes("gemini-2.5-flash")
              ? { thinkingConfig: { thinkingBudget: 0 } }
              : {}),
          },
        });

        extractedItems = parseJsonSafe(response.text || "[]");
      } catch (aiErr) {
        console.warn("지식 추출 Gemini 파싱 폴백:", aiErr);
      }
    }

    // Gemini 추출이 비어있고 실질 대화가 충분히 긴 경우에만 안전 폴백(최소 30자 이상)
    if (extractedItems.length === 0) {
      const longQ = customerMsgs.map((m: any) => m.body).join(" ").trim();
      const longA = adviserMsgs.map((m: any) => m.body).join("\n").trim();
      if (longQ.length >= 15 && longA.length >= 30) {
        extractedItems = [
          {
            category: "종합사주",
            saju_traits: sajuTraits,
            question_summary: longQ.slice(0, 500),
            adviser_answer: longA.slice(0, 1500),
          },
        ];
      }
    }

    const validRows = extractedItems
      .filter(
        (item) =>
          item &&
          typeof item.question_summary === "string" &&
          typeof item.adviser_answer === "string" &&
          item.question_summary.trim().length >= 6 &&
          item.adviser_answer.trim().length >= 12,
      )
      .slice(0, 3)
      .map((item) => ({
        room_id: room.id,
        adviser_id: room.adviser_id,
        consult_channel: adviser?.consult_channel || "general",
        category: String(item.category || "종합사주").slice(0, 30),
        saju_traits: String(item.saju_traits || sajuTraits || "").slice(0, 200),
        question_summary: item.question_summary.trim().slice(0, 1000),
        adviser_answer: item.adviser_answer.trim().slice(0, 3000),
        // VIP('dosa')는 기본 비공유 격리, 일반 도사님은 설정(기본 true)에 따라 통합 학습 풀 참여
        share_pool:
          adviser?.consult_channel === "dosa"
            ? false
            : Boolean(adviser?.share_knowledge_pool ?? true),
        status: "active",
      }));

    if (validRows.length === 0) {
      return NextResponse.json({
        success: true,
        savedCount: 0,
      });
    }

    const { error: insertErr } = await supabase
      .from("dosa_knowledge_base")
      .insert(validRows);

    if (insertErr) {
      return NextResponse.json(
        { success: false, error: insertErr.message },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      savedCount: validRows.length,
    });
  } catch (err) {
    console.error("POST /api/consult/archive-knowledge 오류:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "상담 지식 저장 중 오류가 발생했습니다.",
      },
      { status: 500 },
    );
  }
}
