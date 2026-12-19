import "server-only";

import { existsSync } from "node:fs";
import { join } from "node:path";
import { GoogleGenAI } from "@google/genai";

// 토정비결 route.js의 연결 방식과 같다. 키 파일을 새로 쓰지 않고 환경변수나 기존 경로만 가리킨다.
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

export function createGeminiClient() {
  const key = process.env.GCP_SERVICE_ACCOUNT_KEY;
  const localKeyFile = join(process.cwd(), "config", "service-account-key.json");
  const googleAuthOptions = process.env.GOOGLE_APPLICATION_CREDENTIALS ? undefined
    : key ? { credentials: JSON.parse(key) }
    : existsSync(localKeyFile) ? { keyFile: localKeyFile } : undefined;
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GOOGLE_CLOUD_PROJECT || "906229574147",
    location: process.env.GOOGLE_CLOUD_LOCATION || "asia-northeast1",
    googleAuthOptions,
  });
}
