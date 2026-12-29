export type UnifiedChatTurnParams = {
  supabase: any;
  userId: string;
  chartId?: string | null;
  serviceKey?: string;
  question: string;
  answer: string;
  headline?: string;
  reason?: string;
  followups?: string[];
  topicCategory?: string;
  emotionTag?: string;
  dayPillar?: string;
  ageGroup?: string;
  gender?: string;
  birthDate?: string;
  chartData?: unknown;
  profile?: unknown;
  suggestDosa?: boolean;
};

export function deriveChartMeta(
  chartData: unknown,
  profile?: unknown,
): { dayPillar: string; ageGroup: string; gender: string };

export function inferTopicCategory(serviceKey: string, question?: string): string;
export function inferEmotionTag(question?: string): string;

export function recordUnifiedChatTurn(
  params: UnifiedChatTurnParams,
): Promise<{ saved: boolean; sessionId?: string; reason?: string }>;
