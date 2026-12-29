-- ============================================================================
-- 운세인사이트 설화(Seolhwa) AI 상담 대화 저장 및 빅데이터 통계 테이블 (v1)
-- Supabase SQL Editor에 그대로 붙여 넣고 Run 버튼을 누르시면 됩니다. (중복 실행 안전)
-- ============================================================================

-- 1. 상담 세션 테이블 (사주별 대화방 + 장기 기억 요약)
CREATE TABLE IF NOT EXISTS public.seolhwa_chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  saju_chart_id text NOT NULL DEFAULT 'default',
  last_service_key text NOT NULL DEFAULT 'general',
  rolling_summary text NOT NULL DEFAULT '',
  message_count integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_seolhwa_sessions_user_chart_active
  ON public.seolhwa_chat_sessions (user_id, saju_chart_id, is_active, updated_at DESC);

-- 2. 개별 대화 로그 테이블 (PC·모바일 동기화 + 고민/감정/오행 빅데이터 통계)
CREATE TABLE IF NOT EXISTS public.seolhwa_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.seolhwa_chat_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  saju_chart_id text NOT NULL DEFAULT 'default',
  role text NOT NULL CHECK (role IN ('user', 'seolhwa')),
  headline text NOT NULL DEFAULT '',
  content text NOT NULL,
  reason text NOT NULL DEFAULT '',
  followups jsonb NOT NULL DEFAULT '[]'::jsonb,
  service_key text NOT NULL DEFAULT 'general',
  topic_category text NOT NULL DEFAULT '',
  emotion_tag text NOT NULL DEFAULT '',
  day_pillar text NOT NULL DEFAULT '',
  age_group text NOT NULL DEFAULT '',
  gender text NOT NULL DEFAULT '',
  suggest_dosa boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_seolhwa_messages_session_created
  ON public.seolhwa_chat_messages (session_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_seolhwa_messages_user_created
  ON public.seolhwa_chat_messages (user_id, created_at DESC);

-- 빅데이터 통계 쿼리 가속 인덱스 (고민 주제 · 감정 · 메뉴 · 일주별 집계)
CREATE INDEX IF NOT EXISTS idx_seolhwa_messages_analytics_topic
  ON public.seolhwa_chat_messages (role, topic_category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_seolhwa_messages_analytics_service
  ON public.seolhwa_chat_messages (role, service_key, age_group, gender, created_at DESC);

-- 3. Row Level Security (본인 대화만 조회·작성·수정 가능)
ALTER TABLE public.seolhwa_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seolhwa_chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "seolhwa_sessions_select_own" ON public.seolhwa_chat_sessions;
CREATE POLICY "seolhwa_sessions_select_own"
  ON public.seolhwa_chat_sessions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "seolhwa_sessions_insert_own" ON public.seolhwa_chat_sessions;
CREATE POLICY "seolhwa_sessions_insert_own"
  ON public.seolhwa_chat_sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "seolhwa_sessions_update_own" ON public.seolhwa_chat_sessions;
CREATE POLICY "seolhwa_sessions_update_own"
  ON public.seolhwa_chat_sessions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "seolhwa_messages_select_own" ON public.seolhwa_chat_messages;
CREATE POLICY "seolhwa_messages_select_own"
  ON public.seolhwa_chat_messages FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "seolhwa_messages_insert_own" ON public.seolhwa_chat_messages;
CREATE POLICY "seolhwa_messages_insert_own"
  ON public.seolhwa_chat_messages FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- 4. 비식별 빅데이터 통계용 집계 뷰 (개인정보·user_id 제외, 관리자 대시보드용)
CREATE OR REPLACE VIEW public.seolhwa_chat_analytics_daily AS
SELECT
  date_trunc('day', created_at AT TIME ZONE 'Asia/Seoul')::date AS stat_date,
  service_key,
  topic_category,
  emotion_tag,
  age_group,
  gender,
  day_pillar,
  COUNT(*) AS question_count,
  COUNT(*) FILTER (WHERE suggest_dosa) AS dosa_recommended_count
FROM public.seolhwa_chat_messages
WHERE role = 'user'
GROUP BY 1, 2, 3, 4, 5, 6, 7;
