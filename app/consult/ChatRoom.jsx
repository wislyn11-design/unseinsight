"use client";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import CustomerSajuPanel, {
  buildSajuBadgeSummary,
  useCustomerSaju,
} from "./CustomerSajuPanel";

const day = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
});
const clock = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hour: "numeric",
  minute: "2-digit",
});
const statusText = { waiting: "답변 대기 중", active: "상담 중", closed: "상담 종료" };

const AI_MODES = [
  { key: "manual", label: "직접 상담", desc: "도사님이 직접 답변" },
  { key: "draft", label: "AI 초안", desc: "Gemini 초안 확인 후 전송" },
  { key: "auto", label: "AI 자동", desc: "고객 질문 시 자동 답변" },
];

export default function ChatRoom({
  archive = false,
  onBack,
  customerName,
  embedded,
  data,
  uid,
  staff,
  busy,
  notice,
  draft,
  changeDraft,
  send,
  handle,
  choose,
  canChoose,
  adviserAiMode = "manual",
  onChangeAiMode,
  onCloseWithArchive,
}) {
  const { messages, room, advisors, target } = data;
  const name = advisors.find((a) => a.user_id === target)?.display_name || "도사님";
  const customer = customerName || (room ? "고객 " + room.customer_id.slice(0, 8) : "고객");
  const scroll = useRef(null);
  const following = useRef(true);
  const [menu, setMenu] = useState(false);

  // VIP·일반 도사님 공통 고객 만세력 패널 상태
  const [showSaju, setShowSaju] = useState(false);
  const saju = useCustomerSaju(room?.id, Boolean(staff && room?.id));
  const sajuSummary = buildSajuBadgeSummary(saju.data);

  // AI 초안 생성 상태
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState("");
  const [aiRefCount, setAiRefCount] = useState(0);
  const [aiError, setAiError] = useState("");
  const [modeSaving, setModeSaving] = useState(false);

  const returningCustomer = !staff && !archive && room?.dosa_approved;
  const away =
    returningCustomer && advisors.some((a) => a.user_id === target && a.accepting === false);
  const showApproval =
    !staff &&
    room?.approval_required &&
    room.status === "active" &&
    advisors.some(
      (adviser) => adviser.user_id === room.adviser_id && adviser.consult_channel === "dosa",
    );
  const writable = !archive && target && (!staff || room?.status === "active");

  useEffect(() => {
    if (following.current && scroll.current) {
      scroll.current.scrollTop = scroll.current.scrollHeight;
    }
  }, [messages.length, room?.id]);

  // 새 메시지가 들어왔을 때 AI 초안 오류 초기화
  useEffect(() => {
    setAiError("");
  }, [messages.length]);

  const handleModeClick = async (nextMode) => {
    if (!onChangeAiMode || modeSaving || nextMode === adviserAiMode) return;
    setModeSaving(true);
    setAiError("");
    try {
      await onChangeAiMode(nextMode);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "상담 모드 변경에 실패했습니다.");
    } finally {
      setModeSaving(false);
    }
  };

  const handleGenerateDraft = async () => {
    if (!room?.id || aiDrafting) return;
    setAiDrafting(true);
    setAiError("");
    try {
      const res = await fetch("/api/consult/ai-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: room.id, mode: "draft" }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "AI 초안을 생성하지 못했습니다.");
      }
      setAiSuggestion(json.reply || "");
      setAiRefCount(Number(json.referencedCount || 0));
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "AI 초안 생성 중 오류가 발생했습니다.");
    } finally {
      setAiDrafting(false);
    }
  };

  const handleApplySuggestion = () => {
    if (!aiSuggestion) return;
    changeDraft(aiSuggestion);
    setAiSuggestion("");
  };

  const handleCloseClick = () => {
    setMenu(false);
    if (onCloseWithArchive) {
      onCloseWithArchive();
    } else {
      handle("close");
    }
  };

  return (
    <main className="dosaScreen">
      <div className="dosaRoom">
        <header className="dosaTop">
          {onBack ? (
            <button className="dosaAction" aria-label="상담 목록" onClick={onBack}>
              ‹
            </button>
          ) : !embedded ? (
            <Link
              className="dosaAction"
              href={staff ? "/consult/me" : "/home"}
              aria-label={staff ? "상담 목록" : "홈으로"}
            >
              ‹
            </Link>
          ) : null}
          <img className="dosaIcon" src="/consult/dosa-symbol.png" alt="" />
          <div className="dosaHeading">
            <h1>{staff ? customer + " 상담" : name + " 상담"}</h1>
            {room && (
              <small>
                {returningCustomer && room.status !== "active"
                  ? "메시지를 남겨 주세요"
                  : statusText[room.status]}
              </small>
            )}
          </div>

          {staff && room?.id && (
            <button
              type="button"
              onClick={() => setShowSaju((v) => !v)}
              style={{
                border: showSaju ? "1px solid #F6C84C" : "1px solid rgba(14,27,51,0.18)",
                background: showSaju ? "#0E1B33" : "#EDF3FF",
                color: showSaju ? "#F6C84C" : "#1D4ED8",
                borderRadius: "999px",
                padding: "5px 11px",
                fontSize: "12px",
                fontWeight: 800,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {showSaju ? "만세력 닫기" : "📜 만세력"}
            </button>
          )}

          <button
            className="dosaAction"
            aria-label="상담 메뉴"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            ☰
          </button>
          {menu && (
            <nav className="dosaMenu">
              <Link href="/consult/me">마이페이지</Link>
              {staff && room?.status === "active" && (
                <button disabled={busy} onClick={handleCloseClick}>
                  상담 종료 (DB 자동저장)
                </button>
              )}
            </nav>
          )}
        </header>

        {/* 도사님 전용 컨트롤 바: 만세력 1줄 요약 + AI 3단 스위치 (VIP·일반 공통) */}
        {staff && !archive && room?.id && (
          <div
            style={{
              background: "#F4F7FC",
              borderBottom: "1px solid #DCE3F0",
              padding: "8px 12px",
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              gap: "7px",
            }}
          >
            {/* 1줄: 고객 만세력 빠른 요약 + 펼치기 */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                fontSize: "12px",
              }}
            >
              <button
                type="button"
                onClick={() => setShowSaju((v) => !v)}
                style={{
                  border: "none",
                  background: "transparent",
                  padding: 0,
                  textAlign: "left",
                  color: "#1E3A5F",
                  fontWeight: 700,
                  cursor: "pointer",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                ✦{" "}
                {saju.loading
                  ? "만세력 불러오는 중…"
                  : sajuSummary || "저장된 고객 만세력 없음 (클릭해 확인)"}
              </button>
              <button
                type="button"
                onClick={() => setShowSaju((v) => !v)}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#245BC3",
                  fontWeight: 800,
                  fontSize: "11.5px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {showSaju ? "접기 ▲" : "원국표 보기 ▼"}
              </button>
            </div>

            {/* 2줄: 직접 상담 / AI 초안 / AI 자동 3단 스위치 */}
            {onChangeAiMode && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                }}
              >
                <div
                  role="group"
                  aria-label="도사님 AI 상담 모드"
                  style={{
                    display: "inline-flex",
                    background: "#E6ECF7",
                    borderRadius: "10px",
                    padding: "2px",
                    gap: "2px",
                  }}
                >
                  {AI_MODES.map((m) => {
                    const active = adviserAiMode === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        disabled={modeSaving}
                        onClick={() => handleModeClick(m.key)}
                        title={m.desc}
                        style={{
                          border: "none",
                          borderRadius: "8px",
                          padding: "5px 9px",
                          fontSize: "11.5px",
                          fontWeight: 800,
                          cursor: "pointer",
                          background: active ? "#0E1B33" : "transparent",
                          color: active ? "#F6C84C" : "#475467",
                          transition: "all 0.15s",
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {room.status === "active" && (
                  <button
                    type="button"
                    disabled={aiDrafting || busy}
                    onClick={handleGenerateDraft}
                    style={{
                      border: "1px solid #C7DAFA",
                      background: "#FFFFFF",
                      color: "#1D4ED8",
                      borderRadius: "8px",
                      padding: "5px 10px",
                      fontSize: "11.5px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {aiDrafting ? "AI 풀이 생성 중…" : "✨ AI 답변 초안"}
                  </button>
                )}
              </div>
            )}

            {adviserAiMode === "auto" && (
              <div
                style={{
                  fontSize: "11.5px",
                  fontWeight: 700,
                  color: "#067647",
                  background: "#ECFDF3",
                  border: "1px solid #ABEFC6",
                  borderRadius: "8px",
                  padding: "5px 9px",
                }}
              >
                🤖 AI 자동답변 ON · 고객이 질문하면 만세력 + 누적 상담 DB로 자동 응답합니다.
                (직접 답변도 언제든 가능합니다)
              </div>
            )}
          </div>
        )}

        {/* 펼쳐진 고객 만세력 원국표 패널 */}
        {staff && showSaju && room?.id && (
          <CustomerSajuPanel
            sajuData={saju.data}
            loading={saju.loading}
            error={saju.error}
            onReload={saju.reload}
            onClose={() => setShowSaju(false)}
          />
        )}

        {away && (
          <div
            role="status"
            style={{ background: "#fff4d6", padding: "8px 14px", flexShrink: 0 }}
          >
            <strong>지금은 부재중이십니다.</strong> 메시지를 남겨 주시면 도사님이 확인 후
            답장드립니다.
          </div>
        )}

        {canChoose && (
          <label className="dosaChoose">
            상담할 도사님{" "}
            <select disabled={busy} value={target} onChange={(e) => choose(e.target.value)}>
              {advisors
                .filter((a) => a.active)
                .map((a) => (
                  <option key={a.user_id} value={a.user_id}>
                    {a.display_name}
                  </option>
                ))}
            </select>
          </label>
        )}

        <section
          ref={scroll}
          className="dosaThread"
          aria-label="상담 대화"
          onScroll={(e) => {
            const el = e.currentTarget;
            following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
        >
          {showApproval && (
            <p className="dosaDay" role="status">
              도사님이 상담을 승인하셨습니다. 메시지를 보내세요.
            </p>
          )}
          {archive && !messages.length && <p className="dosaEmpty">저장된 대화가 없습니다.</p>}
          {!archive && !showApproval && !messages.length && (
            <p className="dosaEmpty">
              {target ? "첫 질문을 보내면 상담이 시작돼요." : "현재 상담 가능한 도사님이 없습니다."}
            </p>
          )}
          {messages.map((m, i) => {
            const mine = m.sender_id === uid;
            const date = new Date(m.sent_at),
              label = day.format(date);
            const newDay = !i || label !== day.format(new Date(messages[i - 1].sent_at));
            const group = newDay || messages[i - 1].sender_id !== m.sender_id;
            return (
              <Fragment key={m.sender_id + m.client_message_id}>
                {newDay && <div className="dosaDay">{label}</div>}
                <div className={"dosaLine" + (mine ? " outgoing" : "")}>
                  {!mine && (
                    <div className="dosaAvatar">
                      {group &&
                        (staff ? (
                          <span aria-hidden="true">고</span>
                        ) : (
                          <img src="/consult/dosa-symbol.png" alt="" />
                        ))}
                    </div>
                  )}
                  <div className="dosaContent">
                    {!mine && group && <strong>{staff ? customer : name}</strong>}
                    <div className="dosaMessage">
                      <span>{m.body}</span>
                      <time dateTime={m.sent_at}>{clock.format(date)}</time>
                    </div>
                  </div>
                </div>
              </Fragment>
            );
          })}
        </section>

        {/* AI 초안 추천 카드 (도사님이 확인 후 입력창에 반영) */}
        {staff && aiSuggestion && (
          <div
            style={{
              background: "#F0F5FF",
              borderTop: "1px solid #C7DAFA",
              padding: "10px 14px",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "6px",
              }}
            >
              <strong style={{ fontSize: "12px", color: "#1D4ED8" }}>
                ✨ Gemini 추천 답변 초안{" "}
                {aiRefCount > 0 ? `(과거 상담 DB ${aiRefCount}건 참고)` : "(만세력 기반)"}
              </strong>
              <button
                type="button"
                onClick={() => setAiSuggestion("")}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#667085",
                  fontSize: "12px",
                  cursor: "pointer",
                  fontWeight: 700,
                }}
              >
                닫기 ✕
              </button>
            </div>
            <p
              style={{
                margin: "0 0 8px",
                fontSize: "13px",
                lineHeight: 1.55,
                color: "#1E293B",
                whiteSpace: "pre-wrap",
                maxHeight: "130px",
                overflowY: "auto",
              }}
            >
              {aiSuggestion}
            </p>
            <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={handleApplySuggestion}
                style={{
                  border: "none",
                  background: "#0E1B33",
                  color: "#F6C84C",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  fontSize: "12px",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                입력창에 채우기 (수정 후 전송)
              </button>
            </div>
          </div>
        )}

        <footer className="dosaFoot">
          {aiError && (
            <p role="alert" style={{ color: "#B91C1C", fontSize: "12.5px", marginBottom: "6px" }}>
              {aiError}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {writable ? (
            <form
              className="dosaComposer"
              onSubmit={(e) => {
                following.current = true;
                send(e);
              }}
            >
              <textarea
                rows="1"
                maxLength={8000}
                aria-label="메시지 입력"
                placeholder={room?.status === "closed" ? "새 상담 질문 입력" : "메시지 입력"}
                value={draft}
                disabled={busy}
                onChange={(e) => changeDraft(e.target.value)}
              />
              <button disabled={busy || !draft.trim()} aria-label="메시지 보내기">
                ↑
              </button>
            </form>
          ) : staff && room?.status === "waiting" ? (
            <button className="dosaStart" disabled={busy} onClick={() => handle("start")}>
              채팅 시작
            </button>
          ) : null}
        </footer>
      </div>
    </main>
  );
}
