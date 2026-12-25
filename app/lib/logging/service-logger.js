import { createClient } from "@/app/lib/supabase/server";
import { createServiceRoleClient } from "./supabase-admin";

export const SERVICE_LOG_BUCKET = "service-logs";

export const SERVICE_LABELS = [
  { prefix: "/fortune/saju", label: "사주총평" },
  { prefix: "/fortune/wealth", label: "재물운" },
  { prefix: "/fortune/today", label: "오늘의 운세" },
  { prefix: "/fortune/compatibility", label: "궁합" },
  { prefix: "/fortune/manseryeok", label: "만세력" },
  { prefix: "/fortune/children", label: "자녀운" },
  { prefix: "/fortune/career", label: "직업운" },
  { prefix: "/fortune/tojeong", label: "토정비결" },
  { prefix: "/fortune/talisman", label: "디지털 부적" },
  { prefix: "/fortune/love", label: "연애운" },
  { prefix: "/consult", label: "1:1 상담" },
  { prefix: "/shop", label: "쇼핑몰" },
  { prefix: "/wish", label: "소원함" },
  { prefix: "/calendar", label: "운세 캘린더" },
  { prefix: "/mypage", label: "마이페이지" },
  { prefix: "/admin", label: "관리자" },
  { prefix: "/home", label: "홈" },
];

export function labelForPath(pathname) {
  const clean = String(pathname || "").split("?")[0].split("#")[0].trim();
  if (!clean || clean === "/") return "메인(랜딩)";
  const found = SERVICE_LABELS.find((item) => clean.startsWith(item.prefix));
  return found ? found.label : clean;
}

export function extractClientIp(request) {
  if (!request?.headers) return "unknown";
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp =
    request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-vercel-forwarded-for");
  return realIp ? realIp.trim().slice(0, 64) : "unknown";
}

export function detectDeviceType(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return "unknown";
  if (/Mobile|Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return "mobile";
  }
  return "pc";
}

export function extractUserDisplayName(user, fallback = "비회원") {
  if (!user) return fallback;
  const meta = user.user_metadata || {};
  const candidate =
    meta.display_name ||
    meta.full_name ||
    meta.name ||
    meta.nickname ||
    meta.user_name ||
    (user.email ? String(user.email).split("@")[0] : "");
  const clean = String(candidate || "").trim();
  return clean ? clean.slice(0, 80) : fallback;
}

export function sanitizeMeta(meta) {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return {};
  const blocked = /password|secret|token|authorization|cookie|api_?key|private_?key/i;
  const out = {};
  for (const [key, value] of Object.entries(meta)) {
    if (blocked.test(key)) continue;
    if (value === undefined) continue;
    if (typeof value === "string") {
      out[key] = value.slice(0, 400);
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      out[key] = value;
    } else if (Array.isArray(value)) {
      out[key] = value.slice(0, 12);
    } else if (typeof value === "object") {
      try {
        const serialized = JSON.stringify(value);
        out[key] = serialized.length <= 600 ? value : serialized.slice(0, 600);
      } catch {
        // 직렬화 불가 항목 생략
      }
    }
  }
  return out;
}

export function toKstDateString(isoOrDate) {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (!Number.isFinite(date.getTime())) return "unknown";
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

export function formatKstDateTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().replace("T", " ").slice(0, 19);
}

export function rowsToCsv(rows) {
  const headers = [
    "id",
    "created_at_kst",
    "created_at_utc",
    "category",
    "severity",
    "event",
    "user_name",
    "user_email",
    "user_id",
    "ip_address",
    "device_type",
    "service_name",
    "path",
    "prev_service",
    "prev_path",
    "dwell_sec",
    "dwell_ms",
    "session_id",
    "user_agent",
    "meta",
  ];

  const escapeCell = (raw) => {
    if (raw === null || raw === undefined) return "";
    let str = typeof raw === "object" ? JSON.stringify(raw) : String(raw);
    // 엑셀 수식 인젝션 방지
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.join(",")];
  for (const row of rows) {
    const dwellMs = Number.isFinite(Number(row.dwell_ms)) ? Number(row.dwell_ms) : null;
    const values = [
      row.id ?? "",
      formatKstDateTime(row.created_at),
      row.created_at ?? "",
      row.category ?? "",
      row.severity ?? "",
      row.event ?? "",
      row.user_name ?? "비회원",
      row.user_email ?? "",
      row.user_id ?? "",
      row.ip_address ?? "",
      row.device_type ?? "",
      row.path ? labelForPath(row.path) : "",
      row.path ?? "",
      row.prev_path ? labelForPath(row.prev_path) : "",
      row.prev_path ?? "",
      dwellMs !== null ? (dwellMs / 1000).toFixed(1) : "",
      dwellMs ?? "",
      row.session_id ?? "",
      row.user_agent ?? "",
      row.meta ?? {},
    ];
    lines.push(values.map(escapeCell).join(","));
  }

  // UTF-8 BOM 추가: Windows 엑셀에서 한글 깨짐 없이 바로 열림
  return "\uFEFF" + lines.join("\r\n");
}

/**
 * 서버 API 라우트 어디서든 호출 가능한 공용 로그 기록 함수.
 * - Vercel 콘솔에 구조화 JSON 출력
 * - Supabase service_logs 테이블에 안전 저장 (실패 시 본 서비스 동작에 영향 없음)
 */
export async function recordServiceLog(
  request,
  {
    category = "activity",
    severity = "info",
    event = "unknown",
    sessionId = null,
    user = null,
    userName = null,
    userEmail = null,
    path = null,
    prevPath = null,
    dwellMs = null,
    meta = {},
    supabaseClient = null,
  } = {},
) {
  try {
    const ipAddress = extractClientIp(request);
    const userAgent = request?.headers?.get("user-agent") || "";
    const deviceType = detectDeviceType(userAgent);
    const resolvedUserName =
      (userName && String(userName).trim()) || extractUserDisplayName(user, "비회원");
    const resolvedUserEmail = userEmail || user?.email || null;
    const cleanMeta = sanitizeMeta(meta);
    const cleanDwell =
      Number.isFinite(Number(dwellMs)) && Number(dwellMs) >= 0
        ? Math.min(86400000, Math.round(Number(dwellMs)))
        : null;

    // 1) Vercel 서버 콘솔 구조화 JSON 출력
    const consolePayload = {
      ts: new Date().toISOString(),
      category,
      severity,
      event,
      userName: resolvedUserName,
      userId: user?.id ? `${String(user.id).slice(0, 8)}...` : null,
      ip: ipAddress,
      device: deviceType,
      path,
      prevPath,
      dwellMs: cleanDwell,
      meta: cleanMeta,
    };
    const line = JSON.stringify(consolePayload);
    if (severity === "critical" || category === "error") console.error(line);
    else if (severity === "warn") console.warn(line);
    else console.log(line);

    // 2) Supabase DB 적재 (Service Role 우선, 없으면 SECURITY DEFINER RPC 사용)
    const adminDb = createServiceRoleClient();
    if (adminDb) {
      await adminDb.from("service_logs").insert({
        category,
        severity,
        event: String(event || "unknown").slice(0, 80),
        session_id: sessionId ? String(sessionId).slice(0, 64) : null,
        user_id: user?.id || null,
        user_name: resolvedUserName.slice(0, 80),
        user_email: resolvedUserEmail ? String(resolvedUserEmail).slice(0, 160) : null,
        ip_address: ipAddress,
        device_type: deviceType,
        path: path ? String(path).slice(0, 240) : null,
        prev_path: prevPath ? String(prevPath).slice(0, 240) : null,
        dwell_ms: cleanDwell,
        user_agent: userAgent ? userAgent.slice(0, 320) : null,
        meta: cleanMeta,
      });
      return true;
    }

    const db = supabaseClient || (await createClient());
    await db.rpc("insert_service_log", {
      p_category: category,
      p_severity: severity,
      p_event: String(event || "unknown").slice(0, 80),
      p_session_id: sessionId ? String(sessionId).slice(0, 64) : null,
      p_user_id: user?.id || null,
      p_user_name: resolvedUserName.slice(0, 80),
      p_user_email: resolvedUserEmail ? String(resolvedUserEmail).slice(0, 160) : null,
      p_ip_address: ipAddress,
      p_device_type: deviceType,
      p_path: path ? String(path).slice(0, 240) : null,
      p_prev_path: prevPath ? String(prevPath).slice(0, 240) : null,
      p_dwell_ms: cleanDwell,
      p_user_agent: userAgent ? userAgent.slice(0, 320) : null,
      p_meta: cleanMeta,
    });
    return true;
  } catch (err) {
    console.warn("[service-logger] DB 로그 기록 건너뜀:", err?.message || err);
    return false;
  }
}
