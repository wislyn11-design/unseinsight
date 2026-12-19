# 운세인사이트 (UnseInsight) 전 서비스 AI 코딩 표준 규칙

1. **출력 분량 100% 유지**: 속도 개선을 위해 풀이 분량·깊이를 줄이는 토큰 다이어트를 금지한다.
2. **인프라·모델 기본값**: Vercel 서울(`icn1`), Vertex AI 도쿄(`asia-northeast1`), `gemini-2.5-flash`, `thinkingConfig: { thinkingBudget: 0 }`.
3. **단일 호출 스트리밍 분할 로딩 (추가 API 비용 0원)**:
   - 서버: `app/lib/fortune/gemini-stream.js`의 `createNdjsonStreamResponse` 사용
   - 클라이언트: `app/lib/fortune/stream-client.ts`의 `fetchFortuneStream` 사용
   - 핵심 한 문장(~1.5초)부터 화면에 먼저 표시하고, 상세·표·타임라인을 위에서 아래로 실시간 채운다.
4. **30일 자동 갱신 DB 캐시**:
   - `saju_interpretations`에 저장 후 30일 이내 재방문 시 AI 호출 없이 즉시 반환(0.2~0.3초), 30일 경과 후 접속 시 자동 갱신.
   - 화면에 '풀이 다시 받기' 같은 수동 리셋 버튼을 두지 않는다.
5. **불필요한 사전 생성(Pre-warming) 금지**: 고객이 실제로 클릭한 메뉴만 호출해 API 비용 누수를 막는다.
