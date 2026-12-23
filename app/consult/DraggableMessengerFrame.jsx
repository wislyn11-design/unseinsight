"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GripHorizontal, Minus, X } from "lucide-react";

const DEFAULT_WIDTH = 460;
const DEFAULT_HEIGHT = 760;
const MIN_WIDTH = 360;
const MIN_HEIGHT = 480;

function computeDefaultRect() {
  if (typeof window === "undefined") {
    return { x: 24, y: 24, width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  }
  const width = Math.max(MIN_WIDTH, Math.min(DEFAULT_WIDTH, window.innerWidth - 24));
  const height = Math.max(
    MIN_HEIGHT,
    Math.min(DEFAULT_HEIGHT, Math.floor(window.innerHeight * 0.9)),
  );
  const x = Math.max(12, Math.round((window.innerWidth - width) / 2));
  const y = Math.max(12, Math.round((window.innerHeight - height) / 2));
  return { x, y, width, height };
}

function clampRect(rect) {
  if (typeof window === "undefined") return rect;
  const maxW = Math.max(MIN_WIDTH, window.innerWidth - 16);
  const maxH = Math.max(MIN_HEIGHT, window.innerHeight - 16);
  const width = Math.max(MIN_WIDTH, Math.min(maxW, Math.round(rect.width)));
  const height = Math.max(MIN_HEIGHT, Math.min(maxH, Math.round(rect.height)));
  const minX = Math.min(8, Math.max(8 - width + 140, 8));
  const maxX = Math.max(8, window.innerWidth - width - 8);
  const maxY = Math.max(8, window.innerHeight - 72);
  return {
    x: Math.max(minX, Math.min(maxX, Math.round(rect.x))),
    y: Math.max(8, Math.min(maxY, Math.round(rect.y))),
    width,
    height,
  };
}

const RESIZE_CURSORS = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
};

export default function DraggableMessengerFrame({
  open,
  minimized,
  onMinimize,
  onRestore,
  onClose,
  ariaLabel = "1:1 상담 메신저",
  pillLabel = "1:1 상담 메신저",
  pillStatus = "waiting",
  headerLeft = null,
  headerExtra = null,
  children,
}) {
  const [rect, setRect] = useState(null);
  const [interaction, setInteraction] = useState(null); // null | { mode: 'drag' | 'resize', dir?: string }
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncMobile = () => setIsMobileViewport(window.innerWidth < 768);
    syncMobile();
    window.addEventListener("resize", syncMobile);
    return () => window.removeEventListener("resize", syncMobile);
  }, []);

  const boxRef = useRef(null);
  const startRef = useRef(null);
  const prevOpenRef = useRef(false);

  // 새로 열릴 때마다 화면 정가운데 + 기본 크기로 배치
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setRect(computeDefaultRect());
    }
    prevOpenRef.current = open;
  }, [open]);

  // 브라우저 창 크기 변경 시 화면 밖 이탈 보정
  useEffect(() => {
    if (!open || minimized) return;
    const handleResize = () => {
      setRect((prev) => (prev ? clampRect(prev) : computeDefaultRect()));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [open, minimized]);

  // 드래그 이동 & 8방향 크기 조절 포인터 처리
  useEffect(() => {
    if (!interaction) return;

    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = "none";
    document.body.style.cursor =
      interaction.mode === "drag"
        ? "grabbing"
        : RESIZE_CURSORS[interaction.dir] || "nwse-resize";

    const handleMove = (e) => {
      const st = startRef.current;
      if (!st) return;

      if (interaction.mode === "drag") {
        setRect(
          clampRect({
            x: st.x + (e.clientX - st.clientX),
            y: st.y + (e.clientY - st.clientY),
            width: st.width,
            height: st.height,
          }),
        );
        return;
      }

      const dx = e.clientX - st.clientX;
      const dy = e.clientY - st.clientY;
      const dir = interaction.dir || "se";

      const maxW = Math.max(MIN_WIDTH, window.innerWidth - 16);
      const maxH = Math.max(MIN_HEIGHT, window.innerHeight - 16);

      let nextX = st.x;
      let nextY = st.y;
      let nextW = st.width;
      let nextH = st.height;

      if (dir.includes("e")) {
        nextW = Math.max(MIN_WIDTH, Math.min(maxW, st.width + dx));
      }
      if (dir.includes("s")) {
        nextH = Math.max(MIN_HEIGHT, Math.min(maxH, st.height + dy));
      }
      if (dir.includes("w")) {
        const proposedW = Math.max(MIN_WIDTH, Math.min(maxW, st.width - dx));
        const appliedDelta = st.width - proposedW;
        nextX = Math.max(8, st.x + appliedDelta);
        nextW = st.x + st.width - nextX;
      }
      if (dir.includes("n")) {
        const proposedH = Math.max(MIN_HEIGHT, Math.min(maxH, st.height - dy));
        const appliedDelta = st.height - proposedH;
        nextY = Math.max(8, st.y + appliedDelta);
        nextH = st.y + st.height - nextY;
      }

      setRect(clampRect({ x: nextX, y: nextY, width: nextW, height: nextH }));
    };

    const handleUp = () => {
      startRef.current = null;
      setInteraction(null);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);

    return () => {
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [interaction]);

  const getCurrentRect = useCallback(() => {
    if (rect) return rect;
    const dom = boxRef.current?.getBoundingClientRect();
    if (dom) {
      return { x: dom.left, y: dom.top, width: dom.width, height: dom.height };
    }
    return computeDefaultRect();
  }, [rect]);

  const handleHeaderPointerDown = useCallback(
    (e) => {
      if (isMobileViewport) return;
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target instanceof Element && e.target.closest("button, a, input, select, textarea")) {
        return;
      }
      const cur = getCurrentRect();
      startRef.current = { ...cur, clientX: e.clientX, clientY: e.clientY };
      setInteraction({ mode: "drag" });
    },
    [getCurrentRect, isMobileViewport],
  );

  const startResize = useCallback(
    (dir) => (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const cur = getCurrentRect();
      startRef.current = { ...cur, clientX: e.clientX, clientY: e.clientY };
      setInteraction({ mode: "resize", dir });
    },
    [getCurrentRect],
  );

  const handleHeaderDoubleClick = useCallback((e) => {
    if (isMobileViewport) return;
    if (e.target instanceof Element && e.target.closest("button, a")) return;
    setRect(computeDefaultRect());
  }, [isMobileViewport]);

  if (!open) return null;

  if (minimized) {
    return (
      <button
        type="button"
        onClick={onRestore}
        className="fixed bottom-20 right-4 z-[9990] flex items-center gap-2.5 rounded-full border border-[#1e3a73] bg-[#111f3c] px-4 py-3 text-white shadow-[0_14px_34px_rgba(17,31,60,0.34)] transition hover:-translate-y-0.5 sm:bottom-5 sm:right-5 sm:gap-3 sm:px-6 sm:py-4"
      >
        <span
          className={`h-3.5 w-3.5 rounded-full ${
            pillStatus === "active"
              ? "bg-[#22c55e]"
              : pillStatus === "waiting"
                ? "animate-ping bg-[#f59e0b]"
                : "bg-[#94a3b8]"
          }`}
        />
        <span className="text-[14.5px] font-extrabold sm:text-[17px]">{pillLabel}</span>
      </button>
    );
  }

  const frameStyle = isMobileViewport
    ? {
        inset: 0,
        width: "100vw",
        height: "100dvh",
      }
    : rect
      ? {
          left: `${rect.x}px`,
          top: `${rect.y}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
        }
      : {
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(460px, calc(100vw - 24px))",
          height: "min(760px, 90dvh)",
        };

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label={ariaLabel}
      style={frameStyle}
      className={`fixed z-[9990] flex flex-col overflow-hidden bg-white ${
        isMobileViewport
          ? "rounded-none border-0 shadow-none"
          : "rounded-[26px] border border-[#b9cce6] shadow-[0_28px_72px_rgba(15,23,42,0.38)]"
      } ${interaction && !isMobileViewport ? "ring-2 ring-[#2158dc]/50" : ""}`}
    >
      {/* 8방향 자유 리사이즈 핸들 (데스크톱 전용) */}
      {!isMobileViewport && (<>
      <div
        onPointerDown={startResize("n")}
        className="absolute inset-x-3 top-0 z-30 h-2 cursor-ns-resize"
        aria-hidden="true"
      />
      <div
        onPointerDown={startResize("s")}
        className="absolute inset-x-3 bottom-0 z-30 h-2 cursor-ns-resize"
        aria-hidden="true"
      />
      <div
        onPointerDown={startResize("w")}
        className="absolute inset-y-3 left-0 z-30 w-2 cursor-ew-resize"
        aria-hidden="true"
      />
      <div
        onPointerDown={startResize("e")}
        className="absolute inset-y-3 right-0 z-30 w-2 cursor-ew-resize"
        aria-hidden="true"
      />
      <div
        onPointerDown={startResize("nw")}
        className="absolute left-0 top-0 z-40 h-3.5 w-3.5 cursor-nwse-resize"
        aria-hidden="true"
      />
      <div
        onPointerDown={startResize("ne")}
        className="absolute right-0 top-0 z-40 h-3.5 w-3.5 cursor-nesw-resize"
        aria-hidden="true"
      />
      <div
        onPointerDown={startResize("sw")}
        className="absolute bottom-0 left-0 z-40 h-3.5 w-3.5 cursor-nesw-resize"
        aria-hidden="true"
      />
      <div
        onPointerDown={startResize("se")}
        title="마우스로 끌어서 창 크기를 자유롭게 조절하세요"
        className="group absolute bottom-0 right-0 z-40 grid h-6 w-6 cursor-nwse-resize place-items-end p-1"
        aria-label="창 크기 조절"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 13 13"
          fill="none"
          className="text-[#94a3b8] transition group-hover:text-[#2158dc]"
          aria-hidden="true"
        >
          <path
            d="M11.5 3.5L3.5 11.5M11.5 7.5L7.5 11.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      </>)}

      {/* 상단 헤더 (데스크톱 드래그 · 모바일 풀스크린 고정) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onDoubleClick={handleHeaderDoubleClick}
        title={isMobileViewport ? undefined : "마우스로 끌어서 이동 · 테두리/모서리로 크기 조절 · 더블클릭 시 가운데 초기화"}
        className={`flex select-none items-center justify-between gap-2 bg-[#111f3c] px-3.5 py-3 text-white sm:px-4 sm:py-3.5 ${
          isMobileViewport
            ? "cursor-default"
            : interaction?.mode === "drag"
              ? "cursor-grabbing"
              : "cursor-grab"
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <GripHorizontal
            className="hidden h-4 w-4 shrink-0 text-white/45 sm:block"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">{headerLeft}</div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {headerExtra}
          <button
            type="button"
            onClick={onMinimize}
            aria-label="메신저 최소화"
            title="최소화"
            className="grid h-9 w-9 place-items-center rounded-xl text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <Minus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="메신저 닫기"
            title="닫기"
            className="grid h-9 w-9 place-items-center rounded-xl text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 메신저 본문 & 입력창 */}
      {children}
    </div>
  );
}
