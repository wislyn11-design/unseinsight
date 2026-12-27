"use client";

import { useCallback, useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";
import CollapsibleSection from "../CollapsibleSection";

const PRESET_OPTIONS = [
  { key: "today", label: "오늘" },
  { key: "7", label: "최근 7일" },
  { key: "30", label: "최근 30일" },
  { key: "90", label: "최근 90일" },
];

const CATEGORY_OPTIONS = [
  { key: "all", label: "전체 구분" },
  { key: "activity", label: "고객 활동·동선" },
  { key: "security", label: "보안·해킹 감사" },
  { key: "ai_billing", label: "AI·과금" },
  { key: "error", label: "서버 오류" },
  { key: "admin", label: "관리자 활동" },
];

const SEVERITY_OPTIONS = [
  { key: "all", label: "전체 등급" },
  { key: "info", label: "일반(info)" },
  { key: "warn", label: "주의(warn)" },
  { key: "critical", label: "위험(critical)" },
];

const LIVE_PAGE_SIZE = 15;

function getTodayKstString() {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function getDaysAgoKstString(daysBack) {
  const kst = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000 + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function formatDateTimeFull(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().replace("T", " ").slice(0, 19);
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s}초`;
  const min = Math.floor(s / 60);
  const rem = s % 60;
  if (min < 60) return rem > 0 ? `${min}분 ${rem}초` : `${min}분`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return `${hr}시간 ${remMin}분`;
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function detectBrowserName(ua) {
  const s = String(ua || "");
  if (!s) return "";
  if (s.includes("KAKAOTALK")) return "카카오톡";
  if (s.includes("NAVER")) return "네이버앱";
  if (s.includes("SamsungBrowser")) return "삼성인터넷";
  if (s.includes("Edg/")) return "Edge";
  if (s.includes("Whale/")) return "웨일";
  if (s.includes("Chrome/") && !s.includes("Chromium")) return "Chrome";
  if (s.includes("Safari/") && !s.includes("Chrome/")) return "Safari";
  if (s.includes("Firefox/")) return "Firefox";
  return "기타 브라우저";
}

function deviceLabel(deviceType) {
  if (deviceType === "mobile") return "모바일";
  if (deviceType === "pc") return "PC";
  return "기타";
}

function severityBadge(sev) {
  if (sev === "critical") {
    return { bg: "#fef2f2", color: "#b42318", border: "#fecaca", label: "위험" };
  }
  if (sev === "warn") {
    return { bg: "#fff7ed", color: "#c2410c", border: "#fed7aa", label: "주의" };
  }
  return { bg: "#edf3ff", color: "#1843ad", border: "#c7dafc", label: "일반" };
}

function eventLabel(ev) {
  const map = {
    page_enter: "페이지 진입",
    page_leave: "페이지 이탈(체류)",
    service_click: "기능 클릭",
    cta_click: "버튼 이동",
    "security.rate_limit_exceeded": "과다 요청 차단(봇·공격 의심)",
    "security.attack_probe": "실시간 해킹·취약점 공격 차단",
    "auth.unauthorized": "비인가 접근 차단",
    "auth.login_success": "로그인 성공",
    "auth.login_fail": "로그인 실패",
    "auth.session_timeout": "관리자 30분 미활동 자동 로그아웃",
    "admin.block_added": "관리자 접속 차단 등록",
    "admin.block_removed": "관리자 접속 차단 해제",
    "admin.anomaly_dismissed": "이상감지 해제 (정상 허용)",
    "admin.anomaly_restored": "이상감지 해제 취소 (재감시)",
  };
  return map[ev] || ev;
}

function identityBadgeStyle(identity) {
  const tone = identity?.tone || "guest";
  if (tone === "safe_bot") {
    return { bg: "#ecfdf3", color: "#067647", border: "#abefc6" };
  }
  if (tone === "warn_bot") {
    return { bg: "#fff7ed", color: "#c2410c", border: "#fed7aa" };
  }
  if (tone === "member") {
    return { bg: "#edf3ff", color: "#1843ad", border: "#c7dafc" };
  }
  return { bg: "#f2f4f7", color: "#475467", border: "#d8e0ec" };
}

function blockTargetTypeLabel(t) {
  if (t === "ip") return "IP 주소";
  if (t === "email") return "접속 아이디(이메일)";
  if (t === "user_id") return "회원 UID";
  if (t === "name") return "회원 이름";
  return t;
}

export default function AdminServiceLogsPage() {
  const access = useOperator();

  // 기본 조회 기간: 오늘 (운영 현황 '오늘 방문자'와 100% 동일 기준)
  const [preset, setPreset] = useState("today");
  const [draftStartDate, setDraftStartDate] = useState(() => getTodayKstString());
  const [draftEndDate, setDraftEndDate] = useState(() => getTodayKstString());
  const [appliedStartDate, setAppliedStartDate] = useState(() => getTodayKstString());
  const [appliedEndDate, setAppliedEndDate] = useState(() => getTodayKstString());

  const [category, setCategory] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [queryText, setQueryText] = useState("");
  const [livePage, setLivePage] = useState(0);
  const [visitorTypeFilter, setVisitorTypeFilter] = useState("all");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);

  const [archiving, setArchiving] = useState(false);
  const [archiveRetentionDays, setArchiveRetentionDays] = useState("90");
  const [archiveNotice, setArchiveNotice] = useState("");

  const [blockBusyKey, setBlockBusyKey] = useState("");
  const [blockNotice, setBlockNotice] = useState("");
  // 2번 이상감지 리스트 행별 체크 상태: { [ip]: "block" | "allow" }
  const [anomalyDecisions, setAnomalyDecisions] = useState({});
  // 3번 차단 리스트 탭("blocks" | "allows"), 검색어, 일괄 복원 선택 ID
  const [blockListTab, setBlockListTab] = useState("blocks");
  const [blockListSearch, setBlockListSearch] = useState("");
  const [selectedRestoreIds, setSelectedRestoreIds] = useState({});
  const [ipInfoMap, setIpInfoMap] = useState({});
  const [ipLookupBusy, setIpLookupBusy] = useState("");

  // 1번 순 방문자 · 2번 이상 IP 감지 · 3번 차단 리스트 포함 8개 섹션 모두 접기/펼치기 가능
  const [openSections, setOpenSections] = useState({
    visitors: false,
    anomaly: false,
    blockList: false,
    live: false,
    services: false,
    transitions: false,
    security: false,
    archives: false,
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllSections = (nextOpen) => {
    setOpenSections({
      visitors: nextOpen,
      anomaly: nextOpen,
      blockList: nextOpen,
      live: nextOpen,
      services: nextOpen,
      transitions: nextOpen,
      security: nextOpen,
      archives: nextOpen,
    });
  };

  const handleToggleAnomalyCard = () => {
    setOpenSections((prev) => {
      const next = !prev.anomaly;
      if (next) {
        window.setTimeout(() => {
          document.getElementById("section-anomaly")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      }
      return { ...prev, anomaly: next };
    });
  };

  const handleToggleVisitorsCard = () => {
    setOpenSections((prev) => {
      const next = !prev.visitors;
      if (next) {
        window.setTimeout(() => {
          document.getElementById("section-visitors")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      }
      return { ...prev, visitors: next };
    });
  };

  const applyPreset = (key) => {
    const today = getTodayKstString();
    const start =
      key === "today"
        ? today
        : getDaysAgoKstString(Math.max(0, Number(key) - 1));
    setPreset(key);
    setDraftStartDate(start);
    setDraftEndDate(today);
    setAppliedStartDate(start);
    setAppliedEndDate(today);
    setLivePage(0);
  };

  const handleApplyCustomDates = (e) => {
    e.preventDefault();
    if (!draftStartDate || !draftEndDate) return;
    const start = draftStartDate <= draftEndDate ? draftStartDate : draftEndDate;
    const end = draftStartDate <= draftEndDate ? draftEndDate : draftStartDate;
    setPreset("custom");
    setDraftStartDate(start);
    setDraftEndDate(end);
    setAppliedStartDate(start);
    setAppliedEndDate(end);
    setLivePage(0);
  };

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        startDate: appliedStartDate,
        endDate: appliedEndDate,
        category,
        severity,
        q: queryText,
      });
      const res = await fetch(`/api/admin/logs?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        if (json?.needsSqlSetup) setNeedsSqlSetup(true);
        throw new Error(json?.error || "로그 데이터를 불러오지 못했습니다.");
      }
      setNeedsSqlSetup(false);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "로그 조회 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [appliedStartDate, appliedEndDate, category, severity, queryText]);

  useEffect(() => {
    if (access.status !== "ready") return;
    void loadLogs();
  }, [access.status, loadLogs]);

  const handleManualArchive = async () => {
    const d = Number(archiveRetentionDays);
    const confirmMsg =
      d === 0
        ? "현재 DB에 쌓인 모든 로그를 날짜별 .jsonl.gz 파일로 압축 보관하고 DB에서 비우시겠습니까?"
        : `${d}일 이전 로그를 날짜별 .jsonl.gz 파일로 압축 보관한 뒤 DB에서 정리하시겠습니까?`;
    if (!window.confirm(confirmMsg)) return;

    setArchiving(true);
    setArchiveNotice("");
    setError("");
    try {
      const res = await fetch("/api/admin/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retentionDays: d }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "로그 압축 보관에 실패했습니다.");
      }
      if (json.totalArchivedRows === 0) {
        setArchiveNotice(`${d}일 이전에 보관 대상 로그가 아직 없습니다.`);
      } else {
        setArchiveNotice(
          `완료: ${json.archivedFiles.length}개 날짜 파일(.jsonl.gz)에 총 ${json.totalArchivedRows.toLocaleString("ko-KR")}건을 압축 보관(${formatBytes(json.totalRawBytes)} → ${formatBytes(json.totalGzipBytes)})하고 DB를 정리했습니다.`,
        );
      }
      await loadLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "압축 보관 중 오류가 발생했습니다.");
    } finally {
      setArchiving(false);
    }
  };

  // 6번 보안 감사 테이블 등에서 단일 IP 토글용
  const handleToggleBlock = async ({
    currentlyBlocked,
    targetType,
    targetValue,
    displayLabel,
    reason,
  }) => {
    const cleanVal = String(targetValue || "").trim();
    if (!cleanVal || blockBusyKey) return;
    const typeText = blockTargetTypeLabel(targetType);

    if (currentlyBlocked) {
      if (!window.confirm(`${typeText} [${cleanVal}]을(를) 차단 해제(복원)하시겠습니까?`)) return;
    } else if (
      !window.confirm(`${typeText} [${cleanVal}]을(를) 차단 리스트로 이동하시겠습니까?`)
    ) {
      return;
    }

    setBlockBusyKey(`${targetType}:${cleanVal}`);
    setBlockNotice("");
    setError("");
    try {
      if (currentlyBlocked) {
        const qs = new URLSearchParams({ targetType, targetValue: cleanVal });
        const res = await fetch(`/api/admin/blocks?${qs.toString()}`, { method: "DELETE" });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) throw new Error(json?.error || "복원에 실패했습니다.");
        setBlockNotice(`복원 완료: ${typeText} [${cleanVal}]`);
      } else {
        const res = await fetch("/api/admin/blocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actionType: "block",
            targetType,
            targetValue: cleanVal,
            displayLabel: displayLabel || cleanVal,
            reason: reason || "관리자 차단",
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) throw new Error(json?.error || "차단에 실패했습니다.");
        setBlockNotice(`차단 완료: [${cleanVal}]이(가) 3번 차단 리스트로 이동했습니다.`);
      }
      await loadLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "처리 중 오류가 발생했습니다.");
    } finally {
      setBlockBusyKey("");
    }
  };

  // 1번 순 방문자 리스트: 단일 [차단] 체크박스 클릭 시 회원(이메일+IP) 또는 비회원(IP) 한 번에 차단/복원
  const handleVisitorUnifiedBlockToggle = async (v) => {
    if (blockBusyKey) return;
    const isBlocked = Boolean(v.blockStatus?.isBlocked);
    const matchedIds = Array.isArray(v.blockStatus?.matchedBlockIds) ? v.blockStatus.matchedBlockIds : [];
    const primaryIp = v.lastIp && v.lastIp !== "unknown" ? v.lastIp : "";
    const email = v.isMember && v.userEmail ? v.userEmail : "";
    const displayTarget = email ? `${v.userName} (${email})` : primaryIp || v.userName;
    const labelStr = email
      ? `${v.userName} | ${email}${primaryIp ? ` | ${primaryIp}` : ""}`
      : `${v.identity?.label || "비회원"} | ${primaryIp}`;
    const reason = v.risk?.reasons?.[0] || "순 방문자 리스트에서 차단";

    if (isBlocked) {
      if (!window.confirm(`[${displayTarget}]의 차단을 해제하고 복원하시겠습니까?`)) return;
      setBlockBusyKey(`vis:${v.userKey}`);
      setBlockNotice("");
      setError("");
      try {
        const url =
          matchedIds.length > 0
            ? `/api/admin/blocks?ids=${encodeURIComponent(matchedIds.join(","))}`
            : `/api/admin/blocks?${new URLSearchParams({
                targetType: email ? "email" : "ip",
                targetValue: email || primaryIp,
              }).toString()}`;
        const res = await fetch(url, { method: "DELETE" });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) throw new Error(json?.error || "복원에 실패했습니다.");
        setBlockNotice(`복원 완료: [${displayTarget}]의 차단이 해제되었습니다.`);
        await loadLogs();
      } catch (err) {
        setError(err instanceof Error ? err.message : "복원 처리 중 오류가 발생했습니다.");
      } finally {
        setBlockBusyKey("");
      }
      return;
    }

    const items = [];
    if (email) {
      items.push({
        actionType: "block",
        targetType: "email",
        targetValue: email,
        displayLabel: labelStr,
        reason,
      });
    }
    if (primaryIp) {
      items.push({
        actionType: "block",
        targetType: "ip",
        targetValue: primaryIp,
        displayLabel: labelStr,
        reason,
      });
    }
    if (items.length === 0) return;

    if (
      !window.confirm(
        `[${displayTarget}]을(를) 차단하시겠습니까?\n차단하면 즉시 접근이 제한되고 3번 차단 리스트로 이동합니다.`,
      )
    ) {
      return;
    }

    setBlockBusyKey(`vis:${v.userKey}`);
    setBlockNotice("");
    setError("");
    try {
      const res = await fetch("/api/admin/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || "차단 등록에 실패했습니다.");
      setBlockNotice(`차단 완료: [${displayTarget}]이(가) 3번 차단 리스트에 등록되었습니다.`);
      await loadLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "차단 처리 중 오류가 발생했습니다.");
    } finally {
      setBlockBusyKey("");
    }
  };

  // 2번 이상 IP 감지: 행별 [차단]/[정상] 체크박스 선택
  const toggleAnomalyDecision = (ip, choice) => {
    setAnomalyDecisions((prev) => {
      const next = { ...prev };
      if (next[ip] === choice) delete next[ip];
      else next[ip] = choice;
      return next;
    });
  };

  // 2번 이상 IP 감지: 1건 또는 여러 건 일괄 [확인] 실행
  const executeAnomalyDecisions = async (targetItemsWithChoice) => {
    if (!Array.isArray(targetItemsWithChoice) || targetItemsWithChoice.length === 0 || blockBusyKey) {
      return;
    }

    const payloadItems = [];
    const processedIps = [];
    let blockItemCount = 0;
    let allowItemCount = 0;

    for (const { item, choice } of targetItemsWithChoice) {
      if (choice !== "block" && choice !== "allow") continue;
      processedIps.push(item.ip);
      const primaryEmail = item.userEmails?.[0] || "";
      const primaryName = item.userNames?.[0] || "";
      const reasonText =
        choice === "allow"
          ? "관리자 정상 확인"
          : item.risk?.reasons?.[0] || "이상 IP 감지 차단";
      const labelStr = primaryEmail
        ? `${primaryName || primaryEmail} | ${primaryEmail} | ${item.ip}`
        : `${item.identity?.label || "의심 IP"} | ${item.ip}`;

      if (choice === "block") {
        blockItemCount += 1;
        if (primaryEmail) {
          payloadItems.push({
            actionType: "block",
            targetType: "email",
            targetValue: primaryEmail,
            displayLabel: labelStr,
            reason: reasonText,
          });
        }
        payloadItems.push({
          actionType: "block",
          targetType: "ip",
          targetValue: item.ip,
          displayLabel: labelStr,
          reason: reasonText,
        });
      } else {
        allowItemCount += 1;
        payloadItems.push({
          actionType: "allow",
          targetType: primaryEmail ? "email" : "ip",
          targetValue: primaryEmail || item.ip,
          displayLabel: labelStr,
          reason: reasonText,
        });
      }
    }

    if (payloadItems.length === 0) return;

    setBlockBusyKey(`anomaly-confirm:${processedIps.length}`);
    setBlockNotice("");
    setError("");
    try {
      const res = await fetch("/api/admin/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: payloadItems }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "이상 IP 처리에 실패했습니다.");
      }

      setAnomalyDecisions((prev) => {
        const next = { ...prev };
        for (const ip of processedIps) delete next[ip];
        return next;
      });

      const msgs = [];
      if (blockItemCount > 0) msgs.push(`차단 ${blockItemCount}건 → 3번 차단 리스트로 이동`);
      if (allowItemCount > 0) msgs.push(`정상 ${allowItemCount}건 → 이상감지에서 제외`);
      setBlockNotice(`처리 완료: ${msgs.join(" · ")}`);
      await loadLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "이상 IP 확인 처리 중 오류가 발생했습니다.");
    } finally {
      setBlockBusyKey("");
    }
  };

  // 3번 차단 리스트: 단건 또는 선택 일괄 [복원] 실행
  const handleRestoreRecords = async (ids, labelText, mode = "block") => {
    const cleanIds = Array.from(new Set((ids || []).filter((n) => Number(n) > 0)));
    if (cleanIds.length === 0 || blockBusyKey) return;
    const confirmText =
      mode === "allow"
        ? `${labelText}을(를) 정상 목록에서 빼고 다시 감시 대상으로 복원하시겠습니까?`
        : `${labelText}의 차단을 해제(복원)하시겠습니까?`;
    if (!window.confirm(confirmText)) return;

    setBlockBusyKey(`restore:${cleanIds.join(",")}`);
    setBlockNotice("");
    setError("");
    try {
      const res = await fetch(
        `/api/admin/blocks?ids=${encodeURIComponent(cleanIds.join(","))}&mode=${encodeURIComponent(mode)}`,
        { method: "DELETE" },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || "복원 처리에 실패했습니다.");

      setSelectedRestoreIds((prev) => {
        const next = { ...prev };
        for (const id of cleanIds) delete next[id];
        return next;
      });

      setBlockNotice(
        mode === "allow"
          ? `재감시 복원 완료: ${labelText}`
          : `차단 복원 완료: ${labelText} (다시 정상 접속 가능)`,
      );
      await loadLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "복원 처리 중 오류가 발생했습니다.");
    } finally {
      setBlockBusyKey("");
    }
  };

  const handleLookupIpInfo = async (ip) => {
    const cleanIp = String(ip || "").trim();
    if (!cleanIp || cleanIp === "unknown" || ipLookupBusy) return;
    setIpLookupBusy(cleanIp);
    try {
      const res = await fetch(`/api/admin/logs/ip-info?ip=${encodeURIComponent(cleanIp)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json?.info) {
        setIpInfoMap((prev) => ({ ...prev, [cleanIp]: json.info }));
      }
    } catch {
      // 무시
    } finally {
      setIpLookupBusy("");
    }
  };

  const liveDownloadHref = (format) => {
    const qs = new URLSearchParams({
      source: "live",
      format,
      startDate: appliedStartDate,
      endDate: appliedEndDate,
      category,
      severity,
      q: queryText,
    });
    return `/api/admin/logs/download?${qs.toString()}`;
  };

  const archiveDownloadHref = (storagePath, format) => {
    const qs = new URLSearchParams({
      source: "archive",
      format,
      path: storagePath,
    });
    return `/api/admin/logs/download?${qs.toString()}`;
  };

  const filterByKeyword = (keyword) => {
    const clean = String(keyword || "").trim();
    if (!clean) return;
    setSearchInput(clean);
    setQueryText(clean);
    setCategory("all");
    setSeverity("all");
    setLivePage(0);
    setOpenSections((prev) => ({ ...prev, live: true }));
    window.setTimeout(() => {
      document.getElementById("section-live-logs")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  const allVisitors = data?.visitorDetails || [];
  const suspiciousIps = data?.suspiciousIps || [];
  const dangerIpCount = suspiciousIps.filter((i) => i.risk?.level === "danger").length;
  const watchIpCount = suspiciousIps.filter((i) => i.risk?.level === "watch").length;
  const activeBlocksList = data?.accessBlocks || [];
  const activeAllowsList = data?.accessAllows || [];

  // 같은 방문자(이메일+IP 동시 차단)는 3번 차단 리스트에서 1줄로 깔끔하게 묶어 복원 버튼 1번으로 함께 복원
  const groupedBlockList = (() => {
    const map = new Map();
    for (const b of activeBlocksList) {
      const key =
        b.display_label && String(b.display_label).includes("|")
          ? `lbl:${b.display_label}`
          : `row:${b.id}`;
      if (!map.has(key)) {
        map.set(key, {
          groupKey: key,
          ids: [],
          emails: [],
          ips: [],
          names: [],
          displayLabel: b.display_label || b.target_value,
          reason: b.reason || "관리자 차단",
          updatedAt: b.updated_at || b.created_at,
        });
      }
      const g = map.get(key);
      g.ids.push(b.id);
      if (b.target_type === "email" && !g.emails.includes(b.target_value)) g.emails.push(b.target_value);
      else if (b.target_type === "ip" && !g.ips.includes(b.target_value)) g.ips.push(b.target_value);
      else if (b.target_type === "name" && !g.names.includes(b.target_value)) g.names.push(b.target_value);
      else if (!g.names.includes(b.target_value)) g.names.push(b.target_value);
      if ((b.updated_at || b.created_at) > g.updatedAt) g.updatedAt = b.updated_at || b.created_at;
    }
    return Array.from(map.values());
  })();

  const lowerBlockQ = blockListSearch.trim().toLowerCase();
  const filteredBlockGroups = groupedBlockList.filter((g) => {
    if (!lowerBlockQ) return true;
    return (
      g.displayLabel.toLowerCase().includes(lowerBlockQ) ||
      g.emails.join(" ").toLowerCase().includes(lowerBlockQ) ||
      g.ips.join(" ").toLowerCase().includes(lowerBlockQ) ||
      g.names.join(" ").toLowerCase().includes(lowerBlockQ) ||
      g.reason.toLowerCase().includes(lowerBlockQ)
    );
  });

  const filteredAllowRows = activeAllowsList.filter((a) => {
    if (!lowerBlockQ) return true;
    return (
      String(a.target_value || "").toLowerCase().includes(lowerBlockQ) ||
      String(a.display_label || "").toLowerCase().includes(lowerBlockQ) ||
      String(a.reason || "").toLowerCase().includes(lowerBlockQ)
    );
  });

  const selectedAnomalyEntries = suspiciousIps
    .filter((item) => anomalyDecisions[item.ip] === "block" || anomalyDecisions[item.ip] === "allow")
    .map((item) => ({ item, choice: anomalyDecisions[item.ip] }));

  const selectedBlockRestoreIds = filteredBlockGroups
    .filter((g) => g.ids.every((id) => selectedRestoreIds[id]))
    .flatMap((g) => g.ids);
  const suspiciousVisitors = allVisitors.filter(
    (v) => v.risk?.level === "danger" || v.risk?.level === "watch",
  );
  const botVisitors = allVisitors.filter((v) => v.identity?.isBot);
  const blockedVisitors = allVisitors.filter((v) => v.blockStatus?.isBlocked);
  const filteredVisitors = allVisitors.filter((v) => {
    if (visitorTypeFilter === "member") return v.isMember;
    if (visitorTypeFilter === "guest") return !v.isMember;
    if (visitorTypeFilter === "suspicious") {
      return v.risk?.level === "danger" || v.risk?.level === "watch";
    }
    if (visitorTypeFilter === "bot") return Boolean(v.identity?.isBot);
    if (visitorTypeFilter === "blocked") return Boolean(v.blockStatus?.isBlocked);
    return true;
  });
  const totalApiCost = data?.summary?.periodTotalApiCostKrw ?? data?.summary?.totalVisitorApiCostKrw ?? 0;
  const totalApiGens = data?.summary?.periodTotalApiGenerations ?? data?.summary?.totalVisitorApiGenerations ?? 0;
  const todayApiCostTotal = data?.summary?.todayTotalApiCostKrw ?? totalApiCost;
  const todayApiGensTotal = data?.summary?.todayTotalApiGenerations ?? totalApiGens;
  const filteredTotalViews = filteredVisitors.reduce((acc, v) => acc + (Number(v.pageViews) || 0), 0);
  const filteredTotalDwellSec = filteredVisitors.reduce((acc, v) => acc + (Number(v.totalDwellSec) || 0), 0);
  const filteredTotalApiCost = filteredVisitors.reduce((acc, v) => acc + (Number(v.estimatedApiCostKrw) || 0), 0);
  const filteredTotalApiGens = filteredVisitors.reduce((acc, v) => acc + (Number(v.apiGenerationCount) || 0), 0);

  const allLogs = data?.recentLogs || [];
  const totalLivePages = Math.max(1, Math.ceil(allLogs.length / LIVE_PAGE_SIZE));
  const safeLivePage = Math.min(livePage, totalLivePages - 1);
  const pagedLogs = allLogs.slice(
    safeLivePage * LIVE_PAGE_SIZE,
    (safeLivePage + 1) * LIVE_PAGE_SIZE,
  );
  const maxVisitors = Math.max(1, ...(data?.serviceStats || []).map((s) => s.uniqueVisitors || 0));

  return (
    <OperationsShell section="stats" subSection="logs" title="서비스 통계 · 로그 정보" access={access}>
      <div
        style={{
          width: "100%",
          maxWidth: "1460px",
          minWidth: 0,
          margin: 0,
          padding: "4px 0 64px",
          boxSizing: "border-box",
          color: "#132240",
          fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', sans-serif",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        {/* 상단 안내 + 기간 직접 검색 바 */}
        <section
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "20px 24px",
            borderRadius: "18px",
            border: "1px solid #dce5f3",
            backgroundColor: "#ffffff",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <p style={{ margin: 0, fontSize: "18.5px", color: "#475467", fontWeight: 600 }}>
              조회 기간:{" "}
              <strong style={{ color: "#132240" }}>
                {appliedStartDate === appliedEndDate
                  ? `${appliedStartDate} (당일)`
                  : `${appliedStartDate} ~ ${appliedEndDate}`}
              </strong>{" "}
              · 일반 방문자는 로그아웃 없이 10분 미활동 시 활동 세션만 종료되며, 관리자(/admin)는 30분 미활동 시 자동 로그아웃됩니다.
              {data?.currentAdminIp && data.currentAdminIp !== "unknown" && (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    marginLeft: "10px",
                    padding: "3px 10px",
                    borderRadius: "999px",
                    backgroundColor: "#edf3ff",
                    border: "1px solid #c7dafc",
                    color: "#1843ad",
                    fontSize: "15px",
                    fontWeight: 800,
                    fontFamily: "monospace",
                  }}
                >
                  내 IP: {data.currentAdminIp}
                </span>
              )}
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setAllSections(true)}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#f7f9fd",
                  color: "#1e355e",
                  fontSize: "16.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                모두 펼치기
              </button>
              <button
                type="button"
                onClick={() => setAllSections(false)}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  backgroundColor: "#ffffff",
                  color: "#475467",
                  fontSize: "16.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                모두 접기
              </button>
              <button
                type="button"
                onClick={() => void loadLogs()}
                disabled={loading}
                style={{
                  padding: "10px 18px",
                  borderRadius: "10px",
                  border: "1px solid #245bc3",
                  backgroundColor: "#245bc3",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "16.5px",
                  cursor: "pointer",
                }}
              >
                {loading ? "불러오는 중..." : "새로고침"}
              </button>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              paddingTop: "14px",
              borderTop: "1px solid #edf2f9",
            }}
          >
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {PRESET_OPTIONS.map((opt) => {
                const active = preset === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => applyPreset(opt.key)}
                    style={{
                      padding: "11px 18px",
                      borderRadius: "10px",
                      border: active ? "1.5px solid #245bc3" : "1px solid #d5dfef",
                      backgroundColor: active ? "#245bc3" : "#ffffff",
                      color: active ? "#ffffff" : "#2b3b5c",
                      fontWeight: 800,
                      fontSize: "17px",
                      cursor: "pointer",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleApplyCustomDates}
              style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}
            >
              <span style={{ fontSize: "17px", fontWeight: 700, color: "#344054" }}>기간 지정</span>
              <input
                type="date"
                aria-label="조회 시작일"
                value={draftStartDate}
                max={getTodayKstString()}
                onChange={(e) => setDraftStartDate(e.target.value)}
                style={{
                  height: "46px",
                  padding: "0 12px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "#132240",
                }}
              />
              <span style={{ fontSize: "18px", fontWeight: 700, color: "#667085" }}>~</span>
              <input
                type="date"
                aria-label="조회 종료일"
                value={draftEndDate}
                max={getTodayKstString()}
                onChange={(e) => setDraftEndDate(e.target.value)}
                style={{
                  height: "46px",
                  padding: "0 12px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "#132240",
                }}
              />
              <button
                type="submit"
                style={{
                  height: "46px",
                  padding: "0 20px",
                  borderRadius: "10px",
                  border: 0,
                  backgroundColor: "#132240",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "17px",
                  cursor: "pointer",
                }}
              >
                기간 조회
              </button>
            </form>
          </div>
        </section>

        {archiveNotice && (
          <div
            role="status"
            style={{
              padding: "16px 20px",
              borderRadius: "14px",
              border: "1px solid #abefc6",
              backgroundColor: "#ecfdf3",
              color: "#067647",
              fontSize: "17.5px",
              fontWeight: 700,
            }}
          >
            {archiveNotice}
          </div>
        )}

        {blockNotice && (
          <div
            role="status"
            style={{
              padding: "16px 20px",
              borderRadius: "14px",
              border: "1px solid #abefc6",
              backgroundColor: "#ecfdf3",
              color: "#067647",
              fontSize: "17.5px",
              fontWeight: 800,
            }}
          >
            {blockNotice}
          </div>
        )}

        {data && suspiciousIps.length > 0 && (
          <div
            role="alert"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              padding: "18px 22px",
              borderRadius: "16px",
              border: "2px solid #f87171",
              backgroundColor: "#fef2f2",
              color: "#991b1b",
            }}
          >
            <div>
              <div style={{ fontSize: "19px", fontWeight: 800 }}>
                ⚠ 이상·의심 IP {suspiciousIps.length}건이 자동 감지되었습니다
              </div>
              <div style={{ marginTop: "4px", fontSize: "16px", color: "#7f1d1d", fontWeight: 600 }}>
                {suspiciousIps
                  .slice(0, 3)
                  .map((item) => `${item.ip}(${item.risk?.reasons?.[0] || "이상 패턴"})`)
                  .join(" · ")}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpenSections((prev) => ({ ...prev, anomaly: true }));
                window.setTimeout(() => {
                  document.getElementById("section-anomaly")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 60);
              }}
              style={{
                padding: "11px 18px",
                borderRadius: "10px",
                border: 0,
                backgroundColor: "#b42318",
                color: "#ffffff",
                fontSize: "16.5px",
                fontWeight: 800,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              2번 이상 IP 리스트 보기 · 차단 →
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              padding: "18px 22px",
              borderRadius: "14px",
              border: "1px solid #fecaca",
              backgroundColor: "#fef2f2",
              color: "#991b1b",
              fontSize: "18px",
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontWeight: 800 }}>{error}</div>
            {needsSqlSetup && (
              <p style={{ margin: "6px 0 0", fontSize: "16.5px" }}>
                Supabase Dashboard → SQL Editor에서 <code>supabase_service_logs.sql</code> 및 권한 SQL을 실행해 주세요.
              </p>
            )}
          </div>
        )}

        {data?.serviceRoleWarning && (
          <div
            style={{
              padding: "14px 18px",
              borderRadius: "12px",
              border: "1px solid #fed7aa",
              backgroundColor: "#fff7ed",
              color: "#9a3412",
              fontSize: "16.5px",
              fontWeight: 600,
            }}
          >
            {data.serviceRoleWarning}
          </div>
        )}

        {data && !data.cronConfigured && (
          <div
            style={{
              padding: "15px 20px",
              borderRadius: "12px",
              border: "1px solid #f5d38e",
              backgroundColor: "#fffaf0",
              color: "#7a4b00",
              fontSize: "16.5px",
              lineHeight: 1.6,
            }}
          >
            <strong>새벽 3시 자동 백업 안내:</strong> 조회·수동 보관·다운로드는 지금 바로 작동합니다. 매일 새벽 3시
            자동 압축까지 켜려면 Vercel 환경변수에 <code>SUPABASE_SERVICE_ROLE_KEY</code>와{" "}
            <code>CRON_SECRET</code>을 등록해 주세요.
          </div>
        )}

        {/* 핵심 요약 카드 5개 — 1번(순 방문자 수) · 2번(이상 IP 감지) 클릭 시 아래 1·2번 리스트 접기/펼치기 */}
        {data?.summary && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "14px",
              width: "100%",
            }}
          >
            {/* 1번 박스: 순 방문자 수 */}
            <button
              type="button"
              aria-expanded={openSections.visitors}
              onClick={handleToggleVisitorsCard}
              style={{
                textAlign: "left",
                padding: "20px 22px",
                borderRadius: "18px",
                border: openSections.visitors ? "2.5px solid #1843ad" : "2px solid #2158dc",
                backgroundColor: openSections.visitors ? "#e8f0ff" : "#f4f8ff",
                boxShadow: openSections.visitors
                  ? "0 10px 24px rgba(33, 88, 220, 0.16)"
                  : "0 4px 12px rgba(33, 88, 220, 0.08)",
                cursor: "pointer",
                transition: "all 0.16s ease",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                  fontSize: "17.5px",
                  fontWeight: 800,
                  color: "#1843ad",
                }}
              >
                <span>순 방문자 수</span>
                <span
                  style={{
                    padding: "3px 9px",
                    borderRadius: "999px",
                    backgroundColor: "#2158dc",
                    color: "#ffffff",
                    fontSize: "13.5px",
                    fontWeight: 800,
                    whiteSpace: "nowrap",
                  }}
                >
                  {openSections.visitors ? "1번 접기 ▴" : "1번 펼치기 ▾"}
                </span>
              </div>
              <div style={{ marginTop: "8px", fontSize: "36px", fontWeight: 800, color: "#2158dc", lineHeight: 1.15 }}>
                {data.summary.uniqueVisitors.toLocaleString("ko-KR")}명
              </div>
              <div style={{ marginTop: "7px", fontSize: "15.5px", color: "#344054", fontWeight: 600 }}>
                회원 {data.summary.loggedInVisitors}명 · 비회원 {data.summary.guestVisitors}명
              </div>
              <div
                style={{
                  marginTop: "8px",
                  padding: "6px 10px",
                  borderRadius: "10px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #c7dafc",
                  fontSize: "14.5px",
                  fontWeight: 800,
                  color: "#8c2d45",
                  lineHeight: 1.45,
                }}
              >
                오늘 총 API 비용: 약 {todayApiCostTotal.toLocaleString("ko-KR")}원 ({todayApiGensTotal}건)
                {appliedStartDate !== appliedEndDate && (
                  <div style={{ fontSize: "13px", color: "#475467", fontWeight: 700, marginTop: "2px" }}>
                    조회 기간 합계: 약 {totalApiCost.toLocaleString("ko-KR")}원 ({totalApiGens}건)
                  </div>
                )}
              </div>
            </button>

            {/* 2번 박스: 이상 IP 감지 (NEW!) */}
            <button
              type="button"
              aria-expanded={openSections.anomaly}
              onClick={handleToggleAnomalyCard}
              style={{
                textAlign: "left",
                padding: "20px 22px",
                borderRadius: "18px",
                border:
                  suspiciousIps.length > 0
                    ? openSections.anomaly
                      ? "2.5px solid #991b1b"
                      : "2px solid #dc2626"
                    : openSections.anomaly
                      ? "2.5px solid #067647"
                      : "2px solid #10b981",
                backgroundColor:
                  suspiciousIps.length > 0
                    ? openSections.anomaly
                      ? "#fee2e2"
                      : "#fef2f2"
                    : openSections.anomaly
                      ? "#dcfce7"
                      : "#f4fbf7",
                boxShadow:
                  suspiciousIps.length > 0
                    ? "0 6px 18px rgba(220, 38, 38, 0.14)"
                    : "0 4px 12px rgba(6, 118, 71, 0.08)",
                cursor: "pointer",
                transition: "all 0.16s ease",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                  fontSize: "17.5px",
                  fontWeight: 800,
                  color: suspiciousIps.length > 0 ? "#b42318" : "#067647",
                }}
              >
                <span>{suspiciousIps.length > 0 ? "⚠ 이상 IP 감지" : "이상 IP 감지"}</span>
                <span
                  style={{
                    padding: "3px 9px",
                    borderRadius: "999px",
                    backgroundColor: suspiciousIps.length > 0 ? "#b42318" : "#067647",
                    color: "#ffffff",
                    fontSize: "13.5px",
                    fontWeight: 800,
                    whiteSpace: "nowrap",
                  }}
                >
                  {openSections.anomaly ? "2번 접기 ▴" : "2번 펼치기 ▾"}
                </span>
              </div>
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "36px",
                  fontWeight: 800,
                  color: suspiciousIps.length > 0 ? "#b42318" : "#067647",
                  lineHeight: 1.15,
                }}
              >
                {suspiciousIps.length.toLocaleString("ko-KR")}건
              </div>
              <div style={{ marginTop: "7px", fontSize: "15.5px", color: "#344054", fontWeight: 600 }}>
                {suspiciousIps.length > 0
                  ? `위험 ${dangerIpCount} · 주의 ${watchIpCount} · 차단 ${groupedBlockList.length}건`
                  : `이상 없음 · 현재 차단 ${groupedBlockList.length}건`}
              </div>
              <div
                style={{
                  marginTop: "5px",
                  fontSize: "14px",
                  color: suspiciousIps.length > 0 ? "#b42318" : "#067647",
                  fontWeight: 700,
                }}
              >
                클릭하여 의심 IP 확인 · 즉시 차단
              </div>
            </button>

            {[
              {
                label: "총 페이지 조회 · 세션",
                value: `${data.summary.totalPageViews.toLocaleString("ko-KR")}회`,
                sub: `세션 ${data.summary.uniqueSessions}회 · 인당 ${data.summary.avgPagesPerVisitor}페이지`,
                accent: "#132240",
              },
              {
                label: "평균 체류시간",
                value: formatDuration(data.summary.avgDwellSec),
                sub: "페이지당 실제 머문 시간",
                accent: "#0f766e",
              },
              {
                label: "보안 경고 · DB 용량",
                value: `경고 ${data.summary.securityAlertCount.toLocaleString("ko-KR")}건`,
                sub: `DB ${data.summary.estimatedDbMb} MB (${data.summary.totalDbRows.toLocaleString("ko-KR")}건) · 파일 ${data.archives.length}개`,
                accent: data.summary.securityAlertCount > 0 ? "#b42318" : "#067647",
              },
            ].map((card) => (
              <div
                key={card.label}
                style={{
                  padding: "20px 22px",
                  borderRadius: "18px",
                  border: "1px solid #dce5f3",
                  backgroundColor: "#ffffff",
                }}
              >
                <div style={{ fontSize: "17.5px", fontWeight: 700, color: "#52607a" }}>
                  {card.label}
                </div>
                <div style={{ marginTop: "8px", fontSize: "36px", fontWeight: 800, color: card.accent, lineHeight: 1.15 }}>
                  {card.value}
                </div>
                <div style={{ marginTop: "7px", fontSize: "15.5px", color: "#475467", fontWeight: 600 }}>
                  {card.sub}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ==================== 1번 접이식 섹션: 순 방문자 상세 내역 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-visitors"
            title="1. 순 방문자 상세 내역 (정체 판별 · 접속/나간 시간 · 체류 · API 비용 · 차단)"
            description="Vercel 자동봇·검색봇 등 접속 주체를 자동 판별하고, 이상 의심 IP·아이디·이름을 체크해 즉시 차단합니다."
            badges={[
              { text: `총 ${allVisitors.length}명`, tone: "blue" },
              ...(botVisitors.length > 0 ? [{ text: `자동봇 ${botVisitors.length}`, tone: "green" }] : []),
              ...(suspiciousVisitors.length > 0
                ? [{ text: `이상 의심 ${suspiciousVisitors.length}건`, tone: "danger" }]
                : []),
              ...(blockedVisitors.length > 0
                ? [{ text: `차단됨 ${blockedVisitors.length}`, tone: "danger" }]
                : []),
              {
                text: `추정 API 비용 합계 약 ${totalApiCost.toLocaleString("ko-KR")}원 (${totalApiGens}건)`,
                tone: totalApiCost > 0 ? "warn" : "muted",
              },
            ]}
            open={openSections.visitors}
            onToggle={() => toggleSection("visitors")}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                marginBottom: "16px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                {[
                  { key: "all", label: `전체 (${allVisitors.length})` },
                  { key: "member", label: `회원 (${allVisitors.filter((v) => v.isMember).length})` },
                  { key: "guest", label: `비회원 (${allVisitors.filter((v) => !v.isMember).length})` },
                  { key: "bot", label: `자동봇 (${botVisitors.length})` },
                  {
                    key: "suspicious",
                    label: `이상 의심 (${suspiciousVisitors.length})`,
                    danger: suspiciousVisitors.length > 0,
                  },
                  { key: "blocked", label: `차단됨 (${blockedVisitors.length})` },
                ].map((f) => {
                  const active = visitorTypeFilter === f.key;
                  const isAlert = Boolean(f.danger);
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setVisitorTypeFilter(f.key)}
                      style={{
                        padding: "10px 15px",
                        borderRadius: "10px",
                        border: active
                          ? isAlert
                            ? "1.5px solid #b42318"
                            : "1.5px solid #2158dc"
                          : isAlert
                            ? "1.5px solid #f87171"
                            : "1px solid #cdd8ec",
                        backgroundColor: active
                          ? isAlert
                            ? "#b42318"
                            : "#2158dc"
                          : isAlert
                            ? "#fef2f2"
                            : "#ffffff",
                        color: active ? "#ffffff" : isAlert ? "#991b1b" : "#2b3b5c",
                        fontSize: "16px",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
              <span style={{ fontSize: "15px", color: "#52607a", fontWeight: 600 }}>
                ※ 일반 방문자는 로그아웃 없이 10분 미활동 시 활동 세션만 종료됩니다. (관리자 30분 자동 로그아웃)
              </span>
            </div>

            {data.blocksTableReady === false && (
              <div
                style={{
                  marginBottom: "14px",
                  padding: "13px 18px",
                  borderRadius: "12px",
                  backgroundColor: "#fff7ed",
                  border: "1px solid #fed7aa",
                  color: "#9a3412",
                  fontSize: "15.5px",
                  fontWeight: 700,
                }}
              >
                차단 기능 활성화 안내: Supabase SQL Editor에서 <code>supabase_security_blocks.sql</code>을 1회
                실행하면 아래 차단 체크박스가 즉시 작동합니다.
              </div>
            )}

            {!data.usedServiceRole && (
              <div
                style={{
                  marginBottom: "16px",
                  padding: "13px 18px",
                  borderRadius: "12px",
                  backgroundColor: "#fffaf0",
                  border: "1px solid #f5d38e",
                  color: "#7a4b00",
                  fontSize: "15.5px",
                  fontWeight: 600,
                }}
              >
                참고: <code>SUPABASE_SERVICE_ROLE_KEY</code>가 미등록 상태라 관리자 본인 외 다른 회원의 AI 풀이 생성
                비용은 0원으로 표시될 수 있습니다. 키 등록 후 전체 회원별 API 비용이 자동 합산됩니다.
              </div>
            )}

            <div style={{ overflowX: "auto", width: "100%" }}>
              {filteredVisitors.length === 0 ? (
                <p style={{ margin: "16px 0", textAlign: "center", fontSize: "18px", color: "#667085" }}>
                  선택한 기간과 조건에 해당하는 방문자가 없습니다.
                </p>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #dce5f3", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "13px 8px", textAlign: "center", whiteSpace: "nowrap", width: "54px" }}>순번</th>
                      <th style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>접속 주체 · 회원 이름</th>
                      <th style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>접속 IP 주소 · 기기</th>
                      <th style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>접속한 시간 / 나간 시간</th>
                      <th style={{ padding: "13px 10px" }}>이용 서비스 &amp; 체류시간</th>
                      <th style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>추정 API 비용</th>
                      <th style={{ padding: "13px 10px", textAlign: "center", whiteSpace: "nowrap", minWidth: "150px" }}>차단 체크</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredVisitors.map((v, idx) => {
                      const isActive = v.sessionStatus === "active";
                      const idStyle = identityBadgeStyle(v.identity);
                      const riskLevel = v.risk?.level || "normal";
                      const isBlocked = Boolean(v.blockStatus?.isBlocked);
                      const ipBlocked = Boolean(v.blockStatus?.ipBlocked);
                      const emailBlocked = Boolean(v.blockStatus?.emailBlocked);
                      const nameBlocked = Boolean(v.blockStatus?.nameBlocked);
                      const primaryIp = v.lastIp && v.lastIp !== "unknown" ? v.lastIp : "";
                      const defaultReason =
                        v.risk?.reasons?.[0] ||
                        (v.identity?.isBot ? `${v.identity.label} 차단` : "관리자 수동 차단");

                      return (
                        <tr
                          key={v.userKey}
                          style={{
                            borderBottom: "1px solid #eef2f8",
                            verticalAlign: "top",
                            backgroundColor: isBlocked
                              ? "#fff5f5"
                              : riskLevel === "danger"
                                ? "#fef2f2"
                                : riskLevel === "watch"
                                  ? "#fffaf0"
                                  : "transparent",
                          }}
                        >
                          <td style={{ padding: "15px 8px", textAlign: "center" }}>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                minWidth: "34px",
                                height: "34px",
                                borderRadius: "10px",
                                backgroundColor: isBlocked ? "#fee2e2" : "#edf3ff",
                                color: isBlocked ? "#b42318" : "#1843ad",
                                fontSize: "16px",
                                fontWeight: 800,
                              }}
                            >
                              {idx + 1}
                            </span>
                          </td>

                          <td style={{ padding: "15px 10px", minWidth: "220px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                              <span
                                style={{
                                  padding: "3px 10px",
                                  borderRadius: "999px",
                                  backgroundColor: idStyle.bg,
                                  color: idStyle.color,
                                  border: `1px solid ${idStyle.border}`,
                                  fontSize: "13.5px",
                                  fontWeight: 800,
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {v.identity?.label || (v.isMember ? "로그인 회원" : "일반 비회원")}
                              </span>

                              {isBlocked && (
                                <span
                                  style={{
                                    padding: "3px 9px",
                                    borderRadius: "999px",
                                    backgroundColor: "#b42318",
                                    color: "#ffffff",
                                    fontSize: "13px",
                                    fontWeight: 800,
                                  }}
                                >
                                  차단됨
                                </span>
                              )}

                              {!isBlocked && riskLevel === "danger" && (
                                <span
                                  style={{
                                    padding: "3px 9px",
                                    borderRadius: "999px",
                                    backgroundColor: "#fef2f2",
                                    color: "#b42318",
                                    border: "1px solid #f87171",
                                    fontSize: "13px",
                                    fontWeight: 800,
                                  }}
                                >
                                  ⚠ 이상 위험
                                </span>
                              )}

                              {!isBlocked && riskLevel === "watch" && (
                                <span
                                  style={{
                                    padding: "3px 9px",
                                    borderRadius: "999px",
                                    backgroundColor: "#fff7ed",
                                    color: "#c2410c",
                                    border: "1px solid #fdba74",
                                    fontSize: "13px",
                                    fontWeight: 800,
                                  }}
                                >
                                  주의 확인
                                </span>
                              )}
                            </div>

                            <div style={{ marginTop: "6px" }}>
                              <button
                                type="button"
                                onClick={() => filterByKeyword(v.userEmail || v.userName || v.lastIp)}
                                title="클릭하면 2번 실시간 접속 기록에서 이 방문자의 전체 동선을 봅니다"
                                style={{
                                  border: 0,
                                  background: "transparent",
                                  padding: 0,
                                  color: "#132240",
                                  fontWeight: 800,
                                  fontSize: "18px",
                                  textDecoration: "underline",
                                  cursor: "pointer",
                                }}
                              >
                                {v.userName}
                              </button>
                            </div>

                            {v.userEmail && (
                              <div style={{ marginTop: "3px", fontSize: "14.5px", color: "#52607a" }}>
                                {v.userEmail}
                              </div>
                            )}

                            {v.identity?.note && v.identity?.isBot && (
                              <div style={{ marginTop: "4px", fontSize: "13.5px", color: v.identity.isSafeBot ? "#067647" : "#c2410c", fontWeight: 600 }}>
                                {v.identity.note}
                              </div>
                            )}

                            {Array.isArray(v.risk?.reasons) && v.risk.reasons.length > 0 && (
                              <div
                                style={{
                                  marginTop: "6px",
                                  padding: "6px 10px",
                                  borderRadius: "8px",
                                  backgroundColor: riskLevel === "danger" ? "#fee2e2" : "#ffedd5",
                                  color: riskLevel === "danger" ? "#991b1b" : "#9a3412",
                                  fontSize: "13.5px",
                                  fontWeight: 700,
                                  lineHeight: 1.45,
                                }}
                              >
                                {v.risk.reasons.join(" · ")}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: "15px 10px", whiteSpace: "nowrap" }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                              {(v.ipAddresses && v.ipAddresses.length > 0 ? v.ipAddresses : [v.lastIp]).map((ip) => {
                                const looked = ipInfoMap[ip];
                                return (
                                  <div key={ip}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                      <button
                                        type="button"
                                        onClick={() => filterByKeyword(ip)}
                                        title="이 IP의 전체 접속 기록 보기"
                                        style={{
                                          border: 0,
                                          background: "transparent",
                                          padding: 0,
                                          textAlign: "left",
                                          fontFamily: "monospace",
                                          fontSize: "16px",
                                          fontWeight: 800,
                                          color: ipBlocked ? "#b42318" : "#1843ad",
                                          textDecoration: "underline",
                                          cursor: "pointer",
                                        }}
                                      >
                                        {ip}
                                      </button>
                                      {data?.currentAdminIp && ip === data.currentAdminIp && (
                                        <span
                                          style={{
                                            padding: "1px 7px",
                                            borderRadius: "999px",
                                            backgroundColor: "#edf3ff",
                                            border: "1px solid #c7dafc",
                                            color: "#1843ad",
                                            fontSize: "12px",
                                            fontWeight: 800,
                                          }}
                                        >
                                          내 IP
                                        </span>
                                      )}
                                      {ip && ip !== "unknown" && !looked && (
                                        <button
                                          type="button"
                                          disabled={ipLookupBusy === ip}
                                          onClick={() => void handleLookupIpInfo(ip)}
                                          title="이 IP의 국가·통신사·클라우드 서버 여부를 즉시 확인합니다"
                                          style={{
                                            padding: "2px 8px",
                                            borderRadius: "6px",
                                            border: "1px solid #cbd6e8",
                                            backgroundColor: "#f8fafd",
                                            color: "#344054",
                                            fontSize: "12.5px",
                                            fontWeight: 700,
                                            cursor: ipLookupBusy === ip ? "wait" : "pointer",
                                          }}
                                        >
                                          {ipLookupBusy === ip ? "조회 중..." : "출처 조회"}
                                        </button>
                                      )}
                                    </div>
                                    {looked && (
                                      <div
                                        style={{
                                          marginTop: "4px",
                                          padding: "4px 8px",
                                          borderRadius: "7px",
                                          backgroundColor: looked.isProxy || looked.isCloud ? "#fff7ed" : "#f4f8ff",
                                          border: looked.isProxy || looked.isCloud ? "1px solid #fed7aa" : "1px solid #d5e2f7",
                                          fontSize: "12.5px",
                                          color: looked.isProxy || looked.isCloud ? "#9a3412" : "#1e3a8a",
                                          fontWeight: 700,
                                          whiteSpace: "normal",
                                          maxWidth: "230px",
                                          lineHeight: 1.4,
                                        }}
                                      >
                                        {looked.locationText} · {looked.isp || looked.org || looked.networkLabel}
                                        <div style={{ fontSize: "11.5px", fontWeight: 600, opacity: 0.9 }}>
                                          ({looked.networkLabel})
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            <div style={{ marginTop: "4px", fontSize: "14.5px", color: "#667085" }}>
                              {deviceLabel(v.deviceType)} · 조회 {v.pageViews}회
                            </div>
                            {v.userAgents?.[0] && (
                              <div
                                title={v.userAgents[0]}
                                style={{
                                  marginTop: "3px",
                                  fontSize: "13px",
                                  color: "#8896ad",
                                  maxWidth: "170px",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {detectBrowserName(v.userAgents[0])}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: "15px 10px", whiteSpace: "nowrap", minWidth: "225px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "15px" }}>
                              <span
                                style={{
                                  padding: "2px 7px",
                                  borderRadius: "6px",
                                  backgroundColor: "#eef2f8",
                                  color: "#344054",
                                  fontSize: "13px",
                                  fontWeight: 800,
                                }}
                              >
                                최초
                              </span>
                              <span style={{ fontFamily: "monospace", fontWeight: 700, color: "#132240" }}>
                                {formatDateTimeFull(v.enteredAt || v.firstSeen)}
                              </span>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "6px", fontSize: "15px" }}>
                              <span
                                style={{
                                  padding: "2px 7px",
                                  borderRadius: "6px",
                                  backgroundColor: isActive ? "#ecfdf3" : "#fff7ed",
                                  color: isActive ? "#067647" : "#c2410c",
                                  fontSize: "13px",
                                  fontWeight: 800,
                                }}
                              >
                                {isActive ? "최근" : "나감"}
                              </span>
                              <span
                                style={{
                                  fontFamily: "monospace",
                                  fontWeight: 700,
                                  color: isActive ? "#067647" : "#475467",
                                }}
                              >
                                {formatDateTimeFull(isActive ? v.lastSeen : v.leftAt || v.lastSeen)}
                              </span>
                            </div>

                            <div
                              style={{
                                marginTop: "4px",
                                fontSize: "13.5px",
                                color: isActive ? "#067647" : "#667085",
                                fontWeight: isActive ? 800 : 600,
                              }}
                            >
                              {isActive ? "● 현재 접속 중 (10분 내 활동)" : `(${v.leaveReason || "종료"})`}
                            </div>
                          </td>

                          <td style={{ padding: "15px 10px", minWidth: "230px" }}>
                            {(v.services || []).length === 0 ? (
                              <span style={{ color: "#98a2b3" }}>기록 없음</span>
                            ) : (
                              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                                {v.services.map((svc) => (
                                  <span
                                    key={svc.service}
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "5px",
                                      padding: "5px 10px",
                                      borderRadius: "10px",
                                      backgroundColor: "#f5f8fe",
                                      border: "1px solid #d5e2f7",
                                      fontSize: "15px",
                                      color: "#132240",
                                    }}
                                  >
                                    <strong style={{ color: "#1843ad" }}>{svc.service}</strong>
                                    <span style={{ color: "#52607a", fontWeight: 600 }}>
                                      {svc.views}회 ·{" "}
                                      <strong style={{ color: "#0f766e" }}>
                                        {svc.dwellSec > 0 ? formatDuration(svc.dwellSec) : isActive ? "방문 중" : "짧음"}
                                      </strong>
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                            {v.totalDwellSec > 0 && (
                              <div style={{ marginTop: "6px", fontSize: "14.5px", fontWeight: 800, color: "#0f766e" }}>
                                총 체류: {formatDuration(v.totalDwellSec)}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: "15px 10px", textAlign: "right", minWidth: "145px" }}>
                            {v.estimatedApiCostKrw > 0 ? (
                              <>
                                <div style={{ fontSize: "19px", fontWeight: 800, color: "#8c2d45", whiteSpace: "nowrap" }}>
                                  약 {v.estimatedApiCostKrw.toLocaleString("ko-KR")}원
                                </div>
                                <div style={{ marginTop: "3px", fontSize: "14px", color: "#52607a" }}>
                                  신규 {v.apiGenerationCount}건 생성
                                </div>
                                {(v.apiBreakdown || []).length > 0 && (
                                  <div style={{ marginTop: "4px", fontSize: "13px", color: "#667085", lineHeight: 1.45 }}>
                                    {v.apiBreakdown
                                      .map((b) => `${b.service} ${b.count}건(${b.costKrw}원)`)
                                      .join(" · ")}
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <div style={{ fontSize: "17.5px", fontWeight: 800, color: "#667085" }}>0원</div>
                                <div style={{ marginTop: "3px", fontSize: "13.5px", color: "#98a2b3" }}>
                                  {v.isMember ? "캐시 조회" : "과금 없음"}
                                </div>
                              </>
                            )}
                          </td>

                          {/* 관리자 원클릭 통합 차단 체크박스 (1개) */}
                          <td style={{ padding: "15px 10px", textAlign: "center", minWidth: "120px" }}>
                            {primaryIp || (v.isMember && v.userEmail) ? (
                              <label
                                title={
                                  isBlocked
                                    ? "체크를 해제하면 차단 리스트에서 복원됩니다"
                                    : v.isMember && v.userEmail
                                      ? "체크하면 이 회원의 이메일과 접속 IP가 모두 차단되어 3번 차단 리스트로 이동합니다"
                                      : "체크하면 이 IP가 차단되어 3번 차단 리스트로 이동합니다"
                                }
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: "8px",
                                  padding: "9px 14px",
                                  borderRadius: "10px",
                                  border: isBlocked ? "1.5px solid #b42318" : "1.5px solid #cbd6e8",
                                  backgroundColor: isBlocked ? "#fee2e2" : "#ffffff",
                                  color: isBlocked ? "#991b1b" : "#344054",
                                  fontSize: "15.5px",
                                  fontWeight: 800,
                                  cursor: blockBusyKey ? "wait" : "pointer",
                                  userSelect: "none",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={isBlocked}
                                  disabled={Boolean(blockBusyKey)}
                                  onChange={() => void handleVisitorUnifiedBlockToggle(v)}
                                  style={{ width: "18px", height: "18px", accentColor: "#b42318", cursor: "pointer" }}
                                />
                                <span>{isBlocked ? "차단 중" : "차단"}</span>
                              </label>
                            ) : (
                              <span style={{ color: "#98a2b3", fontSize: "14px" }}>-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr
                      style={{
                        borderTop: "2.5px solid #bdd1f4",
                        backgroundColor: "#f4f8ff",
                        fontWeight: 800,
                        color: "#132240",
                      }}
                    >
                      <td style={{ padding: "15px 8px", textAlign: "center", fontSize: "16px", color: "#1843ad" }}>
                        합계
                      </td>
                      <td style={{ padding: "15px 10px", fontSize: "17px" }}>
                        총 {filteredVisitors.length}명
                      </td>
                      <td style={{ padding: "15px 10px", fontSize: "15.5px", color: "#475467" }}>
                        총 조회 {filteredTotalViews.toLocaleString("ko-KR")}회
                      </td>
                      <td style={{ padding: "15px 10px", fontSize: "15px", color: "#475467" }}>
                        오늘 전체 API: 약 {todayApiCostTotal.toLocaleString("ko-KR")}원 ({todayApiGensTotal}건)
                      </td>
                      <td style={{ padding: "15px 10px", fontSize: "15.5px", color: "#0f766e" }}>
                        총 체류: {filteredTotalDwellSec > 0 ? formatDuration(filteredTotalDwellSec) : "-"}
                      </td>
                      <td style={{ padding: "15px 10px", textAlign: "right" }}>
                        <div style={{ fontSize: "20px", fontWeight: 800, color: "#8c2d45", whiteSpace: "nowrap" }}>
                          약 {Math.max(filteredTotalApiCost, visitorTypeFilter === "all" ? totalApiCost : 0).toLocaleString("ko-KR")}원
                        </div>
                        <div style={{ fontSize: "14px", color: "#52607a", fontWeight: 700 }}>
                          신규 {Math.max(filteredTotalApiGens, visitorTypeFilter === "all" ? totalApiGens : 0)}건 합계
                        </div>
                      </td>
                      <td style={{ padding: "15px 10px", textAlign: "center", fontSize: "14px", color: "#667085" }}>
                        차단 {blockedVisitors.length}명
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </CollapsibleSection>
        )}

        {/* ==================== 2번 접이식 섹션: 이상 IP 감지 (체크박스 + 확인 방식) ==================== */}
        {data && (
          <CollapsibleSection
            id="section-anomaly"
            title="2. 이상 IP 감지 (차단 · 정상 선택 후 확인)"
            description="해킹 스캔·폭주·스크래핑 의심 IP만 자동 표시됩니다. [차단] 또는 [정상] 체크 후 [확인]을 누르면 즉시 처리되어 목록에서 사라집니다."
            badges={[
              {
                text:
                  suspiciousIps.length > 0
                    ? `이상 의심 ${suspiciousIps.length}건`
                    : "이상 의심 0건 (정상)",
                tone: suspiciousIps.length > 0 ? "danger" : "green",
              },
            ]}
            open={openSections.anomaly}
            onToggle={() => toggleSection("anomaly")}
          >
            {data.blocksTableReady === false && (
              <div
                style={{
                  marginBottom: "16px",
                  padding: "14px 18px",
                  borderRadius: "12px",
                  backgroundColor: "#fff7ed",
                  border: "1px solid #fed7aa",
                  color: "#9a3412",
                  fontSize: "16px",
                  fontWeight: 700,
                }}
              >
                차단 기능 활성화 안내: Supabase SQL Editor에서 <code>supabase_security_blocks.sql</code>을 1회
                실행하면 차단·정상 확인 버튼이 즉시 작동합니다.
              </div>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px", marginBottom: "14px" }}>
              <span style={{ fontSize: "15px", color: "#52607a", fontWeight: 600 }}>
                감지 기준: 공격 툴 · .env/wp-admin 스캔 · SQLi/XSS · 로그인 실패 3회+ · 비회원 /admin 3회+ · 1분 20회+ 폭주 · 스크래핑 · UA 위장 (※ 등록 회원 이메일·관리자 작업·차단/정상 처리 건 자동 제외)
              </span>
            </div>

            {suspiciousIps.length === 0 ? (
              <div
                style={{
                  padding: "28px 20px",
                  textAlign: "center",
                  borderRadius: "14px",
                  backgroundColor: "#f4fbf7",
                  border: "1px solid #ccebd8",
                  color: "#067647",
                  fontSize: "18px",
                  fontWeight: 700,
                  lineHeight: 1.65,
                }}
              >
                선택한 기간 내에 새로 감지된 이상 · 의심 IP가 없습니다. (정상)
                <div style={{ marginTop: "4px", fontSize: "15.5px", color: "#475467", fontWeight: 500 }}>
                  ※ 차단 처리한 대상은 아래 <strong>3. 차단 리스트</strong>에서 언제든 확인하고 복원할 수 있습니다.
                </div>
              </div>
            ) : (
              <>
                {/* 대량 처리용 상단 일괄 선택·확인 바 */}
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "13px 16px",
                    marginBottom: "14px",
                    borderRadius: "12px",
                    backgroundColor: "#f8fafd",
                    border: "1px solid #dce5f3",
                  }}
                >
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    <button
                      type="button"
                      onClick={() => {
                        const next = {};
                        for (const item of suspiciousIps) next[item.ip] = "block";
                        setAnomalyDecisions(next);
                      }}
                      style={{
                        padding: "8px 14px",
                        borderRadius: "8px",
                        border: "1px solid #f87171",
                        backgroundColor: "#fef2f2",
                        color: "#b42318",
                        fontSize: "15px",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      전체 차단 체크
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = {};
                        for (const item of suspiciousIps) next[item.ip] = "allow";
                        setAnomalyDecisions(next);
                      }}
                      style={{
                        padding: "8px 14px",
                        borderRadius: "8px",
                        border: "1px solid #86efac",
                        backgroundColor: "#ecfdf3",
                        color: "#067647",
                        fontSize: "15px",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      전체 정상 체크
                    </button>
                    {selectedAnomalyEntries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAnomalyDecisions({})}
                        style={{
                          padding: "8px 12px",
                          borderRadius: "8px",
                          border: "1px solid #cdd8ec",
                          backgroundColor: "#ffffff",
                          color: "#475467",
                          fontSize: "15px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        선택 해제
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={selectedAnomalyEntries.length === 0 || Boolean(blockBusyKey)}
                    onClick={() => void executeAnomalyDecisions(selectedAnomalyEntries)}
                    style={{
                      padding: "10px 20px",
                      borderRadius: "10px",
                      border: 0,
                      backgroundColor: selectedAnomalyEntries.length > 0 ? "#132240" : "#cbd5e1",
                      color: "#ffffff",
                      fontSize: "16px",
                      fontWeight: 800,
                      cursor: selectedAnomalyEntries.length > 0 ? "pointer" : "not-allowed",
                    }}
                  >
                    {selectedAnomalyEntries.length > 0
                      ? `선택 ${selectedAnomalyEntries.length}건 일괄 확인`
                      : "항목 체크 후 확인"}
                  </button>
                </div>

                <div style={{ overflowX: "auto", width: "100%" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #fecaca", textAlign: "left", color: "#7f1d1d", backgroundColor: "#fff8f8" }}>
                        <th style={{ padding: "13px 8px", textAlign: "center", width: "54px", whiteSpace: "nowrap" }}>순번</th>
                        <th style={{ padding: "13px 10px" }}>어떤 IP로 보이는지 · 이상 감지 이유 (자동 분석)</th>
                        <th style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>의심 IP · 출처(국가/통신사)</th>
                        <th style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>요청 패턴 · 시도 경로</th>
                        <th style={{ padding: "13px 10px", textAlign: "center", whiteSpace: "nowrap", minWidth: "230px" }}>차단 · 정상 선택 후 확인</th>
                      </tr>
                    </thead>
                    <tbody>
                      {suspiciousIps.map((item, idx) => {
                        const isDanger = item.risk?.level === "danger";
                        const idStyle = identityBadgeStyle(item.identity);
                        const choice = anomalyDecisions[item.ip] || "";

                        return (
                          <tr
                            key={item.ip}
                            style={{
                              borderBottom: "1px solid #f2e2e2",
                              verticalAlign: "top",
                              backgroundColor:
                                choice === "block"
                                  ? "#fee2e2"
                                  : choice === "allow"
                                    ? "#ecfdf3"
                                    : isDanger
                                      ? "#fef2f2"
                                      : "#fffaf0",
                            }}
                          >
                            <td style={{ padding: "14px 8px", textAlign: "center" }}>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  minWidth: "34px",
                                  height: "34px",
                                  borderRadius: "10px",
                                  backgroundColor: isDanger ? "#fee2e2" : "#ffedd5",
                                  color: isDanger ? "#b42318" : "#c2410c",
                                  fontWeight: 800,
                                  fontSize: "16px",
                                }}
                              >
                                {idx + 1}
                              </span>
                            </td>

                            <td style={{ padding: "14px 10px", minWidth: "330px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                <span
                                  style={{
                                    padding: "3px 10px",
                                    borderRadius: "999px",
                                    backgroundColor: isDanger ? "#b42318" : "#ea580c",
                                    color: "#ffffff",
                                    fontSize: "13.5px",
                                    fontWeight: 800,
                                  }}
                                >
                                  {isDanger ? "⚠ 위험" : "주의"} · {item.diagnosis?.action || (isDanger ? "즉시 차단 권장" : "확인 후 결정")}
                                </span>
                                {(item.risk?.tags || []).map((tag) => (
                                  <span
                                    key={tag}
                                    style={{
                                      padding: "3px 9px",
                                      borderRadius: "999px",
                                      backgroundColor: "#ffffff",
                                      color: isDanger ? "#991b1b" : "#9a3412",
                                      border: isDanger ? "1px solid #f87171" : "1px solid #fdba74",
                                      fontSize: "13px",
                                      fontWeight: 800,
                                    }}
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>

                              <div
                                style={{
                                  marginTop: "9px",
                                  padding: "10px 13px",
                                  borderRadius: "10px",
                                  backgroundColor: "#ffffff",
                                  border: isDanger ? "1.5px solid #fca5a5" : "1.5px solid #fdba74",
                                }}
                              >
                                <div style={{ fontSize: "16px", fontWeight: 800, color: isDanger ? "#991b1b" : "#9a3412", lineHeight: 1.45 }}>
                                  판정: {item.diagnosis?.looksLike || "이상 패턴이 감지된 의심 IP로 보입니다"}
                                </div>
                                {item.diagnosis?.explanation && (
                                  <div style={{ marginTop: "5px", fontSize: "14.5px", color: "#344054", fontWeight: 600, lineHeight: 1.5 }}>
                                    {item.diagnosis.explanation}
                                  </div>
                                )}
                              </div>

                              <ul style={{ margin: "8px 0 0", paddingLeft: "18px", color: isDanger ? "#991b1b" : "#9a3412", fontSize: "15px", fontWeight: 700, lineHeight: 1.5 }}>
                                {(item.risk?.reasons || []).map((r, rIdx) => (
                                  <li key={rIdx}>{r}</li>
                                ))}
                              </ul>
                            </td>

                            <td style={{ padding: "14px 10px", minWidth: "220px" }}>
                              <button
                                type="button"
                                onClick={() => filterByKeyword(item.ip)}
                                title="클릭하면 4번 실시간 접속 기록에서 이 IP의 전체 행동을 추적합니다"
                                style={{
                                  border: 0,
                                  background: "transparent",
                                  padding: 0,
                                  fontFamily: "monospace",
                                  fontSize: "17.5px",
                                  fontWeight: 800,
                                  color: "#1843ad",
                                  textDecoration: "underline",
                                  cursor: "pointer",
                                }}
                              >
                                {item.ip}
                                {data?.currentAdminIp && item.ip === data.currentAdminIp && (
                                  <span
                                    style={{
                                      marginLeft: "6px",
                                      padding: "1px 7px",
                                      borderRadius: "999px",
                                      backgroundColor: "#edf3ff",
                                      border: "1px solid #c7dafc",
                                      color: "#1843ad",
                                      fontSize: "12px",
                                      fontWeight: 800,
                                      fontFamily: "sans-serif",
                                      textDecoration: "none",
                                      display: "inline-block",
                                    }}
                                  >
                                    내 IP
                                  </span>
                                )}
                              </button>

                              {(item.ipInfo || ipInfoMap[item.ip]) && (() => {
                                const info = item.ipInfo || ipInfoMap[item.ip];
                                return (
                                  <div
                                    style={{
                                      marginTop: "6px",
                                      padding: "6px 9px",
                                      borderRadius: "8px",
                                      backgroundColor: info.isProxy || info.isCloud ? "#fff1f2" : "#f4f8ff",
                                      border: info.isProxy || info.isCloud ? "1px solid #fecdd3" : "1px solid #d5e2f7",
                                      fontSize: "13.5px",
                                      lineHeight: 1.45,
                                    }}
                                  >
                                    <div style={{ fontWeight: 800, color: info.isProxy || info.isCloud ? "#9f1239" : "#1e3a8a" }}>
                                      {info.networkLabel}
                                    </div>
                                    <div style={{ color: "#344054", fontWeight: 600 }}>
                                      {info.locationText} · {info.isp || info.org || "사업자 미상"}
                                    </div>
                                  </div>
                                );
                              })()}

                              <div style={{ marginTop: "6px", display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                                <span
                                  style={{
                                    padding: "2px 9px",
                                    borderRadius: "999px",
                                    backgroundColor: idStyle.bg,
                                    color: idStyle.color,
                                    border: `1px solid ${idStyle.border}`,
                                    fontSize: "13px",
                                    fontWeight: 800,
                                  }}
                                >
                                  {item.identity?.label || "비회원"}
                                </span>
                                <span style={{ fontSize: "14px", color: "#52607a", fontWeight: 600 }}>
                                  {deviceLabel(item.deviceType)}
                                </span>
                              </div>
                              {(item.userEmails?.length > 0 || item.userNames?.length > 0) && (
                                <div style={{ marginTop: "4px", fontSize: "14px", color: "#344054", fontWeight: 600 }}>
                                  {item.userEmails?.length > 0 ? item.userEmails.join(", ") : item.userNames.join(", ")}
                                </div>
                              )}
                            </td>

                            <td style={{ padding: "14px 10px", minWidth: "215px" }}>
                              <div style={{ fontSize: "15.5px", fontWeight: 700, color: "#132240" }}>
                                총 요청 {item.count}회 · 페이지 {item.pageViews}회
                              </div>
                              <div style={{ marginTop: "4px", fontSize: "14px", color: "#52607a", fontWeight: 600 }}>
                                최대 분당 {item.maxBurstPerMin}회 · 초단기 이탈 {item.shortHitCount}회 · 체류 {formatDuration(item.totalDwellSec)}
                              </div>
                              {(item.samplePaths || []).length > 0 && (
                                <div style={{ marginTop: "6px", display: "flex", flexWrap: "wrap", gap: "4px" }}>
                                  {item.samplePaths.map((p) => (
                                    <code
                                      key={p}
                                      style={{
                                        padding: "2px 7px",
                                        borderRadius: "6px",
                                        backgroundColor: "#ffffff",
                                        border: "1px solid #e2e8f4",
                                        color: "#344054",
                                        fontSize: "12.5px",
                                      }}
                                    >
                                      {p}
                                    </code>
                                  ))}
                                </div>
                              )}
                              <div style={{ marginTop: "5px", fontSize: "13.5px", fontFamily: "monospace", color: "#667085" }}>
                                최근 {formatDateTimeFull(item.lastSeen)}
                              </div>
                            </td>

                            {/* 행별: [ ] 차단 + [ ] 정상 + [확인] */}
                            <td style={{ padding: "14px 10px", verticalAlign: "middle" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: "8px", alignItems: "stretch" }}>
                                <div style={{ display: "flex", gap: "6px" }}>
                                  <label
                                    style={{
                                      flex: 1,
                                      display: "inline-flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      gap: "6px",
                                      padding: "8px 10px",
                                      borderRadius: "9px",
                                      border: choice === "block" ? "2px solid #b42318" : "1px solid #f87171",
                                      backgroundColor: choice === "block" ? "#b42318" : "#ffffff",
                                      color: choice === "block" ? "#ffffff" : "#b42318",
                                      fontSize: "15px",
                                      fontWeight: 800,
                                      cursor: "pointer",
                                      userSelect: "none",
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={choice === "block"}
                                      disabled={Boolean(blockBusyKey)}
                                      onChange={() => toggleAnomalyDecision(item.ip, "block")}
                                      style={{ width: "17px", height: "17px", accentColor: "#b42318", cursor: "pointer" }}
                                    />
                                    <span>차단</span>
                                  </label>

                                  <label
                                    style={{
                                      flex: 1,
                                      display: "inline-flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      gap: "6px",
                                      padding: "8px 10px",
                                      borderRadius: "9px",
                                      border: choice === "allow" ? "2px solid #067647" : "1px solid #86efac",
                                      backgroundColor: choice === "allow" ? "#067647" : "#ffffff",
                                      color: choice === "allow" ? "#ffffff" : "#067647",
                                      fontSize: "15px",
                                      fontWeight: 800,
                                      cursor: "pointer",
                                      userSelect: "none",
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={choice === "allow"}
                                      disabled={Boolean(blockBusyKey)}
                                      onChange={() => toggleAnomalyDecision(item.ip, "allow")}
                                      style={{ width: "17px", height: "17px", accentColor: "#067647", cursor: "pointer" }}
                                    />
                                    <span>정상</span>
                                  </label>
                                </div>

                                <button
                                  type="button"
                                  disabled={!choice || Boolean(blockBusyKey)}
                                  onClick={() => void executeAnomalyDecisions([{ item, choice }])}
                                  style={{
                                    height: "40px",
                                    borderRadius: "9px",
                                    border: 0,
                                    backgroundColor:
                                      choice === "block"
                                        ? "#b42318"
                                        : choice === "allow"
                                          ? "#067647"
                                          : "#d0d9e8",
                                    color: "#ffffff",
                                    fontSize: "15.5px",
                                    fontWeight: 800,
                                    cursor: choice && !blockBusyKey ? "pointer" : "not-allowed",
                                  }}
                                >
                                  {choice === "block"
                                    ? "확인 (차단 리스트로 이동)"
                                    : choice === "allow"
                                      ? "확인 (정상으로 제외)"
                                      : "확인"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 3번 접이식 섹션: 차단 리스트 (복원 관리) ==================== */}
        {data && (
          <CollapsibleSection
            id="section-block-list"
            title="3. 차단 리스트 (복원 관리)"
            description="1번·2번 리스트에서 차단한 이메일·IP를 관리하고, 클릭 한 번으로 복원할 수 있습니다."
            badges={[
              {
                text: `차단 중 ${groupedBlockList.length}건`,
                tone: groupedBlockList.length > 0 ? "danger" : "muted",
              },
              ...(activeAllowsList.length > 0
                ? [{ text: `정상 처리 ${activeAllowsList.length}건`, tone: "green" }]
                : []),
            ]}
            open={openSections.blockList}
            onToggle={() => toggleSection("blockList")}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "16px",
              }}
            >
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => setBlockListTab("blocks")}
                  style={{
                    padding: "10px 16px",
                    borderRadius: "10px",
                    border: blockListTab === "blocks" ? "1.5px solid #b42318" : "1px solid #cdd8ec",
                    backgroundColor: blockListTab === "blocks" ? "#b42318" : "#ffffff",
                    color: blockListTab === "blocks" ? "#ffffff" : "#344054",
                    fontSize: "16px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  차단 목록 ({groupedBlockList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBlockListTab("allows")}
                  style={{
                    padding: "10px 16px",
                    borderRadius: "10px",
                    border: blockListTab === "allows" ? "1.5px solid #067647" : "1px solid #cdd8ec",
                    backgroundColor: blockListTab === "allows" ? "#067647" : "#ffffff",
                    color: blockListTab === "allows" ? "#ffffff" : "#344054",
                    fontSize: "16px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  정상 처리 목록 ({activeAllowsList.length})
                </button>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <input
                  type="text"
                  value={blockListSearch}
                  onChange={(e) => setBlockListSearch(e.target.value)}
                  placeholder="이메일 · IP · 이름 검색"
                  style={{
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "16px",
                    minWidth: "220px",
                  }}
                />
                {blockListTab === "blocks" && selectedBlockRestoreIds.length > 0 && (
                  <button
                    type="button"
                    disabled={Boolean(blockBusyKey)}
                    onClick={() =>
                      void handleRestoreRecords(
                        selectedBlockRestoreIds,
                        `선택한 항목`,
                        "block",
                      )
                    }
                    style={{
                      height: "44px",
                      padding: "0 18px",
                      borderRadius: "10px",
                      border: 0,
                      backgroundColor: "#1843ad",
                      color: "#ffffff",
                      fontSize: "16px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    선택 일괄 복원
                  </button>
                )}
              </div>
            </div>

            {blockListTab === "blocks" ? (
              filteredBlockGroups.length === 0 ? (
                <div
                  style={{
                    padding: "28px 20px",
                    textAlign: "center",
                    borderRadius: "12px",
                    backgroundColor: "#f8fafd",
                    color: "#667085",
                    fontSize: "17px",
                  }}
                >
                  현재 차단 리스트에 등록된 대상이 없습니다.
                </div>
              ) : (
                <div style={{ overflowX: "auto", width: "100%" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                        <th style={{ padding: "12px 8px", textAlign: "center", width: "46px" }}>
                          <input
                            type="checkbox"
                            aria-label="차단 목록 전체 선택"
                            checked={
                              filteredBlockGroups.length > 0 &&
                              filteredBlockGroups.every((g) => g.ids.every((id) => selectedRestoreIds[id]))
                            }
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSelectedRestoreIds((prev) => {
                                const next = { ...prev };
                                for (const g of filteredBlockGroups) {
                                  for (const id of g.ids) {
                                    if (checked) next[id] = true;
                                    else delete next[id];
                                  }
                                }
                                return next;
                              });
                            }}
                            style={{ width: "17px", height: "17px", accentColor: "#1843ad", cursor: "pointer" }}
                          />
                        </th>
                        <th style={{ padding: "12px 8px", textAlign: "center", width: "54px" }}>순번</th>
                        <th style={{ padding: "12px 10px" }}>차단 이메일 · 이름</th>
                        <th style={{ padding: "12px 10px" }}>차단 IP</th>
                        <th style={{ padding: "12px 10px" }}>차단 사유</th>
                        <th style={{ padding: "12px 10px" }}>차단 일시 (KST)</th>
                        <th style={{ padding: "12px 10px", textAlign: "right" }}>복원</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBlockGroups.map((g, idx) => {
                        const rowChecked = g.ids.every((id) => selectedRestoreIds[id]);
                        const restoreLabel =
                          g.emails[0] || g.ips[0] || g.names[0] || g.displayLabel;
                        return (
                          <tr key={g.groupKey} style={{ borderBottom: "1px solid #f0f3f8" }}>
                            <td style={{ padding: "13px 8px", textAlign: "center" }}>
                              <input
                                type="checkbox"
                                checked={rowChecked}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setSelectedRestoreIds((prev) => {
                                    const next = { ...prev };
                                    for (const id of g.ids) {
                                      if (checked) next[id] = true;
                                      else delete next[id];
                                    }
                                    return next;
                                  });
                                }}
                                style={{ width: "17px", height: "17px", accentColor: "#1843ad", cursor: "pointer" }}
                              />
                            </td>
                            <td style={{ padding: "13px 8px", textAlign: "center", fontWeight: 700, color: "#52607a" }}>
                              {idx + 1}
                            </td>
                            <td style={{ padding: "13px 10px" }}>
                              <div style={{ fontWeight: 800, color: "#132240" }}>
                                {g.emails.length > 0 ? g.emails.join(", ") : g.names.length > 0 ? g.names.join(", ") : "비회원"}
                              </div>
                              {g.displayLabel && (
                                <div style={{ fontSize: "14px", color: "#667085", marginTop: "2px" }}>
                                  {g.displayLabel}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "13px 10px", fontFamily: "monospace", fontWeight: 800, color: "#b42318", whiteSpace: "nowrap" }}>
                              {g.ips.length > 0 ? g.ips.join(", ") : "-"}
                            </td>
                            <td style={{ padding: "13px 10px", color: "#344054" }}>{g.reason}</td>
                            <td style={{ padding: "13px 10px", fontFamily: "monospace", fontSize: "15px", color: "#52607a", whiteSpace: "nowrap" }}>
                              {formatDateTimeFull(g.updatedAt)}
                            </td>
                            <td style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                              <button
                                type="button"
                                disabled={Boolean(blockBusyKey)}
                                onClick={() => void handleRestoreRecords(g.ids, restoreLabel, "block")}
                                style={{
                                  padding: "8px 16px",
                                  borderRadius: "8px",
                                  border: "1.5px solid #245bc3",
                                  backgroundColor: "#edf3ff",
                                  color: "#1843ad",
                                  fontSize: "15px",
                                  fontWeight: 800,
                                  cursor: "pointer",
                                }}
                              >
                                복원
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredAllowRows.length === 0 ? (
              <div
                style={{
                  padding: "28px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  color: "#667085",
                  fontSize: "17px",
                }}
              >
                정상 처리된 항목이 없습니다. (회원 이메일 주소는 규칙에 따라 자동 제외됩니다.)
              </div>
            ) : (
              <div style={{ overflowX: "auto", width: "100%" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #ccebd8", textAlign: "left", color: "#067647" }}>
                      <th style={{ padding: "12px 8px", textAlign: "center", width: "54px" }}>순번</th>
                      <th style={{ padding: "12px 10px" }}>구분</th>
                      <th style={{ padding: "12px 10px" }}>정상 처리 대상 (이메일 · IP)</th>
                      <th style={{ padding: "12px 10px" }}>사유</th>
                      <th style={{ padding: "12px 10px" }}>처리 일시 (KST)</th>
                      <th style={{ padding: "12px 10px", textAlign: "right" }}>복원</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAllowRows.map((a, idx) => (
                      <tr key={a.id} style={{ borderBottom: "1px solid #eef5f0" }}>
                        <td style={{ padding: "13px 8px", textAlign: "center", fontWeight: 700, color: "#52607a" }}>
                          {idx + 1}
                        </td>
                        <td style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: "#ecfdf3",
                              color: "#067647",
                              border: "1px solid #abefc6",
                              fontSize: "14px",
                              fontWeight: 800,
                            }}
                          >
                            {blockTargetTypeLabel(a.target_type)}
                          </span>
                        </td>
                        <td style={{ padding: "13px 10px", fontFamily: "monospace", fontWeight: 800, color: "#132240" }}>
                          {a.target_value}
                          {a.display_label && a.display_label !== a.target_value && (
                            <div style={{ fontFamily: "inherit", fontSize: "14px", color: "#667085", fontWeight: 600 }}>
                              {a.display_label}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "13px 10px", color: "#344054" }}>{a.reason}</td>
                        <td style={{ padding: "13px 10px", fontFamily: "monospace", fontSize: "15px", color: "#52607a", whiteSpace: "nowrap" }}>
                          {formatDateTimeFull(a.updated_at || a.created_at)}
                        </td>
                        <td style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                          <button
                            type="button"
                            disabled={Boolean(blockBusyKey)}
                            onClick={() => void handleRestoreRecords([a.id], a.target_value, "allow")}
                            style={{
                              padding: "8px 15px",
                              borderRadius: "8px",
                              border: "1px solid #cdd8ec",
                              backgroundColor: "#ffffff",
                              color: "#475467",
                              fontSize: "15px",
                              fontWeight: 800,
                              cursor: "pointer",
                            }}
                          >
                            다시 감시
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 2번 접이식 섹션: 실시간 접속 기록 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-live-logs"
            title="4. 실시간 접속 기록 (접속 시간 · 접속 아이디 · 접속 IP)"
            description="아이디·이름·IP로 검색하고 엑셀(.csv) 또는 원본 압축(.jsonl.gz)으로 내려받습니다."
            badges={[
              { text: `총 ${allLogs.length.toLocaleString("ko-KR")}건`, tone: "blue" },
              ...(queryText ? [{ text: `검색: ${queryText}`, tone: "warn" }] : []),
            ]}
            open={openSections.live}
            onToggle={() => toggleSection("live")}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "18px",
              }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setLivePage(0);
                  setQueryText(searchInput.trim());
                }}
                style={{ display: "flex", gap: "8px", flexWrap: "wrap", flex: "1 1 380px" }}
              >
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="접속 아이디(이메일) · 이름 · 접속 IP · 서비스명 검색"
                  style={{
                    flex: "1 1 260px",
                    height: "48px",
                    padding: "0 15px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "17px",
                  }}
                />
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setLivePage(0);
                  }}
                  style={{
                    height: "48px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "17px",
                    backgroundColor: "#ffffff",
                  }}
                >
                  {CATEGORY_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <select
                  value={severity}
                  onChange={(e) => {
                    setSeverity(e.target.value);
                    setLivePage(0);
                  }}
                  style={{
                    height: "48px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "17px",
                    backgroundColor: "#ffffff",
                  }}
                >
                  {SEVERITY_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  style={{
                    height: "48px",
                    padding: "0 20px",
                    borderRadius: "10px",
                    border: 0,
                    backgroundColor: "#132240",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "17px",
                    cursor: "pointer",
                  }}
                >
                  검색
                </button>
                {queryText && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setQueryText("");
                      setLivePage(0);
                    }}
                    style={{
                      height: "48px",
                      padding: "0 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontWeight: 700,
                      fontSize: "17px",
                      cursor: "pointer",
                    }}
                  >
                    초기화
                  </button>
                )}
              </form>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <a
                  href={liveDownloadHref("csv")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    height: "48px",
                    padding: "0 18px",
                    borderRadius: "10px",
                    backgroundColor: "#067647",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "16.5px",
                    textDecoration: "none",
                  }}
                >
                  엑셀 다운로드 (.csv)
                </a>
                <a
                  href={liveDownloadHref("jsonl.gz")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    height: "48px",
                    padding: "0 18px",
                    borderRadius: "10px",
                    border: "1px solid #245bc3",
                    backgroundColor: "#edf3ff",
                    color: "#1843ad",
                    fontWeight: 800,
                    fontSize: "16.5px",
                    textDecoration: "none",
                  }}
                >
                  원본 압축 (.jsonl.gz)
                </a>
              </div>
            </div>

            <div style={{ overflowX: "auto", width: "100%" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                    <th style={{ padding: "14px 8px", textAlign: "center", whiteSpace: "nowrap", width: "54px" }}>순번</th>
                    <th style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>접속 시간 (KST)</th>
                    <th style={{ padding: "14px 10px" }}>접속 아이디 · 이름</th>
                    <th style={{ padding: "14px 10px" }}>접속 IP · 기기</th>
                    <th style={{ padding: "14px 10px" }}>등급 · 행동</th>
                    <th style={{ padding: "14px 10px" }}>이용 서비스 · 이동 동선</th>
                    <th style={{ padding: "14px 10px", textAlign: "right", whiteSpace: "nowrap" }}>체류시간</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedLogs.map((row, idx) => {
                    const badge = severityBadge(row.severity);
                    const browser = detectBrowserName(row.user_agent);
                    const loginIdDisplay =
                      row.user_email || (row.user_id ? `ID:${String(row.user_id).slice(0, 8)}` : "비회원");
                    const filterAccountKey = row.user_email || row.user_name || row.session_id || "";
                    return (
                      <tr key={row.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "14px 8px", textAlign: "center", fontWeight: 700, color: "#52607a" }}>
                          {safeLivePage * LIVE_PAGE_SIZE + idx + 1}
                        </td>
                        <td
                          style={{
                            padding: "14px 10px",
                            whiteSpace: "nowrap",
                            fontFamily: "monospace",
                            fontSize: "16.5px",
                            color: "#344054",
                            fontWeight: 600,
                          }}
                        >
                          {formatDateTimeFull(row.created_at)}
                        </td>
                        <td style={{ padding: "14px 10px", minWidth: "200px" }}>
                          <button
                            type="button"
                            onClick={() => filterByKeyword(filterAccountKey)}
                            style={{
                              border: 0,
                              background: "transparent",
                              padding: 0,
                              color: "#1843ad",
                              fontWeight: 800,
                              fontSize: "17.5px",
                              textDecoration: "underline",
                              cursor: "pointer",
                              textAlign: "left",
                            }}
                          >
                            {loginIdDisplay}
                          </button>
                          <div style={{ fontSize: "15.5px", color: "#52607a", marginTop: "3px" }}>
                            <strong>{row.user_name || "비회원"}</strong>
                            {row.user_id ? ` · UID ${String(row.user_id).slice(0, 8)}` : ""}
                          </div>
                        </td>
                        <td style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>
                          <button
                            type="button"
                            onClick={() => filterByKeyword(row.ip_address)}
                            style={{
                              border: 0,
                              background: "transparent",
                              padding: 0,
                              color: "#132240",
                              fontFamily: "monospace",
                              fontWeight: 800,
                              fontSize: "16.5px",
                              textDecoration: "underline",
                              cursor: "pointer",
                            }}
                          >
                            {row.ip_address || "unknown"}
                          </button>
                          <div style={{ fontSize: "15px", color: "#667085", marginTop: "3px" }}>
                            {deviceLabel(row.device_type)}
                            {browser ? ` · ${browser}` : ""}
                          </div>
                        </td>
                        <td style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>
                          <span
                            style={{
                              display: "inline-block",
                              marginRight: "8px",
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              fontSize: "15px",
                              fontWeight: 800,
                            }}
                          >
                            {badge.label}
                          </span>
                          <span style={{ fontWeight: 700 }}>{eventLabel(row.event)}</span>
                        </td>
                        <td style={{ padding: "14px 10px" }}>
                          <div style={{ fontWeight: 700, color: "#132240" }}>
                            {row.prevServiceName ? `${row.prevServiceName} → ` : ""}
                            {row.serviceName}
                          </div>
                          <div style={{ fontSize: "15px", color: "#667085", fontFamily: "monospace" }}>
                            {row.path || "-"}
                          </div>
                        </td>
                        <td style={{ padding: "14px 10px", textAlign: "right", whiteSpace: "nowrap", fontWeight: 700 }}>
                          {row.dwell_ms ? formatDuration(row.dwell_ms / 1000) : "-"}
                        </td>
                      </tr>
                    );
                  })}
                  {pagedLogs.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ padding: "36px", textAlign: "center", color: "#667085", fontSize: "18px" }}>
                        선택한 기간과 조건에 해당하는 접속 로그가 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {allLogs.length > LIVE_PAGE_SIZE && (
              <div
                style={{
                  marginTop: "18px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                }}
              >
                <span style={{ fontSize: "16.5px", color: "#52607a", fontWeight: 600 }}>
                  총 {allLogs.length}건 중 {safeLivePage * LIVE_PAGE_SIZE + 1}–
                  {Math.min((safeLivePage + 1) * LIVE_PAGE_SIZE, allLogs.length)} 표시
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <button
                    type="button"
                    disabled={safeLivePage === 0}
                    onClick={() => setLivePage((p) => Math.max(0, p - 1))}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontSize: "16.5px",
                      fontWeight: 700,
                      cursor: safeLivePage === 0 ? "not-allowed" : "pointer",
                      opacity: safeLivePage === 0 ? 0.5 : 1,
                    }}
                  >
                    이전
                  </button>
                  <span style={{ fontSize: "17px", fontWeight: 800 }}>
                    {safeLivePage + 1} / {totalLivePages}
                  </span>
                  <button
                    type="button"
                    disabled={safeLivePage + 1 >= totalLivePages}
                    onClick={() => setLivePage((p) => p + 1)}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      fontSize: "16.5px",
                      fontWeight: 700,
                      cursor: safeLivePage + 1 >= totalLivePages ? "not-allowed" : "pointer",
                      opacity: safeLivePage + 1 >= totalLivePages ? 0.5 : 1,
                    }}
                  >
                    다음
                  </button>
                </div>
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 3번 접이식 섹션: 서비스별 방문자 수 · 평균 체류시간 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-services"
            title="5. 서비스별 방문자 수 · 평균 체류시간"
            description="어느 운세 메뉴에 가장 많은 방문자가 들어오고 오래 머무는지 순위로 비교합니다."
            badges={[{ text: `${(data.serviceStats || []).length}개 서비스`, tone: "blue" }]}
            open={openSections.services}
            onToggle={() => toggleSection("services")}
          >
            {(data.serviceStats || []).length === 0 ? (
              <p style={{ color: "#667085", fontSize: "18px", margin: 0 }}>선택한 기간에 방문 로그가 없습니다.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {data.serviceStats.map((row) => (
                  <div key={row.service}>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        gap: "8px",
                        fontSize: "19px",
                        marginBottom: "7px",
                      }}
                    >
                      <strong style={{ color: "#132240" }}>{row.service}</strong>
                      <span style={{ color: "#344054" }}>
                        방문자 <strong style={{ color: "#2158dc" }}>{row.uniqueVisitors}명</strong> · 조회{" "}
                        <strong>{row.views}회</strong> · 평균 체류{" "}
                        <strong style={{ color: "#0f766e" }}>{formatDuration(row.avgDwellSec)}</strong>
                      </span>
                    </div>
                    <div
                      style={{
                        height: "14px",
                        borderRadius: "999px",
                        backgroundColor: "#eef2f8",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(4, Math.round((row.uniqueVisitors / maxVisitors) * 100))}%`,
                          height: "100%",
                          borderRadius: "999px",
                          backgroundColor: "#245bc3",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 4번 접이식 섹션: 이동 동선 TOP 15 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-transitions"
            title="6. 서비스 → 서비스 이동 동선 TOP 15"
            description="고객이 어떤 운세를 본 뒤 다음 어떤 서비스로 넘어가는지 전환 흐름을 확인합니다."
            badges={[{ text: `${(data.transitions || []).length}개 경로`, tone: "blue" }]}
            open={openSections.transitions}
            onToggle={() => toggleSection("transitions")}
          >
            {(data.transitions || []).length === 0 ? (
              <p style={{ color: "#667085", fontSize: "18px", margin: 0 }}>선택한 기간에 이동 동선 데이터가 없습니다.</p>
            ) : (
              <div style={{ overflowX: "auto", width: "100%" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "19px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "14px 10px" }}>이동 경로 (이전 서비스 → 다음 서비스)</th>
                      <th style={{ padding: "14px 10px", textAlign: "right" }}>이동 횟수</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transitions.map((t) => (
                      <tr key={t.routeFlow} style={{ borderBottom: "1px solid #f0f3f8" }}>
                        <td style={{ padding: "14px 10px", fontWeight: 700 }}>{t.routeFlow}</td>
                        <td style={{ padding: "14px 10px", textAlign: "right", fontWeight: 800, color: "#245bc3" }}>
                          {t.count}회
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* ==================== 5번 접이식 섹션: 보안 · 접속 IP 감사 ==================== */}
        {data && (
          <CollapsibleSection
            id="section-security"
            title="7. 보안 · 접속 IP 집중도 및 경고 이력"
            description="특정 IP의 과다 요청, 여러 계정 동시 접속, 해킹·크롤링 차단 경고를 점검합니다."
            badges={[
              { text: `접속 IP ${(data.topIps || []).length}개`, tone: "muted" },
              {
                text: `경고 ${data.summary.securityAlertCount}건`,
                tone: data.summary.securityAlertCount > 0 ? "danger" : "green",
              },
            ]}
            open={openSections.security}
            onToggle={() => toggleSection("security")}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              <div>
                <h3 style={{ margin: "0 0 12px", fontSize: "20px", fontWeight: 800 }}>접속 IP별 요청 집중도 TOP 15</h3>
                <div style={{ overflowX: "auto", width: "100%" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                        <th style={{ padding: "13px 10px" }}>접속 IP</th>
                        <th style={{ padding: "13px 10px" }}>연결된 접속 아이디 · 이름</th>
                        <th style={{ padding: "13px 10px", textAlign: "right" }}>총 요청</th>
                        <th style={{ padding: "13px 10px", textAlign: "right" }}>경고/차단</th>
                        <th style={{ padding: "13px 10px" }}>최근 접속 시간</th>
                        <th style={{ padding: "13px 10px", textAlign: "center" }}>IP 차단</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.topIps || []).map((item) => (
                        <tr key={item.ip} style={{ borderBottom: "1px solid #f0f3f8" }}>
                          <td style={{ padding: "13px 10px", fontFamily: "monospace", fontWeight: 800 }}>
                            <button
                              type="button"
                              onClick={() => filterByKeyword(item.ip)}
                              style={{
                                border: 0,
                                background: "transparent",
                                padding: 0,
                                color: "#1843ad",
                                fontWeight: 800,
                                textDecoration: "underline",
                                cursor: "pointer",
                                fontFamily: "monospace",
                                fontSize: "17.5px",
                              }}
                            >
                              {item.ip}
                            </button>
                          </td>
                          <td style={{ padding: "13px 10px" }}>
                            <div style={{ fontWeight: 700 }}>
                              {(item.userEmails && item.userEmails.length > 0
                                ? item.userEmails.join(", ")
                                : item.userNames.join(", ")) || "비회원"}
                            </div>
                            {item.userEmails && item.userEmails.length > 0 && item.userNames.length > 0 && (
                              <div style={{ fontSize: "15px", color: "#667085" }}>
                                이름: {item.userNames.join(", ")}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "right", fontWeight: 700 }}>
                            {item.count.toLocaleString("ko-KR")}회
                          </td>
                          <td
                            style={{
                              padding: "13px 10px",
                              textAlign: "right",
                              fontWeight: 800,
                              color: item.warnCount > 0 ? "#b42318" : "#667085",
                            }}
                          >
                            {item.warnCount}건
                          </td>
                          <td style={{ padding: "13px 10px", fontFamily: "monospace", fontSize: "16px", color: "#475467", whiteSpace: "nowrap" }}>
                            {formatDateTimeFull(item.lastSeen)}
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "center", whiteSpace: "nowrap" }}>
                            <label
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "5px 10px",
                                borderRadius: "8px",
                                border: item.isBlocked ? "1.5px solid #b42318" : "1px solid #cbd6e8",
                                backgroundColor: item.isBlocked ? "#fee2e2" : "#ffffff",
                                color: item.isBlocked ? "#991b1b" : "#344054",
                                fontSize: "14px",
                                fontWeight: 800,
                                cursor: blockBusyKey ? "wait" : "pointer",
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(item.isBlocked)}
                                disabled={Boolean(blockBusyKey)}
                                onChange={() =>
                                  void handleToggleBlock({
                                    currentlyBlocked: Boolean(item.isBlocked),
                                    targetType: "ip",
                                    targetValue: item.ip,
                                    displayLabel: item.ip,
                                    reason: item.risk?.reasons?.[0] || "보안 감사 집중 IP 차단",
                                  })
                                }
                                style={{ width: "16px", height: "16px", accentColor: "#b42318", cursor: "pointer" }}
                              />
                              <span>{item.isBlocked ? "차단 중" : "차단"}</span>
                            </label>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 style={{ margin: "0 0 12px", fontSize: "20px", fontWeight: 800 }}>보안 경고 · 비정상 접근 이력</h3>
                {(data.securityAlerts || []).length === 0 ? (
                  <div
                    style={{
                      padding: "24px",
                      textAlign: "center",
                      borderRadius: "12px",
                      backgroundColor: "#f4fbf7",
                      border: "1px solid #ccebd8",
                      color: "#067647",
                      fontWeight: 700,
                      fontSize: "18px",
                    }}
                  >
                    선택한 기간 내에 감지된 보안 경고나 해킹 의심 이벤트가 없습니다.
                  </div>
                ) : (
                  <div style={{ overflowX: "auto", width: "100%" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "17.5px" }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                          <th style={{ padding: "12px 10px" }}>접속 시간</th>
                          <th style={{ padding: "12px 10px" }}>등급</th>
                          <th style={{ padding: "12px 10px" }}>접속 아이디</th>
                          <th style={{ padding: "12px 10px" }}>접속 IP</th>
                          <th style={{ padding: "12px 10px" }}>이벤트 · 상세</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.securityAlerts.map((row) => {
                          const badge = severityBadge(row.severity);
                          return (
                            <tr key={row.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                              <td style={{ padding: "12px 10px", fontFamily: "monospace", fontSize: "16px", whiteSpace: "nowrap" }}>
                                {formatDateTimeFull(row.created_at)}
                              </td>
                              <td style={{ padding: "12px 10px" }}>
                                <span
                                  style={{
                                    padding: "4px 10px",
                                    borderRadius: "999px",
                                    backgroundColor: badge.bg,
                                    color: badge.color,
                                    border: `1px solid ${badge.border}`,
                                    fontWeight: 800,
                                    fontSize: "15px",
                                  }}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td style={{ padding: "12px 10px" }}>
                                <strong>{row.user_email || row.user_name || "비회원"}</strong>
                              </td>
                              <td style={{ padding: "12px 10px", fontFamily: "monospace", fontWeight: 700 }}>
                                {row.ip_address || "unknown"}
                              </td>
                              <td style={{ padding: "12px 10px" }}>
                                <div style={{ fontWeight: 700 }}>{eventLabel(row.event)}</div>
                                <div style={{ fontSize: "15px", color: "#667085", fontFamily: "monospace" }}>
                                  {row.path} · {JSON.stringify(row.meta || {})}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* ==================== 6번 접이식 섹션: 자동 보관 파일 (.jsonl.gz / 엑셀 CSV) ==================== */}
        {data && (
          <CollapsibleSection
            id="section-archives"
            title="8. 자동 보관 파일 (.jsonl.gz / 엑셀 CSV 변환)"
            description="매일 새벽 3시(KST) 90일 지난 로그를 .jsonl.gz로 자동 압축 저장 후 DB를 비웁니다."
            badges={[{ text: `보관 파일 ${(data.archives || []).length}개`, tone: "blue" }]}
            open={openSections.archives}
            onToggle={() => toggleSection("archives")}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "10px", flexWrap: "wrap", marginBottom: "18px" }}>
              <select
                value={archiveRetentionDays}
                onChange={(e) => setArchiveRetentionDays(e.target.value)}
                aria-label="수동 보관 기준 일수"
                style={{
                  height: "48px",
                  padding: "0 14px",
                  borderRadius: "10px",
                  border: "1px solid #cdd8ec",
                  fontSize: "17px",
                  backgroundColor: "#ffffff",
                }}
              >
                <option value="90">90일 이전 로그 보관</option>
                <option value="60">60일 이전 로그 보관</option>
                <option value="30">30일 이전 로그 보관</option>
                <option value="0">전체 로그 즉시 테스트 보관</option>
              </select>
              <button
                type="button"
                disabled={archiving}
                onClick={() => void handleManualArchive()}
                style={{
                  height: "48px",
                  padding: "0 20px",
                  borderRadius: "10px",
                  border: 0,
                  backgroundColor: "#245bc3",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "17px",
                  cursor: "pointer",
                }}
              >
                {archiving ? "압축 보관 중..." : "지금 바로 압축 보관 실행"}
              </button>
            </div>

            {(data.archives || []).length === 0 ? (
              <div
                style={{
                  padding: "32px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  color: "#52607a",
                  fontSize: "18px",
                  lineHeight: 1.7,
                }}
              >
                아직 자동 압축 보관된 과거 로그 파일이 없습니다.
                <br />
                90일이 지나면 매일 새벽 3시에 자동으로 쌓이며, 위에서{" "}
                <strong>‘전체 로그 즉시 테스트 보관’</strong>을 선택해 지금 바로 시험해 보실 수 있습니다.
              </div>
            ) : (
              <div style={{ overflowX: "auto", width: "100%" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "18px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "13px 10px" }}>로그 날짜</th>
                      <th style={{ padding: "13px 10px" }}>보관 파일 경로</th>
                      <th style={{ padding: "13px 10px", textAlign: "right" }}>로그 건수</th>
                      <th style={{ padding: "13px 10px", textAlign: "right" }}>용량 (절감)</th>
                      <th style={{ padding: "13px 10px" }}>방식</th>
                      <th style={{ padding: "13px 10px", textAlign: "right" }}>다운로드</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.archives.map((file) => {
                      const savedPct =
                        file.raw_bytes > 0
                          ? Math.max(0, Math.round((1 - file.gzip_bytes / file.raw_bytes) * 100))
                          : 0;
                      return (
                        <tr key={file.id} style={{ borderBottom: "1px solid #f0f3f8" }}>
                          <td style={{ padding: "13px 10px", fontWeight: 800, whiteSpace: "nowrap" }}>
                            {file.log_date}
                          </td>
                          <td style={{ padding: "13px 10px", fontFamily: "monospace", fontSize: "15.5px", color: "#344054" }}>
                            {file.storage_path}
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "right", fontWeight: 700 }}>
                            {Number(file.row_count).toLocaleString("ko-KR")}건
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <strong>{formatBytes(file.gzip_bytes)}</strong>{" "}
                            <span style={{ fontSize: "15px", color: "#067647", fontWeight: 700 }}>
                              (-{savedPct}%)
                            </span>
                          </td>
                          <td style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                padding: "4px 10px",
                                borderRadius: "999px",
                                backgroundColor: file.archived_by === "cron" ? "#edf3ff" : "#f2f4f7",
                                color: file.archived_by === "cron" ? "#1843ad" : "#475467",
                                fontSize: "15px",
                                fontWeight: 700,
                              }}
                            >
                              {file.archived_by === "cron" ? "자동(Cron)" : "수동 실행"}
                            </span>
                          </td>
                          <td style={{ padding: "13px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", gap: "8px" }}>
                              <a
                                href={archiveDownloadHref(file.storage_path, "csv")}
                                style={{
                                  padding: "9px 14px",
                                  borderRadius: "8px",
                                  backgroundColor: "#067647",
                                  color: "#ffffff",
                                  fontWeight: 800,
                                  fontSize: "15.5px",
                                  textDecoration: "none",
                                }}
                              >
                                엑셀 (.csv)
                              </a>
                              <a
                                href={archiveDownloadHref(file.storage_path, "jsonl.gz")}
                                style={{
                                  padding: "9px 14px",
                                  borderRadius: "8px",
                                  border: "1px solid #245bc3",
                                  backgroundColor: "#edf3ff",
                                  color: "#1843ad",
                                  fontWeight: 800,
                                  fontSize: "15.5px",
                                  textDecoration: "none",
                                }}
                              >
                                원본 (.jsonl.gz)
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CollapsibleSection>
        )}

      </div>
    </OperationsShell>
  );
}
