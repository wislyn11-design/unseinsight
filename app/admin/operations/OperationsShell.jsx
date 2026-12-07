"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import styles from "./Operations.module.css";

const menu = [
  ["overview", "운영 현황", "/admin/operations"],
  ["fortune", "오늘의 운세 페이지 관리", "/admin/fortune-wait"],
  ["members", "회원 관리", "/admin/operations/members"],
  ["consult", "상담 관리", "/admin/operations/consult"],
];
const icons = {
  overview: "M4 19h16 M6 16v-4m6 4V8m6 8V4",
  fortune: "M4 5h16v11H4z M9 20h6m-3-4v4",
  members: "M16 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2",
  signup: "M15 7a3 3 0 1 0-6 0 3 3 0 0 0 6 0ZM4 19a7 7 0 0 1 11-5m4-1v8m-4-4h8",
  consult: "M20 11a8 8 0 0 1-8 8H5l1-4a8 8 0 1 1 14-4Z",
  spark: "M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z",
};

export function OperationsIcon({ name }) {
  return <svg className={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={icons[name]} />
  </svg>;
}

export function useOperator() {
  const [db] = useState(createClient);
  const [access, setAccess] = useState({ status: "loading", consultLink: "/admin/operations/consult" });

  useEffect(() => {
    let active = true;
    let generation = 0;
    const consultLink = "/admin/operations/consult";

    async function verify() {
      const request = ++generation;
      function update(status, link = consultLink) {
        if (active && request === generation) setAccess({ status, consultLink: link });
      }

      try {
        const { data: auth, error: authError } = await db.auth.getUser();
        if (!auth?.user && (!authError || authError.name === "AuthSessionMissingError")) {
          update("login");
          return;
        }
        if (authError) throw authError;
        const userId = auth.user.id;
        const { data: operator, error } = await db.from("consult_admins")
          .select("user_id").eq("user_id", userId).maybeSingle();
        if (error) throw error;
        if (!operator) {
          update("forbidden");
          return;
        }

        const { data: adviser } = await db.from("dosa_chat_advisers")
          .select("user_id").eq("user_id", userId).eq("active", true).maybeSingle();
        update("ready", adviser ? "/consult/me" : consultLink);
      } catch {
        update("error");
      }
    }

    void verify();
    const { data: { subscription } } = db.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        generation++;
        setAccess({ status: "login", consultLink });
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [db]);

  return { db, ...access };
}

const accessMessages = {
  loading: "운영자 권한을 확인하고 있어요.",
  login: "운영자 계정으로 로그인해 주세요.",
  forbidden: "운영자 권한이 필요한 페이지입니다.",
  error: "운영자 권한을 확인하지 못했습니다. 잠시 후 다시 열어 주세요.",
};

export default function OperationsShell({ section, title, access, children }) {
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href={access.status === "ready" ? "/admin/operations" : "/home"} className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">☉</span>운세인사이트
        </Link>
        {access.status === "ready" && <nav className={styles.nav} aria-label="운영자 메뉴">
          {menu.map(([key, label, href]) => (
            <Link key={key} href={key === "consult" ? access.consultLink : href}
              aria-current={section === key ? "page" : undefined}>
              <OperationsIcon name={key} />{label}
            </Link>
          ))}
        </nav>}
        <Link className={styles.home} href="/home">사이트 홈으로</Link>
      </aside>
      <main className={styles.main}>
        <header className={styles.heading}><h1>{title}</h1></header>
        {access.status === "ready" ? children : <p role="status" className={styles.panel}>{accessMessages[access.status]}</p>}
      </main>
    </div>
  );
}
