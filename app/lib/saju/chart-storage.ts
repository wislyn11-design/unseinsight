"use client";

export const ACTIVE_SAJU_STORAGE_KEY = "unseinsight:lastSaju";
export const ACTIVE_SAJU_ID_LOCAL_KEY = "unseinsight:activeChartId:v1";
export const ACTIVE_SAJU_CLEARED_EVENT = "unseinsight:active-saju-cleared";

// 사주 전환 경합(느린 이전 응답이 최신 선택을 덮어쓰는 현상)을 방지하는 단조 시퀀스
let activeSajuSeq = 0;

export function getActiveSajuSeq() {
  return activeSajuSeq;
}

function readStoredPreferredChartId() {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(ACTIVE_SAJU_ID_LOCAL_KEY) || "").trim();
  } catch {
    return "";
  }
}

function writeStoredPreferredChartId(chartId: string) {
  if (typeof window === "undefined") return;
  try {
    if (chartId) localStorage.setItem(ACTIVE_SAJU_ID_LOCAL_KEY, chartId);
    else localStorage.removeItem(ACTIVE_SAJU_ID_LOCAL_KEY);
  } catch {
    // 무시
  }
}
export const ACTIVE_SAJU_CHANGED_EVENT = "unseinsight:active-saju-changed";
export const SAJU_LIST_UPDATED_EVENT = "unseinsight:saju-list-updated";
export const PENDING_FORTUNE_PATH_STORAGE_KEY =
  "unseinsight:pendingFortunePath";
export const SAJU_SCHEMA_VERSION = 1 as const;

export type SajuRelationship = "self" | "other";

export type BirthProfileInput = {
  profileKind?: "person" | "child";
  profileName: string;
  relationship: SajuRelationship;
  relationLabel?: string;
  isSelf: boolean;
  gender: string;
  calendarType: string;
  birthDate: string;
  birthTime: string;
  isLeapMonth: boolean;
  usesEarlyRatHour: boolean;
};

export type SajuPillar = {
  gan: string;
  ji: string;
  [key: string]: unknown;
};

export type SajuChart = {
  year: SajuPillar;
  month: SajuPillar;
  day: SajuPillar;
  hour?: SajuPillar;
  solarDate?: string;
  lunarDate?: string;
  lunarIsLeap?: boolean;
  profileName?: string;
  gender?: string;
  birthTime?: string;
  [key: string]: unknown;
};

export type StoredSajuChart = {
  schemaVersion: typeof SAJU_SCHEMA_VERSION;
  engineVersion: string;
  calculatedAt: string;
  birthProfile: BirthProfileInput;
  chart: SajuChart;
  birthProfileId?: string;
  chartId?: string;
  ownerUserId?: string;
};

export type SavedSajuSummary = {
  birthProfileId: string;
  chartId: string;
  profileName: string;
  relationship: SajuRelationship;
  relationLabel: string;
  isSelf: boolean;
  isPrimary: boolean;
  profileKind: "person" | "child";
  gender: "male" | "female";
  calendarType: "solar" | "lunar";
  birthDate: string;
  birthTime: string;
  isLeapMonth: boolean;
  usesEarlyRatHour: boolean;
  dayPillar: string;
  calculatedAt: string;
};

type LooseFormData = Record<string, unknown>;

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function bool(value: unknown) {
  return value === true || value === "true" || value === 1 || value === "1";
}

function normalizeRelationship(
  relationship: unknown,
  isSelf: unknown,
): SajuRelationship {
  const normalized = text(relationship).toLowerCase();
  if (normalized === "self" || normalized === "본인") return "self";
  if (normalized === "other") return "other";
  return bool(isSelf) ? "self" : "other";
}

function twoDigits(value: unknown) {
  const normalized = text(value).replace(/\D/g, "");
  return normalized ? normalized.padStart(2, "0").slice(-2) : "";
}

function normalizeBirthTime(value: unknown) {
  const raw = text(value).replace(/\D/g, "");
  if (raw.length < 3) return text(value);
  return `${raw.slice(0, 2)}:${raw.slice(2, 4)}`;
}

function profileFromForm(form: LooseFormData = {}, chart?: SajuChart): BirthProfileInput {
  const year = text(form.year || form.birthYear);
  const month = twoDigits(form.month || form.birthMonth);
  const day = twoDigits(form.day || form.birthDay);
  const dateFromForm = [year, month, day].every(Boolean)
    ? `${year}-${month}-${day}`
    : "";

  const relationLabel = text(form.relationLabel);
  const relationship =
    relationLabel === "자녀" || form.profileKind === "child"
      ? "other"
      : normalizeRelationship(form.relationship, form.isSelf);

  return {
    ...(form.profileKind === "child" || relationLabel === "자녀"
      ? { profileKind: "child" as const }
      : {}),
    profileName: text(form.profileName || chart?.profileName) || "내 사주",
    relationship,
    ...(relationLabel ? { relationLabel } : {}),
    isSelf: relationship === "self",
    gender: text(form.gender || chart?.gender) || "미입력",
    calendarType: text(form.calType || form.calendarType) || "양력",
    birthDate: dateFromForm || text(chart?.solarDate || chart?.lunarDate),
    birthTime: normalizeBirthTime(form.hourInput || form.birthTime || chart?.birthTime),
    isLeapMonth: bool(form.isLeap || form.isLeapMonth || chart?.lunarIsLeap),
    usesEarlyRatHour: bool(
      form.yajasi || form.isYajasi || form.useYajasi || form.usesEarlyRatHour,
    ),
  };
}

function isChart(value: unknown): value is SajuChart {
  if (!value || typeof value !== "object") return false;
  const chart = value as Partial<SajuChart>;
  return Boolean(
    chart.year?.gan &&
      chart.year?.ji &&
      chart.month?.gan &&
      chart.month?.ji &&
      chart.day?.gan &&
      chart.day?.ji,
  );
}

export function createStoredSajuChart(
  chart: SajuChart,
  formData: LooseFormData = {},
): StoredSajuChart {
  if (!isChart(chart)) {
    throw new Error("저장할 만세력의 연주·월주·일주 정보가 올바르지 않습니다.");
  }

  const birthProfileId = text(formData.birthProfileId);

  return {
    schemaVersion: SAJU_SCHEMA_VERSION,
    engineVersion: "manseryeok-v1",
    calculatedAt: new Date().toISOString(),
    birthProfile: profileFromForm(formData, chart),
    chart,
    ...(birthProfileId ? { birthProfileId } : {}),
  };
}

export function notifySajuListUpdated() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SAJU_LIST_UPDATED_EVENT));
}

type SaveActiveSajuOptions = {
  silent?: boolean;
  forceNotify?: boolean;
  expectedSeq?: number;
};

export function saveActiveSajuChart(
  entry: StoredSajuChart,
  options: SaveActiveSajuOptions = {},
): boolean {
  if (typeof window === "undefined") return false;
  if (
    typeof options.expectedSeq === "number" &&
    options.expectedSeq !== activeSajuSeq
  ) {
    // 도중에 사용자가 다른 사주를 선택했으므로 오래된 응답으로 덮어쓰지 않음
    return false;
  }

  let prevChartId = "";
  let prevProfileId = "";
  let prevCalcAt = "";
  let prevName = "";
  try {
    const prevRaw = sessionStorage.getItem(ACTIVE_SAJU_STORAGE_KEY);
    if (prevRaw) {
      const prev = JSON.parse(prevRaw) as Partial<StoredSajuChart>;
      prevChartId = String(prev?.chartId || "");
      prevProfileId = String(prev?.birthProfileId || "");
      prevCalcAt = String(prev?.calculatedAt || "");
      prevName = String(prev?.birthProfile?.profileName || "");
    }
  } catch {
    // 무시
  }

  activeSajuSeq += 1;
  sessionStorage.setItem(ACTIVE_SAJU_STORAGE_KEY, JSON.stringify(entry));
  if (entry.chartId) {
    writeStoredPreferredChartId(entry.chartId);
  }

  const nextChartId = String(entry.chartId || "");
  const nextProfileId = String(entry.birthProfileId || "");
  const nextCalcAt = String(entry.calculatedAt || "");
  const nextName = String(entry.birthProfile?.profileName || "");
  const changed =
    prevChartId !== nextChartId ||
    prevProfileId !== nextProfileId ||
    prevCalcAt !== nextCalcAt ||
    prevName !== nextName;

  if (!options.silent && (options.forceNotify || changed)) {
    window.dispatchEvent(
      new CustomEvent(ACTIVE_SAJU_CHANGED_EVENT, {
        detail: {
          chartId: nextChartId,
          birthProfileId: nextProfileId,
        },
      }),
    );
  }
  return true;
}

export function clearActiveSajuChart() {
  if (typeof window === "undefined") return;
  activeSajuSeq += 1;
  sessionStorage.removeItem(ACTIVE_SAJU_STORAGE_KEY);
  writeStoredPreferredChartId("");
  window.dispatchEvent(new Event(ACTIVE_SAJU_CLEARED_EVENT));
}

function safePendingPath(value: unknown) {
  if (value === "/home") return "/home";
  if (
    typeof value === "string" &&
    value.startsWith("/fortune/") &&
    !value.startsWith("//")
  ) {
    return value;
  }
  return "";
}

export function savePendingFortunePath(path: string) {
  if (typeof window === "undefined") return;
  const safePath = safePendingPath(path);
  if (!safePath) return;
  sessionStorage.setItem(PENDING_FORTUNE_PATH_STORAGE_KEY, safePath);
}

export function readPendingFortunePath() {
  if (typeof window === "undefined") return "";
  return safePendingPath(
    sessionStorage.getItem(PENDING_FORTUNE_PATH_STORAGE_KEY),
  );
}

export function clearPendingFortunePath() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(PENDING_FORTUNE_PATH_STORAGE_KEY);
}

export function clearActiveSajuChartIfProfile(birthProfileId: string) {
  if (typeof window === "undefined" || !birthProfileId) return;
  const active = readActiveSajuChart();
  if (active?.birthProfileId === birthProfileId) {
    clearActiveSajuChart();
  }
}

export function readActiveSajuChart(): StoredSajuChart | null {
  if (typeof window === "undefined") return null;

  const raw = sessionStorage.getItem(ACTIVE_SAJU_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (
      parsed &&
      typeof parsed === "object" &&
      "schemaVersion" in parsed &&
      "chart" in parsed &&
      isChart((parsed as StoredSajuChart).chart)
    ) {
      const stored = parsed as StoredSajuChart;
      const relationship = normalizeRelationship(
        stored.birthProfile?.relationship,
        stored.birthProfile?.isSelf,
      );
      const normalized = {
        ...stored,
        birthProfile: {
          ...stored.birthProfile,
          relationship,
          isSelf: relationship === "self",
        },
      };

      if (!stored.birthProfile?.relationship) {
        saveActiveSajuChart(normalized, { silent: true });
      }

      return normalized;
    }

    if (isChart(parsed)) {
      const migrated = createStoredSajuChart(parsed, parsed);
      saveActiveSajuChart(migrated, { silent: true });
      return migrated;
    }
  } catch {
    clearActiveSajuChart();
  }

  return null;
}

/** 현재 활성 사주의 chartId를 반환합니다 (sessionStorage 우선 -> localStorage 기억값). */
export function readPreferredChartId(): string {
  const active = readActiveSajuChart();
  if (active?.chartId) return active.chartId;
  return readStoredPreferredChartId();
}

type LoadActiveSajuChartOptions = {
  requirePersisted?: boolean;
  forceRemote?: boolean;
  requireAuthenticated?: boolean;
  signal?: AbortSignal;
};

export async function loadActiveSajuChart(
  options: LoadActiveSajuChartOptions = {},
): Promise<StoredSajuChart | null> {
  const startSeq = activeSajuSeq;
  const localEntry = options.forceRemote ? null : readActiveSajuChart();
  const hasPersistedIds = Boolean(
    localEntry?.birthProfileId && localEntry?.chartId,
  );

  if (localEntry && !hasPersistedIds && !options.requirePersisted && !options.forceRemote) {
    return localEntry;
  }

  const requestedId = !options.forceRemote
    ? (hasPersistedIds ? localEntry?.chartId : readStoredPreferredChartId()) || ""
    : "";
  const endpoint = requestedId
    ? `/api/saju-charts?chartId=${encodeURIComponent(requestedId)}`
    : "/api/saju-charts";
  const response = await fetch(endpoint, { cache: "no-store", signal: options.signal });
  options.signal?.throwIfAborted();
  if (response.status === 401) {
    if (hasPersistedIds && startSeq === activeSajuSeq) clearActiveSajuChart();
    if (options.requireAuthenticated) {
      throw new Error("로그인 상태를 확인하지 못했습니다. 다시 시도해주세요.");
    }
    return null;
  }
  if (response.status === 404) {
    throw new Error("사주 조회 경로를 찾지 못했습니다. 잠시 후 다시 시도해주세요.");
  }
  if (!response.ok) throw new Error("저장된 만세력을 불러오지 못했습니다.");

  const data = await response.json();
  options.signal?.throwIfAborted();
  if (data?.success !== true) {
    throw new Error("저장된 사주 조회에 실패했습니다. 다시 시도해주세요.");
  }
  if (data.entry === null) {
    if (startSeq === activeSajuSeq) clearActiveSajuChart();
    return null;
  }
  const entry = data.entry as StoredSajuChart | undefined;
  if (
    !entry ||
    !isChart(entry.chart) ||
    (options.requirePersisted && (!entry.birthProfileId || !entry.chartId))
  ) {
    throw new Error("저장된 사주 정보를 확인하지 못했습니다. 다시 시도해주세요.");
  }

  // 조회 도중 사용자가 다른 사주로 전환했다면 최신 선택을 유지
  if (startSeq !== activeSajuSeq) {
    return readActiveSajuChart() || entry;
  }

  saveActiveSajuChart(entry, { expectedSeq: startSeq });
  return entry;
}

/** 특정 chartId의 전체 만세력을 불러와 활성 사주로 전환합니다. */
export async function loadSajuChartById(
  chartId: string,
  options: { makeActive?: boolean; signal?: AbortSignal } = {},
): Promise<StoredSajuChart> {
  const shouldActivate = options.makeActive !== false;
  const requestSeq = shouldActivate ? ++activeSajuSeq : activeSajuSeq;

  const response = await fetch(
    `/api/saju-charts?chartId=${encodeURIComponent(chartId)}`,
    { cache: "no-store", signal: options.signal },
  );
  options.signal?.throwIfAborted();
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success !== true || !data?.entry || !isChart(data.entry.chart)) {
    throw new Error(data?.error || "선택한 사주의 만세력을 불러오지 못했습니다.");
  }
  const entry = data.entry as StoredSajuChart;
  if (shouldActivate) {
    if (requestSeq !== activeSajuSeq) {
      return readActiveSajuChart() || entry;
    }
    saveActiveSajuChart(entry, { expectedSeq: requestSeq, forceNotify: true });
  }
  return entry;
}

/** 통합 사주 보관함의 전체 목록(경량 메타데이터)을 불러옵니다. */
export async function loadSajuChartList(
  signal?: AbortSignal,
): Promise<{ ownerUserId: string; items: SavedSajuSummary[] }> {
  const response = await fetch("/api/saju-charts?view=list", {
    cache: "no-store",
    signal,
  });
  signal?.throwIfAborted();
  if (response.status === 401) {
    return { ownerUserId: "", items: [] };
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success !== true || !Array.isArray(data?.items)) {
    throw new Error(data?.error || "저장된 사주 목록을 불러오지 못했습니다.");
  }
  return {
    ownerUserId: text(data.ownerUserId),
    items: data.items as SavedSajuSummary[],
  };
}

/** 사주 대상자를 삭제하고, 다음으로 활성화할 chartId를 반환합니다. */
export async function deleteSajuProfile(
  birthProfileId: string,
  signal?: AbortSignal,
): Promise<{ deletedBirthProfileId: string; nextChartId: string | null }> {
  const response = await fetch("/api/saju-charts", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ birthProfileId }),
    signal,
  });
  signal?.throwIfAborted();
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success !== true) {
    throw new Error(data?.error || "사주를 삭제하지 못했습니다.");
  }
  notifySajuListUpdated();
  return {
    deletedBirthProfileId: data.deletedBirthProfileId,
    nextChartId: data.nextChartId || null,
  };
}

function normalizeDateKey(value: unknown) {
  const m = text(value).match(/^(\d{4})[-./]?(\d{1,2})[-./]?(\d{1,2})/);
  if (!m) return text(value);
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

function normalizeTimeKey(value: unknown) {
  const raw = text(value);
  if (!raw) return "";
  const colonMatch = raw.match(/^(\d{1,2}):(\d{2})/);
  if (colonMatch) return `${colonMatch[1].padStart(2, "0")}:${colonMatch[2]}`;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 4) return `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
  if (digits.length === 3) return `0${digits[0]}:${digits.slice(1, 3)}`;
  return "";
}

function normalizeGenderKey(value: unknown) {
  const raw = text(value).toLowerCase();
  if (["여", "여성", "여자", "female", "f"].includes(raw)) return "female";
  if (["남", "남성", "남자", "male", "m"].includes(raw)) return "male";
  return raw;
}

function normalizeCalendarKey(value: unknown) {
  const raw = text(value).toLowerCase();
  return raw === "음력" || raw === "lunar" ? "lunar" : "solar";
}

export function findDuplicateSajuSummary(
  entry: StoredSajuChart,
  existingItems: SavedSajuSummary[],
): SavedSajuSummary | null {
  const targetDate = normalizeDateKey(entry.birthProfile?.birthDate);
  if (!targetDate) return null;
  const targetTime = normalizeTimeKey(entry.birthProfile?.birthTime);
  const targetGender = normalizeGenderKey(entry.birthProfile?.gender);
  const targetCal = normalizeCalendarKey(entry.birthProfile?.calendarType);
  const targetLeap = targetCal === "lunar" ? Boolean(entry.birthProfile?.isLeapMonth) : false;
  const selfEditId = text(entry.birthProfileId);

  return (
    existingItems.find((item) => {
      if (selfEditId && item.birthProfileId === selfEditId) return false;
      const itemDate = normalizeDateKey(item.birthDate);
      const itemTime = normalizeTimeKey(item.birthTime);
      const itemGender = normalizeGenderKey(item.gender);
      const itemCal = normalizeCalendarKey(item.calendarType);
      const itemLeap = itemCal === "lunar" ? Boolean(item.isLeapMonth) : false;
      return (
        itemDate === targetDate &&
        itemTime === targetTime &&
        itemGender === targetGender &&
        itemCal === targetCal &&
        itemLeap === targetLeap
      );
    }) || null
  );
}

export async function persistActiveSajuChart(
  entry: StoredSajuChart,
  options: { makeActive?: boolean; allowDuplicate?: boolean; signal?: AbortSignal } = {},
) {
  // 동일 사주(생년월일·출생시간·성별·음양력·윤달) 중복 입력 차단
  // (본인 최초/재계산 저장 제외, 타인 추가 및 기존 사주 수정 시 다른 사주와 충돌 검증)
  const shouldCheckDuplicate =
    !options.allowDuplicate &&
    (Boolean(entry.birthProfileId) || !entry.birthProfile?.isSelf);

  if (shouldCheckDuplicate && typeof window !== "undefined") {
    let existingItems: SavedSajuSummary[] = [];
    try {
      const listRes = await loadSajuChartList(options.signal);
      existingItems = listRes.items;
    } catch {
      // 목록 조회가 일시 실패한 경우 저장 자체를 막지 않음
    }
    const duplicate = findDuplicateSajuSummary(entry, existingItems);
    if (duplicate) {
      throw new Error(
        `이미 입력된 사주입니다. ('${duplicate.profileName}'님과 생년월일·출생시간·성별이 동일해 중복 등록할 수 없습니다.)`,
      );
    }
  }

  const retryDelays = [0, 1_500, 2_500];

  for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
    options.signal?.throwIfAborted();
    const delay = retryDelays[attempt];
    if (delay > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, delay));
    }
    options.signal?.throwIfAborted();

    const response = await fetch("/api/saju-charts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
      signal: options.signal,
    });

    if (response.status === 401) {
      return { saved: false, reason: "anonymous" as const };
    }

    const data = await response.json().catch(() => null);

    if (response.ok) {
      if (!data?.birthProfileId || !data?.chartId) {
        throw new Error("만세력은 저장되었지만 DB 연결 ID를 확인하지 못했습니다.");
      }

      const savedEntry: StoredSajuChart = {
        ...entry,
        birthProfileId: data.birthProfileId,
        chartId: data.chartId,
      };

      if (options.makeActive !== false) saveActiveSajuChart(savedEntry);
      notifySajuListUpdated();

      return {
        saved: true,
        reason: "authenticated" as const,
        birthProfileId: data.birthProfileId as string,
        chartId: data.chartId as string,
        birthChanged: Boolean(data.birthChanged),
      };
    }

    const message = String(data?.error || data?.message || "");
    const isJwtClockSkew =
      data?.code === "PGRST303" &&
      message.toLowerCase().includes("jwt issued at future");

    if (isJwtClockSkew && attempt < retryDelays.length - 1) {
      continue;
    }

    throw new Error(message || "만세력을 저장하지 못했습니다.");
  }

  throw new Error("만세력을 저장하지 못했습니다.");
}

// 자녀 선택은 본인/타인 서비스를 위한 활성 사주 저장소를 변경하지 않습니다.
export async function loadChildSajuCharts(signal?: AbortSignal): Promise<{
  ownerUserId: string;
  entries: StoredSajuChart[];
}> {
  const response = await fetch("/api/saju-charts?view=children", { cache: "no-store", signal });
  const data = await response.json();
  signal?.throwIfAborted();
  if (!response.ok || data?.success !== true) {
    throw new Error(data?.error || "저장된 자녀 사주를 불러오지 못했습니다.");
  }
  if (
    !text(data.ownerUserId) ||
    !Array.isArray(data.entries) ||
    data.entries.some(
      (entry: StoredSajuChart) =>
        !entry?.chartId ||
        !entry.birthProfileId ||
        entry.ownerUserId !== data.ownerUserId ||
        entry.birthProfile?.profileKind !== "child" ||
        entry.birthProfile?.isSelf ||
        !isChart(entry.chart),
    )
  ) {
    throw new Error("저장된 자녀 사주 응답을 확인하지 못했습니다.");
  }
  return { ownerUserId: data.ownerUserId, entries: data.entries };
}

export const PENDING_SAJU_LOGIN_KEY = "unseinsight:pending-saju-login:v1";

export function readPendingSajuChart(): StoredSajuChart | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_SAJU_LOGIN_KEY) || "null");
    if (
      !saved ||
      !Number.isFinite(saved.savedAt) ||
      Date.now() - saved.savedAt > 60 * 60 * 1000 ||
      !isChart(saved.entry?.chart)
    ) {
      return null;
    }
    return saved.entry;
  } catch {
    return null;
  }
}

export function clearPendingSajuChart() {
  if (typeof window !== "undefined") sessionStorage.removeItem(PENDING_SAJU_LOGIN_KEY);
}

export function prepareFreeReadingLogin() {
  if (typeof window === "undefined") return;
  const form = window.history.state?.unseSajuForm;
  const isReading =
    window.location.pathname === "/saju/input" &&
    window.history.state?.unseSajuStep === "reading" &&
    form;
  if (!isReading) {
    clearPendingSajuChart();
    return;
  }
  const entry = readActiveSajuChart();
  if (!entry) throw new Error("사주 계산이 완료된 뒤 다시 로그인해주세요.");
  const expected = profileFromForm(form, entry.chart);
  for (const key of ["birthDate", "birthTime", "gender", "calendarType", "isLeapMonth"] as const) {
    if (expected[key] !== entry.birthProfile[key]) {
      throw new Error("현재 입력한 사주를 확인하고 있습니다. 잠시 후 다시 로그인해주세요.");
    }
  }
  const { birthProfileId, chartId, ownerUserId, ...pending } = entry;
  sessionStorage.setItem(
    PENDING_SAJU_LOGIN_KEY,
    JSON.stringify({
      savedAt: Date.now(),
      entry: {
        ...pending,
        birthProfile: {
          ...pending.birthProfile,
          relationship:
            form.relationship === "other" || form.isSelf === false ? "other" : "self",
          isSelf: !(form.relationship === "other" || form.isSelf === false),
        },
      },
    }),
  );
}
