"use client";

import { useState } from "react";
import { ArrowUp, MessageCircle } from "lucide-react";

type SeolhwaBottomPromptBarProps = {
  serviceKey: "today" | "saju" | "general";
  title?: string;
  subtitle?: string;
  placeholder?: string;
  contextText?: string;
  quickExamples?: string[];
};

const PRIMARY_AVATAR = "/images/seolhwa/seolhwa-poster.webp";
const FALLBACK_AVATAR = "/images/mobile/guide-character.png";

export default function SeolhwaBottomPromptBar({
  serviceKey,
  title = "궁금한 점을 설화에게 바로 물어보세요",
  subtitle = "질문을 입력하면 설화 상담창으로 이어지며, 대화 기록이 설화 DB에 함께 저장됩니다.",
  placeholder = "설화에게 궁금한 점을 편하게 적어 주세요",
  contextText = "",
  quickExamples = [],
}: SeolhwaBottomPromptBarProps) {
  const [question, setQuestion] = useState("");
  const [avatarSrc, setAvatarSrc] = useState(PRIMARY_AVATAR);

  const dispatchToSeolhwa = (text: string, autoSend: boolean) => {
    const trimmed = text.trim();
    const defaultContext =
      contextText ||
      (serviceKey === "today"
        ? "오늘의 운세 하단 질문"
        : serviceKey === "saju"
          ? "사주총평 하단 질문"
          : "");
    window.dispatchEvent(
      new CustomEvent("seolhwa:open", {
        detail: {
          contextText: defaultContext,
          promptText: trimmed,
          autoSend: autoSend && trimmed.length > 0,
        },
      }),
    );
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) {
      dispatchToSeolhwa("", false);
      return;
    }
    setQuestion("");
    dispatchToSeolhwa(trimmed, true);
  };

  return (
    <section
      aria-label="설화 하단 질문 입력창"
      className="mt-6 rounded-2xl border border-[#d6e2f5] bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.06)] sm:mt-10 sm:rounded-[24px] sm:p-7"
    >
      <div className="flex items-start justify-between gap-3 sm:items-center">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={avatarSrc}
            alt="설화"
            onError={() => {
              if (avatarSrc !== FALLBACK_AVATAR) setAvatarSrc(FALLBACK_AVATAR);
            }}
            className="h-11 w-11 shrink-0 rounded-full border-2 border-[#f4d9b5] object-cover object-[50%_16%] shadow-xs sm:h-14 sm:w-14"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-[#eef3ff] px-2.5 py-0.5 text-[11px] font-extrabold text-[#2158dc] sm:text-[12px]">
                AI 가이드 설화 연동
              </span>
            </div>
            <h3 className="mt-1 text-[16px] font-extrabold leading-snug tracking-[-0.02em] text-[#0f1e3a] sm:text-[21px]">
              {title}
            </h3>
            <p className="mt-0.5 text-[12.5px] font-medium leading-relaxed text-[#526584] sm:text-[15.5px]">
              {subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => dispatchToSeolhwa("", false)}
          className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[#d5e0f2] bg-[#f8faff] px-4 py-2 text-[14px] font-bold text-[#1b2845] transition hover:border-[#2158dc] hover:text-[#2158dc] sm:inline-flex"
        >
          <MessageCircle size={15} strokeWidth={2.3} aria-hidden="true" />
          <span>설화 창 열기</span>
        </button>
      </div>

      {quickExamples.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-2 sm:mt-4">
          {quickExamples.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => dispatchToSeolhwa(sample, true)}
              className="rounded-full border border-[#d9e4f5] bg-[#f7faff] px-3 py-1.5 text-[12.5px] font-semibold text-[#294066] transition hover:border-[#2158dc] hover:bg-[#eef4ff] hover:text-[#2158dc] sm:px-3.5 sm:py-2 sm:text-[14px]"
            >
              {sample}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="mt-3.5 flex items-center gap-2 rounded-full border-[1.5px] border-[#cfd9ec] bg-[#fbfdff] py-1.5 pr-1.5 pl-4 transition focus-within:border-[#2158dc] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(33,88,220,0.12)] sm:mt-5 sm:py-2 sm:pr-2 sm:pl-5"
      >
        <input
          type="text"
          maxLength={500}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={placeholder}
          aria-label="설화에게 보낼 질문 입력"
          className="min-w-0 flex-1 border-0 bg-transparent text-[14.5px] font-medium text-[#0f172a] placeholder-[#64748b] outline-none sm:text-[16.5px]"
        />
        <button
          type="submit"
          disabled={!question.trim()}
          aria-label="설화에게 질문 전송"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#2158dc] text-white transition hover:bg-[#1946b8] disabled:cursor-not-allowed disabled:bg-[#cbd5e1] sm:h-11 sm:w-11"
        >
          <ArrowUp size={18} strokeWidth={2.6} aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
