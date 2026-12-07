"use client";

import { useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";
import styles from "../Operations.module.css";

const pageSize = 20;
const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" });

export default function OperationsMembersPage() {
  const access = useOperator();
  const { db, status } = access;
  const [input, setInput] = useState("");
  const [request, setRequest] = useState({ query: "", page: 0 });
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (status !== "ready") return;
    const controller = new AbortController();

    async function loadMembers() {
      try {
        const { data, error } = await db.rpc("operations_members", {
          p_query: request.query,
          p_offset: request.page * pageSize,
        }).abortSignal(controller.signal);
        if (error) throw error;
        if (!controller.signal.aborted) setResult({ request, rows: data ?? [] });
      } catch {
        if (!controller.signal.aborted) setResult({ request, error: true });
      }
    }

    void loadMembers();
    return () => controller.abort();
  }, [db, status, request]);

  const current = result?.request === request ? result : null;
  const rows = current?.rows;

  return (
    <OperationsShell section="members" title="회원 관리" access={access}>
      <section className={styles.panel}>
        <form className={styles.search} onSubmit={(event) => {
          event.preventDefault();
          setRequest({ query: input.trim(), page: 0 });
        }}>
          <input aria-label="이메일 또는 회원 ID" placeholder="이메일 또는 회원 ID로 검색" value={input}
            maxLength={254} onChange={(event) => setInput(event.target.value)} />
          <button type="submit" className={styles.button}>검색</button>
        </form>
        {rows?.length ? <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th scope="col">이메일</th><th scope="col">회원 ID</th><th scope="col">가입일</th><th scope="col">계정 상태</th></tr></thead>
              <tbody>{rows.slice(0, pageSize).map((member) => (
                <tr key={member.id}>
                  <td>{member.email || "—"}</td>
                  <td className={styles.memberId}>{member.id}</td>
                  <td>{member.joined_at ? dateFormat.format(new Date(member.joined_at)) : "—"}</td>
                  <td>{member.account_status}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className={styles.pagination}>
            <button type="button" className={styles.button} disabled={request.page === 0}
              onClick={() => setRequest({ ...request, page: request.page - 1 })}>이전</button>
            <span>{request.page + 1} 페이지</span>
            <button type="button" className={styles.button} disabled={rows.length <= pageSize}
              onClick={() => setRequest({ ...request, page: request.page + 1 })}>다음</button>
          </div>
        </> : <div className={styles.placeholder}>
          <p role="status">{current?.error ? "회원 목록을 불러오지 못했습니다." : rows ? "표시할 회원이 없습니다." : "회원 목록을 불러오는 중입니다."}</p>
          {Boolean(current?.error || (rows && request.page > 0)) && <button type="button" className={styles.button}
            onClick={() => setRequest({ ...request, page: current.error ? request.page : request.page - 1 })}>
            {current.error ? "다시 시도" : "이전"}
          </button>}
        </div>}
      </section>
    </OperationsShell>
  );
}
