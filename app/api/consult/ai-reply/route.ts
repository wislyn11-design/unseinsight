import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/app/lib/supabase/server";

export const dynamic = "force-dynamic";

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

function formatSajuSummaryForPrompt(sajuData: any): string {
  if (!sajuData?.found || !sajuData?.chart) {
    return "고객의 저장된 만세력 정보가 아직 없습니다. 필요 시 생년월일시 입력을 부드럽게 안내하세요.";
  }

  const bp = sajuData.birthProfile || {};
  const ch = sajuData.chart || {};
  const p = (pillar: any) =>
    pillar?.gan && pillar?.ji ? `${pillar.gan}${pillar.ji}` : "미상";

  const lines = [
    `- 이름/호칭: ${bp.profileName || "고객"}`,
    `- 성별: ${bp.gender === "female" ? "여성" : bp.gender === "male" ? "남성" : bp.gender || "미상"}`,
    `- 생년월일시: ${bp.calendarType === "lunar" ? "음력" : "양력"} ${bp.birthDate || "미상"} ${bp.birthTime || "(시간 미상)"}${bp.isLeapMonth ? " (윤달)" : ""}`,
    `- 사주 원국 4주: 년주(${p(ch.year)}) · 월주(${p(ch.month)}) · 일주(${p(ch.day)}) · 시주(${p(ch.hour)})`,
  ];

  if (ch.ohaeng && typeof ch.ohaeng === "object") {
    lines.push(`- 오행 정보: ${JSON.stringify(ch.ohaeng)}`);
  }
  if (ch.daewoon || ch.daeun) {
    lines.push(`- 대운 참고: ${JSON.stringify(ch.daewoon || ch.daeun).slice(0, 400)}`);
  }

  return lines.join("\n");
}

function selectRelevantKnowledge(knowledgeList: any[], latestQuestion: string) {
  if (!Array.isArray(knowledgeList) || knowledgeList.length === 0) return [];
  const tokens = latestQuestion
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  const scored = knowledgeList.map((item) => {
    const hay = `${item.category || ""} ${item.saju_traits || ""} ${item.question_summary || ""} ${item.adviser_answer || ""}`;
    let score = item.is_own ? 3 : 1;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 2;
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 5).map((s) => s.item);
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const roomId = String(body?.roomId || "").trim();
    const mode = body?.mode === "auto" ? "auto" : "draft";

    if (!roomId) {
      return NextResponse.json(
        { success: false, error: "roomId가 필요합니다." },
        { status: 400 },
      );
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "GEMINI_API_KEY 환경변수가 설정되지 않았습니다." },
        { status: 500 },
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
        p_limit: 24,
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
    const knowledge = Array.isArray(ctx?.knowledge) ? ctx.knowledge : [];
    const isStaff = user.id === room?.adviser_id;

    // auto 모드 안전 검증
    if (mode === "auto") {
      if (!isStaff && adviser?.ai_mode !== "auto") {
        return NextResponse.json(
          { success: false, error: "현재 도사님이 AI 자동답변 모드가 아닙니다." },
          { status: 403 },
        );
      }
      // 이미 마지막 메시지가 도사님 답변이면 중복 자동응답 방지
      const lastMsg = messages[messages.length - 1];
      if (!lastMsg || lastMsg.sender_id === room?.adviser_id) {
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: "이미 답변이 완료되었거나 고객 질문이 없습니다.",
        });
      }
    } else if (!isStaff) {
      return NextResponse.json(
        { success: false, error: "AI 초안 생성은 담당 도사님만 사용할 수 있습니다." },
        { status: 403 },
      );
    }

    const latestCustomerMsg =
      [...messages].reverse().find((m: any) => m.sender_id !== room?.adviser_id)?.body || "";

    const matchedKnowledge = selectRelevantKnowledge(knowledge, latestCustomerMsg);

    const knowledgeBlock =
      matchedKnowledge.length > 0
        ? matchedKnowledge
            .map(
              (k: any, idx: number) =>
                `[참고사례 ${idx + 1} · ${k.is_own ? "본인 과거 답변" : "통합 명리 DB"} · ${k.category}]\n` +
                `- 사주특징: ${k.saju_traits || "공통"}\n` +
                `- 질문요지: ${k.question_summary}\n` +
                `- 도사님 풀이: ${k.adviser_answer}`,
            )
            .join("\n\n")
        : "아직 축적된 과거 상담 사례가 없습니다. 정통 명리학 원리와 고객 만세력을 바탕으로 차분하고 현실적으로 답하세요.";

    const conversationText =
      messages.length > 0
        ? messages
            .slice(-16)
            .map(
              (m: any) =>
                `${m.sender_id === room?.adviser_id ? `[도사님(${adviser?.display_name})]` : "[고객]"}: ${m.body}`,
            )
            .join("\n")
        : "(아직 대화가 없습니다. 첫 인사 및 만세력 핵심 특징을 짧게 안내해 주세요.)";

    const isVipChannel = adviser?.consult_channel === "dosa";
    const systemPrompt = [
      `당신은 운세인사이트의 명리 상담 전문가 '${adviser?.display_name || "도사님"}'입니다.`,
      isVipChannel
        ? "당신은 VIP 전담 도사님입니다. 과거 본인의 실제 답변 사례가 있다면 그 말투·해석 관점·온도를 최우선으로 일관되게 따르세요."
        : "고객의 고민에 공감하되, 과장이나 겁주기 없이 만세력 원국에 근거한 명확하고 현실적인 조언을 드리세요.",
      adviser?.ai_persona ? `도사님 고유 상담 스타일: ${adviser.ai_persona}` : "",
      "규칙:",
      "1. 1:1 메신저 대화이므로 마크다운 기호(#, **, * 목록)를 남발하지 말고, 자연스러운 한국어 대화체 2~4문단(약 250~550자)으로 답변하세요.",
      "2. 고객의 저장된 만세력(일간·사주 원국)을 자연스럽게 근거로 언급해 신뢰감을 주세요.",
      "3. 단정적인 공포 유발(큰 화를 입는다 등)이나 의료·법률 단정은 피하고, 시기와 현실적 대응 방향을 제시하세요.",
      "4. 대화 마지막에 고객이 이어서 묻고 싶을 만한 짧은 확인 질문 1문장을 자연스럽게 덧붙여 주세요.",
    ]
      .filter(Boolean)
      .join("\n");

    const userPrompt = [
      "=== 고객 만세력 정보 ===",
      formatSajuSummaryForPrompt(sajuRes.data),
      "",
      "=== 과거 상담 참고 지식 DB ===",
      knowledgeBlock,
      "",
      "=== 현재 1:1 상담 대화 내역 ===",
      conversationText,
      "",
      "위 맥락을 바탕으로 고객에게 보낼 도사님의 다음 답변만 작성해 주세요.",
    ].join("\n");

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.55,
        ...(MODEL.includes("gemini-2.5-flash")
          ? { thinkingConfig: { thinkingBudget: 0 } }
          : {}),
      },
    });

    const replyText = (response.text || "").trim();
    if (!replyText) {
      throw new Error("AI 답변을 생성하지 못했습니다.");
    }

    if (mode === "auto") {
      const insertRes = await supabase.rpc("consult_insert_ai_reply", {
        p_room: roomId,
        p_body: replyText,
      });
      if (insertRes.error) {
        return NextResponse.json(
          { success: false, error: insertRes.error.message },
          { status: 500 },
        );
      }
    }

    return NextResponse.json({
      success: true,
      mode,
      reply: replyText,
      referencedCount: matchedKnowledge.length,
    });
  } catch (err) {
    console.error("POST /api/consult/ai-reply 오류:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "AI 답변 생성 중 오류가 발생했습니다.",
      },
      { status: 500 },
    );
  }
}
