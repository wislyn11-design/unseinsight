"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatBirthTime, getDayMasterIdentity } from "@/app/lib/saju/display-profile";
import styles from "./SajuOverviewSection.module.css";

export const sampleServices = [
  { id:1, group:"나의 본질", icon:"✦", title:"한눈에 보는 나의 사주", short:"사주 전체의 핵심과 삶의 방향을 한 번에 살펴봐요.", eyebrow:"나를 설명하는 한 문장", headline:"차분함 속에 단단한 추진력을 품은, 시간이 갈수록 빛나는 사람입니다.", paragraphs:[{title:"사주의 중심",body:"겉으로는 신중하고 부드러워 보이지만, 마음속에는 스스로 세운 기준과 끝까지 해내려는 힘이 자리합니다."},{title:"삶의 방향",body:"경험이 쌓일수록 판단과 표현이 안정되는 후반 성장형에 가깝습니다. 쌓아 온 지식과 관계가 앞으로 더 큰 자산으로 이어집니다."}], tip:"속도보다 방향을 믿어보세요. 오래 쌓아 온 것이 결국 가장 큰 힘이 됩니다." },
  { id:2, group:"나의 본질", icon:"◐", title:"타고난 성격과 기질", short:"겉으로 보이는 모습과 내면의 진짜 성향을 알아봐요.", eyebrow:"겉과 속의 조화", headline:"섬세하게 살피고 신중하게 결정하며, 마음을 주면 오래 지키는 편입니다.", paragraphs:[{title:"겉으로 보이는 나",body:"낯선 환경에서는 먼저 분위기를 읽고 생각을 정리합니다. 필요한 순간에는 정확한 의견을 내는 사람입니다."},{title:"내면의 성향",body:"감정과 생각의 깊이가 있어 혼자 정리하는 시간이 필요합니다. 감정을 조금씩 표현하는 연습이 도움이 됩니다."}], tip:"결론뿐 아니라 그 결론에 도달한 과정도 가까운 사람에게 들려주세요." },
  { id:3, group:"나의 본질", icon:"◆", title:"나의 강점과 숨은 가능성", short:"타고난 장점과 아직 발견하지 못한 잠재력을 찾아봐요.", eyebrow:"오래 갈수록 강해지는 힘", headline:"꾸준함과 현실 감각, 사람의 마음을 읽는 섬세함이 가장 큰 자산입니다.", paragraphs:[{title:"이미 가진 강점",body:"복잡한 상황에서도 중요한 것을 구분하고 순서를 잡는 능력이 있습니다."},{title:"숨은 가능성",body:"경험을 말과 글로 정리해 다른 사람에게 전달할 때 영향력이 더 크게 발달합니다."}], tip:"잘하는 일을 혼자 완성하는 데 그치지 말고, 설명하고 나누는 단계까지 넓혀보세요." },
  { id:4, group:"균형과 관계", icon:"△", title:"주의해야 할 성향", short:"반복하기 쉬운 어려움과 균형이 필요한 부분을 살펴봐요.", eyebrow:"조금 덜어내면 편안해지는 것", headline:"책임감이 지나치면 모든 짐을 혼자 지려는 모습으로 나타날 수 있습니다.", paragraphs:[{title:"반복하기 쉬운 패턴",body:"완벽하게 준비할 때까지 시작을 미루거나 다른 사람의 몫까지 떠안을 수 있습니다."},{title:"균형을 찾는 방법",body:"지금 가능한 첫 단계를 선택하고, 역할과 책임의 경계를 분명히 하는 것이 좋습니다."}], tip:"오늘 해야 할 일 중 ‘내가 아니어도 되는 일’ 하나를 내려놓아 보세요." },
  { id:5, group:"균형과 관계", icon:"◎", title:"인간관계 방식", short:"사람과 가까워지고 신뢰를 쌓는 나만의 방식을 알아봐요.", eyebrow:"천천히, 그러나 깊게", headline:"많은 사람과 넓게 지내기보다 마음이 맞는 사람과 오래 신뢰를 쌓습니다.", paragraphs:[{title:"관계의 시작",body:"상대의 말과 행동을 충분히 살핀 뒤 마음을 열고, 신뢰가 생기면 약속을 중요하게 여깁니다."},{title:"갈등이 생겼을 때",body:"생각을 정리할 시간이 필요하다는 말을 먼저 전하면 관계가 한결 편안해집니다."}], tip:"마음을 알아주길 기다리기보다 작은 말로 먼저 표현해 보세요." },
  { id:6, group:"균형과 관계", icon:"五", title:"오행으로 보는 에너지 균형", short:"목·화·토·금·수의 조화와 생활 속 보완법을 확인해요.", eyebrow:"나를 움직이는 다섯 가지 기운", headline:"안정과 현실을 만드는 힘이 중심을 잡고, 표현과 확장이 균형을 더해줍니다.", paragraphs:[{title:"강하게 나타나는 기운",body:"토의 기운은 책임감과 현실 감각, 계획을 실제 결과로 만드는 힘으로 이어집니다."},{title:"생활 속 보완",body:"가벼운 산책과 새로운 배움, 밝은 공간에서의 대화가 표현과 확장을 도와줍니다."}], tip:"오행은 좋고 나쁨의 점수가 아니라, 나의 에너지를 이해하는 지도입니다." },
  { id:7, group:"일·돈·사랑", icon:"▣", title:"일과 직업 성향", short:"능력이 잘 발휘되는 일의 방식과 환경을 찾아봐요.", eyebrow:"나답게 성과를 만드는 방식", headline:"기준이 분명하고 축적이 중요한 환경에서 전문성과 책임감이 빛납니다.", paragraphs:[{title:"일하는 방식",body:"목표와 역할이 분명할 때 집중력이 높고, 경험과 신뢰가 쌓이는 일을 잘합니다."},{title:"잘 맞는 환경",body:"자율성을 주되 결과 기준이 명확하고, 충분히 준비한 뒤 실행할 수 있는 환경이 잘 맞습니다."}], tip:"직업 이름보다 어떤 방식으로 일할 때 힘이 나는지를 먼저 살펴보세요." },
  { id:8, group:"일·돈·사랑", icon:"₩", title:"돈을 대하는 기본 성향", short:"수입·소비·저축에서 나타나는 기본 습관을 살펴봐요.", eyebrow:"안정을 바탕으로 기회를 만드는 재물관", headline:"확실한 기반을 지키면서, 이해한 분야의 기회를 천천히 넓히는 방식이 어울립니다.", paragraphs:[{title:"돈을 버는 방식",body:"실력과 신뢰를 쌓아 수입을 키우는 안정적인 방식이 중심입니다."},{title:"관리할 때의 주의점",body:"목적별로 돈의 경계를 나누고 기회성 지출에는 미리 정한 기준을 적용하는 것이 좋습니다."}], tip:"자세한 시기별 수입과 지출 흐름은 재물운에서 이어서 보여주세요." },
  { id:9, group:"일·돈·사랑", icon:"♡", title:"사랑과 연애의 기본 성향", short:"호감을 느끼고 사랑을 표현하는 나만의 방식을 알아봐요.", eyebrow:"말보다 행동으로 깊어지는 사랑", headline:"쉽게 마음을 열지는 않지만, 믿음을 주고받으면 오래 곁을 지키는 사람입니다.", paragraphs:[{title:"사랑의 표현",body:"화려한 표현보다 상대의 필요를 기억하고 실제로 챙기는 방식으로 마음을 전합니다."},{title:"관계에서 필요한 것",body:"서운함을 오래 참다가 한꺼번에 꺼내지 않도록 작은 감정을 그때그때 알려주는 것이 중요합니다."}], tip:"상대가 알아주기를 기다리기보다 원하는 것을 부드럽고 구체적으로 말해보세요." },
  { id:10, group:"현재의 흐름과 조언", icon:"↗", title:"지금까지 이어진 성장 흐름", short:"지금의 나를 만든 성장 주제와 전환을 살펴봐요.", eyebrow:"시간이 나의 편이 되는 흐름", headline:"초반의 경험이 중년 이후 힘 있게 연결되는, 축적형 성장 리듬을 가졌습니다.", paragraphs:[{title:"지나온 흐름",body:"시행착오를 거치며 현실을 보는 눈과 쉽게 흔들리지 않는 내면의 힘이 만들어졌습니다."},{title:"현재로 이어진 힘",body:"쌓은 경험을 선택적으로 활용하면서 삶의 주도권이 커집니다."}], tip:"지나온 경험이 지금 어떤 힘으로 이어졌는지 살펴보세요." },
  { id:11, group:"현재의 흐름과 조언", icon:"◷", title:"현재 내가 지나고 있는 시기", short:"지금 대운의 핵심 주제와 준비해야 할 일을 확인해요.", eyebrow:"지금 10년의 핵심 주제", headline:"지금은 흩어진 경험을 하나의 방향으로 모으고, 내 이름의 기반을 만드는 시기입니다.", paragraphs:[{title:"현재의 기회",body:"오랫동안 생각해 온 일을 구체적인 형태로 만들기에 좋은 흐름입니다."},{title:"주의할 선택",body:"가장 오래 이어갈 한 가지를 중심에 두고 나머지는 그 목표를 돕는 방식으로 정리해 보세요."}], tip:"더 많이 시작하기보다 이미 시작한 것의 완성도를 높이는 데 힘을 모아보세요." },
  { id:12, group:"현재의 흐름과 조언", icon:"☼", title:"나를 위한 실천 조언", short:"사주 흐름을 오늘의 작은 행동으로 연결해봐요.", eyebrow:"오늘부터 시작하는 세 가지", headline:"내가 가진 힘을 믿되, 혼자 버티지 않고 세상과 나누는 연습이 필요합니다.", paragraphs:[{title:"더 살려야 할 것",body:"꾸준함과 현실 감각, 사람을 세심하게 살피는 힘은 이미 충분한 자산입니다."},{title:"조금 내려놓을 것",body:"완벽하게 준비해야 시작할 수 있다는 생각과 모든 기대를 만족시켜야 한다는 부담은 내려놓아도 좋습니다."}], tip:"미뤄 둔 일 하나를 20분만 시작하고, 믿는 사람 한 명에게 계획을 이야기해 보세요." },
];

const overviewSections = [
  { key: "essence", group: "나의 본질", label: "나의 본질", shortLabel: "나의 본질", ids: [1, 2, 3] },
  { key: "balance", group: "균형과 관계", label: "균형과 관계", shortLabel: "균형과 관계", ids: [4, 5, 6] },
  { key: "workMoneyLove", group: "일·돈·사랑", label: "직업·돈·사랑", shortLabel: "직업·돈·사랑", ids: [7, 8, 9] },
  { key: "flow", group: "현재의 흐름과 조언", label: "현재의 흐름과 조언", shortLabel: "흐름과 조언", ids: [10, 11, 12] },
];

const koreanBirthTime = formatBirthTime;

function getChartId(entry) {
  return String(entry?.chartId || entry?.chart_id || entry?.id || "").trim();
}

function extractLocalDaeunInfo(entry) {
  const chartEnvelope = entry?.chartData || entry?.chart_data || {};
  const saju = entry?.chart || chartEnvelope.chart || entry || {};
  const daeun = saju?.daeun;
  const solarMatch = String(saju?.solarDate || "").match(/^(\d{4})/);
  const birthSolarYear = solarMatch ? Number(solarMatch[1]) : null;

  const rawList = Array.isArray(daeun?.daeuns) ? daeun.daeuns : [];
  const periods = rawList.map((item, index) => {
    const next = rawList[index + 1];
    const startAge = Number.isFinite(Number(item?.startAge)) ? Number(item.startAge) : null;
    const nextStart = Number.isFinite(Number(next?.startAge)) ? Number(next.startAge) : null;
    const endAge = startAge !== null ? (nextStart !== null ? nextStart - 1 : startAge + 9) : null;
    const startYear =
      birthSolarYear !== null && startAge !== null ? birthSolarYear + startAge - 1 : null;
    const endYear =
      birthSolarYear !== null && endAge !== null ? birthSolarYear + endAge - 1 : null;
    const ganji =
      (typeof item?.ganji === "string" && item.ganji.trim()) ||
      `${item?.gan || ""}${item?.ji || ""}`.trim() ||
      null;

    return {
      factId: `DAEUN_${String(index + 1).padStart(2, "0")}`,
      index: index + 1,
      ganji,
      startAge,
      endAge,
      startYear,
      endYear,
    };
  });

  const daeunSu = Number.isFinite(Number(daeun?.daeunSu))
    ? Number(daeun.daeunSu)
    : periods[0]?.startAge ?? null;
  const direction =
    typeof daeun?.isForward === "boolean"
      ? daeun.isForward
        ? "순행"
        : "역행"
      : "";

  return {
    periods,
    daeunMeta:
      daeunSu !== null || direction || birthSolarYear !== null
        ? { daeunSu, direction, birthSolarYear }
        : null,
  };
}

function buildIntroProfile(entry) {
  if (!entry || typeof entry !== "object") return null;

  const chartEnvelope = entry.chartData || entry.chart_data || {};
  const localChart = entry.chart || chartEnvelope.chart || entry;
  const profile =
    entry.profile ||
    entry.birthProfile ||
    chartEnvelope.birthProfile ||
    localChart?.birthProfile ||
    {};

  const name =
    profile.profileName ||
    profile.profile_name ||
    localChart?.profileName ||
    localChart?.profile_name ||
    "";
  const birthDate =
    profile.birthDate ||
    profile.birth_date ||
    localChart?.birthDate ||
    localChart?.birth_date ||
    localChart?.solarDate ||
    "";

  if (!birthDate) return null;

  const birthTime =
    profile.birthTime ||
    profile.birth_time ||
    localChart?.birthTime ||
    localChart?.birth_time ||
    "";
  const birthTimeUnknown = Boolean(
    profile.birthTimeUnknown ??
      profile.birth_time_unknown ??
      localChart?.birthTimeUnknown ??
      localChart?.birth_time_unknown ??
      false,
  );
  const calendarType =
    profile.calendarType ||
    profile.calendar_type ||
    localChart?.calendarType ||
    localChart?.calendar_type ||
    "solar";
  const isLeapMonth = Boolean(
    profile.isLeapMonth ??
      profile.is_leap_month ??
      localChart?.isLeapMonth ??
      localChart?.is_leap_month ??
      false,
  );

  return {
    name: name || "사용자",
    birthDate,
    solarDate: localChart?.solarDate || "",
    birthTime: birthTimeUnknown ? "" : koreanBirthTime(birthTime),
    birthTimeUnknown,
    calendarType,
    isLeapMonth,
  };
}

function formatProfileBirthDate(profile) {
  const match = String(profile?.birthDate || "").match(
    /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/,
  );
  if (!match) return String(profile?.birthDate || "");

  const calendarLabel = profile?.calendarType === "lunar" ? "음력" : "양력";
  const leapLabel = profile?.isLeapMonth ? " · 윤달" : "";
  return `${match[1]}년 ${Number(match[2])}월 ${Number(match[3])}일 (${calendarLabel}${leapLabel})`;
}

const LIFE_MAP_DECADES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

function calculateCurrentAge(birthDate, solarDate) {
  const refDate = solarDate || birthDate;
  const match = String(refDate || "").match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (!match) return null;

  const today = new Date();
  const birthYear = Number(match[1]);
  const birthMonth = Number(match[2]);
  const birthDay = Number(match[3]);
  let age = today.getFullYear() - birthYear;
  if (
    today.getMonth() + 1 < birthMonth ||
    (today.getMonth() + 1 === birthMonth && today.getDate() < birthDay)
  ) {
    age -= 1;
  }
  return Number.isFinite(age) && age >= 0 ? age : null;
}

function calculateKoreanAge(birthSolarYear, fallbackAge) {
  if (Number.isFinite(birthSolarYear)) {
    return Math.max(1, new Date().getFullYear() - birthSolarYear + 1);
  }
  return Number.isFinite(fallbackAge) ? fallbackAge + 1 : null;
}

function decadeForAge(age) {
  if (!Number.isFinite(age)) return 10;
  if (age >= 100) return 100;
  return Math.max(10, Math.floor(age / 10) * 10);
}

function periodOverlapsDecade(period, decade) {
  if (!Number.isFinite(period?.startAge) || !Number.isFinite(period?.endAge)) {
    return false;
  }
  const rangeEnd = decade === 100 ? Number.POSITIVE_INFINITY : decade + 9;
  return period.startAge <= rangeEnd && period.endAge >= decade;
}

function daeunLabel(period) {
  if (!period) return "확인 중";
  const ageRange =
    Number.isFinite(period.startAge) && Number.isFinite(period.endAge)
      ? `${period.startAge}~${period.endAge}세`
      : `${period.index || "-"}번째 대운`;
  return period.ganji ? `${ageRange} · ${period.ganji}` : ageRange;
}

const ELEMENT_KO_NAME = {
  木: "목 기운",
  火: "화 기운",
  土: "토 기운",
  金: "금 기운",
  水: "수 기운",
};

function daeunParts(period) {
  if (!period) return { range: "확인 중", ganji: "" };
  const range =
    Number.isFinite(period.startAge) && Number.isFinite(period.endAge)
      ? `${period.startAge}~${period.endAge}세`
      : `${period.index || "-"}번째 대운`;
  const ganji = period.ganji ? String(period.ganji).trim() : "";
  return { range, ganji };
}

function findCurrentAndNextDaeun(periods, currentAge, birthSolarYear) {
  const list = Array.isArray(periods) ? periods : [];
  if (list.length === 0) return { currentPeriod: null, nextPeriod: null, currentIndex: -1 };

  const currentYear = new Date().getFullYear();
  let idx = list.findIndex(
    (p) =>
      Number.isFinite(p?.startYear) &&
      Number.isFinite(p?.endYear) &&
      currentYear >= p.startYear &&
      currentYear <= p.endYear,
  );

  if (idx === -1) {
    const kAge = calculateKoreanAge(birthSolarYear, currentAge);
    const refAge = Number.isFinite(kAge) ? kAge : currentAge;
    if (Number.isFinite(refAge)) {
      idx = list.findIndex(
        (p) =>
          Number.isFinite(p?.startAge) &&
          Number.isFinite(p?.endAge) &&
          refAge >= p.startAge &&
          refAge <= p.endAge,
      );
      if (idx === -1 && Number.isFinite(list[0]?.startAge) && refAge < list[0].startAge) {
        return { currentPeriod: null, nextPeriod: list[0], currentIndex: -1 };
      }
    }
  }

  const currentPeriod = idx >= 0 ? list[idx] : null;
  const nextPeriod = idx >= 0 ? list[idx + 1] || null : list[0] || null;
  return { currentPeriod, nextPeriod, currentIndex: idx };
}

function mergeEssenceServices(baseServices, essence) {
  const essenceById = new Map(
    (Array.isArray(essence) ? essence : []).map((item) => [Number(item.id), item]),
  );

  return baseServices.map((service) => {
    const generated = essenceById.get(service.id);
    if (!generated) return service;

    return {
      ...service,
      eyebrow: generated.eyebrow,
      headline: generated.headline,
      keywords: generated.keywords,
      paragraphs: generated.paragraphs,
      tip: generated.tip,
      basis: generated.basis || "",
      loading: false,
      error: false,
      loadingMessage: "",
    };
  });
}

function buildSectionStatusServices(
  baseServices,
  section,
  message,
  failed = false,
) {
  const targetIds = new Set(section.ids);
  return baseServices.map((service) => {
    if (!targetIds.has(service.id)) return service;

    return {
      ...service,
      eyebrow: failed ? "풀이를 불러오지 못했습니다" : "원국과 대운 분석 중",
      headline: failed
        ? `${section.label}에 대한 사주풀이를 불러오지 못했습니다.`
        : `만세력을 바탕으로 ${section.label}을 깊이 있게 살펴보고 있습니다.`,
      keywords: [],
      paragraphs: [
        {
          title: failed
            ? "다시 확인해 주세요"
            : `${section.label}을 살펴보고 있습니다`,
          body: message,
        },
      ],
      tip: failed
        ? "잠시 후 다시 시도해 주세요."
        : "원국과 대운을 충분히 살펴본 뒤 상세한 사주풀이를 보여드립니다.",
      basis: "",
      loading: !failed,
      error: failed,
      loadingMessage: message,
    };
  });
}

const RETRY_BTN_STYLE = {
  marginTop: "14px",
  padding: "8px 16px",
  borderRadius: "999px",
  border: "1px solid #2866ce",
  background: "#2866ce",
  color: "#fff",
  fontSize: "13.5px",
  fontWeight: 700,
  cursor: "pointer",
};

function describePeriodTiming(period, currentYear, currentAge, birthSolarYear) {
  if (!period) return { status: "unknown", label: "" };
  const refAge = calculateKoreanAge(birthSolarYear, currentAge) ?? currentAge;

  if (Number.isFinite(period.startYear) && Number.isFinite(period.endYear)) {
    if (currentYear >= period.startYear && currentYear <= period.endYear) {
      const yearNum = currentYear - period.startYear + 1;
      const remain = period.endYear - currentYear;
      return {
        status: "active",
        label: remain > 0 ? `지금 진행 중 (${yearNum}년차 · ${remain}년 남음)` : "지금 진행 중",
      };
    }
    if (currentYear < period.startYear) {
      const diff = period.startYear - currentYear;
      return { status: "upcoming", label: diff === 1 ? "내년 진입" : `${diff}년 뒤 진입` };
    }
    return { status: "past", label: "지나온 시기" };
  }

  if (Number.isFinite(period.startAge) && Number.isFinite(period.endAge) && Number.isFinite(refAge)) {
    if (refAge >= period.startAge && refAge <= period.endAge) {
      const yearNum = refAge - period.startAge + 1;
      return { status: "active", label: `지금 진행 중 (${yearNum}년차)` };
    }
    if (refAge < period.startAge) {
      const diff = period.startAge - refAge;
      return { status: "upcoming", label: `${diff}년 뒤 진입` };
    }
    return { status: "past", label: "지나온 시기" };
  }

  return { status: "unknown", label: "" };
}

function formatAgeSpan(period) {
  if (!period) return "";
  if (Number.isFinite(period.startAge) && Number.isFinite(period.endAge)) {
    return `${period.startAge}~${period.endAge}세`;
  }
  if (Number.isFinite(period.startAge)) {
    return `${period.startAge}~${period.startAge + 9}세`;
  }
  return `${period.index || "-"}번째 대운`;
}

function formatYearSpan(period) {
  if (!period) return "";
  if (Number.isFinite(period.startYear) && Number.isFinite(period.endYear)) {
    return `${period.startYear}~${period.endYear}년`;
  }
  if (Number.isFinite(period.startYear)) {
    return `${period.startYear}~${period.startYear + 9}년`;
  }
  return "";
}

const GAN_HAN_MAP = {
  갑: "甲", 을: "乙", 병: "丙", 정: "丁", 무: "戊",
  기: "己", 경: "庚", 신: "辛", 임: "壬", 계: "癸",
};

const JI_HAN_MAP = {
  자: "子", 축: "丑", 인: "寅", 묘: "卯", 진: "辰", 사: "巳",
  오: "午", 미: "未", 신: "申", 유: "酉", 술: "戌", 해: "亥",
};

function resetAllFortuneScrollTop() {
  if (typeof window === "undefined") return;
  const overview = document.getElementById("saju-overview-top");
  if (overview) {
    overview.scrollTop = 0;
    let parent = overview.parentElement;
    while (parent) {
      if (parent.scrollTop > 0) parent.scrollTop = 0;
      parent = parent.parentElement;
    }
  }
  const fortuneContent = document.getElementById("fortune-content");
  if (fortuneContent) fortuneContent.scrollTop = 0;
  const mainEl = document.querySelector("main");
  if (mainEl) mainEl.scrollTop = 0;
  if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: "auto" });
}

function formatGanjiWithHanja(ganji) {
  const raw = String(ganji || "").trim();
  if (!raw) return "-";
  if (raw.length >= 2) {
    const g = GAN_HAN_MAP[raw[0]];
    const j = JI_HAN_MAP[raw[1]];
    if (g && j) return `${raw[0]}${raw[1]} (${g}${j})`;
  }
  return raw;
}

function TopDaeunEntryBanner({
  periods,
  daeunMeta,
  currentAge,
  peakFortune,
  peakLoading,
  onJumpToDecade,
}) {
  const list = Array.isArray(periods) ? periods : [];
  if (list.length === 0 && !peakFortune && !peakLoading) return null;

  const currentYear = new Date().getFullYear();
  const birthSolarYear = daeunMeta?.birthSolarYear ?? null;
  const daeunSu = daeunMeta?.daeunSu ?? list[0]?.startAge ?? null;
  const direction = daeunMeta?.direction || "";
  const { currentPeriod, nextPeriod, currentIndex } = findCurrentAndNextDaeun(
    list,
    currentAge,
    birthSolarYear,
  );

  const bestPeriod = peakFortune?.bestPeriod || null;
  const upcomingPeriod = peakFortune?.upcomingPeriod || peakFortune?.secondPeriod || null;
  const thirdPeriod = peakFortune?.thirdPeriod || null;

  const bestTiming = describePeriodTiming(bestPeriod, currentYear, currentAge, birthSolarYear);
  const upcomingTiming = describePeriodTiming(upcomingPeriod, currentYear, currentAge, birthSolarYear);
  const thirdTiming = describePeriodTiming(thirdPeriod, currentYear, currentAge, birthSolarYear);

  // 평생 10년 대운 흐름표 (8개 대운 전체를 한눈에 출력)
  const timelineFromApi = Array.isArray(peakFortune?.daeunTimeline)
    ? peakFortune.daeunTimeline
    : [];
  const hlMap = new Map(timelineFromApi.map((item) => [item.factId, item]));
  const daeunTableRows = list.slice(0, 8).map((period, idx) => {
    const hl = hlMap.get(period.factId);
    const isCurrent = idx === currentIndex;
    const isNext = Boolean(nextPeriod && period.factId === nextPeriod.factId);
    const isBest = Boolean(bestPeriod && period.factId === bestPeriod.factId);
    const isUpcoming = Boolean(upcomingPeriod && period.factId === upcomingPeriod.factId);
    return {
      ...period,
      ganjiDisplay: formatGanjiWithHanja(period.ganji),
      tag: hl?.tag || "",
      summary: hl?.summary || "",
      isCurrent,
      isNext,
      isBest,
      isUpcoming,
    };
  });

  const tableHeadingSuffix =
    daeunSu !== null
      ? ` (${daeunSu}대운${direction ? ` · ${direction}` : ""})`
      : direction
        ? ` (${direction})`
        : "";

  return (
    <div className={styles.daeunBannerWrap}>
      <section className={styles.daeunBanner} aria-label="인생 대박운이 들어오는 시기 및 평생 10년 대운 흐름표">
        <div className={styles.daeunBannerHead}>
          <div className={styles.daeunBannerTitle}>
            <span className={styles.daeunBannerEyebrow}>평생 대운</span>
            <strong>인생 대박운이 들어오는 시기</strong>
          </div>
          {daeunSu !== null && (
            <span className={styles.daeunSuBadge}>
              {daeunSu}대운 · 10년 주기{direction ? ` · ${direction}` : ""}
            </span>
          )}
        </div>
        <p className={styles.daeunGuideNote}>
          대운은 한 해에 끝나지 않고 <strong>10년 동안 이어지는 큰 운의 흐름</strong>입니다.
          {daeunSu !== null ? ` ${daeunSu}세부터 10년 단위로 운의 판이 바뀝니다.` : ""}
        </p>

        {peakLoading && !peakFortune ? (
          <div className={styles.peakLoadingBox} role="status" aria-live="polite">
            <span className={styles.peakLoadingDot} aria-hidden="true" />
            <span>원국과 평생 10년 대운을 대조해 대박운과 흐름표를 정리하고 있어요…</span>
          </div>
        ) : bestPeriod ? (
          <>
            {/* 1순위: 인생 최고 대박운 (테두리 없는 넓은 에디토리얼 블록) */}
            <div className={styles.peakHeroCard}>
              <div className={styles.peakHeroTop}>
                <span className={styles.peakRankBadge}>★ 최고 대박운 시기</span>
                {bestTiming.label && (
                  <span
                    className={`${styles.peakTimingBadge} ${
                      bestTiming.status === "active"
                        ? styles.peakTimingActive
                        : bestTiming.status === "upcoming"
                          ? styles.peakTimingUpcoming
                          : styles.peakTimingPast
                    }`}
                  >
                    {bestTiming.label}
                  </span>
                )}
              </div>

              <div className={styles.peakHeroMain}>
                <div className={styles.peakHeroPeriod}>
                  <b>{formatAgeSpan(bestPeriod)}</b>
                  {formatYearSpan(bestPeriod) && (
                    <span className={styles.peakHeroYears}>({formatYearSpan(bestPeriod)})</span>
                  )}
                  {bestPeriod.ganji && (
                    <span className={styles.peakGanjiTag}>
                      {formatGanjiWithHanja(bestPeriod.ganji)} 대운
                    </span>
                  )}
                </div>
                <p className={styles.peakHeroTitle}>{peakFortune.bestTitle}</p>
                <p className={styles.peakHeroDesc}>{peakFortune.bestReason}</p>
              </div>

              {Number.isFinite(bestPeriod.startAge) && (
                <button
                  type="button"
                  className={styles.peakJumpBtn}
                  onClick={() => onJumpToDecade(decadeForAge(bestPeriod.startAge))}
                >
                  {formatAgeSpan(bestPeriod)} 상세 풀이 보기 →
                </button>
              )}
            </div>

            {/* 2단 보조 흐름: 앞으로 다가올 핵심 전환기 + 결실·상승기 (테두리 없는 오픈형) */}
            <div className={styles.peakSubGrid}>
              {upcomingPeriod && (
                <button
                  type="button"
                  className={`${styles.peakSubCard} ${styles.peakSubCardUpcoming}`}
                  onClick={() => {
                    if (Number.isFinite(upcomingPeriod.startAge)) {
                      onJumpToDecade(decadeForAge(upcomingPeriod.startAge));
                    }
                  }}
                >
                  <div className={styles.peakSubHead}>
                    <small>
                      {upcomingTiming.status === "upcoming"
                        ? "앞으로 다가올 핵심 전환기"
                        : "또 하나의 핵심 대박운"}
                    </small>
                    {upcomingTiming.label && (
                      <span className={styles.peakSubPill}>{upcomingTiming.label}</span>
                    )}
                  </div>
                  <b>
                    {formatAgeSpan(upcomingPeriod)}
                    {formatYearSpan(upcomingPeriod) ? ` (${formatYearSpan(upcomingPeriod)})` : ""}
                    {upcomingPeriod.ganji ? ` · ${formatGanjiWithHanja(upcomingPeriod.ganji)}` : ""}
                  </b>
                  <span className={styles.peakSubTitle}>
                    {peakFortune.upcomingTitle || peakFortune.secondTitle}
                  </span>
                  {(peakFortune.upcomingReason || peakFortune.secondReason) && (
                    <p className={styles.peakSubDesc}>
                      {peakFortune.upcomingReason || peakFortune.secondReason}
                    </p>
                  )}
                </button>
              )}

              {thirdPeriod && (
                <button
                  type="button"
                  className={`${styles.peakSubCard} ${styles.peakSubCardClickable}`}
                  onClick={() => {
                    if (Number.isFinite(thirdPeriod.startAge)) {
                      onJumpToDecade(decadeForAge(thirdPeriod.startAge));
                    }
                  }}
                >
                  <div className={styles.peakSubHead}>
                    <small>
                      {thirdTiming.status === "past"
                        ? "기반을 다진 상승기"
                        : "결실이 모이는 도약·안정기"}
                    </small>
                    {thirdTiming.label && (
                      <span className={styles.peakSubPillNeutral}>{thirdTiming.label}</span>
                    )}
                  </div>
                  <b>
                    {formatAgeSpan(thirdPeriod)}
                    {formatYearSpan(thirdPeriod) ? ` (${formatYearSpan(thirdPeriod)})` : ""}
                    {thirdPeriod.ganji ? ` · ${formatGanjiWithHanja(thirdPeriod.ganji)}` : ""}
                  </b>
                  <span className={styles.peakSubTitle}>{peakFortune.thirdTitle}</span>
                  {peakFortune.thirdReason && (
                    <p className={styles.peakSubDesc}>{peakFortune.thirdReason}</p>
                  )}
                </button>
              )}
            </div>

            {peakFortune.basis && (
              <details className={styles.peakBasisDetails}>
                <summary className={styles.peakBasisSummary}>
                  <span>이렇게 풀이했어요</span>
                  <small>대박운·전환기 명리·한자 근거</small>
                </summary>
                <p className={styles.peakBasisBody}>{peakFortune.basis}</p>
              </details>
            )}
          </>
        ) : null}

        {/* 평생 10년 대운 흐름표 (요청하신 4열 표 형식 · 테두리 없이 넓고 깔끔하게 전체 출력) */}
        {daeunTableRows.length > 0 && (
          <div className={styles.daeunTableBox}>
            <div className={styles.daeunTableHead}>
              <strong>평생 10년 대운 흐름표{tableHeadingSuffix}</strong>
              <span className={styles.daeunTableHint}>시기를 누르면 아래 인생 지도로 이동해요</span>
            </div>

            <table className={styles.daeunFlowTable} aria-label="평생 10년 대운 흐름표">
              <thead>
                <tr>
                  <th scope="col">대운 나이 (전통나이)</th>
                  <th scope="col">해당 연도</th>
                  <th scope="col">대운 간지</th>
                  <th scope="col">핵심 흐름</th>
                </tr>
              </thead>
              <tbody>
                {daeunTableRows.map((row) => (
                  <tr
                    key={row.factId}
                    onClick={() => {
                      if (Number.isFinite(row.startAge)) {
                        onJumpToDecade(decadeForAge(row.startAge));
                      }
                    }}
                    className={`${styles.daeunTableRow} ${
                      row.isCurrent
                        ? styles.daeunTableRowCurrent
                        : row.isNext
                          ? styles.daeunTableRowNext
                          : row.isBest
                            ? styles.daeunTableRowBest
                            : ""
                    }`}
                  >
                    <td className={styles.daeunColAge}>
                      <span className={styles.daeunAgeText}>{formatAgeSpan(row)}</span>
                      {row.isCurrent && <em className={styles.flowBadgeCurrent}>현재</em>}
                      {!row.isCurrent && row.isNext && (
                        <em className={styles.flowBadgeUpcoming}>다음</em>
                      )}
                      {row.isBest && <em className={styles.flowBadgeBest}>대박운</em>}
                    </td>
                    <td className={styles.daeunColYear}>{formatYearSpan(row) || "-"}</td>
                    <td className={styles.daeunColGanji}>{row.ganjiDisplay}</td>
                    <td className={styles.daeunColFlow}>
                      {row.summary ||
                        (peakLoading
                          ? "흐름을 분석하고 있습니다…"
                          : `${formatAgeSpan(row)}의 10년 흐름을 눌러 확인해 보세요.`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className={styles.wealthBridge}>
          <div className={styles.wealthBridgeCopy}>
            <strong>돈과 자산이 크게 열리는 시기가 더 궁금하다면?</strong>
            <span>수입·지출·문서·자산 흐름만 따로 깊이 짚어드려요.</span>
          </div>
          <Link
            href="/fortune/wealth"
            scroll={true}
            onClick={() => {
              resetAllFortuneScrollTop();
              window.setTimeout(resetAllFortuneScrollTop, 60);
              window.setTimeout(resetAllFortuneScrollTop, 220);
              window.setTimeout(resetAllFortuneScrollTop, 450);
            }}
            className={styles.wealthBridgeBtn}
          >
            재물운에서 자세히 보기 →
          </Link>
        </div>
      </section>
    </div>
  );
}

function DetailContent({ service, onRetry, prevService, nextService, onMoveService }) {
  if (service.loading) {
    return <div className={styles.loadingState} role="status" aria-live="polite">
      <span className={styles.loadingSpinner} aria-hidden="true" />
      <b>사주총평을 차례대로 불러오고 있습니다</b>
      <p>{service.loadingMessage || "사주 원국과 전체 대운을 꼼꼼히 살펴보고 있습니다."}</p>
      <small>잠시만 기다려 주세요.</small>
    </div>;
  }

  if (service.error) {
    return <div className={styles.loadingState} role="alert">
      <b>풀이를 불러오지 못했습니다</b>
      <p>일시적인 연결 지연으로 내용을 가져오지 못했습니다.</p>
      {onRetry && (
        <button type="button" onClick={onRetry} style={RETRY_BTN_STYLE}>
          다시 불러오기
        </button>
      )}
    </div>;
  }

  return <div className={styles.detailContent}>
    <div className={styles.detailTopline}><span>{String(service.id).padStart(2, "0")}</span><small>{service.group}</small></div>
    <p className={styles.eyebrow}>{service.eyebrow}</p>
    <h2>{service.headline}</h2>
    {Array.isArray(service.keywords) && service.keywords.length > 0 && <div className={styles.keyTags}>{service.keywords.map((keyword) => <span key={keyword}>{keyword}</span>)}</div>}
    <div className={styles.detailSections}>{service.paragraphs.map((item) => <section key={item.title}><h3>{item.title}</h3><p>{item.body}</p></section>)}</div>
    <div className={styles.tip}><span>✦</span><div><b>나를 위한 인사이트</b><p>{service.tip}</p></div></div>
    {service.basis && (
      <details key={`basis-${service.id}`} className={styles.basisDetails}>
        <summary className={styles.basisSummary}>
          <span>이렇게 풀이했어요</span>
          <small>명리·한자 근거</small>
        </summary>
        <p className={styles.basisBody}>{service.basis}</p>
      </details>
    )}
    {(prevService || nextService) && (
      <div className={styles.storyPager} aria-label="이전·다음 사주총평 이야기 이동">
        {prevService ? (
          <button
            type="button"
            className={styles.storyPagerBtn}
            onClick={() => onMoveService(prevService.id)}
          >
            <small>← 이전 이야기</small>
            <b>{prevService.title}</b>
          </button>
        ) : <div />}
        {nextService ? (
          <button
            type="button"
            className={`${styles.storyPagerBtn} ${styles.storyPagerBtnNext}`}
            onClick={() => onMoveService(nextService.id)}
          >
            <small>
              {nextService.group !== service.group
                ? `다음 대분류 (${nextService.group === "일·돈·사랑" ? "직업·돈·사랑" : nextService.group}) →`
                : "다음 이야기 →"}
            </small>
            <b>{nextService.title}</b>
          </button>
        ) : <div />}
      </div>
    )}
  </div>;
}

function SajuLifeMap({
  selectedDecade,
  onSelectDecade,
  storiesByDecade,
  daeunPeriods,
  daeunMeta,
  currentAge,
  loadingDecade,
  decadeError,
  onRetryDecade,
}) {
  const currentDecade = decadeForAge(currentAge);
  const [expanded, setExpanded] = useState(true);

  const selectedStory = storiesByDecade?.[selectedDecade] || null;
  const periods = Array.isArray(daeunPeriods) ? daeunPeriods : [];
  const { currentPeriod, nextPeriod } = findCurrentAndNextDaeun(
    periods,
    currentAge,
    daeunMeta?.birthSolarYear ?? null,
  );
  const selectedPeriods = periods.filter((period) =>
    periodOverlapsDecade(period, selectedDecade),
  );
  const nextTransitionAge = Number.isFinite(nextPeriod?.startAge)
    ? nextPeriod.startAge
    : Number.isFinite(currentPeriod?.endAge)
      ? currentPeriod.endAge + 1
      : null;
  const nextTransitionYear = Number.isFinite(nextPeriod?.startYear)
    ? nextPeriod.startYear
    : null;
  const hasTimelineMeta = periods.length > 0 || Number.isFinite(currentAge) || Boolean(selectedStory);
  const isStoryLoading = loadingDecade === selectedDecade || (!selectedStory && !decadeError);
  const decadeTitle = selectedDecade === 100 ? "100세 이후" : `${selectedDecade}대`;

  return <section id="saju-life-map" className={styles.lifeMap} aria-labelledby="saju-life-map-title" style={{ scrollMarginTop: "100px" }}>
    <div className={styles.lifeMapHeading}>
      <div>
        <small>사주총평의 시작</small>
        <h2 id="saju-life-map-title">나의 인생 지도</h2>
        <p>10대부터 100세까지, 연령별 삶의 주제와 실제 대운의 흐름을 함께 살펴보세요.</p>
      </div>
      <button
        type="button"
        className={styles.lifeMapToggle}
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        aria-controls="saju-life-map-content"
        aria-label={expanded ? "나의 인생 지도 접기" : "나의 인생 지도 펼치기"}
      >
        {expanded ? "−" : "+"}
      </button>
    </div>

    {expanded && !hasTimelineMeta && isStoryLoading && <div className={styles.lifeMapLoading} role="status" aria-live="polite">
      <span className={styles.loadingSpinner} aria-hidden="true" />
      <b>나의 인생 지도를 준비하고 있습니다</b>
      <p>먼저 대표 문장을 보여드린 뒤, 현재 시기({decadeTitle})부터 차례대로 불러옵니다.</p>
      <small>잠시만 기다려 주세요.</small>
    </div>}

    {expanded && hasTimelineMeta && <div id="saju-life-map-content">
      <div className={styles.lifeMapSummary}>
        <div>
          <small>현재 나이</small>
          <b>{Number.isFinite(currentAge) ? `${currentAge}세` : "확인 중"}</b>
        </div>
        <div className={styles.lifeMapSummaryDaeun}>
          <small>
            <span>현재</span>
            <span className={styles.desktopInlineSpace}> </span>
            <span>대운</span>
          </small>
          <b>
            <span>{daeunParts(currentPeriod).range}</span>
            {daeunParts(currentPeriod).ganji && (
              <>
                <span className={styles.desktopInlineDot}> · </span>
                <span>{daeunParts(currentPeriod).ganji}</span>
              </>
            )}
          </b>
        </div>
        <div>
          <small>다음 대운 진입</small>
          <b>
            {nextTransitionAge
              ? `${nextTransitionAge}세${nextTransitionYear ? ` (${nextTransitionYear}년)` : ""}`
              : "대운 정보 확인 중"}
          </b>
        </div>
      </div>

      <div className={styles.lifeMapTimelineScroll}>
        <div className={styles.lifeMapTimeline} aria-label="연령대 선택">
          <span className={styles.lifeMapTimelineLine} aria-hidden="true" />
          {LIFE_MAP_DECADES.map((decade) => <button
            type="button"
            key={decade}
            className={`${styles.lifeMapTimelineItem} ${selectedDecade === decade ? styles.lifeMapTimelineItemActive : ""} ${currentDecade === decade ? styles.lifeMapTimelineItemCurrent : ""}`}
            onClick={() => onSelectDecade(decade)}
            aria-label={`${decade === 100 ? "100세 이후" : `${decade}대`} 사주총평 보기`}
            aria-pressed={selectedDecade === decade}
          >
            <span className={styles.lifeMapTimelinePoint} aria-hidden="true" />
            {currentDecade === decade && <em>현재</em>}
            <b>{decade === 100 ? "100세+" : `${decade}대`}</b>
            <small>{decade === 100 ? "100세 이후" : `${decade}~${decade + 9}세`}</small>
          </button>)}
        </div>
      </div>

      {isStoryLoading && (
        <div className={styles.lifeMapLoading} role="status" aria-live="polite" style={{ borderTop: "1px solid #e4e9f0", borderRadius: "12px", marginTop: "16px" }}>
          <span className={styles.loadingSpinner} aria-hidden="true" />
          <b>{decadeTitle} 흐름을 분석하고 있습니다</b>
          <p>선택하신 {decadeTitle}의 사주 흐름만 빠르게 먼저 불러오고 있습니다.</p>
          <small>다른 연령대도 클릭하면 바로 이어서 풀이해 드려요.</small>
        </div>
      )}

      {!isStoryLoading && decadeError && !selectedStory && (
        <div className={styles.lifeMapError} role="alert" style={{ borderTop: "1px solid #e4e9f0", borderRadius: "12px", marginTop: "16px" }}>
          <b>{decadeTitle} 풀이를 불러오지 못했습니다</b>
          <p>{decadeError}</p>
          <button type="button" onClick={() => onRetryDecade(selectedDecade)} style={RETRY_BTN_STYLE}>
            다시 불러오기
          </button>
        </div>
      )}

      {!isStoryLoading && selectedStory && (
        <article className={styles.lifeMapStory}>
          <aside className={styles.lifeMapAge}>
            <small>선택한 시기</small>
            <strong>{selectedDecade === 100 ? "100+" : `${selectedDecade}대`}</strong>
          </aside>
          <div className={styles.lifeMapCopy}>
            <small>{selectedStory.eyebrow}</small>
            <h3>{selectedStory.headline}</h3>
            {Array.isArray(selectedStory.keywords) && selectedStory.keywords.length > 0 && <div className={styles.lifeMapTags}>{selectedStory.keywords.map((keyword) => <span key={keyword}>{keyword}</span>)}</div>}
            <div className={styles.lifeMapParagraphs}>{selectedStory.paragraphs.map((paragraph) => <section key={paragraph.title}><h4>{paragraph.title}</h4><p>{paragraph.body}</p></section>)}</div>

            <div className={styles.lifeMapDaeun}>
              <div><b>이 연령대와 연결되는 대운</b><small>DB 만세력의 실제 시작 나이를 기준으로 표시합니다.</small></div>
              {selectedPeriods.length > 0
                ? <div>{selectedPeriods.map((period) => <span key={period.factId}><b>{daeunLabel(period)}</b>{Number.isFinite(period.startYear) && Number.isFinite(period.endYear) ? <small>{period.startYear}~{period.endYear}년</small> : null}</span>)}</div>
                : <p>저장된 대운에서 정확한 시작 나이를 확인하고 있습니다.</p>}
            </div>

            <div className={styles.lifeMapInsight}><span>✦</span><div><b>이 시기를 위한 인사이트</b><p>{selectedStory.tip}</p></div></div>
            {selectedStory.basis && (
              <details key={`lifemap-basis-${selectedDecade}`} className={styles.basisDetails}>
                <summary className={styles.basisSummary}>
                  <span>이렇게 풀이했어요</span>
                  <small>이 시기의 명리·한자 근거</small>
                </summary>
                <p className={styles.basisBody}>{selectedStory.basis}</p>
              </details>
            )}
          </div>
        </article>
      )}
    </div>}
  </section>;
}

export default function SajuOverviewSection({
  profile: providedProfile = null,
  services = sampleServices,
  summary: providedSummary = null,
  essence: providedEssence = null,
}) {
  const [activeId, setActiveId] = useState(1);
  const [, setReadIds] = useState([1]);
  const [introProfile, setIntroProfile] = useState(providedProfile);
  const [chartId, setChartId] = useState("");
  const [dayMasterElement, setDayMasterElement] = useState("");

  // 단계별 로딩 상태: 1단계(summary) -> 2단계(현재 연령대 인생 지도) -> 3단계(현재 대분류) -> 4단계(나머지 3개 대분류 백그라운드 순차 풀이)
  const [stage1Done, setStage1Done] = useState(Boolean(providedSummary));
  const [stage2Done, setStage2Done] = useState(false);

  const [overviewSummary, setOverviewSummary] = useState(providedSummary);
  const [peakFortune, setPeakFortune] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(!providedSummary);
  const [summaryError, setSummaryError] = useState("");
  const [summaryReloadTick, setSummaryReloadTick] = useState(0);

  const [overviewServices, setOverviewServices] = useState(() =>
    providedEssence
      ? mergeEssenceServices(services, providedEssence)
      : buildSectionStatusServices(
          services,
          overviewSections[0],
          "대표 문장과 인생 지도를 먼저 보여드린 뒤 나의 본질을 이어서 불러옵니다.",
        ),
  );
  const [loadedSectionKeys, setLoadedSectionKeys] = useState(() =>
    providedEssence ? ["essence"] : [],
  );
  const [loadingSectionKeys, setLoadingSectionKeys] = useState([]);
  const loadedSectionsRef = useRef(new Set(providedEssence ? ["essence"] : []));
  const inFlightSectionsRef = useRef(new Set());
  const failedSectionsRef = useRef(new Set());
  const [sectionReloadTick, setSectionReloadTick] = useState(0);

  const currentAge = useMemo(
    () => calculateCurrentAge(introProfile?.birthDate, introProfile?.solarDate),
    [introProfile?.birthDate, introProfile?.solarDate],
  );
  const currentDecade = useMemo(() => decadeForAge(currentAge), [currentAge]);
  const [selectedDecade, setSelectedDecade] = useState(currentDecade);
  const [lifeMapStoriesByDecade, setLifeMapStoriesByDecade] = useState({});
  const [lifeMapDaeunPeriods, setLifeMapDaeunPeriods] = useState([]);
  const [daeunMeta, setDaeunMeta] = useState(null);
  const [loadingDecade, setLoadingDecade] = useState(null);
  const [decadeErrors, setDecadeErrors] = useState({});
  const [decadeReloadTick, setDecadeReloadTick] = useState(0);
  const inFlightDecadesRef = useRef(new Set());

  const accordionCardRefs = useRef(new Map());
  const pendingScrollIdRef = useRef(null);
  const groups = useMemo(() => Array.from(new Set(overviewServices.map((item) => item.group))), [overviewServices]);

  useEffect(() => {
    setSelectedDecade(currentDecade);
  }, [currentDecade]);

  const activeSection = useMemo(
    () =>
      overviewSections.find((sec) => sec.ids.includes(activeId)) ||
      overviewSections[0],
    [activeId],
  );

  // chartId가 바뀌면 모든 단계·캐시 초기화
  useEffect(() => {
    loadedSectionsRef.current = new Set(providedEssence ? ["essence"] : []);
    inFlightSectionsRef.current = new Set();
    failedSectionsRef.current = new Set();
    inFlightDecadesRef.current = new Set();
    setLoadedSectionKeys(providedEssence ? ["essence"] : []);
    setLoadingSectionKeys([]);
    if (!providedSummary) {
      setOverviewSummary(null);
      setPeakFortune(null);
      setSummaryLoading(true);
      setSummaryError("");
      setStage1Done(false);
    }
    setStage2Done(false);
    setLifeMapStoriesByDecade({});
    setLoadingDecade(null);
    setDecadeErrors({});
    if (!providedEssence) {
      setOverviewServices(
        overviewSections.reduce(
          (acc, sec) =>
            buildSectionStatusServices(
              acc,
              sec,
              `차례대로 ${sec.label} 풀이를 준비하고 있습니다.`,
            ),
          services,
        ),
      );
    }
  }, [chartId, providedSummary, providedEssence, services]);

  // 공통 대분류 1개 로드 함수 (포그라운드 클릭 우선 + 백그라운드 순차 프리로드 공용)
  const fetchOverviewSection = useCallback(
    async (section, signal) => {
      if (!chartId || !section) return false;
      if (
        loadedSectionsRef.current.has(section.key) ||
        inFlightSectionsRef.current.has(section.key)
      ) {
        return true;
      }

      inFlightSectionsRef.current.add(section.key);
      failedSectionsRef.current.delete(section.key);
      setLoadingSectionKeys((prev) =>
        prev.includes(section.key) ? prev : [...prev, section.key],
      );
      setOverviewServices((previous) =>
        buildSectionStatusServices(
          previous,
          section,
          `사주 원국과 대운을 바탕으로 ${section.label} 풀이를 작성하고 있습니다.`,
        ),
      );

      try {
        const res = await fetch("/api/fortune/overview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chartId, section: section.key }),
          signal,
        });
        const data = await res.json().catch(() => null);

        if (!res.ok || !data?.success) {
          throw new Error(
            data?.error || `${section.label} 풀이를 불러오지 못했습니다.`,
          );
        }

        const generatedStories = Array.isArray(data.stories)
          ? data.stories
          : data.essence;
        if (
          !Array.isArray(generatedStories) ||
          !section.ids.every((id) =>
            generatedStories.some((item) => Number(item?.id) === id),
          )
        ) {
          throw new Error(`${section.label} 풀이 결과가 누락되었습니다.`);
        }

        if (section.key === "essence" && data.summary) {
          setOverviewSummary((prev) => prev || data.summary);
          if (data.dayMaster?.element) setDayMasterElement(data.dayMaster.element);
        }
        loadedSectionsRef.current.add(section.key);
        setLoadedSectionKeys((prev) =>
          prev.includes(section.key) ? prev : [...prev, section.key],
        );
        setOverviewServices((previous) =>
          mergeEssenceServices(previous, generatedStories),
        );
        return true;
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === "AbortError") {
          return false;
        }
        failedSectionsRef.current.add(section.key);
        const message =
          reason instanceof Error
            ? reason.message
            : `${section.label} 풀이를 불러오지 못했습니다.`;
        setOverviewServices((previous) =>
          buildSectionStatusServices(previous, section, message, true),
        );
        return false;
      } finally {
        inFlightSectionsRef.current.delete(section.key);
        setLoadingSectionKeys((prev) => prev.filter((k) => k !== section.key));
      }
    },
    [chartId],
  );

  useEffect(() => {
    const targetId = pendingScrollIdRef.current;
    if (!targetId || activeId !== targetId) return undefined;

    const frameId = window.requestAnimationFrame(() => {
      const targetGroup = document.getElementById("saju-insights");
      if (!targetGroup) return;

      targetGroup.scrollIntoView({
        behavior: "smooth",
        block: "start",
        inline: "nearest",
      });
      pendingScrollIdRef.current = null;
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [activeId]);

  useEffect(() => {
    const scrollToInsight = (id) => {
      const insightId = Number(id);
      if (!Number.isInteger(insightId) || insightId < 1 || insightId > 12) return;

      pendingScrollIdRef.current = insightId;
      setActiveId(insightId);
      setReadIds((previous) =>
        previous.includes(insightId) ? previous : [...previous, insightId],
      );

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const target = document.getElementById("saju-insights");
          target?.scrollIntoView({
            behavior: "smooth",
            block: "start",
            inline: "nearest",
          });
          pendingScrollIdRef.current = null;
        });
      });
    };

    const scrollToLifeMap = () => {
      window.requestAnimationFrame(() => {
        document.getElementById("saju-life-map")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
          inline: "nearest",
        });
      });
    };

    const scrollToOverviewTop = () => {
      window.requestAnimationFrame(() => {
        const overview = document.getElementById("saju-overview-top");
        if (!overview) return;

        overview.scrollTop = 0;

        let scrollParent = overview.parentElement;
        while (scrollParent) {
          if (scrollParent.scrollHeight > scrollParent.clientHeight) {
            scrollParent.scrollTop = 0;
          }
          scrollParent = scrollParent.parentElement;
        }

        document.scrollingElement?.scrollTo({ top: 0, behavior: "auto" });
        window.scrollTo({ top: 0, behavior: "auto" });
      });
    };

    const handleOverviewMenuClick = (event) => {
      if (!(event.target instanceof Element)) return;

      const link = event.target.closest('a[href="/fortune/saju"]');
      if (!link) return;

      event.preventDefault();
      window.history.replaceState(
        window.history.state,
        "",
        "/fortune/saju",
      );
      pendingScrollIdRef.current = null;
      scrollToOverviewTop();
    };

    const handleHashNavigation = () => {
      const hash = window.location.hash;
      if (!hash) {
        scrollToOverviewTop();
        return;
      }

      if (hash === "#saju-life-map") {
        scrollToLifeMap();
        return;
      }

      const match = hash.match(/^#saju-insight-(\d+)$/);
      if (match) scrollToInsight(Number(match[1]));
    };

    const handleInsightEvent = (event) => scrollToInsight(event.detail?.id);

    handleHashNavigation();
    window.addEventListener("hashchange", handleHashNavigation);
    window.addEventListener("saju:open-insight", handleInsightEvent);
    window.addEventListener("saju:scroll-life-map", scrollToLifeMap);
    document.addEventListener("click", handleOverviewMenuClick, true);

    return () => {
      window.removeEventListener("hashchange", handleHashNavigation);
      window.removeEventListener("saju:open-insight", handleInsightEvent);
      window.removeEventListener("saju:scroll-life-map", scrollToLifeMap);
      document.removeEventListener("click", handleOverviewMenuClick, true);
    };
  }, []);

  // 0단계: 저장된 만세력(chartId)·프로필·대운 진입 시기 즉시 조회
  useEffect(() => {
    if (providedProfile) setIntroProfile(providedProfile);

    const controller = new AbortController();

    async function loadProfileAndChartId() {
      let activeEntry = null;
      const storedSaju = sessionStorage.getItem("unseinsight:lastSaju");

      if (storedSaju) {
        try {
          activeEntry = JSON.parse(storedSaju);
        } catch {
          sessionStorage.removeItem("unseinsight:lastSaju");
        }
      }

      const cachedChartId = getChartId(activeEntry);
      const chartEndpoint = cachedChartId
        ? `/api/saju-charts?chartId=${encodeURIComponent(cachedChartId)}`
        : "/api/saju-charts";
      const chartResponse = await fetch(chartEndpoint, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      const chartData = await chartResponse.json().catch(() => null);

      if (
        !chartResponse.ok ||
        !chartData?.success ||
        !getChartId(chartData?.entry)
      ) {
        throw new Error(
          chartResponse.status === 401
            ? "로그인 후 사주총평을 확인해 주세요."
            : "DB에 저장된 만세력 정보가 없습니다. 만세력을 먼저 계산해 주세요.",
        );
      }

      activeEntry = chartData.entry;
      sessionStorage.setItem(
        "unseinsight:lastSaju",
        JSON.stringify(activeEntry),
      );
      const localDaeun = extractLocalDaeunInfo(activeEntry);
      if (localDaeun.periods.length > 0) {
        setLifeMapDaeunPeriods(localDaeun.periods);
      }
      if (localDaeun.daeunMeta) {
        setDaeunMeta(localDaeun.daeunMeta);
      }
      setChartId(getChartId(activeEntry));
      setDayMasterElement(getDayMasterIdentity(activeEntry?.chart || activeEntry)?.element || "");

      if (!providedProfile) {
        setIntroProfile(buildIntroProfile(activeEntry));
      }
    }

    void loadProfileAndChartId().catch((reason) => {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      const message =
        reason instanceof Error
          ? reason.message
          : "저장된 만세력 정보를 불러오지 못했습니다.";
      if (!providedProfile) setIntroProfile(null);
      if (!providedSummary) {
        setSummaryError(message);
        setSummaryLoading(false);
      }
      setDecadeErrors((prev) => ({ ...prev, [currentDecade]: message }));
    });

    return () => controller.abort();
  }, [providedProfile, providedSummary, currentDecade]);

  // 1단계: 나를 대표하는 한 문장 + 대운 메타 초고속 로드 (~1~2초)
  useEffect(() => {
    if (providedSummary) {
      setOverviewSummary(providedSummary);
      setSummaryLoading(false);
      setStage1Done(true);
      return undefined;
    }
    if (!chartId) return undefined;

    const controller = new AbortController();
    setSummaryLoading(true);
    setSummaryError("");

    async function loadSummaryFirst() {
      try {
        const res = await fetch("/api/fortune/overview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chartId, section: "summary" }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || !data?.summary) {
          throw new Error(data?.error || "대표 문장을 불러오지 못했습니다.");
        }
        setOverviewSummary(data.summary);
        setPeakFortune(data.peakFortune || null);
        if (data.dayMaster?.element) setDayMasterElement(data.dayMaster.element);
        if (Array.isArray(data.daeunPeriods) && data.daeunPeriods.length > 0) {
          setLifeMapDaeunPeriods(data.daeunPeriods);
        }
        if (data.daeunMeta) {
          setDaeunMeta((prev) => ({ ...(prev || {}), ...data.daeunMeta }));
        }
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setOverviewSummary(null);
        setSummaryError(
          reason instanceof Error ? reason.message : "대표 문장을 불러오지 못했습니다.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setSummaryLoading(false);
          setStage1Done(true);
        }
      }
    }

    void loadSummaryFirst();
    return () => controller.abort();
  }, [chartId, providedSummary, summaryReloadTick]);

  // 2단계 & 온디맨드: 선택한 10년 연령대 1개만 빠르게 로드
  useEffect(() => {
    if (!chartId || !stage1Done) return undefined;
    if (lifeMapStoriesByDecade[selectedDecade]) {
      setStage2Done(true);
      return undefined;
    }
    const reqKey = `${chartId}:${selectedDecade}`;
    if (inFlightDecadesRef.current.has(reqKey)) return undefined;

    const controller = new AbortController();
    inFlightDecadesRef.current.add(reqKey);
    setLoadingDecade(selectedDecade);
    setDecadeErrors((prev) => {
      if (!prev[selectedDecade]) return prev;
      const next = { ...prev };
      delete next[selectedDecade];
      return next;
    });

    async function loadSingleDecade() {
      try {
        const res = await fetch("/api/fortune/overview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chartId,
            section: "lifeMapDecade",
            decade: selectedDecade,
          }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => null);
        const list = Array.isArray(data?.timeline) ? data.timeline : data?.stories;
        const found = Array.isArray(list)
          ? list.find((item) => Number(item?.id) === selectedDecade) || list[0]
          : null;

        if (!res.ok || !data?.success || !found) {
          throw new Error(data?.error || "선택한 시기의 풀이를 불러오지 못했습니다.");
        }

        setLifeMapStoriesByDecade((prev) => ({
          ...prev,
          [selectedDecade]: found,
        }));
        if (Array.isArray(data?.daeunPeriods) && data.daeunPeriods.length > 0) {
          setLifeMapDaeunPeriods(data.daeunPeriods);
        }
        if (data?.daeunMeta) {
          setDaeunMeta((prev) => ({ ...(prev || {}), ...data.daeunMeta }));
        }
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setDecadeErrors((prev) => ({
          ...prev,
          [selectedDecade]:
            reason instanceof Error
              ? reason.message
              : "선택한 시기의 풀이를 불러오지 못했습니다.",
        }));
      } finally {
        inFlightDecadesRef.current.delete(reqKey);
        if (!controller.signal.aborted) {
          setLoadingDecade((curr) => (curr === selectedDecade ? null : curr));
          setStage2Done(true);
        }
      }
    }

    void loadSingleDecade();
    return () => {
      inFlightDecadesRef.current.delete(reqKey);
      controller.abort();
    };
  }, [chartId, stage1Done, selectedDecade, lifeMapStoriesByDecade, decadeReloadTick]);

  // 3단계: 현재 보고 있는 대분류 즉시 로드
  useEffect(() => {
    const providedIds = new Set(
      (Array.isArray(providedEssence) ? providedEssence : []).map((item) =>
        Number(item?.id),
      ),
    );
    if (
      providedEssence &&
      activeSection.key === "essence" &&
      activeSection.ids.every((id) => providedIds.has(id))
    ) {
      setOverviewServices((previous) => mergeEssenceServices(previous, providedEssence));
      loadedSectionsRef.current.add("essence");
      setLoadedSectionKeys((prev) => (prev.includes("essence") ? prev : [...prev, "essence"]));
      return undefined;
    }

    const readyToLoad =
      activeSection.key === "essence" ? stage1Done && stage2Done : stage1Done;
    if (!chartId || !readyToLoad) return undefined;
    if (loadedSectionsRef.current.has(activeSection.key)) return undefined;

    const controller = new AbortController();
    void fetchOverviewSection(activeSection, controller.signal);
    return () => controller.abort();
  }, [
    chartId,
    stage1Done,
    stage2Done,
    activeSection,
    providedEssence,
    sectionReloadTick,
    fetchOverviewSection,
  ]);

  // 4단계: 나의 본질(초기 대분류)이 끝나면 나머지 3개 대분류(균형과 관계 · 직업·돈·사랑 · 현재의 흐름과 조언)도
  // 백그라운드에서 하나씩 차례대로 자동 풀이해 12개 전체를 완성!
  useEffect(() => {
    if (!chartId || !stage1Done || !stage2Done) return undefined;
    if (!loadedSectionKeys.includes("essence")) return undefined;

    const controller = new AbortController();
    let cancelled = false;

    async function preloadRemainingSections() {
      for (const sec of overviewSections) {
        if (cancelled || controller.signal.aborted) break;
        if (
          loadedSectionsRef.current.has(sec.key) ||
          inFlightSectionsRef.current.has(sec.key) ||
          failedSectionsRef.current.has(sec.key)
        ) {
          continue;
        }
        await fetchOverviewSection(sec, controller.signal);
      }
    }

    void preloadRemainingSections();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [chartId, stage1Done, stage2Done, loadedSectionKeys, fetchOverviewSection]);

  const handleRetryDecade = useCallback((decade) => {
    setDecadeErrors((prev) => {
      const next = { ...prev };
      delete next[decade];
      return next;
    });
    setDecadeReloadTick((n) => n + 1);
  }, []);

  const handleRetryActiveSection = useCallback(() => {
    loadedSectionsRef.current.delete(activeSection.key);
    inFlightSectionsRef.current.delete(activeSection.key);
    failedSectionsRef.current.delete(activeSection.key);
    setSectionReloadTick((n) => n + 1);
  }, [activeSection.key]);

  const handleJumpToDecade = useCallback((decade) => {
    setSelectedDecade(decade);
    window.requestAnimationFrame(() => {
      document.getElementById("saju-life-map")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }, []);

  const displaySummary = overviewSummary || {
    element: summaryLoading ? "…" : "!",
    sentence: summaryLoading
      ? "만세력을 바탕으로 나를 대표하는 한 문장을 먼저 찾고 있습니다."
      : "사주총평 대표 문장을 불러오지 못했습니다.",
    keywords: [],
  };

  const activeService =
    overviewServices.find((service) => service.id === activeId) ||
    overviewServices[0];
  const activeGroup = activeService?.group || groups[0] || "나의 본질";
  const activeGroupIndex = Math.max(0, groups.indexOf(activeGroup));
  const activeGroupServices = overviewServices.filter(
    (service) => service.group === activeGroup,
  );
  const selectedService =
    activeGroupServices.find((service) => service.id === activeId) ||
    activeGroupServices[0];
  const activeGroupTitle =
    activeGroup === "일·돈·사랑" ? "직업·돈·사랑" : activeGroup;

  const currentIdxAll = overviewServices.findIndex((s) => s.id === selectedService?.id);
  const prevService = currentIdxAll > 0 ? overviewServices[currentIdxAll - 1] : null;
  const nextService =
    currentIdxAll >= 0 && currentIdxAll < overviewServices.length - 1
      ? overviewServices[currentIdxAll + 1]
      : null;

  const openService = (id) => {
    setActiveId(id);
    setReadIds((previous) => previous.includes(id) ? previous : [...previous, id]);
  };

  const toggleService = (id) => {
    pendingScrollIdRef.current = id;
    openService(id);
  };

  const selectGroupSection = (sec) => {
    if (!sec || !sec.ids?.length) return;
    if (sec.key === activeSection.key) return;
    failedSectionsRef.current.delete(sec.key);
    pendingScrollIdRef.current = sec.ids[0];
    openService(sec.ids[0]);
  };

  return <section id="saju-overview-top" className={styles.overview}>
    {introProfile && <div className={styles.profileHeader} aria-label="사주 대상 정보">
      <div className={styles.profileIdentity}>
        <strong>{introProfile.name}님</strong>
        <span>
          {formatProfileBirthDate(introProfile)}
          {introProfile.birthTimeUnknown
            ? " · 출생 시간 모름"
            : introProfile.birthTime
              ? ` · ${introProfile.birthTime}`
              : ""}
        </span>
      </div>
      <small>사주로 본 사주총평입니다</small>
    </div>}

    <div className={styles.summaryWrap}>
      <div className={styles.summaryCard}>
        <div className={styles.summarySymbol}>
          {summaryLoading
            ? <span className={styles.summaryLoadingSpinner} aria-label="분석 중" />
            : <span>{dayMasterElement || "—"}</span>}
          <small>
            {dayMasterElement && ELEMENT_KO_NAME[dayMasterElement]
              ? ELEMENT_KO_NAME[dayMasterElement]
              : "중심 기운"}
          </small>
          <em className={styles.summaryMobileLabel}>나를 대표하는 한 문장</em>
        </div>
        <div className={styles.summaryCopy}>
          <small className={styles.summaryDesktopLabel}>나를 대표하는 한 문장</small>
          {!summaryLoading && summaryError ? (
            <>
              <strong>사주총평을 불러오는 중 일시적인 오류가 발생했습니다.</strong>
              <div>
                <button
                  type="button"
                  onClick={() => setSummaryReloadTick((n) => n + 1)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "999px",
                    border: "1px solid #2866ce",
                    background: "#2866ce",
                    color: "#fff",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  다시 불러오기
                </button>
              </div>
            </>
          ) : (
            <>
              <strong>
                “{displaySummary.sentence.replace(
                  "지혜를 바탕으로,",
                  "지혜를 바탕으로,\n",
                )}”
              </strong>
              <div>
                {displaySummary.keywords.map((keyword) => <span key={keyword}>{keyword}</span>)}
              </div>
            </>
          )}
        </div>
      </div>
    </div>

    {/* 상단 대박운이 들어오는 시기 배너 */}
    <TopDaeunEntryBanner
      periods={lifeMapDaeunPeriods}
      daeunMeta={daeunMeta}
      currentAge={currentAge}
      peakFortune={peakFortune}
      peakLoading={summaryLoading}
      onJumpToDecade={handleJumpToDecade}
    />

    <SajuLifeMap
      selectedDecade={selectedDecade}
      onSelectDecade={setSelectedDecade}
      storiesByDecade={lifeMapStoriesByDecade}
      daeunPeriods={lifeMapDaeunPeriods}
      daeunMeta={daeunMeta}
      currentAge={currentAge}
      loadingDecade={loadingDecade}
      decadeError={decadeErrors[selectedDecade] || ""}
      onRetryDecade={handleRetryDecade}
    />

    <div id="saju-insights" className={styles.accordionExperience}>
      {/* 4개 대분류 전체 전환 탭 (모바일에서도 나의 본질·균형과 관계·직업·돈·사랑·흐름과 조언 12개 모두 바로 확인) */}
      <nav className={styles.groupTabs} aria-label="사주총평 4대 대분류 선택">
        {overviewSections.map((sec, idx) => {
          const isCurrent = sec.key === activeSection.key;
          const isLoaded = loadedSectionKeys.includes(sec.key);
          const isLoading = loadingSectionKeys.includes(sec.key);
          return (
            <button
              key={sec.key}
              type="button"
              onClick={() => selectGroupSection(sec)}
              aria-current={isCurrent ? "true" : undefined}
              className={`${styles.groupTab} ${isCurrent ? styles.groupTabActive : ""}`}
            >
              <span className={styles.groupTabNum}>0{idx + 1}</span>
              <span className={styles.groupTabLabel}>{sec.shortLabel}</span>
              <span
                className={`${styles.groupTabState} ${
                  isLoaded
                    ? styles.groupTabStateDone
                    : isLoading
                      ? styles.groupTabStateLoading
                      : ""
                }`}
                aria-hidden="true"
              >
                {isLoaded ? "✓" : isLoading ? "…" : ""}
              </span>
            </button>
          );
        })}
      </nav>

      <section
        id={`saju-group-${activeGroupIndex + 1}`}
        className={styles.accordionGroup}
      >
        <nav className={styles.insightTabs} aria-label={`${activeGroupTitle} 세부 이야기`}>
          {activeGroupServices.map((service) => (
            <button
              type="button"
              key={service.id}
              className={`${styles.insightTab} ${service.id === selectedService?.id ? styles.insightTabActive : ""}`}
              onClick={() => toggleService(service.id)}
              aria-current={service.id === selectedService?.id ? "page" : undefined}
            >
              {service.title}
            </button>
          ))}
        </nav>

        {selectedService && <article
          id={`saju-insight-${selectedService.id}`}
          className={`${styles.accordionCard} ${styles.accordionCardOpen}`}
          ref={(node) => {
            if (node) accordionCardRefs.current.set(selectedService.id, node);
            else accordionCardRefs.current.delete(selectedService.id);
          }}
          style={{ scrollMarginTop: "112px" }}
        >
          <div className={styles.accordionBody} aria-live="polite">
            <DetailContent
              service={selectedService}
              onRetry={handleRetryActiveSection}
              prevService={prevService}
              nextService={nextService}
              onMoveService={toggleService}
            />
          </div>
        </article>}
      </section>
    </div>
  </section>;
}
