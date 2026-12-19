"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../../OperationsShell";
import styles from "../../Operations.module.css";

const CATEGORY_META = {
  today: { title: "오늘의 나침반 관리", desc: "오늘의 운세 노출 문구, 배너 및 연결 부적을 관리하는 공간입니다." },
  saju: { title: "사주총평 관리", desc: "사주총평 풀이 안내, 상품 가격 및 연결 부적을 관리하는 공간입니다." },
  wealth: { title: "재물운 관리", desc: "재물운 풀이 설정과 재물 개운 부적 노출을 관리하는 공간입니다." },
  children: { title: "자녀운 관리", desc: "자녀운 풀이 설정과 학업·수호 부적 노출을 관리하는 공간입니다." },
  compatibility: { title: "궁합 관리", desc: "궁합 풀이 설정과 인연·화합 부적 노출을 관리하는 공간입니다." },
  face: { title: "관상 관리", desc: "관상 서비스 오픈 설정 및 관련 안내를 관리하는 공간입니다." },
  tojeong: { title: "토정비결 관리", desc: "월별 토정비결 안내와 이달의 액운 방어 부적 연결을 관리하는 공간입니다." },
};

const won = (v) => `${Number(v || 0).toLocaleString("ko-KR")}원`;

export default function AdminFortuneChapterPage() {
  const params = useParams();
  const category = typeof params?.category === "string" ? params.category : "tojeong";
  const meta = CATEGORY_META[category] || {
    title: "운세 관리",
    desc: "해당 운세 서비스의 설정과 연결 상품을 관리하는 공간입니다.",
  };

  const access = useOperator();
  const [linkedProducts, setLinkedProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (access.status !== "ready") return;
    let active = true;
    async function loadLinked() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/admin/talisman/products?page=${encodeURIComponent(category)}`,
          { cache: "no-store" },
        );
        const data = await res.json().catch(() => null);
        if (active && res.ok && data?.success === true) {
          setLinkedProducts(data.products || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadLinked();
    return () => {
      active = false;
    };
  }, [access.status, category]);

  return (
    <OperationsShell
      section={`fortune-${category}`}
      subSection="config"
      title={meta.title}
      access={access}
    >
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <h2>이 페이지에 연결된 부적 상품 ({linkedProducts.length}개)</h2>
            <p className={styles.opsHelp}>{meta.desc}</p>
          </div>
          <Link
            href="/admin/operations/talisman?tab=products"
            className={`${styles.button} ${styles.buttonPrimary}`}
          >
            부적 상품 등록 · 수정하러 가기 →
          </Link>
        </div>

        {loading ? (
          <div className={styles.placeholder}>연결된 부적 상품을 확인하고 있습니다.</div>
        ) : linkedProducts.length === 0 ? (
          <div className={styles.placeholder}>
            <p style={{ margin: 0 }}>
              아직 이 운세 페이지에 노출하도록 지정된 부적 상품이 없습니다.
            </p>
            <p className={styles.opsHelp}>
              왼쪽 메뉴의 ‘쇼핑몰 → 부적 → 부적 상품 등록 · 관리’에서 노출 페이지에 체크하면 여기에 자동으로 연결됩니다.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {linkedProducts.map((p) => (
              <div key={p.id} className={styles.dayCard}>
                <div className={styles.toolbar}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className={styles.hanjaChip}>{p.default_hanja || "榮"}</span>
                    <div>
                      <strong style={{ fontSize: 18 }}>{p.name}</strong>
                      <div className={styles.memberId}>
                        판매가 {won(p.sale_price)} · {p.duration_days}일 · 상태:{" "}
                        {p.status === "active" ? "판매 중" : p.status === "soldout" ? "품절" : "숨김"}
                      </div>
                    </div>
                  </div>
                  <Link
                    href="/admin/operations/talisman?tab=products"
                    className={styles.button}
                  >
                    수정하기
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={styles.panel}>
        <h2 style={{ margin: "0 0 10px", fontSize: 20 }}>세부 관리 기능 (확장 예정)</h2>
        <p className={styles.opsHelp} style={{ fontSize: 16 }}>
          앞으로 {meta.title}에 필요한 문구 설정, 가격 조정, 프롬프트 관리 등의 기능을 이 화면에 하나씩 추가해 나갈 수 있습니다.
        </p>
      </section>
    </OperationsShell>
  );
}