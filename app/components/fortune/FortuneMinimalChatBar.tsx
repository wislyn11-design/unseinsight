"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUp, MessageCircle, X } from "lucide-react";

export type MinimalChatPendingAction = {
  message: string;
  actionLabel: string;
  onConfirm: () => void;
  onDismiss?: () => void;
};

export type FortuneMinimalChatBarProps = {
  value: string;
  onChange: (nextValue: string) => void;
  onSubmit: (text: string) => void;
  placeholder?: string;
  disabled?: boolean;
  sending?: boolean;
  minLength?: number;
  maxLength?: number;
  accent?: "blue" | "navy" | "emerald" | "coral";
  pinnedLabel?: string;
  quotedText?: string;
  onClearPin?: () => void;
  error?: string;
  pendingAction?: MinimalChatPendingAction | null;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  ariaLabel?: string;
};

/**
 * 토정비결 · 직업운 공통 초미니멀 하단 채팅창
 * - PC(768px 이상): 기존 하단 고정 채팅바 유지
 * - 모바일(768px 미만): 평소엔 작은 플로팅 버튼으로 접혀 본문을 가리지 않고, 누르거나 '이 부분 질문하기' 선택 시 열림
 */
export default function FortuneMinimalChatBar({
  value,
  onChange,
  onSubmit,
  placeholder = "궁금한 점을 편하게 입력하고 화살표를 눌러주세요",
  disabled = false,
  sending = false,
  minLength = 1,
  maxLength = 300,
  accent = "blue",
  pinnedLabel,
  quotedText,
  onClearPin,
  error,
  pendingAction,
  inputRef,
  ariaLabel = "운세 질문 입력",
}: FortuneMinimalChatBarProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? internalRef;
  const [mobileOpen, setMobileOpen] = useState(false);

  const hasActiveContext = Boolean(
    value.trim() || sending || pinnedLabel || quotedText || pendingAction || error,
  );
  const isMobileExpanded = mobileOpen || hasActiveContext;

  useEffect(() => {
    if (hasActiveContext) {
      setMobileOpen(true);
    }
  }, [hasActiveContext]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [value, textareaRef, isMobileExpanded]);

  const trimmed = value.trim();
  const canSend = !disabled && !sending && trimmed.length >= minLength;

  const handleSubmit = () => {
    if (!canSend) return;
    onSubmit(trimmed);
  };

  const handleOpenMobile = () => {
    setMobileOpen(true);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleCloseMobile = () => {
    setMobileOpen(false);
    if (onClearPin && (pinnedLabel || quotedText)) {
      onClearPin();
    }
  };

  const accentBg =
    accent === "navy"
      ? "#0f1e3d"
      : accent === "emerald"
        ? "#0a3d33"
        : accent === "coral"
          ? "#9a3e28"
          : "#2158dc";

  const buttonBg = !canSend ? "#cbd5e1" : accentBg;

  const focusBorder =
    accent === "navy"
      ? "#1e3a70"
      : accent === "emerald"
        ? "#0f5244"
        : accent === "coral"
          ? "#b84d33"
          : "#2158dc";

  const focusRing =
    accent === "navy"
      ? "rgba(15, 30, 61, 0.12)"
      : accent === "emerald"
        ? "rgba(10, 61, 51, 0.13)"
        : accent === "coral"
          ? "rgba(154, 62, 40, 0.14)"
          : "rgba(33, 88, 220, 0.1)";

  return (
    <div
      className={`unse-min-chat-dock ${isMobileExpanded ? "is-mobile-open" : "is-mobile-collapsed"}`}
      role="region"
      aria-label={ariaLabel}
    >
      {/* 모바일 접힘 상태: 본문을 가리지 않는 작은 플로팅 질문 버튼 */}
      {!isMobileExpanded && (
        <button
          type="button"
          onClick={handleOpenMobile}
          className="unse-min-chat-fab"
          style={{ backgroundColor: accentBg }}
          aria-label="AI에게 질문하기 열기"
        >
          <MessageCircle size={17} strokeWidth={2.2} aria-hidden="true" />
          <span>질문하기</span>
        </button>
      )}

      <div className="unse-min-chat-inner">
        {pendingAction && (
          <div className="unse-min-chat-notice" role="status">
            <span>{pendingAction.message}</span>
            <div className="unse-min-chat-notice-actions">
              <button
                type="button"
                className="unse-min-chat-confirm"
                disabled={sending}
                onClick={pendingAction.onConfirm}
              >
                {pendingAction.actionLabel}
              </button>
              {pendingAction.onDismiss && (
                <button
                  type="button"
                  className="unse-min-chat-dismiss"
                  onClick={pendingAction.onDismiss}
                  aria-label="닫기"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {(pinnedLabel || quotedText) && (
          <div className="unse-min-chat-pin-row">
            <span className="unse-min-chat-pin-chip">
              {pinnedLabel && <strong>{pinnedLabel}</strong>}
              {quotedText && (
                <span className="unse-min-chat-quote">“{quotedText}”</span>
              )}
            </span>
            {onClearPin && (
              <button
                type="button"
                className="unse-min-chat-pin-clear"
                onClick={onClearPin}
                aria-label="선택 문맥 해제"
                title="선택 문맥 해제"
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div className="unse-min-chat-pill">
          <button
            type="button"
            className="unse-min-chat-mobile-close"
            onClick={handleCloseMobile}
            aria-label="질문창 접기"
            title="접기"
          >
            <X size={16} aria-hidden="true" />
          </button>
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={maxLength}
            disabled={disabled || sending}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={sending ? "사주 흐름을 살펴 답변을 정리하고 있어요…" : placeholder}
            className="unse-min-chat-textarea"
            aria-label={ariaLabel}
          />
          <button
            type="button"
            className="unse-min-chat-send"
            disabled={!canSend}
            onClick={handleSubmit}
            style={{ backgroundColor: buttonBg }}
            aria-label="보내기"
            title="보내기"
          >
            {sending ? (
              <span className="unse-min-chat-spinner" aria-hidden="true" />
            ) : (
              <ArrowUp size={20} strokeWidth={2.5} aria-hidden="true" />
            )}
          </button>
        </div>

        {error && (
          <p role="alert" className="unse-min-chat-error">
            {error}
          </p>
        )}
      </div>

      <style>{`
        .unse-min-chat-dock {
          font-family: inherit;
          position: fixed;
          left: 0;
          right: 0;
          bottom: 18px;
          z-index: 35;
          pointer-events: none;
          padding: 0 16px;
        }
        .unse-min-chat-fab {
          display: none;
        }
        .unse-min-chat-mobile-close {
          display: none;
        }
        .unse-min-chat-inner {
          pointer-events: auto;
          max-width: 780px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .unse-min-chat-pin-row {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          align-self: flex-start;
          max-width: 100%;
          padding: 5px 12px;
          border-radius: 9999px;
          background: rgba(255, 255, 255, 0.96);
          border: 1px solid #d7e2f3;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
          font-size: 16px;
          color: #2c436b;
        }
        .unse-min-chat-pin-chip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          overflow: hidden;
        }
        .unse-min-chat-pin-chip strong {
          white-space: nowrap;
          font-weight: 700;
          color: #1d4ed8;
        }
        .unse-min-chat-quote {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: #475569;
        }
        .unse-min-chat-pin-clear {
          display: grid;
          place-items: center;
          width: 20px;
          height: 20px;
          border-radius: 9999px;
          border: 0;
          background: #eef2f7;
          color: #475569;
          cursor: pointer;
          flex-shrink: 0;
        }
        .unse-min-chat-pill {
          display: flex;
          align-items: flex-end;
          gap: 10px;
          padding: 12px 12px 12px 24px;
          border-radius: 28px;
          border: 1.5px solid #d7e2f2;
          background: rgba(255, 255, 255, 0.98);
          box-shadow: 0 12px 32px rgba(15, 28, 56, 0.14), 0 2px 6px rgba(15, 28, 56, 0.06);
          backdrop-filter: blur(12px);
          transition: border-color 0.16s ease, box-shadow 0.16s ease;
        }
        .unse-min-chat-pill:focus-within {
          border-color: ${focusBorder};
          box-shadow: 0 14px 36px rgba(15, 28, 56, 0.16), 0 0 0 3px ${focusRing};
        }
        .unse-min-chat-textarea {
          flex: 1;
          min-height: 32px;
          max-height: 128px;
          resize: none;
          border: 0;
          outline: none;
          background: transparent;
          padding: 8px 0;
          font-size: 20px;
          line-height: 1.48;
          color: #0f172a;
          font-family: inherit;
        }
        .unse-min-chat-textarea::placeholder {
          color: #8b99b0;
        }
        .unse-min-chat-send {
          width: 50px;
          height: 50px;
          border-radius: 9999px;
          border: 0;
          color: #ffffff;
          display: grid;
          place-items: center;
          flex-shrink: 0;
          cursor: pointer;
          transition: transform 0.14s ease, opacity 0.14s ease, background-color 0.14s ease;
        }
        .unse-min-chat-send:not(:disabled):hover {
          transform: translateY(-1px);
          filter: brightness(1.06);
        }
        .unse-min-chat-send:disabled {
          cursor: not-allowed;
          opacity: 0.72;
        }
        .unse-min-chat-spinner {
          width: 18px;
          height: 18px;
          border-radius: 9999px;
          border: 2.5px solid rgba(255, 255, 255, 0.35);
          border-top-color: #ffffff;
          animation: unseMinChatSpin 0.75s linear infinite;
        }
        @keyframes unseMinChatSpin {
          to { transform: rotate(360deg); }
        }
        .unse-min-chat-error {
          margin: 0;
          padding: 8px 14px;
          border-radius: 12px;
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #b91c1c;
          font-size: 16.5px;
          font-weight: 600;
        }
        .unse-min-chat-notice {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 16px;
          border-radius: 16px;
          background: #fffbeb;
          border: 1px solid #fde68a;
          color: #78350f;
          font-size: 17px;
          font-weight: 600;
          box-shadow: 0 8px 22px rgba(15, 23, 42, 0.08);
        }
        .unse-min-chat-notice-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }
        .unse-min-chat-confirm {
          font-family: inherit;
          border: 0;
          border-radius: 10px;
          background: #2158dc;
          color: #ffffff;
          padding: 8px 14px;
          font-size: 16.5px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .unse-min-chat-dismiss {
          display: grid;
          place-items: center;
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 0;
          background: rgba(120, 53, 15, 0.08);
          color: #78350f;
          cursor: pointer;
        }
        @media (min-width: 768px) {
          .unse-min-chat-dock {
            padding-left: 120px;
            padding-right: 32px;
          }
        }
        @media (max-width: 767px) {
          .unse-min-chat-dock {
            bottom: calc(74px + env(safe-area-inset-bottom, 0px));
            padding: 0 12px;
          }
          .unse-min-chat-dock.is-mobile-collapsed .unse-min-chat-inner {
            display: none;
          }
          .unse-min-chat-fab {
            pointer-events: auto;
            margin-left: auto;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            height: 42px;
            padding: 0 15px;
            border-radius: 9999px;
            border: 0;
            color: #ffffff;
            font-size: 13.5px;
            font-weight: 700;
            letter-spacing: -0.02em;
            box-shadow: 0 8px 20px rgba(15, 28, 56, 0.24);
            cursor: pointer;
          }
          .unse-min-chat-mobile-close {
            display: grid;
            place-items: center;
            width: 30px;
            height: 30px;
            margin-bottom: 3px;
            border-radius: 9999px;
            border: 0;
            background: #f1f5f9;
            color: #475569;
            flex-shrink: 0;
            cursor: pointer;
          }
          .unse-min-chat-pill {
            gap: 7px;
            padding: 7px 8px 7px 10px;
            border-radius: 22px;
            box-shadow: 0 8px 24px rgba(15, 28, 56, 0.16);
          }
          .unse-min-chat-textarea {
            min-height: 24px;
            padding: 6px 0;
            font-size: 14.5px;
            line-height: 1.42;
          }
          .unse-min-chat-send {
            width: 36px;
            height: 36px;
          }
          .unse-min-chat-pin-row {
            font-size: 13px;
            padding: 4px 10px;
          }
          .unse-min-chat-notice {
            font-size: 13.5px;
            padding: 9px 12px;
          }
          .unse-min-chat-confirm {
            font-size: 13px;
            padding: 6px 10px;
          }
          .unse-min-chat-error {
            font-size: 13px;
            padding: 7px 11px;
          }
        }
      `}</style>
    </div>
  );
}
