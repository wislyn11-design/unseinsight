"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/app/components/layout/site-header";
import { createClient } from "@/app/lib/supabase/client";

type SitemapLinkItem = {
  label: string;
  desc: string;
  href: string;
  badge?: string;
};

type SitemapGroup = {
  category: string;
  title: string;
  subtitle: string;
  items: SitemapLinkItem[];
};

const PUBLIC_GROUPS: SitemapGroup[] = [
  {
    category: "FORTUNE",
    title: "핵심 운세 풀이",
    subtitle: "만세력 사주 원국을 바탕으로 삶과 시기의 흐름을 살펴보세요",
    items: [
      {
        label: "오늘의 나침반",
        desc: "나의 30일 지도 · 오늘의 운세 · 오늘 일정 점보기",
        href: "/fortune/today",
      },
      {
        label: "사주총평",
        desc: "나의 인생 지도와 타고난 기질·강점·관계 종합 분석",
        href: "/fortune/saju",
        badge: "추천",
      },
      {
        label: "직업운",
        desc: "질문 3개로 풀어내는 평생 직업사주 · 이직 · 취업 · 인간관계",
        href: "/fortune/career",
        badge: "NEW",
      },
      {
        label: "재물운",
        desc: "평생 재물사주와 돈이 모이고 새는 흐름 분석",
        href: "/fortune/wealth",
      },
      {
        label: "자녀운",
        desc: "우리 아이 사주와 성장·양육 가이드",
        href: "/fortune/children",
      },
      {
        label: "궁합",
        desc: "두 사람의 조화와 관계 흐름 확인",
        href: "/fortune/compatibility",
      },
      {
        label: "2027년 토정비결",
        desc: "정미년 올해 총운 · 열두 달 흐름 · 분야별 상세 풀이",
        href: "/fortune/tojeong/2027",
      },
    ],
  },
  {
    category: "TOOLS",
    title: "운세 도구 · 참여 공간",
    subtitle: "일상에서 가볍게 열어보는 점괘·달력·소원 공간",
    items: [
      {
        label: "고민 점괘",
        desc: "지금 마음에 걸리는 고민을 바로 점쳐 보세요",
        href: "/fortune/oracle",
      },
      {
        label: "만세력",
        desc: "정확한 사주팔자 원국과 오행·대운 확인",
        href: "/fortune/manseryeok",
      },
      {
        label: "운세 캘린더",
        desc: "날짜별 운의 흐름과 중요한 날 미리 살피기",
        href: "/fortune/calendar",
      },
      {
        label: "소원함 (달빛 소원나무)",
        desc: "느티나무 가지에 소원을 매달고 서로 응원해요",
        href: "/fortune/wish-box",
      },
      {
        label: "사주 정보 입력",
        desc: "새로운 본인·가족 사주 등록하기",
        href: "/saju/input",
      },
    ],
  },
  {
    category: "CONSULT & SHOP",
    title: "1:1 상담 · 맞춤 부적",
    subtitle: "깊은 고민을 나누고 마음을 지켜주는 수호 부적까지",
    items: [
      {
        label: "1:1 운세상담",
        desc: "도사님·상담사와 직접 나누는 맞춤 운세 상담",
        href: "/consult/general",
      },
      {
        label: "부적 쇼핑몰",
        desc: "재물·건강·합격·인연, 30일 살아있는 맞춤 수호 부적",
        href: "/store",
      },
    ],
  },
  {
    category: "MY ACCOUNT",
    title: "내 계정 · 마이페이지",
    subtitle: "충전금·사주·부적함을 한곳에서 관리하세요",
    items: [
      {
        label: "마이페이지 홈",
        desc: "내 계정 정보와 이용 현황 한눈에 보기",
        href: "/mypage",
      },
      {
        label: "보유 충전금 · 쿠폰",
        desc: "충전금 잔액 확인, 충전 및 사용 내역 조회",
        href: "/mypage#wallet",
      },
      {
        label: "내 사주 관리",
        desc: "저장된 본인·가족·자녀 사주 추가 및 수정",
        href: "/mypage#saju",
      },
      {
        label: "내 부적함",
        desc: "발급받은 맞춤 수호 부적 확인 및 보관",
        href: "/mypage#talisman",
      },
    ],
  },
];

export default function SiteMapPage() {
  const [supabase] = useState(() => createClient());
  const [roles, setRoles] = useState<{ admin: boolean; adviser: boolean }>({
    admin: false,
    adviser: false,
  });

  useEffect(() => {
    let live = true;
    async function loadStaffRoles() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user?.id || !live) return;

        const [adviserRes, adminRes] = await Promise.all([
          supabase
            .from("dosa_chat_advisers")
            .select("user_id")
            .eq("user_id", user.id)
            .eq("active", true)
            .maybeSingle(),
          supabase
            .from("consult_admins")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle(),
        ]);

        if (live) {
          setRoles({
            admin: Boolean(adminRes.data),
            adviser: Boolean(adviserRes.data),
          });
        }
      } catch {
        // 권한 확인 실패 시 일반 메뉴만 표시
      }
    }
    void loadStaffRoles();
    return () => {
      live = false;
    };
  }, [supabase]);

  const staffItems: SitemapLinkItem[] = [];
  if (roles.admin) {
    staffItems.push({
      label: "관리자페이지",
      desc: "운세인사이트 서비스 운영·상품·권한 관리",
      href: "/admin/operations",
      badge: "관리자",
    });
  }
  if (roles.admin || roles.adviser) {
    staffItems.push({
      label: "상담관리",
      desc: "1:1 운세상담 접수 및 도사 상담 내역 관리",
      href: "/consult/me",
      badge: "관계자",
    });
  }

  return (
    <div className="min-h-screen bg-[#f8faff] pb-[calc(96px+env(safe-area-inset-bottom))] text-[#10203e] lg:pb-20">
      <SiteHeader />

      <main className="mx-auto max-w-[1320px] px-4 pt-8 sm:px-6 lg:px-10 lg:pt-12">
        {/* 상단 헤더 배너 */}
        <section
          style={{
            borderRadius: "26px",
            background: "linear-gradient(135deg, #0d1a38 0%, #173066 60%, #2158dc 100%)",
            padding: "36px 38px",
            color: "#ffffff",
            boxShadow: "0 18px 40px rgba(13, 26, 56, 0.14)",
          }}
        >
          <span
            style={{
              display: "inline-block",
              borderRadius: "9999px",
              border: "1px solid rgba(244, 214, 148, 0.45)",
              backgroundColor: "rgba(244, 214, 148, 0.14)",
              padding: "6px 14px",
              fontSize: "15px",
              fontWeight: 800,
              color: "#f6dc9f",
            }}
          >
            UNSEINSIGHT SITEMAP
          </span>
          <h1
            style={{
              margin: "14px 0 0",
              fontSize: "clamp(28px, 3vw, 40px)",
              fontWeight: 900,
              letterSpacing: "-0.03em",
              lineHeight: 1.24,
            }}
          >
            운세인사이트 전체 서비스 한눈에 보기
          </h1>
          <p
            style={{
              margin: "10px 0 0",
              fontSize: "19px",
              lineHeight: 1.6,
              color: "rgba(235, 242, 255, 0.88)",
            }}
          >
            원하는 운세 풀이, 만세력 도구, 상담과 마이페이지 메뉴로 바로 이동하실 수 있어요.
          </p>
        </section>

        {/* 서비스 그룹 목록 */}
        <div className="mt-8 flex flex-col gap-8">
          {PUBLIC_GROUPS.map((group) => (
            <section
              key={group.category}
              style={{
                borderRadius: "24px",
                border: "1px solid #dce6f5",
                backgroundColor: "#ffffff",
                padding: "28px 30px",
                boxShadow: "0 6px 20px rgba(15, 28, 56, 0.04)",
              }}
            >
              <div className="mb-5">
                <span
                  style={{
                    fontSize: "13.5px",
                    fontWeight: 800,
                    letterSpacing: "0.06em",
                    color: "#2158dc",
                  }}
                >
                  {group.category}
                </span>
                <h2
                  style={{
                    margin: "4px 0 0",
                    fontSize: "26px",
                    fontWeight: 900,
                    letterSpacing: "-0.025em",
                    color: "#0e1c38",
                  }}
                >
                  {group.title}
                </h2>
                <p style={{ margin: "6px 0 0", fontSize: "17.5px", color: "#526584" }}>
                  {group.subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((item) => (
                  <Link
                    key={item.href + item.label}
                    href={item.href}
                    className="unse-sitemap-card"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      borderRadius: "18px",
                      border: "1.5px solid #e1e9f6",
                      backgroundColor: "#fafcff",
                      padding: "20px 22px",
                      textDecoration: "none",
                      transition: "all 0.16s ease",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "20px",
                          fontWeight: 800,
                          color: "#10203e",
                          letterSpacing: "-0.02em",
                        }}
                      >
                        {item.label}
                      </span>
                      {item.badge ? (
                        <span
                          style={{
                            borderRadius: "9999px",
                            backgroundColor: item.badge === "NEW" ? "#0f1f42" : "#2158dc",
                            color: item.badge === "NEW" ? "#f4d694" : "#ffffff",
                            padding: "4px 10px",
                            fontSize: "13px",
                            fontWeight: 800,
                          }}
                        >
                          {item.badge}
                        </span>
                      ) : (
                        <span style={{ fontSize: "18px", fontWeight: 700, color: "#7a8fb0" }}>
                          →
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "16.5px",
                        lineHeight: 1.55,
                        color: "#526584",
                        wordBreak: "keep-all",
                      }}
                    >
                      {item.desc}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          ))}

          {/* 관계자 전용 섹션 (관리자 / 도사 권한 계정에게만 표시) */}
          {staffItems.length > 0 && (
            <section
              style={{
                borderRadius: "24px",
                border: "1.5px solid #cfd8f6",
                backgroundColor: "#f5f7ff",
                padding: "28px 30px",
              }}
            >
              <div className="mb-5">
                <span
                  style={{
                    fontSize: "13.5px",
                    fontWeight: 800,
                    letterSpacing: "0.06em",
                    color: "#3730a3",
                  }}
                >
                  STAFF ONLY
                </span>
                <h2
                  style={{
                    margin: "4px 0 0",
                    fontSize: "26px",
                    fontWeight: 900,
                    letterSpacing: "-0.025em",
                    color: "#1e1b4b",
                  }}
                >
                  관계자 전용 관리
                </h2>
                <p style={{ margin: "6px 0 0", fontSize: "17.5px", color: "#4f5580" }}>
                  관리자 및 도사 권한이 부여된 계정에만 표시되는 메뉴입니다.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {staffItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    className="unse-sitemap-card"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      borderRadius: "18px",
                      border: "1.5px solid #d5dcf7",
                      backgroundColor: "#ffffff",
                      padding: "20px 22px",
                      textDecoration: "none",
                      transition: "all 0.16s ease",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "20px",
                          fontWeight: 800,
                          color: "#2b388f",
                        }}
                      >
                        {item.label}
                      </span>
                      {item.badge && (
                        <span
                          style={{
                            borderRadius: "9999px",
                            backgroundColor: "#eef2ff",
                            color: "#3730a3",
                            padding: "4px 10px",
                            fontSize: "13px",
                            fontWeight: 800,
                          }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "16.5px",
                        lineHeight: 1.55,
                        color: "#4f5580",
                      }}
                    >
                      {item.desc}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <style>{`
        .unse-sitemap-card:hover {
          border-color: #2158dc !important;
          background-color: #ffffff !important;
          transform: translateY(-2px);
          box-shadow: 0 10px 24px rgba(33, 88, 220, 0.1);
        }
      `}</style>
    </div>
  );
}
