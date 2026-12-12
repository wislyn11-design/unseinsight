"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";

const GAN_HAN = {
  갑: "甲", 을: "乙", 병: "丙", 정: "丁", 무: "戊",
  기: "己", 경: "庚", 신: "辛", 임: "壬", 계: "癸",
};

const JI_HAN = {
  자: "子", 축: "丑", 인: "寅", 묘: "卯", 진: "辰", 사: "巳",
  오: "午", 미: "未", 신: "申", 유: "酉", 술: "戌", 해: "亥",
};

const LOADING_MESSAGES = [
  "원국의 일주와 오행 균형을 꼼꼼히 읽고 있어요",
  "겉모습과 숨겨진 속마음의 결을 분석하고 있어요",
  "재물·일·인간관계의 핵심 패턴을 정리하고 있어요",
  "현재 대운과 2026~2027년 운의 흐름을 연결하고 있어요",
];

function formatDayPillar(saju) {
  const gan = saju?.day?.gan;
  const ji = saju?.day?.ji;
  if (!gan || !ji) return "";
  return `${gan}${ji}(${GAN_HAN[gan] || ""}${JI_HAN[ji] || ""}) 일주`;
}

function parseStructuredReading(text) {
  if (!text) return null;
  const regex = /\[\[([A-Z_]+)\]\]/g;
  const matches = [...text.matchAll(regex)];
  if (matches.length === 0) return null;

  const map = {};
  for (let i = 0; i < matches.length; i++) {
    const tag = matches[i][1];
    const start = matches[i].index + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    map[tag] = text.slice(start, end).trim();
  }

  const keywords = (map.KEYWORDS || "")
    .split("|")
    .map((item) => item.replace(/^#+/, "").trim())
    .filter(Boolean)
    .slice(0, 3);

  const questions = (map.QUESTIONS || "")
    .split("|")
    .map((item) => item.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((item) => item.length >= 6)
    .slice(0, 3);

  return {
    metaTitle: map.META_TITLE || "",
    keywords,
    innerTitle: map.INNER_TITLE || "",
    innerBody: map.INNER_BODY || "",
    wealth: map.WEALTH || "",
    work: map.WORK || "",
    relation: map.RELATION || "",
    flowTitle: map.FLOW_TITLE || "",
    flowBody: map.FLOW_BODY || "",
    teaserDaeun: map.TEASER_DAEUN || "",
    teaserWealth: map.TEASER_WEALTH || "",
    teaserYear: map.TEASER_YEAR || "",
    questions,
  };
}

function parsePointBlock(raw) {
  if (!raw) return { strength: "", caution: "", fallback: "" };
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);

  let strength = "";
  let caution = "";
  const others = [];

  lines.forEach((line) => {
    if (/^(강점|방식|매력|빛나는)\s*[:：]/.test(line)) {
      strength = line.replace(/^[^:：]+[:：]\s*/, "").trim();
    } else if (/^(주의|함정|조심)\s*[:：]/.test(line)) {
      caution = line.replace(/^[^:：]+[:：]\s*/, "").trim();
    } else {
      others.push(line);
    }
  });

  return {
    strength,
    caution,
    fallback: others.join(" "),
  };
}

function renderBoldInline(text) {
  return text.split(/(\*\*.*?\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className="font-extrabold text-[#10203e]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function renderParagraphs(text) {
  if (!text) return null;
  const paragraphs = text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.replace(/\r?\n/g, " ").trim())
    .filter(Boolean);

  return paragraphs.map((paragraph, idx) => (
    <p
      key={idx}
      className="break-keep text-[16.5px] leading-[1.85] text-[#26354d] sm:text-[17.5px]"
    >
      {renderBoldInline(paragraph)}
    </p>
  ));
}

function renderChatReply(text) {
  if (!text) return null;
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  return (
    <div className="space-y-2.5">
      {lines.map((line, idx) => {
        const isConclusion = /^\*{0,2}(?:한 줄 조언|결론)\s*[:：]/.test(line.trim());
        if (isConclusion) {
          const clean = line.trim().replace(/^\*{0,2}(?:한 줄 조언|결론)\s*[:：]\*{0,2}\s*/, "");
          return (
            <div
              key={idx}
              className="mt-3 rounded-xl border border-[#cfe0fa] bg-[#f2f7ff] px-4 py-3 text-[15.5px] leading-[1.7] text-[#173670]"
            >
              <span className="mr-2 inline-block rounded-md bg-[#2158dc] px-2 py-0.5 text-[12px] font-extrabold text-white">
                한 줄 조언
              </span>
              <span className="break-keep font-semibold">{renderBoldInline(clean)}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="break-keep text-[16px] leading-[1.8] text-[#22314a]">
            {renderBoldInline(line)}
          </p>
        );
      })}
    </div>
  );
}

export default function AIResult({
  saju,
  interpretation,
  loading,
  streaming = false,
  error,
  onRequest,
  onRequireLogin,
  onExplore,
  currentUser = null,
  chartSaving = false,
  autoStart = false,
  isActive = true,
  isDrawer = false,
  isExpanded = false,
  onToggleExpand,
  onClose,
}) {
  const autoStartedRef = useRef(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatCount, setChatCount] = useState(0);
  const [usedQuestions, setUsedQuestions] = useState([]);
  const [loadingStep, setLoadingStep] = useState(0);
  const chatEndRef = useRef(null);
  const scrollAreaRef = useRef(null);

  const MAX_FREE_CHAT = 3;
  const remainingCount = Math.max(0, MAX_FREE_CHAT - chatCount);
  const displayName =
    saju?.profileName && saju.profileName !== "내 사주" ? saju.profileName : "고객";
  const dayPillarLabel = useMemo(() => formatDayPillar(saju), [saju]);

  useEffect(() => {
    if (!autoStart || !isActive) return;
    if (!autoStartedRef.current && !interpretation && !loading && !error) {
      autoStartedRef.current = true;
      onRequest();
    }
  }, [autoStart, isActive, interpretation, loading, error, onRequest]);

  useEffect(() => {
    if (!loading) {
      setLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2600);
    return () => clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (chatMessages.length > 0 && isActive) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [chatMessages.length, isChatLoading, isActive]);

  const parsed = useMemo(() => parseStructuredReading(interpretation), [interpretation]);

  const fallbackQuestions = useMemo(
    () => [
      "내년 2027년에 일과 돈에서 큰 변화가 올까요?",
      "내 사주에서 귀인은 어떤 사람인가요?",
      "돈이 가장 잘 모이는 나만의 방식은 무엇인가요?",
    ],
    []
  );

  const suggestedQuestions =
    parsed?.questions && parsed.questions.length > 0 ? parsed.questions : fallbackQuestions;

  const handleSend = async (overrideText) => {
    const textToSend = (typeof overrideText === "string" ? overrideText : input).trim();
    if (!textToSend || isChatLoading || chatCount >= MAX_FREE_CHAT) return;

    if (typeof overrideText === "string") {
      setUsedQuestions((prev) => (prev.includes(textToSend) ? prev : [...prev, textToSend]));
    } else {
      setInput("");
    }

    setChatMessages((prev) => [...prev, { type: "user", text: textToSend }]);
    setIsChatLoading(true);

    try {
      const res = await fetch("/api/ai_chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saju, userMessage: textToSend }),
      });

      if (!res.ok) throw new Error("서버 오류가 발생했습니다.");

      setIsChatLoading(false);
      setChatMessages((prev) => [...prev, { type: "ai", text: "" }]);

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let done = false;
      let currentText = "";

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          currentText += decoder.decode(value, { stream: true });
          setChatMessages((prev) => {
            const next = [...prev];
            next[next.length - 1] = { type: "ai", text: currentText };
            return next;
          });
        }
      }
      setChatCount((prev) => prev + 1);
    } catch {
      setIsChatLoading(false);
      setChatMessages((prev) => [
        ...prev,
        { type: "ai", text: "잠시 연결이 원활하지 않아요. 조금 뒤 다시 질문해 주세요." },
      ]);
    }
  };

  const wealthBlock = useMemo(() => parsePointBlock(parsed?.wealth), [parsed?.wealth]);
  const workBlock = useMemo(() => parsePointBlock(parsed?.work), [parsed?.work]);
  const relationBlock = useMemo(() => parsePointBlock(parsed?.relation), [parsed?.relation]);

  const showReport = !loading && Boolean(interpretation);
  const showConversionAndChat = showReport && !streaming;

  return (
    <div
      className={[
        "flex w-full min-w-0 flex-col bg-[#f5f7fc] text-[#10203e]",
        isDrawer
          ? "h-full overflow-hidden"
          : "overflow-hidden rounded-2xl border border-[#dce5f2] shadow-sm",
      ].join(" ")}
    >
      {/* 상단 고정 헤더 */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1c3775] bg-gradient-to-r from-[#152a5c] via-[#1e3e8a] to-[#2655c4] px-5 py-4 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-[18px] font-extrabold tracking-tight sm:text-[19px]">
              {displayName}님의 무료 사주풀이
            </span>
          </div>
          <p className="mt-0.5 text-[13px] text-white/80">
            한국천문연구원 절입·시차 보정 원국 기반 분석
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={[
              "rounded-full px-3 py-1 text-[13px] font-bold",
              remainingCount === 0
                ? "bg-[#e74c3c] text-white"
                : "border border-white/25 bg-white/15 text-white",
            ].join(" ")}
          >
            무료 질문 {remainingCount}/{MAX_FREE_CHAT}
          </span>

          {isDrawer && onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="hidden min-h-9 items-center rounded-lg border border-white/30 bg-white/10 px-3 text-[13px] font-bold text-white transition hover:bg-white/20 lg:inline-flex"
            >
              {isExpanded ? "기본 크기" : "넓게 보기"}
            </button>
          )}

          {isDrawer && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="사주풀이 창 닫기"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-[20px] leading-none text-white transition hover:bg-white/25"
            >
              ×
            </button>
          )}
        </div>
      </header>

      {/* 본문 스크롤 영역 */}
      <div
        ref={scrollAreaRef}
        className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6"
      >
        {/* 초기 로딩 화면 */}
        {loading && (
          <div className="rounded-2xl border border-[#dce5f2] bg-white px-6 py-14 text-center shadow-sm">
            <span className="mx-auto block h-11 w-11 animate-spin rounded-full border-4 border-[#dce7fc] border-t-[#2158dc]" />
            <p className="mt-5 text-[18px] font-extrabold text-[#152849]">
              {LOADING_MESSAGES[loadingStep]}
            </p>
            <p className="mt-2 break-keep text-[15px] leading-7 text-[#5b6b84]">
              {displayName}님의 만세력 원국과 현재 대운을 대조해
              <br />
              핵심만 담은 맞춤 풀이를 준비하고 있어요.
            </p>
          </div>
        )}

        {/* 에러 화면 */}
        {!loading && error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center">
            <p className="text-[16px] font-bold text-red-700">{error}</p>
            <button
              type="button"
              onClick={onRequest}
              className="mt-4 min-h-11 rounded-xl bg-[#2158dc] px-5 py-2.5 text-[15px] font-bold text-white transition hover:bg-[#1945b0]"
            >
              사주풀이 다시 불러오기
            </button>
          </div>
        )}

        {/* 구조화된 5단 무료 사주풀이 */}
        {showReport && parsed && (
          <>
            {/* 1단: 10초 훅 — 나의 핵심 정체성 히어로 카드 */}
            {parsed.metaTitle && (
              <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#142754] via-[#1d3d85] to-[#2755be] px-6 py-6 text-white shadow-md">
                <div className="flex flex-wrap items-center gap-2">
                  {dayPillarLabel && (
                    <span className="rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[13px] font-bold text-white">
                      {dayPillarLabel}
                    </span>
                  )}
                  <span className="text-[13px] font-semibold text-white/80">
                    {displayName}님의 타고난 본질
                  </span>
                </div>
                <h2 className="mt-3 break-keep text-[22px] font-extrabold leading-[1.4] tracking-tight sm:text-[26px]">
                  “{parsed.metaTitle}”
                </h2>
                {parsed.keywords.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {parsed.keywords.map((kw, idx) => (
                      <span
                        key={idx}
                        className="rounded-full bg-white/15 px-3.5 py-1 text-[14px] font-bold text-[#ffebb3]"
                      >
                        #{kw}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 2단: 소름 적중 — 남들은 모르는 나의 진짜 속마음 */}
            {(parsed.innerTitle || parsed.innerBody) && (
              <section className="rounded-2xl border border-[#dce5f2] bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-center gap-2.5">
                  <span className="h-5 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                  <span className="text-[13px] font-extrabold text-[#2158dc]">
                    남들은 모르는 나의 진짜 속마음
                  </span>
                </div>
                {parsed.innerTitle && (
                  <h3 className="mt-2 break-keep text-[19px] font-extrabold leading-snug text-[#10203e] sm:text-[21px]">
                    {parsed.innerTitle}
                  </h3>
                )}
                <div className="mt-3.5 space-y-3">{renderParagraphs(parsed.innerBody)}</div>
              </section>
            )}

            {/* 3단: 재물 · 일(적성) · 인간관계 3대 핵심 포인트 */}
            {(parsed.wealth || parsed.work || parsed.relation) && (
              <section className="space-y-3">
                <div className="flex items-center gap-2.5 px-1">
                  <span className="h-5 w-1 rounded-full bg-[#2158dc]" aria-hidden="true" />
                  <h3 className="text-[18px] font-extrabold text-[#10203e]">
                    {displayName}님 사주의 3대 핵심 포인트
                  </h3>
                </div>

                <div
                  className={[
                    "grid gap-3.5",
                    isExpanded || !isDrawer ? "md:grid-cols-3" : "grid-cols-1",
                  ].join(" ")}
                >
                  {[
                    {
                      label: "재물과 돈의 결",
                      accent: "border-t-[#2158dc]",
                      badge: "bg-[#edf3ff] text-[#1a47b5]",
                      data: wealthBlock,
                      raw: parsed.wealth,
                    },
                    {
                      label: "빛나는 일과 역할",
                      accent: "border-t-[#0d9488]",
                      badge: "bg-[#e9faf8] text-[#0f766e]",
                      data: workBlock,
                      raw: parsed.work,
                    },
                    {
                      label: "인연과 관계의 결",
                      accent: "border-t-[#d97706]",
                      badge: "bg-[#fff6e6] text-[#b45309]",
                      data: relationBlock,
                      raw: parsed.relation,
                    },
                  ]
                    .filter((item) => Boolean(item.raw))
                    .map((item, idx) => (
                      <div
                        key={idx}
                        className={`rounded-2xl border border-[#dce5f2] border-t-4 ${item.accent} bg-white p-5 shadow-sm`}
                      >
                        <span
                          className={`inline-block rounded-full px-3 py-1 text-[13px] font-extrabold ${item.badge}`}
                        >
                          {item.label}
                        </span>
                        <div className="mt-3.5 space-y-2.5 text-[15.5px] leading-[1.75] text-[#26354d]">
                          {item.data.strength && (
                            <p className="break-keep">
                              <strong className="mr-1.5 text-[#10203e]">잘 맞는 결</strong>
                              {renderBoldInline(item.data.strength)}
                            </p>
                          )}
                          {item.data.caution && (
                            <p className="break-keep rounded-xl bg-[#f7f9fd] px-3.5 py-2.5 text-[14.5px] text-[#4a5b75]">
                              <strong className="mr-1.5 text-[#a4304a]">주의할 함정</strong>
                              {renderBoldInline(item.data.caution)}
                            </p>
                          )}
                          {!item.data.strength && !item.data.caution && item.data.fallback && (
                            <p className="break-keep">{renderBoldInline(item.data.fallback)}</p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </section>
            )}

            {/* 4단: 지금 흐르는 운의 핵심 (현재 대운 + 2026~2027) */}
            {(parsed.flowTitle || parsed.flowBody) && (
              <section className="rounded-2xl border border-[#cfe0fa] bg-[#f0f6ff] p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#2158dc] px-3 py-0.5 text-[12.5px] font-extrabold text-white">
                    2026~2027 흐름 브리핑
                  </span>
                </div>
                {parsed.flowTitle && (
                  <h3 className="mt-2.5 break-keep text-[19px] font-extrabold leading-snug text-[#10203e] sm:text-[21px]">
                    {parsed.flowTitle}
                  </h3>
                )}
                <div className="mt-3 space-y-3">{renderParagraphs(parsed.flowBody)}</div>
              </section>
            )}

            {/* 스트리밍 진행 중 안내 */}
            {streaming && (
              <div className="flex items-center gap-3 rounded-xl border border-[#d6e4fb] bg-white px-4 py-3 text-[14.5px] font-semibold text-[#1e469e]">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#c6dafc] border-t-[#2158dc]" />
                <span>나머지 풀이와 맞춤 질문을 이어서 작성하고 있어요…</span>
              </div>
            )}
          </>
        )}

        {/* 태그 파싱 fallback (혹시 일반 텍스트로 응답이 왔을 때도 깨지지 않도록) */}
        {showReport && !parsed && (
          <section className="rounded-2xl border border-[#dce5f2] bg-white p-6 shadow-sm">
            <div className="space-y-3">{renderParagraphs(interpretation)}</div>
          </section>
        )}

        {/* 5단: 가입 전환 잠금 미리보기 카드 (비회원) / 심층 메뉴 안내 (로그인 회원) */}
        {showConversionAndChat && (
          currentUser ? (
            <section className="rounded-2xl border border-[#cfe0fa] bg-white p-5 shadow-sm sm:p-6">
              <p className="text-[13px] font-extrabold text-[#2158dc]">더 깊은 풀이 이어보기</p>
              <h3 className="mt-1.5 break-keep text-[19px] font-extrabold text-[#10203e]">
                {displayName}님의 전체 사주총평과 궁합이 준비되어 있어요
              </h3>
              <p className="mt-2 break-keep text-[15px] leading-7 text-[#53627a]">
                방금 보신 핵심 요약에 이어, 10년 대운별 전성기와 재물·직업·관계 심층 리포트를 바로 확인해 보세요.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={chartSaving}
                  onClick={() => onExplore?.("/fortune/saju")}
                  className="min-h-12 flex-1 rounded-xl bg-[#2158dc] px-5 py-3 text-[15.5px] font-extrabold text-white transition hover:bg-[#1945b0] disabled:opacity-50"
                >
                  내 사주총평 전체 보기 →
                </button>
                <button
                  type="button"
                  disabled={chartSaving}
                  onClick={() => onExplore?.("/fortune/compatibility")}
                  className="min-h-12 flex-1 rounded-xl border border-[#c6d6f0] bg-[#f5f8fe] px-5 py-3 text-[15.5px] font-extrabold text-[#1843ad] transition hover:bg-[#eaf1fe] disabled:opacity-50"
                >
                  궁합 보러가기 →
                </button>
              </div>
            </section>
          ) : (
            <section className="overflow-hidden rounded-2xl border-2 border-[#2158dc]/25 bg-white shadow-md">
              <div className="border-b border-[#e5edf9] bg-gradient-to-r from-[#f3f7ff] to-[#eef4ff] px-5 py-4 sm:px-6">
                <span className="inline-block rounded-full bg-[#2158dc] px-3 py-1 text-[12.5px] font-extrabold text-white">
                  방금 보신 풀이는 {displayName}님 사주의 20%입니다
                </span>
                <h3 className="mt-2.5 break-keep text-[19px] font-extrabold text-[#10203e] sm:text-[21px]">
                  무료 가입하면 아래 3가지 심층 풀이가 바로 열려요
                </h3>
              </div>

              <div className="divide-y divide-[#edf2fa] px-5 sm:px-6">
                {[
                  {
                    title: "10년 대운별 인생 전성기 & 주의할 시기",
                    teaser:
                      parsed?.teaserDaeun ||
                      "현재 대운에서 다음 대운으로 넘어가는 시기에 꼭 잡아야 할 기회와 방향이 뚜렷하게 보입니다.",
                    locked: "정확한 전환 연도와 이때 피해야 할 선택 기준을 대운별로 짚어드려요.",
                  },
                  {
                    title: "재물운 · 직업운 심층 리포트",
                    teaser:
                      parsed?.teaserWealth ||
                      "큰돈이 머무는 시기와 반대로 의욕이 앞서 손실로 이어지기 쉬운 구간이 사주에 분명히 나뉩니다.",
                    locked: "돈이 쌓이는 구조와 나에게 맞는 수익 방식, 주의할 계약 시기를 자세히 풀어드려요.",
                  },
                  {
                    title: "2027년 정미년 토정비결 & 인연 궁합",
                    teaser:
                      parsed?.teaserYear ||
                      "내년 상반기와 하반기의 흐름이 확연히 달라지는 지점이 있어 미리 준비할수록 유리해요.",
                    locked: "월별 흐름과 주변 사람과의 궁합 비교까지 계정에 저장해 언제든 다시 볼 수 있어요.",
                  },
                ].map((item, idx) => (
                  <div key={idx} className="py-4">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#edf3ff] text-[12px] font-extrabold text-[#2158dc]"
                      >
                        🔒
                      </span>
                      <strong className="text-[16px] font-extrabold text-[#10203e]">
                        {item.title}
                      </strong>
                    </div>
                    <p className="mt-1.5 break-keep pl-8 text-[15px] leading-6 text-[#344663]">
                      {item.teaser}
                    </p>
                    <p
                      aria-hidden="true"
                      className="mt-1 select-none pl-8 text-[14.5px] leading-6 text-[#5c6d87] blur-[4px]"
                    >
                      {item.locked}
                    </p>
                  </div>
                ))}
              </div>

              <div className="border-t border-[#e5edf9] bg-[#fafcff] px-5 py-5 sm:px-6">
                <button
                  type="button"
                  disabled={chartSaving}
                  onClick={() => onExplore?.("/fortune/saju")}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#2158dc] px-5 py-3.5 text-[17px] font-extrabold text-white shadow-md shadow-[#2158dc]/25 transition hover:bg-[#1945b0] disabled:opacity-50"
                >
                  <span>3초 무료 가입하고 내 사주총평 전체 열기 →</span>
                </button>
                <p className="mt-2.5 text-center text-[13.5px] text-[#5c6d87]">
                  가입 즉시 방금 계산한 만세력이 자동 저장되고, 사주총평·궁합·오늘의 운세를 바로 볼 수 있어요.
                </p>
              </div>
            </section>
          )
        )}

        {/* 1:1 추가 질문 영역 (원클릭 추천 질문 + 대화 버블) */}
        {showConversionAndChat && (
          <section className="space-y-4 pt-1">
            <div className="rounded-2xl border border-[#dce5f2] bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[17px] font-extrabold text-[#10203e]">
                  궁금한 점을 무료로 바로 물어보세요
                </h3>
                <span className="rounded-full bg-[#edf3ff] px-3 py-0.5 text-[13px] font-bold text-[#1d4ec4]">
                  남은 질문 {remainingCount}회
                </span>
              </div>
              <p className="mt-1 text-[14.5px] text-[#56667f]">
                아래 {displayName}님 사주 맞춤 질문을 누르거나, 맨 아래 입력창에 직접 물어보실 수 있어요.
              </p>

              {remainingCount > 0 && (
                <div className="mt-3.5 flex flex-col gap-2">
                  {suggestedQuestions.map((question, idx) => {
                    const alreadyUsed = usedQuestions.includes(question);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={isChatLoading || alreadyUsed}
                        onClick={() => handleSend(question)}
                        className={[
                          "flex min-h-11 items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-[15px] font-bold transition",
                          alreadyUsed
                            ? "border-[#e5ebf4] bg-[#f7f9fc] text-[#95a3b8] line-through"
                            : "border-[#cfe0fa] bg-[#f5f9ff] text-[#173b8f] hover:border-[#2158dc] hover:bg-[#eaf2ff]",
                        ].join(" ")}
                      >
                        <span className="break-keep">{question}</span>
                        <span className="shrink-0 text-[13px] font-extrabold text-[#2158dc]">
                          {alreadyUsed ? "질문 완료" : "물어보기 →"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 대화 기록 */}
            {chatMessages.length > 0 && (
              <div className="space-y-3.5">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex ${msg.type === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={[
                        "max-w-[88%] rounded-2xl px-4 py-3.5 shadow-sm",
                        msg.type === "user"
                          ? "rounded-tr-sm bg-[#2158dc] text-[15.5px] font-semibold leading-relaxed text-white"
                          : "rounded-tl-sm border border-[#dce5f2] bg-white text-[#10203e]",
                      ].join(" ")}
                    >
                      {msg.type === "ai" ? renderChatReply(msg.text) : msg.text}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isChatLoading && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2.5 rounded-2xl rounded-tl-sm border border-[#dce5f2] bg-white px-4 py-3 text-[14.5px] font-semibold text-[#53627a]">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#c6dafc] border-t-[#2158dc]" />
                  <span>만세력 원국을 대조해 답변을 쓰고 있어요…</span>
                </div>
              </div>
            )}
          </section>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* 하단 고정 입력창 */}
      {showConversionAndChat && (
        <footer className="shrink-0 border-t border-[#dce5f2] bg-white px-4 py-3.5 sm:px-5">
          {remainingCount === 0 ? (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[14.5px] font-bold text-[#334461]">
                무료 질문 3회를 모두 사용했어요.
              </p>
              <button
                type="button"
                disabled={chartSaving}
                onClick={() =>
                  currentUser ? onExplore?.("/fortune/saju") : (onExplore?.("/fortune/saju") || onRequireLogin?.())
                }
                className="min-h-11 rounded-xl bg-[#2158dc] px-5 py-2.5 text-[15px] font-extrabold text-white transition hover:bg-[#1945b0] disabled:opacity-50"
              >
                {currentUser ? "사주총평 전체 보러가기 →" : "무료 가입하고 전체 풀이 열기 →"}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="궁금한 점을 직접 물어보세요 (예: 올해 이직해도 될까요?)"
                spellCheck={false}
                autoComplete="off"
                disabled={isChatLoading}
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-[#cbd6e8] bg-[#f8faff] px-4 text-[15.5px] text-[#10203e] outline-none transition placeholder:text-[#7f8fa8] focus:border-[#2158dc] focus:bg-white focus:ring-2 focus:ring-[#2158dc]/15"
              />
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={isChatLoading || !input.trim()}
                className="min-h-12 shrink-0 rounded-xl bg-[#2158dc] px-5 text-[15.5px] font-extrabold text-white transition hover:bg-[#1945b0] disabled:cursor-not-allowed disabled:opacity-45"
              >
                질문하기
              </button>
            </div>
          )}
        </footer>
      )}
    </div>
  );
}