"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import OperationsShell, { OperationsIcon, useOperator } from "../OperationsShell";
import styles from "../Operations.module.css";

const PAGE_SIZE = 20;

const PROVIDER_LABELS = {
  google: "Google",
  kakao: "카카오",
  "custom:naver": "네이버",
  naver: "네이버",
  email: "일반 이메일",
};

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Seoul",
});

const dateTimeFormat = new Intl.DateTimeFormat("ko-KR", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Seoul",
});

function formatKoreanPhone(value) {
  const digits = String(value || "").replace(/[^0-9]/g, "").slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? dateFormat.format(d) : "—";
}

function formatDateTime(iso) {
  if (!iso) return "기록 없음";
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? dateTimeFormat.format(d) : "—";
}

function MembersAndAdvisersInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams?.get("tab") === "advisers" ? "advisers" : "members";

  const access = useOperator();
  const { db, status, user: currentOperator } = access;

  const [activeTab, setActiveTab] = useState(initialTab);
  const [summary, setSummary] = useState(null);

  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [members, setMembers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [membersError, setMembersError] = useState("");
  const [needsSqlSetup, setNeedsSqlSetup] = useState(false);

  const [advisers, setAdvisers] = useState([]);
  const [loadingAdvisers, setLoadingAdvisers] = useState(false);
  const [advisersError, setAdvisersError] = useState("");
  const [adviserFilter, setAdviserFilter] = useState("all");

  const [pwdTarget, setPwdTarget] = useState(null);
  const [pwdValue, setPwdValue] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState("");

  const [busyId, setBusyId] = useState("");
  const [banner, setBanner] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    phone: "",
    email: "",
    password: "",
    grantAdmin: false,
    grantAdviser: false,
    adviserDisplayName: "",
    adviserSpecialty: "",
    adviserBio: "",
    adviserChannel: "general",
  });
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState("");

  const [adviserModalTarget, setAdviserModalTarget] = useState(null);
  const [adviserForm, setAdviserForm] = useState({
    displayName: "",
    specialty: "",
    bio: "",
    consultChannel: "general",
    accepting: true,
    vipInviteCode: "2027",
  });
  const [adviserModalBusy, setAdviserModalBusy] = useState(false);
  const [adviserModalError, setAdviserModalError] = useState("");

  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [withdrawNote, setWithdrawNote] = useState("");
  const [withdrawConfirmEmail, setWithdrawConfirmEmail] = useState("");
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState("");

  useEffect(() => {
    const paramTab = searchParams?.get("tab");
    setActiveTab(paramTab === "advisers" ? "advisers" : "members");
  }, [searchParams]);

  const showNotice = useCallback((type, text) => {
    setBanner({ type, text });
  }, []);

  const loadSummary = useCallback(async () => {
    try {
      const { data, error } = await db.rpc("admin_member_summary");
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (row) setSummary(row);
    } catch {
      // SQL 미적용 시 목록 로딩에서 안내
    }
  }, [db]);

  const loadMembers = useCallback(async () => {
    setLoadingMembers(true);
    setMembersError("");
    try {
      const { data, error } = await db.rpc("admin_list_members", {
        p_query: query,
        p_filter: roleFilter,
        p_offset: page * PAGE_SIZE,
        p_limit: PAGE_SIZE,
      });
      if (error) {
        const msg = String(error.message || "").toLowerCase();
        if (error.code === "42883" || error.code === "PGRST202" || msg.includes("function")) {
          setNeedsSqlSetup(true);
          throw new Error(
            "회원·도사님·탈퇴 관리용 DB 함수가 아직 등록되지 않았습니다. Supabase SQL Editor에서 supabase_admin_members_withdrawal.sql을 먼저 실행해 주세요.",
          );
        }
        throw error;
      }
      setNeedsSqlSetup(false);
      const list = Array.isArray(data) ? data : [];
      setMembers(list);
      setTotalCount(list.length > 0 ? Number(list[0].total_count || list.length) : 0);
    } catch (err) {
      setMembersError(err instanceof Error ? err.message : "회원 목록을 불러오지 못했습니다.");
    } finally {
      setLoadingMembers(false);
    }
  }, [db, query, roleFilter, page]);

  const loadAdvisers = useCallback(async () => {
    setLoadingAdvisers(true);
    setAdvisersError("");
    try {
      const { data, error } = await db.rpc("admin_list_advisers", {
        p_include_inactive: true,
      });
      if (error) throw error;
      setAdvisers(Array.isArray(data) ? data : []);
    } catch (err) {
      setAdvisersError(
        err instanceof Error
          ? err.message
          : "도사님 리스트를 불러오지 못했습니다. SQL(supabase_fix_admin_advisers_and_password.sql) 적용 여부를 확인해 주세요.",
      );
    } finally {
      setLoadingAdvisers(false);
    }
  }, [db]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadSummary(), loadMembers(), loadAdvisers()]);
  }, [loadSummary, loadMembers, loadAdvisers]);

  useEffect(() => {
    if (status !== "ready") return;
    void loadSummary();
    void loadAdvisers();
  }, [status, loadSummary, loadAdvisers]);

  useEffect(() => {
    if (status !== "ready") return;
    void loadMembers();
  }, [status, loadMembers]);

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    setBanner(null);
    const nextUrl =
      nextTab === "advisers"
        ? "/admin/operations/members?tab=advisers"
        : "/admin/operations/members";
    router.replace(nextUrl, { scroll: false });
  };

  const handleToggleAdmin = async (member) => {
    const nextGrant = !member.is_admin;
    const confirmMsg = nextGrant
      ? `${member.display_name} (${member.email})님에게 관리자 권한을 부여하시겠습니까?\n관리자는 회원·결제·도사님 설정에 모두 접근할 수 있습니다.`
      : `${member.display_name} (${member.email})님의 관리자 권한을 해제하시겠습니까?`;

    if (!window.confirm(confirmMsg)) return;

    setBusyId(`admin-${member.id}`);
    setBanner(null);
    try {
      const { error } = await db.rpc("admin_set_admin_role", {
        p_target_user_id: member.id,
        p_grant: nextGrant,
      });
      if (error) throw error;
      showNotice(
        "ok",
        nextGrant
          ? `${member.display_name}님에게 관리자 권한을 부여했습니다.`
          : `${member.display_name}님의 관리자 권한을 해제했습니다.`,
      );
      await refreshAll();
    } catch (err) {
      showNotice("err", err instanceof Error ? err.message : "관리자 권한 변경에 실패했습니다.");
    } finally {
      setBusyId("");
    }
  };

  const openAdviserModal = (target) => {
    const userId = target.id || target.user_id;
    const isCurrentlyActive = Boolean(target.is_adviser ?? target.active);
    setAdviserModalTarget({
      userId,
      email: target.email || "",
      memberName: target.display_name || target.member_name || "회원",
      wasActive: isCurrentlyActive,
    });
    setAdviserForm({
      displayName: target.adviser_display_name || target.display_name || target.member_name || "",
      specialty: target.adviser_specialty ?? target.specialty ?? "",
      bio: target.adviser_bio ?? target.bio ?? "",
      consultChannel:
        (target.adviser_channel || target.consult_channel) === "dosa" || (target.adviser_channel || target.consult_channel) === "vip" ? "dosa" : "general",
      accepting: target.adviser_accepting ?? target.accepting ?? true,
      vipInviteCode: target.vip_invite_code || "2027",
    });
    setAdviserModalError("");
  };

  const handleSaveAdviser = async (event) => {
    event.preventDefault();
    if (!adviserModalTarget) return;
    setAdviserModalError("");

    const cleanDisplayName = adviserForm.displayName.trim();
    if (!cleanDisplayName) {
      setAdviserModalError("도사님 활동명(표시 이름)을 입력해 주세요.");
      return;
    }

    setAdviserModalBusy(true);
    try {
      const { error } = await db.rpc("admin_upsert_adviser", {
        p_target_user_id: adviserModalTarget.userId,
        p_active: true,
        p_display_name: cleanDisplayName,
        p_specialty: adviserForm.specialty.trim(),
        p_bio: adviserForm.bio.trim(),
        p_consult_channel: adviserForm.consultChannel,
        p_accepting: adviserForm.accepting,
        p_vip_invite_code: adviserForm.consultChannel === "dosa" ? (adviserForm.vipInviteCode || "2027").trim() : null,
      });
      if (error) throw error;

      showNotice(
        "ok",
        adviserModalTarget.wasActive
          ? `${cleanDisplayName} 도사님 정보를 수정했습니다.`
          : `${cleanDisplayName}님에게 도사님 권한을 부여했습니다.`,
      );
      setAdviserModalTarget(null);
      await refreshAll();
    } catch (err) {
      setAdviserModalError(
        err instanceof Error ? err.message : "도사님 저장 중 오류가 발생했습니다.",
      );
    } finally {
      setAdviserModalBusy(false);
    }
  };

  const handleDeactivateAdviser = async (userId, labelName) => {
    if (
      !window.confirm(
        `${labelName}님의 도사님 권한을 해제하시겠습니까?\n(기존 상담 기록은 보존되며, 1:1 상담 목록에서만 비노출됩니다.)`,
      )
    ) {
      return;
    }

    setBusyId(`adv-${userId}`);
    setBanner(null);
    try {
      const { error } = await db.rpc("admin_upsert_adviser", {
        p_target_user_id: userId,
        p_active: false,
      });
      if (error) throw error;
      showNotice("ok", `${labelName}님의 도사님 권한을 해제했습니다.`);
      setAdviserModalTarget(null);
      await refreshAll();
    } catch (err) {
      showNotice("err", err instanceof Error ? err.message : "도사님 권한 해제에 실패했습니다.");
    } finally {
      setBusyId("");
    }
  };

  const handleQuickToggleAccepting = async (adv) => {
    setBusyId(`accept-${adv.user_id}`);
    setBanner(null);
    try {
      const { error } = await db.rpc("admin_upsert_adviser", {
        p_target_user_id: adv.user_id,
        p_active: true,
        p_display_name: adv.display_name,
        p_specialty: adv.specialty,
        p_bio: adv.bio,
        p_consult_channel: adv.consult_channel,
        p_accepting: !adv.accepting,
      });
      if (error) throw error;
      showNotice(
        "ok",
        !adv.accepting
          ? `${adv.display_name}님을 '지금 상담 가능' 상태로 전환했습니다.`
          : `${adv.display_name}님을 '예약/휴식' 상태로 전환했습니다.`,
      );
      await refreshAll();
    } catch (err) {
      showNotice("err", err instanceof Error ? err.message : "상태 변경에 실패했습니다.");
    } finally {
      setBusyId("");
    }
  };

  const handleCreateMember = async (event) => {
    event.preventDefault();
    setCreateError("");

    if (!createForm.name.trim()) {
      setCreateError("이름(또는 닉네임)을 입력해 주세요.");
      return;
    }
    if (!createForm.email.trim() || !createForm.email.includes("@")) {
      setCreateError("올바른 이메일 주소를 입력해 주세요.");
      return;
    }
    if (createForm.password.length < 6) {
      setCreateError("초기 비밀번호는 6자 이상 입력해 주세요.");
      return;
    }

    setCreateBusy(true);
    try {
      const res = await fetch("/api/admin/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "회원 등록에 실패했습니다.");
      }

      showNotice(
        "ok",
        json.warning ||
          `${createForm.name.trim()} (${createForm.email.trim()}) 회원을 등록했습니다.`,
      );
      setCreateOpen(false);
      setCreateForm({
        name: "",
        phone: "",
        email: "",
        password: "",
        grantAdmin: false,
        grantAdviser: false,
        adviserDisplayName: "",
        adviserSpecialty: "",
        adviserBio: "",
        adviserChannel: "general",
      });
      setPage(0);
      await refreshAll();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "회원 등록 중 오류가 발생했습니다.");
    } finally {
      setCreateBusy(false);
    }
  };

  const handleApproveWithdrawal = async (event) => {
    event.preventDefault();
    if (!withdrawTarget) return;
    setWithdrawError("");

    const expected = (withdrawTarget.email || "").trim().toLowerCase();
    const isDirectAdminAction = withdrawTarget.withdrawal_status !== "pending";
    if (isDirectAdminAction && expected && withdrawConfirmEmail.trim().toLowerCase() !== expected) {
      setWithdrawError("실수 방지를 위해 대상 회원의 이메일 주소를 그대로 입력해 주세요.");
      return;
    }

    setWithdrawBusy(true);
    try {
      const { error } = await db.rpc("admin_process_withdrawal", {
        p_target_user_id: withdrawTarget.id,
        p_action: "approve",
        p_admin_note: withdrawNote.trim(),
      });
      if (error) throw error;

      showNotice(
        "ok",
        `${withdrawTarget.display_name} (${withdrawTarget.email}) 회원의 탈퇴 처리를 완료했습니다. (로그인 차단 · 권한 해제 · 결제/상담 이력 보존)`,
      );
      setWithdrawTarget(null);
      setWithdrawNote("");
      setWithdrawConfirmEmail("");
      await refreshAll();
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : "탈퇴 처리 중 오류가 발생했습니다.");
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleRejectWithdrawal = async (member) => {
    const note = window.prompt(
      `${member.display_name} (${member.email})님의 탈퇴 요청을 반려합니다.\n회원에게 안내할 사유를 입력해 주세요 (예: 진행 중인 1:1 상담 완료 후 처리 가능):`,
      "진행 중인 상담 또는 미정산 내역 확인 후 다시 신청해 주세요.",
    );
    if (note === null) return;

    setBusyId(`reject-${member.id}`);
    setBanner(null);
    try {
      const { error } = await db.rpc("admin_process_withdrawal", {
        p_target_user_id: member.id,
        p_action: "reject",
        p_admin_note: note.trim(),
      });
      if (error) throw error;
      showNotice("ok", `${member.display_name}님의 탈퇴 요청을 반려했습니다.`);
      await refreshAll();
    } catch (err) {
      showNotice("err", err instanceof Error ? err.message : "탈퇴 요청 반려에 실패했습니다.");
    } finally {
      setBusyId("");
    }
  };

  const handleRestoreMember = async (member) => {
    if (
      !window.confirm(
        `${member.display_name} (${member.email})님의 탈퇴 처리를 해제하고 로그인을 다시 허용하시겠습니까?`,
      )
    ) {
      return;
    }

    setBusyId(`restore-${member.id}`);
    setBanner(null);
    try {
      const { error } = await db.rpc("admin_process_withdrawal", {
        p_target_user_id: member.id,
        p_action: "restore",
        p_admin_note: "관리자 계정 복구",
      });
      if (error) throw error;
      showNotice("ok", `${member.display_name}님의 계정을 복구했습니다.`);
      await refreshAll();
    } catch (err) {
      showNotice("err", err instanceof Error ? err.message : "계정 복구에 실패했습니다.");
    } finally {
      setBusyId("");
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (!pwdTarget || pwdBusy) return;
    setPwdError("");
    if (pwdValue.length < 6) {
      setPwdError("새 비밀번호는 6자 이상으로 입력해 주세요.");
      return;
    }

    setPwdBusy(true);
    try {
      const { error } = await db.rpc("admin_reset_member_password", {
        p_target_user_id: pwdTarget.id,
        p_new_password: pwdValue,
      });
      if (error) throw error;
      showNotice(
        "ok",
        `${pwdTarget.display_name} (${pwdTarget.email})님의 비밀번호를 새 비밀번호로 변경했습니다. 이제 새 비밀번호로 바로 로그인하실 수 있습니다.`,
      );
      setPwdTarget(null);
      setPwdValue("");
    } catch (err) {
      setPwdError(
        err instanceof Error
          ? err.message
          : "비밀번호 변경에 실패했습니다. supabase_fix_admin_advisers_and_password.sql 실행 여부를 확인해 주세요.",
      );
    } finally {
      setPwdBusy(false);
    }
  };

  const handleHardDeleteMember = async (member) => {
    const typed = window.prompt(
      `[주의] ${member.display_name} (${member.email}) 계정을 DB에서 영구 삭제합니다.\n삭제 후에는 이 이메일 주소로 다시 회원 등록/가입할 수 있으며, 기존 사주·상담 기록은 복구할 수 없습니다.\n\n진행하려면 대상 이메일 주소(${member.email})를 그대로 입력해 주세요:`,
      "",
    );
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== String(member.email || "").trim().toLowerCase()) {
      showNotice("err", "이메일 주소가 일치하지 않아 완전 삭제를 취소했습니다.");
      return;
    }

    setBusyId(`harddel-${member.id}`);
    setBanner(null);
    try {
      const { error } = await db.rpc("admin_hard_delete_member", {
        p_target_user_id: member.id,
      });
      if (error) throw error;
      showNotice(
        "ok",
        `${member.display_name} (${member.email}) 계정을 완전히 삭제했습니다. 이제 같은 이메일로 새로 등록하실 수 있습니다.`,
      );
      await refreshAll();
    } catch (err) {
      showNotice(
        "err",
        err instanceof Error ? err.message : "계정 완전 삭제에 실패했습니다.",
      );
    } finally {
      setBusyId("");
    }
  };

  const pendingWithdrawalCount = Number(summary?.pending_withdrawal_count || 0);
  const withdrawnCount = Number(summary?.withdrawn_count || 0);

  const roleFilters = [
    { key: "all", label: "활동 회원" },
    {
      key: "withdrawal_pending",
      label:
        pendingWithdrawalCount > 0
          ? `탈퇴 요청 대기 (${pendingWithdrawalCount})`
          : "탈퇴 요청 대기",
      alert: pendingWithdrawalCount > 0,
    },
    { key: "admin", label: "관리자" },
    { key: "adviser", label: "도사님" },
    { key: "general", label: "일반 회원" },
    {
      key: "withdrawn",
      label: withdrawnCount > 0 ? `탈퇴 완료 (${withdrawnCount})` : "탈퇴 완료",
    },
  ];

  const filteredAdvisers = advisers.filter((a) => {
    if (adviserFilter === "active") return Boolean(a.active);
    if (adviserFilter === "inactive") return !a.active;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <OperationsShell
      section={activeTab === "advisers" ? "advisers" : "members"}
      title={activeTab === "advisers" ? "도사님 리스트 관리" : "회원 · 권한 · 탈퇴 관리"}
      access={access}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "20px", color: "#132240" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <p style={{ margin: 0, fontSize: "17px", color: "#475467", fontWeight: 500 }}>
            관리자 전용 화면입니다. 회원 직접 등록, 탈퇴 요청 승인, 관리자·도사님 권한과 도사님 리스트를 통합 관리합니다.
          </p>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => void refreshAll()}
              style={{
                padding: "11px 18px",
                borderRadius: "10px",
                border: "1px solid #cdd8ec",
                backgroundColor: "#ffffff",
                color: "#132240",
                fontSize: "15.5px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              새로고침
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateError("");
                setCreateForm((prev) => ({
                  ...prev,
                  grantAdviser: activeTab === "advisers",
                }));
                setCreateOpen(true);
              }}
              style={{
                padding: "11px 20px",
                borderRadius: "10px",
                border: "none",
                backgroundColor: "#245bc3",
                color: "#ffffff",
                fontSize: "15.5px",
                fontWeight: 800,
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(36, 91, 195, 0.22)",
              }}
            >
              + {activeTab === "advisers" ? "새 도사님 · 회원 등록" : "회원 직접 등록"}
            </button>
          </div>
        </div>

        {banner && (
          <div
            role={banner.type === "err" ? "alert" : "status"}
            style={{
              padding: "15px 20px",
              borderRadius: "12px",
              border: banner.type === "err" ? "1px solid #fecaca" : "1px solid #abefc6",
              backgroundColor: banner.type === "err" ? "#fef2f2" : "#ecfdf3",
              color: banner.type === "err" ? "#991b1b" : "#067647",
              fontSize: "16px",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              style={{
                border: "none",
                background: "transparent",
                color: "inherit",
                fontSize: "18px",
                fontWeight: 800,
                cursor: "pointer",
              }}
              aria-label="알림 닫기"
            >
              ×
            </button>
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))",
            gap: "14px",
          }}
        >
          {[
            {
              key: "total",
              icon: "members",
              label: "활동 회원",
              value: summary ? `${Number(summary.total_members || 0).toLocaleString("ko-KR")}명` : "—",
              sub: summary ? `탈퇴 완료 ${withdrawnCount}명 제외` : "집계 중",
              accent: "#132240",
            },
            {
              key: "admins",
              icon: "settings",
              label: "관리자",
              value: summary ? `${Number(summary.admin_count || 0).toLocaleString("ko-KR")}명` : "—",
              sub: "관리자 화면 접근 가능",
              accent: "#245bc3",
            },
            {
              key: "advisers",
              icon: "consult",
              label: "활동 중 도사님",
              value: summary
                ? `${Number(summary.active_adviser_count || 0).toLocaleString("ko-KR")}명`
                : "—",
              sub: summary ? `전체 등록 ${Number(summary.total_adviser_count || 0)}명` : "1:1 상담 도사님",
              accent: "#8c2d45",
              onClick: () => switchTab("advisers"),
            },
            {
              key: "withdrawal",
              icon: "overview",
              label: "탈퇴 요청 대기",
              value: summary ? `${pendingWithdrawalCount.toLocaleString("ko-KR")}건` : "—",
              sub: pendingWithdrawalCount > 0 ? "클릭해 탈퇴 요청 확인 ›" : "대기 중인 요청 없음",
              accent: pendingWithdrawalCount > 0 ? "#c2410c" : "#475467",
              highlight: pendingWithdrawalCount > 0,
              onClick: () => {
                switchTab("members");
                setRoleFilter("withdrawal_pending");
                setPage(0);
              },
            },
            {
              key: "today",
              icon: "signup",
              label: "오늘 신규 가입",
              value: summary ? `${Number(summary.today_signups || 0).toLocaleString("ko-KR")}명` : "—",
              sub: "오늘(KST) 새로 가입",
              accent: "#067647",
            },
          ].map((card) => (
            <section
              key={card.key}
              className={styles.panel}
              onClick={card.onClick}
              role={card.onClick ? "button" : undefined}
              tabIndex={card.onClick ? 0 : undefined}
              onKeyDown={(e) => {
                if (card.onClick && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  card.onClick();
                }
              }}
              style={{
                padding: "20px 22px",
                borderRadius: "16px",
                backgroundColor: card.highlight ? "#fffbeb" : "#ffffff",
                border: card.highlight ? "1.5px solid #f59e0b" : "1px solid #e2e8f4",
                cursor: card.onClick ? "pointer" : "default",
              }}
            >
              <div
                className={styles.metricLabel}
                style={{ fontSize: "15.5px", fontWeight: 700, color: "#475467", gap: "8px" }}
              >
                <OperationsIcon name={card.icon} />
                <span>{card.label}</span>
              </div>
              <strong
                style={{
                  display: "block",
                  marginTop: "8px",
                  fontSize: "29px",
                  fontWeight: 800,
                  color: card.accent,
                  lineHeight: 1.2,
                }}
              >
                {card.value}
              </strong>
              <div
                style={{
                  marginTop: "6px",
                  fontSize: "14px",
                  color: card.highlight ? "#9a3412" : "#667085",
                  fontWeight: card.highlight ? 700 : 500,
                }}
              >
                {card.sub}
              </div>
            </section>
          ))}
        </div>

        <div
          role="tablist"
          aria-label="회원 및 도사님 관리 탭"
          style={{
            display: "flex",
            gap: "10px",
            flexWrap: "wrap",
            borderBottom: "2px solid #e2e8f4",
            paddingBottom: "12px",
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "members"}
            onClick={() => switchTab("members")}
            style={{
              padding: "11px 22px",
              borderRadius: "12px",
              border: activeTab === "members" ? "1.5px solid #245bc3" : "1px solid #d5dfef",
              backgroundColor: activeTab === "members" ? "#245bc3" : "#ffffff",
              color: activeTab === "members" ? "#ffffff" : "#344054",
              fontSize: "16.5px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            전체 회원 · 탈퇴 관리 {summary ? `(${summary.total_members})` : ""}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "advisers"}
            onClick={() => switchTab("advisers")}
            style={{
              padding: "11px 22px",
              borderRadius: "12px",
              border: activeTab === "advisers" ? "1.5px solid #8c2d45" : "1px solid #d5dfef",
              backgroundColor: activeTab === "advisers" ? "#8c2d45" : "#ffffff",
              color: activeTab === "advisers" ? "#ffffff" : "#344054",
              fontSize: "16.5px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            도사님 리스트 관리 ({advisers.filter((a) => a.active).length}명 활동 중)
          </button>
        </div>

        {activeTab === "members" && (
          <section
            className={styles.panel}
            style={{
              padding: "24px",
              borderRadius: "16px",
              backgroundColor: "#ffffff",
              border: "1px solid #e2e8f4",
            }}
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
                  setPage(0);
                  setQuery(searchInput.trim());
                }}
                style={{ display: "flex", gap: "8px", flex: "1 1 300px", maxWidth: "480px" }}
              >
                <input
                  aria-label="이름, 이메일, 휴대폰 번호 또는 회원 ID 검색"
                  placeholder="이름 · 이메일 · 휴대폰 번호로 검색"
                  value={searchInput}
                  maxLength={254}
                  onChange={(e) => setSearchInput(e.target.value)}
                  style={{
                    flex: 1,
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "16px",
                    color: "#132240",
                    outline: "none",
                  }}
                />
                <button
                  type="submit"
                  style={{
                    height: "44px",
                    padding: "0 20px",
                    borderRadius: "10px",
                    border: "none",
                    backgroundColor: "#132240",
                    color: "#ffffff",
                    fontSize: "15.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  검색
                </button>
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setQuery("");
                      setPage(0);
                    }}
                    style={{
                      height: "44px",
                      padding: "0 14px",
                      borderRadius: "10px",
                      border: "1px solid #cdd8ec",
                      backgroundColor: "#ffffff",
                      color: "#475467",
                      fontSize: "15px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    초기화
                  </button>
                )}
              </form>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {roleFilters.map((f) => {
                  const selected = roleFilter === f.key;
                  const isAlert = Boolean(f.alert);
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => {
                        setRoleFilter(f.key);
                        setPage(0);
                      }}
                      style={{
                        padding: "9px 14px",
                        borderRadius: "999px",
                        border: selected
                          ? isAlert
                            ? "1.5px solid #c2410c"
                            : "1px solid #245bc3"
                          : isAlert
                            ? "1px solid #f59e0b"
                            : "1px solid #d5dfef",
                        backgroundColor: selected
                          ? isAlert
                            ? "#fff7ed"
                            : "#edf3ff"
                          : isAlert
                            ? "#fffbeb"
                            : "#ffffff",
                        color: selected
                          ? isAlert
                            ? "#c2410c"
                            : "#1843ad"
                          : isAlert
                            ? "#9a3412"
                            : "#475467",
                        fontSize: "14.5px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {membersError ? (
              <div
                style={{
                  padding: "24px",
                  borderRadius: "12px",
                  border: "1px solid #fecaca",
                  backgroundColor: "#fef2f2",
                  color: "#991b1b",
                  fontSize: "16px",
                  lineHeight: 1.6,
                }}
              >
                <div style={{ fontWeight: 800, marginBottom: "6px" }}>{membersError}</div>
                {needsSqlSetup && (
                  <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#7f1d1d" }}>
                    Supabase 대시보드 → SQL Editor에서{" "}
                    <code>supabase_admin_members_withdrawal.sql</code> 실행 후 새로고침해 주세요.
                  </p>
                )}
              </div>
            ) : loadingMembers ? (
              <div style={{ padding: "40px 20px", textAlign: "center", fontSize: "16.5px", color: "#667085" }}>
                회원 목록을 불러오는 중입니다...
              </div>
            ) : members.length === 0 ? (
              <div
                style={{
                  padding: "40px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  fontSize: "16.5px",
                  color: "#667085",
                }}
              >
                {roleFilter === "withdrawal_pending"
                  ? "현재 대기 중인 회원 탈퇴 요청이 없습니다."
                  : roleFilter === "withdrawn"
                    ? "탈퇴 처리된 회원이 없습니다."
                    : "조건에 맞는 회원이 없습니다."}
              </div>
            ) : (
              <>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "16px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                        <th style={{ padding: "12px 10px" }}>회원 정보</th>
                        <th style={{ padding: "12px 10px" }}>가입 방식 · 일시</th>
                        <th style={{ padding: "12px 10px" }}>권한 · 상태</th>
                        <th style={{ padding: "12px 10px", textAlign: "right" }}>권한 · 탈퇴 관리</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((m) => {
                        const isSelf = currentOperator?.id === m.id;
                        const isPendingWithdrawal =
                          m.withdrawal_status === "pending" && !m.is_withdrawn;
                        return (
                          <tr
                            key={m.id}
                            style={{
                              borderBottom: "1px solid #f0f3f8",
                              backgroundColor: isPendingWithdrawal ? "#fffaf5" : "transparent",
                            }}
                          >
                            <td style={{ padding: "14px 10px", minWidth: "240px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                <strong style={{ fontSize: "17px", color: "#132240" }}>
                                  {m.display_name}
                                </strong>
                                {isSelf && (
                                  <span
                                    style={{
                                      padding: "2px 8px",
                                      borderRadius: "999px",
                                      backgroundColor: "#e0e7ff",
                                      color: "#3730a3",
                                      fontSize: "12.5px",
                                      fontWeight: 800,
                                    }}
                                  >
                                    나
                                  </span>
                                )}
                              </div>
                              <div style={{ marginTop: "2px", fontSize: "15px", color: "#344054" }}>
                                {m.email || "—"}
                              </div>
                              {m.phone && (
                                <div style={{ marginTop: "2px", fontSize: "14px", color: "#667085" }}>
                                  {formatKoreanPhone(m.phone)}
                                </div>
                              )}
                              {isPendingWithdrawal && (
                                <div
                                  style={{
                                    marginTop: "6px",
                                    padding: "6px 10px",
                                    borderRadius: "8px",
                                    backgroundColor: "#ffedd5",
                                    color: "#9a3412",
                                    fontSize: "13.5px",
                                    fontWeight: 700,
                                  }}
                                >
                                  탈퇴 신청일: {formatDateTime(m.withdrawal_requested_at)}
                                  {m.withdrawal_reason ? ` · 사유: ${m.withdrawal_reason}` : ""}
                                </div>
                              )}
                            </td>

                            <td style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>
                              <div style={{ fontWeight: 700, color: "#344054" }}>
                                {PROVIDER_LABELS[m.provider] || m.provider}
                              </div>
                              <div style={{ marginTop: "2px", fontSize: "14px", color: "#667085" }}>
                                가입: {formatDate(m.joined_at)}
                              </div>
                              <div style={{ fontSize: "13.5px", color: "#98a2b3" }}>
                                최근 접속: {formatDateTime(m.last_sign_in_at)}
                              </div>
                            </td>

                            <td style={{ padding: "14px 10px", whiteSpace: "nowrap" }}>
                              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                {m.is_withdrawn ? (
                                  <span
                                    style={{
                                      padding: "4px 10px",
                                      borderRadius: "999px",
                                      backgroundColor: "#fef2f2",
                                      color: "#b42318",
                                      border: "1px solid #fecaca",
                                      fontSize: "13.5px",
                                      fontWeight: 800,
                                    }}
                                  >
                                    탈퇴 완료
                                  </span>
                                ) : (
                                  <>
                                    {isPendingWithdrawal && (
                                      <span
                                        style={{
                                          padding: "4px 10px",
                                          borderRadius: "999px",
                                          backgroundColor: "#fff7ed",
                                          color: "#c2410c",
                                          border: "1px solid #fed7aa",
                                          fontSize: "13.5px",
                                          fontWeight: 800,
                                        }}
                                      >
                                        탈퇴 요청 대기
                                      </span>
                                    )}
                                    {m.is_admin && (
                                      <span
                                        style={{
                                          padding: "4px 10px",
                                          borderRadius: "999px",
                                          backgroundColor: "#edf3ff",
                                          color: "#1843ad",
                                          border: "1px solid #c7dafc",
                                          fontSize: "13.5px",
                                          fontWeight: 800,
                                        }}
                                      >
                                        관리자
                                      </span>
                                    )}
                                    {m.is_adviser && (
                                      <span
                                        style={{
                                          padding: "4px 10px",
                                          borderRadius: "999px",
                                          backgroundColor: "#fdf2f4",
                                          color: "#8c2d45",
                                          border: "1px solid #f4c7d2",
                                          fontSize: "13.5px",
                                          fontWeight: 800,
                                        }}
                                      >
                                        도사님 ({m.adviser_display_name || m.display_name})
                                      </span>
                                    )}
                                    {!m.is_admin && !m.is_adviser && !isPendingWithdrawal && (
                                      <span
                                        style={{
                                          padding: "4px 10px",
                                          borderRadius: "999px",
                                          backgroundColor: "#f2f4f7",
                                          color: "#475467",
                                          fontSize: "13.5px",
                                          fontWeight: 700,
                                        }}
                                      >
                                        일반 회원
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>

                            <td style={{ padding: "14px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                              {m.is_withdrawn ? (
                                <div style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                                  <button
                                    type="button"
                                    disabled={busyId === `restore-${m.id}`}
                                    onClick={() => void handleRestoreMember(m)}
                                    style={{
                                      padding: "8px 13px",
                                      borderRadius: "8px",
                                      border: "1px solid #cdd8ec",
                                      backgroundColor: "#ffffff",
                                      color: "#1843ad",
                                      fontSize: "14px",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                    }}
                                  >
                                    {busyId === `restore-${m.id}` ? "복구 중..." : "계정 복구"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === `harddel-${m.id}`}
                                    onClick={() => void handleHardDeleteMember(m)}
                                    title="DB에서 계정을 완전히 지우고 같은 이메일로 재가입할 수 있게 합니다"
                                    style={{
                                      padding: "8px 13px",
                                      borderRadius: "8px",
                                      border: "1px solid #fecaca",
                                      backgroundColor: "#fef2f2",
                                      color: "#b42318",
                                      fontSize: "14px",
                                      fontWeight: 800,
                                      cursor: "pointer",
                                    }}
                                  >
                                    {busyId === `harddel-${m.id}` ? "삭제 중..." : "완전 삭제"}
                                  </button>
                                </div>
                              ) : (
                                <div
                                  style={{
                                    display: "inline-flex",
                                    gap: "6px",
                                    flexWrap: "wrap",
                                    justifyContent: "flex-end",
                                  }}
                                >
                                  {isPendingWithdrawal && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isSelf}
                                        onClick={() => {
                                          setWithdrawTarget(m);
                                          setWithdrawNote("");
                                          setWithdrawConfirmEmail("");
                                          setWithdrawError("");
                                        }}
                                        style={{
                                          padding: "8px 13px",
                                          borderRadius: "8px",
                                          border: "none",
                                          backgroundColor: "#b42318",
                                          color: "#ffffff",
                                          fontSize: "14px",
                                          fontWeight: 800,
                                          cursor: isSelf ? "not-allowed" : "pointer",
                                        }}
                                      >
                                        탈퇴 승인
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyId === `reject-${m.id}`}
                                        onClick={() => void handleRejectWithdrawal(m)}
                                        style={{
                                          padding: "8px 12px",
                                          borderRadius: "8px",
                                          border: "1px solid #d5dfef",
                                          backgroundColor: "#ffffff",
                                          color: "#475467",
                                          fontSize: "14px",
                                          fontWeight: 700,
                                          cursor: "pointer",
                                        }}
                                      >
                                        {busyId === `reject-${m.id}` ? "처리 중..." : "요청 반려"}
                                      </button>
                                    </>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isSelf || busyId === `admin-${m.id}`}
                                    onClick={() => void handleToggleAdmin(m)}
                                    title={
                                      isSelf
                                        ? "본인의 관리자 권한은 해제할 수 없습니다."
                                        : m.is_admin
                                          ? "관리자 권한 해제"
                                          : "관리자 권한 부여"
                                    }
                                    style={{
                                      padding: "8px 12px",
                                      borderRadius: "8px",
                                      border: m.is_admin ? "1px solid #c7dafc" : "1px solid #cdd8ec",
                                      backgroundColor: m.is_admin ? "#edf3ff" : "#ffffff",
                                      color: m.is_admin ? "#1843ad" : "#344054",
                                      fontSize: "14px",
                                      fontWeight: 700,
                                      cursor: isSelf ? "not-allowed" : "pointer",
                                      opacity: isSelf ? 0.5 : 1,
                                    }}
                                  >
                                    {busyId === `admin-${m.id}`
                                      ? "처리 중..."
                                      : m.is_admin
                                        ? "관리자 해제"
                                        : "관리자 부여"}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => openAdviserModal(m)}
                                    style={{
                                      padding: "8px 12px",
                                      borderRadius: "8px",
                                      border: m.is_adviser ? "1px solid #f4c7d2" : "1px solid #cdd8ec",
                                      backgroundColor: m.is_adviser ? "#fdf2f4" : "#ffffff",
                                      color: m.is_adviser ? "#8c2d45" : "#344054",
                                      fontSize: "14px",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                    }}
                                  >
                                    {m.is_adviser ? "도사님 설정" : "도사님 부여"}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPwdTarget(m);
                                      setPwdValue("");
                                      setPwdError("");
                                    }}
                                    title="회원이 비밀번호를 잊어버렸을 때 관리자가 새 비밀번호로 재설정합니다"
                                    style={{
                                      padding: "8px 12px",
                                      borderRadius: "8px",
                                      border: "1px solid #cdd8ec",
                                      backgroundColor: "#ffffff",
                                      color: "#132240",
                                      fontSize: "14px",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                    }}
                                  >
                                    비밀번호 변경
                                  </button>

                                  {!isPendingWithdrawal && (
                                    <button
                                      type="button"
                                      disabled={isSelf}
                                      onClick={() => {
                                        setWithdrawTarget(m);
                                        setWithdrawNote("");
                                        setWithdrawConfirmEmail("");
                                        setWithdrawError("");
                                      }}
                                      title={
                                        isSelf
                                          ? "본인 계정은 탈퇴 처리할 수 없습니다."
                                          : "관리자 직권 회원 탈퇴 처리"
                                      }
                                      style={{
                                        padding: "8px 12px",
                                        borderRadius: "8px",
                                        border: "1px solid #fecaca",
                                        backgroundColor: "#ffffff",
                                        color: "#b42318",
                                        fontSize: "14px",
                                        fontWeight: 700,
                                        cursor: isSelf ? "not-allowed" : "pointer",
                                        opacity: isSelf ? 0.45 : 1,
                                      }}
                                    >
                                      탈퇴 처리
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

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
                  <span style={{ fontSize: "15px", color: "#667085", fontWeight: 600 }}>
                    총 {totalCount.toLocaleString("ko-KR")}명 중 {page * PAGE_SIZE + 1}–
                    {Math.min((page + 1) * PAGE_SIZE, totalCount)} 표시
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <button
                      type="button"
                      disabled={page === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className={styles.button}
                      style={{ fontSize: "15px", padding: "8px 14px" }}
                    >
                      이전
                    </button>
                    <span style={{ fontSize: "15px", fontWeight: 700, color: "#344054" }}>
                      {page + 1} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page + 1 >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className={styles.button}
                      style={{ fontSize: "15px", padding: "8px 14px" }}
                    >
                      다음
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {activeTab === "advisers" && (
          <section
            className={styles.panel}
            style={{
              padding: "24px",
              borderRadius: "16px",
              backgroundColor: "#ffffff",
              border: "1px solid #e2e8f4",
            }}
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
              <div>
                <h2 style={{ margin: 0, fontSize: "21px", fontWeight: 800, color: "#132240" }}>
                  등록된 도사님 리스트
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: "15.5px", color: "#52607a" }}>
                  1:1 상담 페이지에 노출되는 도사님 프로필·상담 가능 상태·권한을 관리합니다.
                  기존 회원을 도사님으로 지정하려면{" "}
                  <button
                    type="button"
                    onClick={() => switchTab("members")}
                    style={{
                      border: "none",
                      background: "transparent",
                      padding: 0,
                      color: "#245bc3",
                      fontWeight: 800,
                      fontSize: "15.5px",
                      textDecoration: "underline",
                      cursor: "pointer",
                    }}
                  >
                    전체 회원 관리
                  </button>
                  에서 <strong>도사님 부여</strong>를 눌러주세요.
                </p>
              </div>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {[
                  { key: "all", label: `전체 (${advisers.length})` },
                  { key: "active", label: `활동 중 (${advisers.filter((a) => a.active).length})` },
                  { key: "inactive", label: `해제됨 (${advisers.filter((a) => !a.active).length})` },
                ].map((f) => {
                  const selected = adviserFilter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setAdviserFilter(f.key)}
                      style={{
                        padding: "9px 15px",
                        borderRadius: "999px",
                        border: selected ? "1px solid #8c2d45" : "1px solid #d5dfef",
                        backgroundColor: selected ? "#fdf2f4" : "#ffffff",
                        color: selected ? "#8c2d45" : "#475467",
                        fontSize: "15px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {advisersError ? (
              <div
                style={{
                  padding: "24px",
                  borderRadius: "12px",
                  border: "1px solid #fecaca",
                  backgroundColor: "#fef2f2",
                  color: "#991b1b",
                  fontSize: "16px",
                  lineHeight: 1.6,
                }}
              >
                <div style={{ fontWeight: 800, marginBottom: "6px" }}>
                  도사님 리스트 조회 오류: {advisersError}
                </div>
                <p style={{ margin: 0, fontSize: "15px", color: "#7f1d1d" }}>
                  Supabase 대시보드 → SQL Editor에서{" "}
                  <code>supabase_fix_admin_advisers_and_password.sql</code> 을 실행한 뒤 새로고침해 주세요.
                </p>
              </div>
            ) : loadingAdvisers ? (
              <div style={{ padding: "40px 20px", textAlign: "center", fontSize: "16.5px", color: "#667085" }}>
                도사님 리스트를 불러오는 중입니다...
              </div>
            ) : filteredAdvisers.length === 0 ? (
              <div
                style={{
                  padding: "40px 20px",
                  textAlign: "center",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  fontSize: "16.5px",
                  color: "#667085",
                }}
              >
                등록된 도사님이 없습니다. 상단 <strong>+ 새 도사님 · 회원 등록</strong> 버튼 또는{" "}
                <strong>전체 회원 관리</strong>에서 도사님을 지정해 보세요.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "16px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid #e2e8f4", textAlign: "left", color: "#52607a" }}>
                      <th style={{ padding: "12px 10px" }}>도사님 활동명 · 계정</th>
                      <th style={{ padding: "12px 10px" }}>채널 · 전문 분야</th>
                      <th style={{ padding: "12px 10px", textAlign: "center" }}>활동 / 상담 상태</th>
                      <th style={{ padding: "12px 10px", textAlign: "right" }}>관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAdvisers.map((adv) => (
                      <tr
                        key={adv.user_id}
                        style={{
                          borderBottom: "1px solid #f0f3f8",
                          opacity: adv.active ? 1 : 0.65,
                        }}
                      >
                        <td style={{ padding: "14px 10px", minWidth: "230px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <strong style={{ fontSize: "17.5px", color: "#132240" }}>
                              {adv.display_name}
                            </strong>
                            {adv.is_admin && (
                              <span
                                style={{
                                  padding: "2px 8px",
                                  borderRadius: "999px",
                                  backgroundColor: "#edf3ff",
                                  color: "#1843ad",
                                  fontSize: "12px",
                                  fontWeight: 800,
                                }}
                              >
                                관리자 겸임
                              </span>
                            )}
                          </div>
                          <div style={{ marginTop: "3px", fontSize: "14.5px", color: "#475467" }}>
                            {adv.email}
                            {adv.phone ? ` · ${formatKoreanPhone(adv.phone)}` : ""}
                          </div>
                        </td>

                        <td style={{ padding: "14px 10px", minWidth: "240px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <span
                              style={{
                                padding: "3px 10px",
                                borderRadius: "6px",
                                backgroundColor: (adv.consult_channel === "dosa" || adv.consult_channel === "vip") ? "#fef3c7" : "#edf3ff",
                                color: (adv.consult_channel === "dosa" || adv.consult_channel === "vip") ? "#92400e" : "#1843ad",
                                fontSize: "13.5px",
                                fontWeight: 800,
                              }}
                            >
                              {(adv.consult_channel === "dosa" || adv.consult_channel === "vip") ? "VIP 상담" : "일반 1:1 상담"}
                            </span>
                            <span style={{ fontWeight: 700, color: "#344054" }}>
                              {adv.specialty || "전문 분야 미입력"}
                            </span>
                          </div>
                          {adv.bio && (
                            <div
                              style={{
                                marginTop: "4px",
                                fontSize: "14px",
                                color: "#667085",
                                maxWidth: "420px",
                              }}
                            >
                              {adv.bio}
                            </div>
                          )}
                        </td>

                        <td style={{ padding: "14px 10px", textAlign: "center", whiteSpace: "nowrap" }}>
                          {adv.active ? (
                            <button
                              type="button"
                              disabled={busyId === `accept-${adv.user_id}`}
                              onClick={() => void handleQuickToggleAccepting(adv)}
                              title="클릭하여 '지금 상담 가능' 상태를 전환합니다"
                              style={{
                                padding: "6px 13px",
                                borderRadius: "999px",
                                border: adv.accepting ? "1px solid #abefc6" : "1px solid #d5dfef",
                                backgroundColor: adv.accepting ? "#ecfdf3" : "#f2f4f7",
                                color: adv.accepting ? "#067647" : "#475467",
                                fontSize: "14px",
                                fontWeight: 800,
                                cursor: "pointer",
                              }}
                            >
                              {busyId === `accept-${adv.user_id}`
                                ? "변경 중..."
                                : adv.accepting
                                  ? "● 지금 상담 가능"
                                  : "○ 예약 / 휴식"}
                            </button>
                          ) : (
                            <span
                              style={{
                                padding: "5px 12px",
                                borderRadius: "999px",
                                backgroundColor: "#f2f4f7",
                                color: "#667085",
                                fontSize: "14px",
                                fontWeight: 700,
                              }}
                            >
                              권한 해제됨
                            </span>
                          )}
                        </td>

                        <td style={{ padding: "14px 10px", textAlign: "right", whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", gap: "6px" }}>
                            <button
                              type="button"
                              onClick={() => openAdviserModal(adv)}
                              style={{
                                padding: "8px 13px",
                                borderRadius: "8px",
                                border: "1px solid #cdd8ec",
                                backgroundColor: "#ffffff",
                                color: "#132240",
                                fontSize: "14px",
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              {adv.active ? "프로필 수정" : "다시 활성화"}
                            </button>
                            {adv.active && (
                              <button
                                type="button"
                                disabled={busyId === `adv-${adv.user_id}`}
                                onClick={() => void handleDeactivateAdviser(adv.user_id, adv.display_name)}
                                style={{
                                  padding: "8px 13px",
                                  borderRadius: "8px",
                                  border: "1px solid #fecaca",
                                  backgroundColor: "#ffffff",
                                  color: "#b42318",
                                  fontSize: "14px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                {busyId === `adv-${adv.user_id}` ? "처리 중..." : "권한 해제"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="회원 직접 등록"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !createBusy) setCreateOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            backgroundColor: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "520px",
              maxHeight: "90dvh",
              overflowY: "auto",
              borderRadius: "22px",
              backgroundColor: "#ffffff",
              padding: "28px",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
              color: "#132240",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800 }}>회원 직접 등록</h2>
              <button
                type="button"
                disabled={createBusy}
                onClick={() => setCreateOpen(false)}
                style={{
                  border: "none",
                  background: "#f2f4f7",
                  width: "36px",
                  height: "36px",
                  borderRadius: "999px",
                  fontSize: "20px",
                  cursor: "pointer",
                }}
                aria-label="닫기"
              >
                ×
              </button>
            </div>
            <p style={{ margin: "6px 0 18px", fontSize: "15px", color: "#52607a" }}>
              관리자가 새 회원을 등록하며, 등록 직후 바로 로그인할 수 있습니다.
            </p>

            <form onSubmit={handleCreateMember} style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
              <div>
                <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700 }}>
                  이름 (또는 닉네임) *
                </label>
                <input
                  type="text"
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="예: 홍길동"
                  style={{
                    width: "100%",
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15.5px",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700 }}>
                  휴대폰 번호 (선택)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={createForm.phone}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, phone: formatKoreanPhone(e.target.value) })
                  }
                  placeholder="010-1234-5678"
                  style={{
                    width: "100%",
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15.5px",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700 }}>
                  이메일 주소 (아이디) *
                </label>
                <input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder="member@example.com"
                  style={{
                    width: "100%",
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15.5px",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700 }}>
                  초기 비밀번호 (6자 이상) *
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  placeholder="초기 비밀번호 입력"
                  style={{
                    width: "100%",
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15.5px",
                  }}
                />
              </div>

              <div
                style={{
                  marginTop: "4px",
                  padding: "14px",
                  borderRadius: "12px",
                  backgroundColor: "#f8fafd",
                  border: "1px solid #e2e8f4",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "15px", fontWeight: 700, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={createForm.grantAdmin}
                    onChange={(e) => setCreateForm({ ...createForm, grantAdmin: e.target.checked })}
                  />
                  <span>관리자 권한 함께 부여</span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "15px", fontWeight: 700, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={createForm.grantAdviser}
                    onChange={(e) => setCreateForm({ ...createForm, grantAdviser: e.target.checked })}
                  />
                  <span>도사님으로 바로 등록</span>
                </label>

                {createForm.grantAdviser && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "6px" }}>
                    <input
                      type="text"
                      value={createForm.adviserDisplayName}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, adviserDisplayName: e.target.value })
                      }
                      placeholder="도사님 활동명 (비우면 위 이름 사용)"
                      style={{
                        width: "100%",
                        height: "40px",
                        padding: "0 12px",
                        borderRadius: "8px",
                        border: "1px solid #cdd8ec",
                        fontSize: "15px",
                        backgroundColor: "#ffffff",
                      }}
                    />
                    <input
                      type="text"
                      value={createForm.adviserSpecialty}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, adviserSpecialty: e.target.value })
                      }
                      placeholder="전문 분야 (예: 사주·명리, 재물·사업운)"
                      style={{
                        width: "100%",
                        height: "40px",
                        padding: "0 12px",
                        borderRadius: "8px",
                        border: "1px solid #cdd8ec",
                        fontSize: "15px",
                        backgroundColor: "#ffffff",
                      }}
                    />
                    <select
                      value={createForm.adviserChannel}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, adviserChannel: e.target.value })
                      }
                      style={{
                        width: "100%",
                        height: "40px",
                        padding: "0 12px",
                        borderRadius: "8px",
                        border: "1px solid #cdd8ec",
                        fontSize: "15px",
                        backgroundColor: "#ffffff",
                      }}
                    >
                      <option value="general">일반 1:1 상담 (/consult/general)</option>
                      <option value="dosa">VIP 전용 상담</option>
                    </select>
                  </div>
                )}
              </div>

              {createError && (
                <div
                  role="alert"
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    backgroundColor: "#fef2f2",
                    color: "#991b1b",
                    fontSize: "14.5px",
                    fontWeight: 700,
                    lineHeight: 1.5,
                  }}
                >
                  {createError}
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "6px" }}>
                <button
                  type="button"
                  disabled={createBusy}
                  onClick={() => setCreateOpen(false)}
                  style={{
                    flex: 1,
                    height: "46px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    backgroundColor: "#ffffff",
                    color: "#344054",
                    fontSize: "15.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={createBusy}
                  style={{
                    flex: 2,
                    height: "46px",
                    borderRadius: "10px",
                    border: "none",
                    backgroundColor: "#245bc3",
                    color: "#ffffff",
                    fontSize: "16px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {createBusy ? "등록 중..." : "회원 등록 완료"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {adviserModalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="도사님 설정"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !adviserModalBusy) setAdviserModalTarget(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            backgroundColor: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "520px",
              maxHeight: "90dvh",
              overflowY: "auto",
              borderRadius: "22px",
              backgroundColor: "#ffffff",
              padding: "28px",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
              color: "#132240",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800 }}>
                {adviserModalTarget.wasActive ? "도사님 프로필 · 권한 관리" : "도사님 권한 부여"}
              </h2>
              <button
                type="button"
                disabled={adviserModalBusy}
                onClick={() => setAdviserModalTarget(null)}
                style={{
                  border: "none",
                  background: "#f2f4f7",
                  width: "36px",
                  height: "36px",
                  borderRadius: "999px",
                  fontSize: "20px",
                  cursor: "pointer",
                }}
                aria-label="닫기"
              >
                ×
              </button>
            </div>
            <p style={{ margin: "6px 0 18px", fontSize: "15px", color: "#52607a" }}>
              대상 계정: <strong>{adviserModalTarget.memberName}</strong> ({adviserModalTarget.email})
            </p>

            <form onSubmit={handleSaveAdviser} style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
              <div>
                <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700 }}>
                  도사님 활동명 (1:1 상담 노출 이름) *
                </label>
                <input
                  type="text"
                  required
                  value={adviserForm.displayName}
                  onChange={(e) => setAdviserForm({ ...adviserForm, displayName: e.target.value })}
                  placeholder="예: 청운 도사"
                  style={{
                    width: "100%",
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15.5px",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700 }}>
                  상담 채널
                </label>
                <select
                  value={adviserForm.consultChannel}
                  onChange={(e) => setAdviserForm({ ...adviserForm, consultChannel: e.target.value })}
                  style={{
                    width: "100%",
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15.5px",
                    backgroundColor: "#ffffff",
                  }}
                >
                  <option value="general">일반 1:1 상담 (/consult/general 노출)</option>
                  <option value="dosa">VIP 전용 상담</option>
                </select>
              </div>

              {adviserForm.consultChannel === "dosa" && (
                <div>
                  <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700, color: "#92400e" }}>
                    🌙 VIP 달빛 초대 비밀번호 (배너 보름달 클릭 시 입력)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={adviserForm.vipInviteCode || ""}
                    onChange={(e) => setAdviserForm({ ...adviserForm, vipInviteCode: e.target.value })}
                    placeholder="예: 2027"
                    style={{
                      width: "100%",
                      height: "44px",
                      padding: "0 14px",
                      borderRadius: "10px",
                      border: "1px solid #f59e0b",
                      backgroundColor: "#fffbeb",
                      fontSize: "16px",
                      fontWeight: 700,
                    }}
                  />
                </div>
              )}

              <div>
                <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700 }}>
                  전문 분야 (쉼표 또는 · 로 구분)
                </label>
                <input
                  type="text"
                  value={adviserForm.specialty}
                  onChange={(e) => setAdviserForm({ ...adviserForm, specialty: e.target.value })}
                  placeholder="예: 정통 명리학 · 재물·사업운 · 2027 토정비결"
                  style={{
                    width: "100%",
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15.5px",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "5px", fontSize: "14.5px", fontWeight: 700 }}>
                  한 줄 소개
                </label>
                <textarea
                  rows={3}
                  value={adviserForm.bio}
                  onChange={(e) => setAdviserForm({ ...adviserForm, bio: e.target.value })}
                  placeholder="예: 사주 원국과 대운의 흐름을 현실적이고 명쾌하게 짚어드립니다."
                  style={{
                    width: "100%",
                    padding: "12px 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15.5px",
                    resize: "vertical",
                  }}
                />
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  backgroundColor: "#f8fafd",
                  border: "1px solid #e2e8f4",
                  fontSize: "15px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={adviserForm.accepting}
                  onChange={(e) => setAdviserForm({ ...adviserForm, accepting: e.target.checked })}
                />
                <span>지금 바로 상담 가능 상태로 표시</span>
              </label>

              {adviserModalError && (
                <div
                  role="alert"
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    backgroundColor: "#fef2f2",
                    color: "#991b1b",
                    fontSize: "14.5px",
                    fontWeight: 700,
                  }}
                >
                  {adviserModalError}
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "6px" }}>
                {adviserModalTarget.wasActive && (
                  <button
                    type="button"
                    disabled={adviserModalBusy}
                    onClick={() =>
                      void handleDeactivateAdviser(
                        adviserModalTarget.userId,
                        adviserForm.displayName || adviserModalTarget.memberName,
                      )
                    }
                    style={{
                      height: "46px",
                      padding: "0 16px",
                      borderRadius: "10px",
                      border: "1px solid #fecaca",
                      backgroundColor: "#fef2f2",
                      color: "#b42318",
                      fontSize: "15px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    도사님 해제
                  </button>
                )}
                <button
                  type="submit"
                  disabled={adviserModalBusy}
                  style={{
                    flex: 1,
                    height: "46px",
                    borderRadius: "10px",
                    border: "none",
                    backgroundColor: "#8c2d45",
                    color: "#ffffff",
                    fontSize: "16px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {adviserModalBusy
                    ? "저장 중..."
                    : adviserModalTarget.wasActive
                      ? "도사님 정보 저장"
                      : "도사님 권한 부여 완료"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {withdrawTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="회원 탈퇴 처리 확인"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !withdrawBusy) setWithdrawTarget(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            backgroundColor: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "480px",
              borderRadius: "22px",
              backgroundColor: "#ffffff",
              padding: "28px",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
              color: "#132240",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "21px", fontWeight: 800, color: "#b42318" }}>
              {withdrawTarget.withdrawal_status === "pending"
                ? "회원 탈퇴 요청을 승인하시겠습니까?"
                : "회원을 탈퇴 처리하시겠습니까?"}
            </h2>
            <p style={{ margin: "10px 0 14px", fontSize: "15px", lineHeight: 1.65, color: "#475467" }}>
              대상: <strong>{withdrawTarget.display_name}</strong> ({withdrawTarget.email})
              <br />
              승인 즉시 로그인이 차단되고 관리자·도사님 권한이 해제됩니다.
              <br />
              (결제·주문·상담 기록은 법령 보관 및 정산 확인을 위해 안전하게 유지됩니다.)
            </p>

            {withdrawTarget.withdrawal_status === "pending" && withdrawTarget.withdrawal_reason && (
              <div
                style={{
                  marginBottom: "14px",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  backgroundColor: "#fff7ed",
                  border: "1px solid #fed7aa",
                  color: "#9a3412",
                  fontSize: "14px",
                  fontWeight: 700,
                }}
              >
                회원 신청 사유: {withdrawTarget.withdrawal_reason}
              </div>
            )}

            <form
              onSubmit={handleApproveWithdrawal}
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              {withdrawTarget.withdrawal_status !== "pending" && withdrawTarget.email && (
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 700, color: "#344054" }}>
                    실수 방지를 위해 대상 이메일 주소를 그대로 입력해 주세요
                  </label>
                  <input
                    type="text"
                    value={withdrawConfirmEmail}
                    onChange={(e) => setWithdrawConfirmEmail(e.target.value)}
                    placeholder={withdrawTarget.email}
                    required
                    style={{
                      width: "100%",
                      height: "44px",
                      padding: "0 14px",
                      borderRadius: "10px",
                      border: "1px solid #fecaca",
                      fontSize: "15.5px",
                    }}
                  />
                </div>
              )}

              <div>
                <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 700, color: "#344054" }}>
                  관리자 처리 메모 (선택)
                </label>
                <input
                  type="text"
                  value={withdrawNote}
                  onChange={(e) => setWithdrawNote(e.target.value)}
                  placeholder="예: 진행 중 상담·미정산 내역 없음 확인 후 승인"
                  style={{
                    width: "100%",
                    height: "44px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "15px",
                  }}
                />
              </div>

              {withdrawError && (
                <div
                  role="alert"
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    backgroundColor: "#fef2f2",
                    color: "#991b1b",
                    fontSize: "14.5px",
                    fontWeight: 700,
                    lineHeight: 1.5,
                  }}
                >
                  {withdrawError}
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
                <button
                  type="button"
                  disabled={withdrawBusy}
                  onClick={() => setWithdrawTarget(null)}
                  style={{
                    flex: 1,
                    height: "44px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    backgroundColor: "#ffffff",
                    color: "#344054",
                    fontSize: "15.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={withdrawBusy}
                  style={{
                    flex: 1,
                    height: "44px",
                    borderRadius: "10px",
                    border: "none",
                    backgroundColor: "#b42318",
                    color: "#ffffff",
                    fontSize: "15.5px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {withdrawBusy ? "처리 중..." : "탈퇴 승인 · 처리"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {pwdTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="회원 비밀번호 변경"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !pwdBusy) setPwdTarget(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            backgroundColor: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "460px",
              borderRadius: "22px",
              backgroundColor: "#ffffff",
              padding: "28px",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
              color: "#132240",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "21px", fontWeight: 800 }}>회원 비밀번호 변경</h2>
              <button
                type="button"
                disabled={pwdBusy}
                onClick={() => setPwdTarget(null)}
                style={{
                  border: "none",
                  background: "#f2f4f7",
                  width: "36px",
                  height: "36px",
                  borderRadius: "999px",
                  fontSize: "20px",
                  cursor: "pointer",
                }}
                aria-label="닫기"
              >
                ×
              </button>
            </div>
            <p style={{ margin: "8px 0 18px", fontSize: "15px", lineHeight: 1.6, color: "#52607a" }}>
              대상: <strong>{pwdTarget.display_name}</strong> ({pwdTarget.email})
              <br />
              탈퇴·재가입 없이 새 비밀번호를 바로 설정할 수 있습니다.
            </p>

            <form onSubmit={handleResetPassword} style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
              <div>
                <label style={{ display: "block", marginBottom: "6px", fontSize: "14.5px", fontWeight: 700 }}>
                  새 비밀번호 (6자 이상) *
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  autoFocus
                  value={pwdValue}
                  onChange={(e) => setPwdValue(e.target.value)}
                  placeholder="새로 설정할 비밀번호 입력"
                  style={{
                    width: "100%",
                    height: "46px",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    fontSize: "16px",
                  }}
                />
              </div>

              {pwdError && (
                <div
                  role="alert"
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    backgroundColor: "#fef2f2",
                    color: "#991b1b",
                    fontSize: "14.5px",
                    fontWeight: 700,
                    lineHeight: 1.5,
                  }}
                >
                  {pwdError}
                </div>
              )}

              <div style={{ display: "flex", gap: "10px", marginTop: "6px" }}>
                <button
                  type="button"
                  disabled={pwdBusy}
                  onClick={() => setPwdTarget(null)}
                  style={{
                    flex: 1,
                    height: "46px",
                    borderRadius: "10px",
                    border: "1px solid #cdd8ec",
                    backgroundColor: "#ffffff",
                    color: "#344054",
                    fontSize: "15.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={pwdBusy}
                  style={{
                    flex: 2,
                    height: "46px",
                    borderRadius: "10px",
                    border: "none",
                    backgroundColor: "#245bc3",
                    color: "#ffffff",
                    fontSize: "16px",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {pwdBusy ? "변경 중..." : "새 비밀번호 저장"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OperationsShell>
  );
}

export default function OperationsMembersPage() {
  return (
    <Suspense fallback={null}>
      <MembersAndAdvisersInner />
    </Suspense>
  );
}
