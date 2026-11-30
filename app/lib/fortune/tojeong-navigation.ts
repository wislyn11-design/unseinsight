"use client";

import { useSyncExternalStore } from "react";

export const TOJEONG_2027_PATH = "/fortune/tojeong/2027";
export const TOJEONG_VIEWS = [
  { id: "year", label: "올해 총운" },
  { id: "months", label: "열두 달의 흐름" },
  { id: "areas", label: "분야별 운세" },
] as const;

type TojeongView = (typeof TOJEONG_VIEWS)[number]["id"];

function tojeongHash(view: TojeongView) {
  return `#tojeong-${view}`;
}

export function tojeongHref(view: TojeongView) {
  return TOJEONG_2027_PATH + tojeongHash(view);
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function getDefaultView(): TojeongView {
  return "months";
}

function getView(): TojeongView {
  return TOJEONG_VIEWS.find(({ id }) => window.location.hash === tojeongHash(id))?.id ?? getDefaultView();
}

export function useTojeongView() {
  return useSyncExternalStore(subscribe, getView, getDefaultView);
}

export function openTojeongView(view: TojeongView) {
  const hash = tojeongHash(view);
  if (window.location.hash === hash) return;
  window.history.pushState(null, "", hash);
  window.dispatchEvent(new Event("hashchange"));
}
