import { GoogleGenAI } from "@google/genai";
import fs from 'fs';
import path from 'path';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const { saju, userMessage } = await request.json();

    // Vercel & 로컬 자동 분기 처리
    let keyFilePath;

    if (process.env.GCP_SERVICE_ACCOUNT_KEY) {
      keyFilePath = path.join('/tmp', 'service-account-key.json');
      fs.writeFileSync(keyFilePath, process.env.GCP_SERVICE_ACCOUNT_KEY);
    } else {
      keyFilePath = path.join(process.cwd(), 'config', 'service-account-key.json');
    }

    process.env.GOOGLE_APPLICATION_CREDENTIALS = keyFilePath;

    const currentYear = new Date().getFullYear();
    const birthYear = saju?.solarDate ? parseInt(String(saju.solarDate).split('-')[0], 10) : currentYear;
    const currentAge = Number.isFinite(birthYear) ? currentYear - birthYear + 1 : '';
    const name = saju?.profileName && saju.profileName !== '내 사주' ? saju.profileName : '고객';

    const finalPrompt = `
당신은 따뜻하게 공감하면서도 핵심을 정확히 짚어주는 운세인사이트의 명리 상담가입니다.
아래 검증된 사주 원국과 대운 데이터를 바탕으로 ${name}님의 질문에 답변해 주세요.

[고객 사주 데이터]
- 현재 기준 연도: ${currentYear}년 (내년 ${currentYear + 1}년), 현재 나이: ${currentAge ? `${currentAge}세` : '미상'}
- 사주 데이터: ${JSON.stringify(saju)}

[고객 질문]
"${userMessage}"

[작성 지시사항]
1. 서론 금지: "안녕하세요", "질문 주셔서 감사합니다", "사주를 보니" 같은 도입부 없이 첫 문장부터 바로 질문의 핵심 답으로 시작하세요.
2. 말투: 부드럽고 신뢰감 있는 해요체(~해요, ~예요, ~보세요)로 통일하세요.
3. 분량: 4~5문장으로 명쾌하고 밀도 있게 답하세요. 어려운 명리 용어를 나열하지 말고 생활 속 상황과 현실적인 흐름으로 풀어 주세요.
4. 마무리: 맨 마지막 줄은 반드시 빈 줄 한 칸 뒤에 "**한 줄 조언:** "으로 시작하는 구체적인 행동 지침 한 문장으로 끝내세요.
5. 불안 조장 금지: 질병·사고·이혼·투자 수익을 단정하지 마세요.
`;

    const ai = new GoogleGenAI({
      vertexai: {
        project: '906229574147',
        location: process.env.GOOGLE_CLOUD_LOCATION || "asia-northeast3",
      },
      project: '906229574147',
      location: process.env.GOOGLE_CLOUD_LOCATION || "asia-northeast3",
    });

    const responseStream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      contents: finalPrompt,
      config: {
        thinkingConfig: {
          thinkingBudget: 0,
        }
      }
    });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of responseStream) {
            if (chunk.text) {
              controller.enqueue(encoder.encode(chunk.text));
            }
          }
          controller.close();
        } catch (err) {
          console.error("스트리밍 중 에러:", err);
          controller.error(err);
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Content-Type-Options': 'nosniff',
        'Connection': 'keep-alive',
      },
    });

  } catch (error) {
    console.error("AI API 에러:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}