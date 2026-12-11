"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";

// Inline SVG Icons
function SearchIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function RefreshIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M23 4v6h-6" />
      <path d="M1 20v-6h6" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  );
}

function HistoryIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function ImageIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function CopyIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CloseIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function TrashIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function DownloadIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function ArrowRightIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function ExternalLinkIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function ChevronLeftIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function ChevronRightIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function UserIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function CompareIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </svg>
  );
}

interface ProfileInfo {
  id: string;
  nickname?: string | null;
  username?: string | null;
  gender?: string | null;
  ages?: string | null;
  style_code?: string | null;
  style_photo_url?: string | null;
}

interface StyleCardLogItem {
  id: number;
  user_id: string;
  style_photo_url?: string | null;
  reason: string;
  created_at: string;
  profiles?: ProfileInfo | null;
}

export default function StyleCardLogsPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // Data states
  const [logs, setLogs] = useState<StyleCardLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filter & Pagination states
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchQuery, setSearchQuery] = useState("");
  const [reasonFilter, setReasonFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");

  // Selection & Modal states
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewLog, setPreviewLog] = useState<StyleCardLogItem | null>(null);
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; ids: number[] }>({
    isOpen: false,
    ids: [],
  });
  const [isDeleting, setIsDeleting] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Toast timer
  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 3500);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  // Auth check
  useEffect(() => {
    let isMounted = true;

    const checkUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!isMounted) return;

      if (!session) {
        setSession(null);
        setIsAdmin(false);
        setCheckingAuth(false);
        return;
      }

      setSession(session);

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", session.user.id)
        .maybeSingle();

      if (isMounted) {
        setIsAdmin(profile?.is_admin || false);
        setCheckingAuth(false);
      }
    };

    checkUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (isMounted) {
        setSession(newSession);
        if (!newSession) setIsAdmin(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Fetch logs via API (Admin Service Role Client on server)
  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        reason: reasonFilter,
        sortOrder,
      });
      if (searchQuery.trim()) {
        params.set("search", searchQuery.trim());
      }

      const { data: { session: current } } = await supabase.auth.getSession();
      const res = await fetch(`/api/manager/style-card-logs?${params.toString()}`, {
        headers: { Authorization: `Bearer ${current?.access_token ?? ""}` },
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || "로그 조회에 실패했습니다.");
      }

      setLogs(data.logs || []);
      setTotalCount(data.totalCount || 0);
      setSelectedIds([]);
    } catch (err: any) {
      console.error("Failed to load style_card_logs from API, attempting fallback:", err);
      // Fallback to client query if needed
      try {
        let query = supabase
          .from("style_card_logs")
          .select("id, user_id, style_photo_url, reason, created_at, profiles(id, nickname, username, gender, ages, style_code, style_photo_url)", {
            count: "exact",
          });

        if (reasonFilter !== "all") {
          query = query.eq("reason", reasonFilter);
        }

        query = query.order("created_at", { ascending: sortOrder === "asc" });

        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;
        const { data: fallbackData, count: fallbackCount, error: fbErr } = await query.range(from, to);

        if (fbErr) throw fbErr;

        setLogs((fallbackData as any) || []);
        setTotalCount(fallbackCount || 0);
        setSelectedIds([]);
      } catch (fallbackErr: any) {
        console.error("Fallback query also failed:", fallbackErr);
        setErrorMsg(err.message || "스타일 카드 변경 로그를 불러오는데 실패했습니다.");
      }
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, reasonFilter, sortOrder, searchQuery]);

  useEffect(() => {
    if (isAdmin) {
      fetchLogs();
    }
  }, [isAdmin, fetchLogs]);

  // Client-side search filtering
  const filteredLogs = useMemo(() => {
    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase().trim();
    return logs.filter((log) => {
      const p = log.profiles;
      const nickname = p?.nickname?.toLowerCase() || "";
      const username = p?.username?.toLowerCase() || "";
      const userId = log.user_id?.toLowerCase() || "";
      const styleCode = p?.style_code?.toLowerCase() || "";
      const reason = log.reason?.toLowerCase() || "";
      const oldUrl = log.style_photo_url?.toLowerCase() || "";
      const newUrl = p?.style_photo_url?.toLowerCase() || "";

      return (
        nickname.includes(q) ||
        username.includes(q) ||
        userId.includes(q) ||
        styleCode.includes(q) ||
        reason.includes(q) ||
        oldUrl.includes(q) ||
        newUrl.includes(q)
      );
    });
  }, [logs, searchQuery]);

  // Total pages
  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  // Copy helper
  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      setToastMsg({ type: "success", text: "클립보드에 복사되었습니다." });
    } catch (e) {
      setToastMsg({ type: "error", text: "복사에 실패했습니다." });
    }
  };

  // Selection toggle
  const toggleSelectAll = () => {
    if (selectedIds.length === filteredLogs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredLogs.map((l) => l.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Delete logs via API
  const handleConfirmDelete = async () => {
    if (deleteModal.ids.length === 0 || isDeleting) return;
    setIsDeleting(true);
    try {
      const { data: { session: current } } = await supabase.auth.getSession();
      const res = await fetch("/api/manager/style-card-logs", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${current?.access_token ?? ""}`,
        },
        body: JSON.stringify({ ids: deleteModal.ids }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "로그 삭제에 실패했습니다.");
      }

      setToastMsg({
        type: "success",
        text: `${deleteModal.ids.length}개의 로그가 성공적으로 삭제되었습니다.`,
      });
      setDeleteModal({ isOpen: false, ids: [] });
      setSelectedIds([]);
      await fetchLogs();
    } catch (err: any) {
      console.error("Delete logs error:", err);
      setToastMsg({
        type: "error",
        text: err.message || "로그 삭제 중 오류가 발생했습니다.",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // CSV Export
  const handleExportCSV = () => {
    if (filteredLogs.length === 0) {
      setToastMsg({ type: "error", text: "내보낼 로그 데이터가 없습니다." });
      return;
    }

    const headers = ["ID", "User ID", "Nickname", "Style Code", "Gender", "Ages", "Old Style Photo URL", "Current Style Photo URL", "Reason", "Created At"];
    const csvRows = [headers.join(",")];

    filteredLogs.forEach((l) => {
      const p = l.profiles;
      const row = [
        l.id,
        `"${l.user_id}"`,
        `"${p?.nickname || ""}"`,
        `"${p?.style_code || ""}"`,
        `"${p?.gender || ""}"`,
        `"${p?.ages || ""}"`,
        `"${l.style_photo_url || ""}"`,
        `"${p?.style_photo_url || ""}"`,
        `"${l.reason}"`,
        `"${l.created_at}"`,
      ];
      csvRows.push(row.join(","));
    });

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `style-card-logs-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setToastMsg({ type: "success", text: "CSV 파일이 다운로드되었습니다." });
  };

  // Date formatter
  const formatDate = (dateStr: string) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    return d.toLocaleString("ko-KR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  };

  const getAgeLabel = (ages?: string | null) => {
    if (!ages) return "-";
    if (ages === "10s" || ages === "25_below" || ages === "25s_below") return "25세 미만";
    if (ages === "20s") return "20대 (구버전)";
    if (ages === "30s" || ages === "25_above" || ages === "25s_above") return "25세 이상";
    if (ages === "40s") return "40대";
    if (ages === "50s_above") return "50대 이상";
    return ages;
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshIcon className="w-8 h-8 animate-spin text-amber-400" />
          <p className="text-zinc-400 text-sm">관리자 권한 확인 중...</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col">
        <NavBar />
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mb-4">
            <CloseIcon className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-white mb-2">접근 권한이 없습니다</h1>
          <p className="text-zinc-400 text-sm max-w-md mb-6">
            이 페이지는 STMX 관리자 계정으로 로그인한 경우에만 접근할 수 있습니다.
          </p>
          <button
            onClick={() => router.push("/manager")}
            className="px-4 py-2 rounded-xl bg-amber-400 text-zinc-950 font-semibold text-sm hover:bg-amber-300 transition-colors"
          >
            관리자 홈으로 이동
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <NavBar />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 transition-all duration-300 border ${
            toastMsg.type === "success"
              ? "bg-emerald-950/90 text-emerald-200 border-emerald-500/30"
              : "bg-red-950/90 text-red-200 border-red-500/30"
          } backdrop-blur-md`}
        >
          {toastMsg.type === "success" ? (
            <CheckIcon className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <CloseIcon className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-medium">{toastMsg.text}</span>
        </div>
      )}

      <main className="flex-1 max-w-[1700px] w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        {/* 상단 헤더 및 브레드크럼 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="p-1.5 rounded-lg bg-amber-400/10 text-amber-400 border border-amber-400/20">
                <HistoryIcon className="w-5 h-5" />
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                스타일 카드 변경 이력 (Style Card Logs)
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-zinc-800 text-zinc-300 text-xs font-mono font-medium border border-zinc-700">
                style_card_logs
              </span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-400">
              사용자 프로필의 <code className="text-amber-300 font-mono">style_photo_url</code>이 변경되거나 업데이트된 모든 이력을 확인하고 관리합니다.
            </p>
          </div>

          {/* 헤더 우측 액션 버튼들 */}
          <div className="flex items-center gap-3 flex-wrap">
            <Link
              href="/manager/assets/style-cards"
              className="px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 font-medium text-xs sm:text-sm flex items-center gap-2 transition-all shadow-sm"
              title="카드 에셋 관리 페이지로 이동"
            >
              <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
              <span>카드 에셋 관리</span>
            </Link>

            <button
              onClick={handleExportCSV}
              disabled={filteredLogs.length === 0}
              className="px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 font-medium text-xs sm:text-sm flex items-center gap-2 transition-all shadow-sm disabled:opacity-50 cursor-pointer"
              title="현재 목록 CSV로 다운로드"
            >
              <DownloadIcon className="w-3.5 h-3.5 text-zinc-400" />
              <span>CSV 다운로드</span>
            </button>

            <button
              onClick={fetchLogs}
              disabled={loading}
              title="새로고침"
              className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-all disabled:opacity-50 cursor-pointer"
            >
              <RefreshIcon className={`w-4 h-4 ${loading ? "animate-spin text-amber-400" : ""}`} />
            </button>
          </div>
        </div>

        {/* 요약 KPI 카드 영역 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-zinc-900/60 p-4 rounded-2xl border border-zinc-800/80 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <HistoryIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-zinc-400 font-medium">총 변경 이력</p>
              <p className="text-2xl font-bold text-white tracking-tight">
                {totalCount.toLocaleString()}<span className="text-sm text-zinc-500 font-normal ml-1">건</span>
              </p>
            </div>
          </div>

          <div className="bg-zinc-900/60 p-4 rounded-2xl border border-zinc-800/80 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <UserIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-zinc-400 font-medium">현재 페이지 항목</p>
              <p className="text-2xl font-bold text-white tracking-tight">
                {filteredLogs.length}<span className="text-sm text-zinc-500 font-normal ml-1">개 / {totalCount}개</span>
              </p>
            </div>
          </div>

          <div className="bg-zinc-900/60 p-4 rounded-2xl border border-zinc-800/80 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <CompareIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-zinc-400 font-medium">최근 변경 기준</p>
              <p className="text-xs font-semibold text-emerald-400 mt-1">
                {logs.length > 0 ? formatDate(logs[0].created_at) : "기록 없음"}
              </p>
            </div>
          </div>
        </div>

        {/* 검색 및 필터 툴바 */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-800/80 backdrop-blur-sm">
          {/* 검색어 입력 */}
          <div className="relative sm:col-span-2">
            <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="닉네임, 유저 ID, 스타일 아이디, 사유 검색..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400/50 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 변경 사유 필터 */}
          <div>
            <select
              value={reasonFilter}
              onChange={(e) => {
                setReasonFilter(e.target.value);
                setPage(1);
              }}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-zinc-300 focus:outline-none focus:border-amber-400/50 transition-colors cursor-pointer"
            >
              <option value="all">모든 변경 사유</option>
              <option value="기사용자 카드 일괄 업데이트">기사용자 카드 일괄 업데이트</option>
              <option value="설문 재측정">설문 재측정</option>
              <option value="어드민 수동 변경">어드민 수동 변경</option>
            </select>
          </div>

          {/* 정렬 순서 및 페이지 크기 */}
          <div className="flex gap-2">
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")}
              className="w-1/2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-zinc-300 focus:outline-none focus:border-amber-400/50 cursor-pointer"
            >
              <option value="desc">최신순</option>
              <option value="asc">과거순</option>
            </select>

            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="w-1/2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-zinc-300 focus:outline-none focus:border-amber-400/50 cursor-pointer"
            >
              <option value={10}>10개씩</option>
              <option value={20}>20개씩</option>
              <option value={50}>50개씩</option>
              <option value={100}>100개씩</option>
            </select>
          </div>
        </div>

        {/* 일괄 선택 액션 바 */}
        {selectedIds.length > 0 && (
          <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 rounded-xl text-xs sm:text-sm">
            <div className="flex items-center gap-2 text-amber-300">
              <CheckIcon className="w-4 h-4" />
              <span><strong>{selectedIds.length}</strong>개 로그 항목이 선택되었습니다.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDeleteModal({ isOpen: true, ids: selectedIds })}
                className="px-3 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40 text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <TrashIcon className="w-3.5 h-3.5" />
                <span>선택 삭제 ({selectedIds.length})</span>
              </button>
              <button
                onClick={() => setSelectedIds([])}
                className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs transition-colors cursor-pointer"
              >
                선택 해제
              </button>
            </div>
          </div>
        )}

        {/* 에러 메시지 */}
        {errorMsg && (
          <div className="bg-red-950/40 border border-red-500/30 text-red-300 p-4 rounded-xl text-xs sm:text-sm">
            {errorMsg}
          </div>
        )}

        {/* 로그 테이블 */}
        <div className="bg-zinc-900/60 rounded-2xl border border-zinc-800/80 overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/80 text-zinc-400 uppercase text-[11px] font-semibold tracking-wider">
                  <th className="py-3.5 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={filteredLogs.length > 0 && selectedIds.length === filteredLogs.length}
                      onChange={toggleSelectAll}
                      className="rounded border-zinc-700 bg-zinc-900 text-amber-400 focus:ring-0 cursor-pointer"
                    />
                  </th>
                  <th className="py-3.5 px-4 w-16 text-center"># ID</th>
                  <th className="py-3.5 px-4 min-w-[180px]">사용자 정보</th>
                  <th className="py-3.5 px-4 min-w-[100px] text-center">스타일 아이디</th>
                  <th className="py-3.5 px-4 min-w-[160px] text-center">변경 전 카드 (Old)</th>
                  <th className="py-3.5 px-3 w-12 text-center">전환</th>
                  <th className="py-3.5 px-4 min-w-[160px] text-center">현재 카드 (Current)</th>
                  <th className="py-3.5 px-4 min-w-[140px]">변경 사유</th>
                  <th className="py-3.5 px-4 min-w-[160px]">변경 일시</th>
                  <th className="py-3.5 px-4 w-24 text-center">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-16 text-center text-zinc-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshIcon className="w-6 h-6 animate-spin text-amber-400" />
                        <span>로그를 불러오는 중입니다...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-16 text-center text-zinc-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <HistoryIcon className="w-8 h-8 text-zinc-600" />
                        <span className="text-zinc-400 font-medium">기록된 스타일 카드 변경 로그가 없습니다.</span>
                        {searchQuery && (
                          <span className="text-xs text-zinc-600">검색 조건에 맞는 로그가 없습니다.</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => {
                    const p = log.profiles;
                    const oldUrl = log.style_photo_url;
                    const currentUrl = p?.style_photo_url;
                    const isSelected = selectedIds.includes(log.id);

                    return (
                      <tr
                        key={log.id}
                        className={`hover:bg-zinc-800/40 transition-colors ${
                          isSelected ? "bg-amber-500/5" : ""
                        }`}
                      >
                        {/* 체크박스 */}
                        <td className="py-3.5 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(log.id)}
                            className="rounded border-zinc-700 bg-zinc-900 text-amber-400 focus:ring-0 cursor-pointer"
                          />
                        </td>

                        {/* ID */}
                        <td className="py-3.5 px-4 text-center font-mono text-xs text-zinc-500">
                          {log.id}
                        </td>

                        {/* 사용자 정보 */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-white">
                                {p?.nickname || p?.username || "이름 없음"}
                              </span>
                              {p?.gender && (
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-medium ${
                                    p.gender === "female"
                                      ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                                      : "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                                  }`}
                                >
                                  {p.gender === "female" ? "여성" : "남성"}
                                </span>
                              )}
                              {p?.ages && (
                                <span className="px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-400 border border-zinc-700 text-[10px]">
                                  {getAgeLabel(p.ages)}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 font-mono">
                              <span>{log.user_id.slice(0, 8)}...{log.user_id.slice(-4)}</span>
                              <button
                                onClick={() => handleCopy(log.user_id, `user-${log.id}`)}
                                title="사용자 ID 전체 복사"
                                className="text-zinc-500 hover:text-zinc-300 p-0.5"
                              >
                                {copiedId === `user-${log.id}` ? (
                                  <CheckIcon className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <CopyIcon className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          </div>
                        </td>

                        {/* 스타일 아이디 */}
                        <td className="py-3.5 px-4 text-center">
                          {p?.style_code ? (
                            <span className="px-2.5 py-1 rounded-lg bg-amber-400/10 text-amber-300 font-mono font-bold text-xs border border-amber-400/20">
                              {p.style_code}
                            </span>
                          ) : (
                            <span className="text-zinc-600 text-xs">-</span>
                          )}
                        </td>

                        {/* 변경 전 카드 (Old) */}
                        <td className="py-3.5 px-4 text-center">
                          {oldUrl ? (
                            <div className="inline-flex items-center gap-2 bg-zinc-950 p-1.5 rounded-xl border border-zinc-800">
                              <button
                                onClick={() => setPreviewLog(log)}
                                className="relative w-12 h-16 rounded-lg overflow-hidden bg-zinc-900 border border-zinc-700 group hover:border-amber-400 transition-all cursor-pointer"
                                title="클릭하여 크게 비교보기"
                              >
                                <img
                                  src={oldUrl}
                                  alt="변경 전 카드"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                  loading="lazy"
                                />
                              </button>
                              <div className="flex flex-col items-start gap-1 text-[11px]">
                                <span className="text-zinc-400 font-medium">변경 전</span>
                                <button
                                  onClick={() => handleCopy(oldUrl, `old-${log.id}`)}
                                  className="flex items-center gap-1 text-zinc-500 hover:text-zinc-300 text-[10px]"
                                  title="URL 복사"
                                >
                                  {copiedId === `old-${log.id}` ? (
                                    <CheckIcon className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <CopyIcon className="w-3 h-3" />
                                  )}
                                  <span>URL</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="text-zinc-500 text-xs italic">없음 (Null)</span>
                          )}
                        </td>

                        {/* 전환 아이콘 */}
                        <td className="py-3.5 px-3 text-center">
                          <ArrowRightIcon className="w-4 h-4 text-amber-400 mx-auto" />
                        </td>

                        {/* 현재 카드 (Current) */}
                        <td className="py-3.5 px-4 text-center">
                          {currentUrl ? (
                            <div className="inline-flex items-center gap-2 bg-zinc-950 p-1.5 rounded-xl border border-zinc-800">
                              <button
                                onClick={() => setPreviewLog(log)}
                                className="relative w-12 h-16 rounded-lg overflow-hidden bg-zinc-900 border border-zinc-700 group hover:border-amber-400 transition-all cursor-pointer"
                                title="클릭하여 크게 비교보기"
                              >
                                <img
                                  src={currentUrl}
                                  alt="현재 카드"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                  loading="lazy"
                                />
                              </button>
                              <div className="flex flex-col items-start gap-1 text-[11px]">
                                <span className="text-amber-400 font-medium">현재 적용</span>
                                <button
                                  onClick={() => handleCopy(currentUrl, `cur-${log.id}`)}
                                  className="flex items-center gap-1 text-zinc-500 hover:text-zinc-300 text-[10px]"
                                  title="URL 복사"
                                >
                                  {copiedId === `cur-${log.id}` ? (
                                    <CheckIcon className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <CopyIcon className="w-3 h-3" />
                                  )}
                                  <span>URL</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="text-zinc-500 text-xs italic">없음</span>
                          )}
                        </td>

                        {/* 변경 사유 */}
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-1 rounded-lg bg-zinc-800/80 text-zinc-300 border border-zinc-700 text-xs font-medium">
                            {log.reason}
                          </span>
                        </td>

                        {/* 변경 일시 */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col text-xs text-zinc-400 font-mono">
                            <span className="text-zinc-200">{formatDate(log.created_at)}</span>
                          </div>
                        </td>

                        {/* 관리 액션 */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => setPreviewLog(log)}
                              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                              title="비교 상세 모달 열기"
                            >
                              <CompareIcon className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteModal({ isOpen: true, ids: [log.id] })}
                              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-red-500/20 text-zinc-400 hover:text-red-300 transition-colors cursor-pointer"
                              title="로그 삭제"
                            >
                              <TrashIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 하단 페이지네이션 바 */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t border-zinc-800 bg-zinc-950/60 text-xs text-zinc-400">
            <div>
              <span>총 <strong className="text-white">{totalCount}</strong>건 중</span>{" "}
              <span>{Math.min((page - 1) * pageSize + 1, totalCount)} - {Math.min(page * pageSize, totalCount)} 표시</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 disabled:opacity-40 transition-colors cursor-pointer"
                title="이전 페이지"
              >
                <ChevronLeftIcon className="w-4 h-4" />
              </button>

              <span className="px-3 py-1 bg-zinc-900 border border-zinc-800 rounded-xl text-white font-mono">
                {page} / {totalPages}
              </span>

              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 disabled:opacity-40 transition-colors cursor-pointer"
                title="다음 페이지"
              >
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* 카드 비교 상세 모달 (Preview Modal) */}
      {previewLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col gap-5 relative max-h-[90vh] overflow-y-auto">
            {/* 닫기 버튼 */}
            <button
              onClick={() => setPreviewLog(null)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <CloseIcon className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
              <CompareIcon className="w-5 h-5 text-amber-400" />
              <h3 className="text-lg font-bold text-white">스타일 카드 변경 비교 (Log #{previewLog.id})</h3>
            </div>

            {/* 사용자 상세 정보 */}
            <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-zinc-500 block">닉네임</span>
                <span className="text-white font-semibold">{previewLog.profiles?.nickname || "없음"}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">스타일 아이디</span>
                <span className="text-amber-400 font-mono font-bold">{previewLog.profiles?.style_code || "-"}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">성별 / 연령</span>
                <span className="text-zinc-300">
                  {previewLog.profiles?.gender === "female" ? "여성" : "남성"} / {getAgeLabel(previewLog.profiles?.ages)}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 block">변경 일시</span>
                <span className="text-zinc-300 font-mono">{formatDate(previewLog.created_at)}</span>
              </div>
              <div className="col-span-2 sm:col-span-4">
                <span className="text-zinc-500 block">변경 사유</span>
                <span className="text-amber-300 font-medium">{previewLog.reason}</span>
              </div>
            </div>

            {/* Before vs After 이미지 비교 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Before */}
              <div className="flex flex-col items-center bg-zinc-950 p-4 rounded-2xl border border-zinc-800 gap-3">
                <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  변경 전 카드 (Old)
                </span>
                <div className="w-48 h-64 rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 shadow-lg flex items-center justify-center">
                  {previewLog.style_photo_url ? (
                    <img
                      src={previewLog.style_photo_url}
                      alt="변경 전"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-zinc-600 text-xs italic">이미지 없음</span>
                  )}
                </div>
                {previewLog.style_photo_url && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopy(previewLog.style_photo_url!, "modal-old")}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CopyIcon className="w-3.5 h-3.5" />
                      <span>URL 복사</span>
                    </button>
                    <a
                      href={previewLog.style_photo_url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 transition-colors"
                      title="새 창에서 열기"
                    >
                      <ExternalLinkIcon className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              {/* After */}
              <div className="flex flex-col items-center bg-zinc-950 p-4 rounded-2xl border border-amber-500/30 gap-3">
                <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                  현재 적용 카드 (Current)
                </span>
                <div className="w-48 h-64 rounded-xl overflow-hidden bg-zinc-900 border border-amber-400/40 shadow-lg flex items-center justify-center">
                  {previewLog.profiles?.style_photo_url ? (
                    <img
                      src={previewLog.profiles.style_photo_url}
                      alt="현재 적용"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-zinc-600 text-xs italic">이미지 없음</span>
                  )}
                </div>
                {previewLog.profiles?.style_photo_url && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopy(previewLog.profiles!.style_photo_url!, "modal-cur")}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-xs text-amber-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CopyIcon className="w-3.5 h-3.5" />
                      <span>URL 복사</span>
                    </button>
                    <a
                      href={previewLog.profiles.style_photo_url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 transition-colors"
                      title="새 창에서 열기"
                    >
                      <ExternalLinkIcon className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setPreviewLog(null)}
                className="px-5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 삭제 확인 모달 */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20">
                <TrashIcon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">로그 삭제 확인</h3>
            </div>

            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
              선택한 <strong>{deleteModal.ids.length}개</strong>의 스타일 카드 변경 로그를 영구히 삭제하시겠습니까?
              <br />
              <span className="text-zinc-500 text-xs mt-1 block">
                (이 작업은 취소할 수 없으며 데이터베이스에서 완전히 제거됩니다.)
              </span>
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setDeleteModal({ isOpen: false, ids: [] })}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-lg shadow-red-950/50"
              >
                {isDeleting && <RefreshIcon className="w-3.5 h-3.5 animate-spin" />}
                <span>{isDeleting ? "삭제 중..." : "확인 및 삭제"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
