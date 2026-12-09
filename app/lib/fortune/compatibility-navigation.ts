"use client";

import { useSyncExternalStore } from "react";

export const COMPATIBILITY_PATH = "/fortune/compatibility";
export const COMPATIBILITY_VIEWS = [
  { id: "basic", label: "기본 궁합" },
  { id: "year", label: "올해의 관계 흐름", description: "올해 두 사람이 함께하기 좋은 시기와 서로의 속도를 조율할 시기를 살펴봐요." },
  { id: "love", label: "연애운", description: "만남과 애정 표현 등 연애의 흐름을 살펴봐요." },
  { id: "family", label: "결혼·가족 심층 궁합", description: "부부의 생활 습관부터 부모와 자녀의 대화 방식까지 살펴봐요." },
  { id: "intimacy", label: "속궁합", description: "성인 연인·배우자가 친밀감과 애정을 표현하는 방식을 살펴봐요." },
] as const;

type CompatibilityView = (typeof COMPATIBILITY_VIEWS)[number]["id"];

export function compatibilityHref(view: CompatibilityView) {
  return `${COMPATIBILITY_PATH}#compatibility-${view}`;
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function getDefaultView(): CompatibilityView { return "basic"; }

function getView(): CompatibilityView {
  return COMPATIBILITY_VIEWS.find(({ id }) => window.location.hash === `#compatibility-${id}`)?.id ?? getDefaultView();
}

export function useCompatibilityView() {
  return useSyncExternalStore(subscribe, getView, getDefaultView);
}
