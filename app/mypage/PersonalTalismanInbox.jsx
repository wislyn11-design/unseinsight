"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const won = (v) => `${Number(v || 0).toLocaleString("ko-KR")}원`;

export default function PersonalTalismanInbox() {
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/fortune/talisman/my-offers", { cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (active && res.ok && json?.success === true) {
          setOffers(json.offers || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading || offers.length === 0) return null;

  const pendingCount = offers.filter((o) => o.status === "pending").length;

  return (
    <section
      style={{
        margin: "20px 0",
        padding: "22px 24px",
        borderRadius: 18,
        border: "1px solid #dfd7c7",
        background: "#faf7f0",
        color: "#15211d",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>도사님이 보낸 1:1 맞춤 부적</h2>
          {pendingCount > 0 && (
            <span style={{ padding: "3px 10px", borderRadius: 999, background: "#fef3c7", color: "#92400e", fontSize: 13.5, fontWeight: 800 }}>
              확인 대기 {pendingCount}건
            </span>
          )}
        </div>
      </div>

      <div style={{ display: "grid", gap: 12 }}>
        {offers.map((offer) => {
          const isPaid = offer.status === "paid";
          return (
            <div
              key={offer.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 14,
                flexWrap: "wrap",
                padding: "16px 18px",
                borderRadius: 14,
                background: "#ffffff",
                border: "1px solid #e6dece",
              }}
            >
              <div style={{ display: "grid", gap: 4 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span
                    style={{
                      padding: "3px 9px",
                      borderRadius: 999,
                      fontSize: 13,
                      fontWeight: 800,
                      background: isPaid ? "#dcfce7" : "#fef3c7",
                      color: isPaid ? "#166534" : "#92400e",
                    }}
                  >
                    {isPaid ? "수령 완료" : offer.price > 0 ? "결제 대기" : "무료 증정 도착"}
                  </span>
                  <strong style={{ fontSize: 17 }}>{offer.title}</strong>
                </div>
                {offer.subtitle && (
                  <p style={{ margin: 0, fontSize: 14.5, color: "#55615b" }}>{offer.subtitle}</p>
                )}
                <span style={{ fontSize: 14, fontWeight: 700, color: "#152c25" }}>
                  {offer.price > 0 ? won(offer.price) : "무료 증정"} · {offer.duration_days}일
                </span>
              </div>

              <Link
                href={`/fortune/talisman/offer/${offer.share_code}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: 44,
                  padding: "0 18px",
                  borderRadius: 10,
                  background: isPaid ? "#f3efe6" : "#152c25",
                  color: isPaid ? "#152c25" : "#ffffff",
                  border: isPaid ? "1px solid #d7cebd" : "none",
                  fontSize: 15,
                  fontWeight: 800,
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                }}
              >
                {isPaid ? "부적 열기 · 저장 →" : offer.price > 0 ? "미리보기 · 결제 →" : "부적 받기 →"}
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}