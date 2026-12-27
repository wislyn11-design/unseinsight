"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import DosaConsultWorkspace from "./DosaConsultWorkspace";
import CustomerConsultWorkspace from "./CustomerConsultWorkspace";
import { SiteHeader } from "@/app/components/layout/site-header";
import GuestServicePreview from "@/app/components/fortune/GuestServicePreview";
import { createClient } from "@/app/lib/supabase/client";

export default function Consult({ view = "customer", embedded = false }) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [authUser, setAuthUser] = useState(undefined);

  useEffect(() => {
    if (view === "me" || embedded) return;
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setAuthUser(data?.user ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setAuthUser(session?.user ?? null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase, view, embedded]);

  if (view === "me") {
    return <DosaConsultWorkspace />;
  }

  if (embedded) {
    return <CustomerConsultWorkspace />;
  }

  return (
    <div className="min-h-screen bg-[#f4f7fc] text-[#111f3c]">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[1640px] px-4 pb-16 pt-6 sm:px-7">
        {authUser === null ? (
          <GuestServicePreview serviceKey="consult" nextPath="/consult/general" />
        ) : authUser === undefined ? (
          <div className="grid min-h-[360px] place-items-center text-[16px] font-bold text-[#526584]">
            상담실 정보를 확인하고 있습니다…
          </div>
        ) : (
          <>
            <div className="mb-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && window.history.length > 1) {
                    router.back();
                  } else {
                    router.push("/consult/general");
                  }
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#d6e0f0] bg-white px-4 text-[16px] font-bold text-[#1e2d4a] shadow-2xs transition hover:bg-[#f1f5fe]"
              >
                ← 뒤로가기
              </button>
              <span className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#abefc6] bg-[#ecfdf3] px-4 text-[15.5px] font-extrabold text-[#067647]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16a34a]" />
                1:1 비공개 상담실
              </span>
            </div>
            <CustomerConsultWorkspace />
          </>
        )}
      </main>
    </div>
  );
}
