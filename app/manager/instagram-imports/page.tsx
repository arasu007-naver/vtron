"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Link2,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Search,
  Unlink,
} from "lucide-react";

import ManagerNav from "@/components/manager/ManagerNav";
import { authFetch } from "@/lib/auth-client";
import { supabase } from "@/lib/manager/browser-supabase";

/**
 * Instagram-to-LOOX v3.0 운영자 화면 (/manager/instagram-imports)
 *
 * - 탭 1: 연결된 인스타그램 계정 (`profile_instagram_links` + `profiles`) 및 운영자 Unlink
 * - 탭 2: 가져오기 작업 (`instagram_import_jobs`) 목록, 항목별 drill-down(11개 사유 코드 + publishedAtQuality),
 *         실패 작업 1-click Requeue (`/api/manager/instagram-imports/requeue`)
 * - 외부 링크: `https://archive.stmx.ai/admin`
 */

type TabKey = "links" | "jobs";
type JobStatus = "running" | "completed" | "failed";
type JobTrigger = "manual" | "auto";
type PublishedAtQuality = "exact" | "no_offset" | "coarse";

type InstagramImportReason =
  | "not_stored"
  | "no_media"
  | "caption_truncated"
  | "video_trimmed"
  | "extra_video"
  | "over_limit"
  | "too_short"
  | "too_long"
  | "too_large"
  | "duration_unknown"
  | "save_failed";

interface ProfileSummary {
  id: string;
  nickname: string | null;
  avatar_url: string | null;
  style_code: string | null;
  is_admin: boolean | null;
}

interface ProfileInstagramLink {
  profile_id: string;
  archive_account_id: string;
  instagram_user_id: string;
  username: string;
  linked_at: string;
}

interface RawImportItem {
  archivePostId?: string;
  archive_post_id?: string;
  instagramMediaId?: string | null;
  instagram_media_id?: string | null;
  postId?: string | null;
  post_id?: string | null;
  status?: string;
  outcome?: string;
  reason?: string | null;
  reasons?: string[];
  publishedAtQuality?: string | null;
  published_at_quality?: string | null;
  publishedAt?: string | null;
  published_at?: string | null;
  mediaType?: string | null;
  media_type?: string | null;
  permalink?: string | null;
  error?: string | null;
}

interface NormalizedImportItem {
  archivePostId: string;
  instagramMediaId: string | null;
  postId: string | null;
  status: string;
  reasons: string[];
  publishedAtQuality: string | null;
  publishedAt: string | null;
  mediaType: string | null;
  permalink: string | null;
  error: string | null;
}

interface InstagramImportJob {
  id: string;
  profile_id: string;
  archive_account_id: string;
  trigger: JobTrigger;
  status: JobStatus;
  total_count: number;
  processed_count: number;
  imported_count: number;
  skipped_count: number;
  items: RawImportItem[] | null;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

const ARCHIVE_ADMIN_URL = "https://archive.stmx.ai/admin";

const REASON_META: Record<
  InstagramImportReason,
  { label: string; severity: "skip" | "warn" | "error" }
> = {
  not_stored: { label: "미디어 미저장", severity: "skip" },
  no_media: { label: "미디어 없음", severity: "skip" },
  caption_truncated: { label: "캡션 잘림", severity: "warn" },
  video_trimmed: { label: "동영상 60초 트림", severity: "warn" },
  extra_video: { label: "추가 동영상 제외", severity: "warn" },
  over_limit: { label: "이미지 수 초과 제외", severity: "warn" },
  too_short: { label: "동영상 3초 미만", severity: "skip" },
  too_long: { label: "동영상 180초 초과", severity: "skip" },
  too_large: { label: "파일 500MB 초과", severity: "skip" },
  duration_unknown: { label: "동영상 길이 판별 불가", severity: "skip" },
  save_failed: { label: "저장 실패", severity: "error" },
};

const QUALITY_META: Record<PublishedAtQuality, { label: string; className: string }> = {
  exact: {
    label: "exact",
    className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  no_offset: {
    label: "no_offset",
    className: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  coarse: {
    label: "coarse",
    className: "bg-zinc-800 text-zinc-300 border-zinc-700",
  },
};

function normalizeItems(items: RawImportItem[] | null | undefined): NormalizedImportItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((raw, idx) => {
    const reasons: string[] = [];
    if (Array.isArray(raw.reasons)) {
      for (const r of raw.reasons) {
        if (typeof r === "string" && r.trim()) reasons.push(r.trim());
      }
    }
    if (typeof raw.reason === "string" && raw.reason.trim() && !reasons.includes(raw.reason.trim())) {
      reasons.push(raw.reason.trim());
    }
    return {
      archivePostId: raw.archivePostId ?? raw.archive_post_id ?? `item-${idx + 1}`,
      instagramMediaId: raw.instagramMediaId ?? raw.instagram_media_id ?? null,
      postId: raw.postId ?? raw.post_id ?? null,
      status: raw.status ?? raw.outcome ?? (raw.postId || raw.post_id ? "imported" : "skipped"),
      reasons,
      publishedAtQuality: raw.publishedAtQuality ?? raw.published_at_quality ?? null,
      publishedAt: raw.publishedAt ?? raw.published_at ?? null,
      mediaType: raw.mediaType ?? raw.media_type ?? null,
      permalink: raw.permalink ?? null,
      error: raw.error ?? null,
    };
  });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ko-KR");
}

function formatDuration(startedAt: string, finishedAt: string | null): string {
  if (!finishedAt) return "진행 중";
  const ms = Date.parse(finishedAt) - Date.parse(startedAt);
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}초`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}분 ${s}초`;
}

function reasonBadgeClass(reason: string): string {
  const meta = REASON_META[reason as InstagramImportReason];
  if (!meta) return "bg-zinc-800 text-zinc-300 border-zinc-700";
  if (meta.severity === "error") return "bg-red-500/15 text-red-300 border-red-500/30";
  if (meta.severity === "warn") return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  return "bg-sky-500/15 text-sky-300 border-sky-500/30";
}

function statusBadge(status: JobStatus) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-semibold">
        <CheckCircle2 className="w-3 h-3" />
        완료
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 text-red-300 border border-red-500/30 px-2 py-0.5 text-[11px] font-semibold">
        <AlertCircle className="w-3 h-3" />
        실패
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold">
      <Clock className="w-3 h-3 animate-pulse" />
      진행 중
    </span>
  );
}

function triggerBadge(trigger: JobTrigger) {
  if (trigger === "auto") {
    return (
      <span className="inline-flex items-center rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
        auto
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-[#FAEA4C]/15 text-[#FAEA4C] border border-[#FAEA4C]/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
      manual
    </span>
  );
}

export default function InstagramImportsManagerPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("jobs");

  const [links, setLinks] = useState<ProfileInstagramLink[]>([]);
  const [jobs, setJobs] = useState<InstagramImportJob[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, ProfileSummary>>({});
  const [importedCountsByProfile, setImportedCountsByProfile] = useState<Record<string, number>>({});

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | JobStatus>("all");
  const [triggerFilter, setTriggerFilter] = useState<"all" | JobTrigger>("all");

  const [expandedJobIds, setExpandedJobIds] = useState<Record<string, boolean>>({});
  const [unlinkingProfileId, setUnlinkingProfileId] = useState<string | null>(null);
  const [requeueingJobId, setRequeueingJobId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [linksRes, jobsRes, importsRes] = await Promise.all([
        supabase
          .from("profile_instagram_links")
          .select("profile_id, archive_account_id, instagram_user_id, username, linked_at")
          .order("linked_at", { ascending: false })
          .limit(200),
        supabase
          .from("instagram_import_jobs")
          .select(
            "id, profile_id, archive_account_id, trigger, status, total_count, processed_count, imported_count, skipped_count, items, error_message, started_at, finished_at"
          )
          .order("started_at", { ascending: false })
          .limit(100),
        supabase
          .from("instagram_post_imports")
          .select("profile_id")
          .limit(5000),
      ]);

      if (linksRes.error) throw new Error(`연결 계정 조회 실패: ${linksRes.error.message}`);
      if (jobsRes.error) throw new Error(`가져오기 작업 조회 실패: ${jobsRes.error.message}`);

      const linkRows = (linksRes.data ?? []) as ProfileInstagramLink[];
      const jobRows = (jobsRes.data ?? []) as InstagramImportJob[];

      const countMap: Record<string, number> = {};
      if (!importsRes.error && Array.isArray(importsRes.data)) {
        for (const row of importsRes.data as { profile_id: string }[]) {
          countMap[row.profile_id] = (countMap[row.profile_id] ?? 0) + 1;
        }
      }

      const profileIds = Array.from(
        new Set([
          ...linkRows.map((l) => l.profile_id),
          ...jobRows.map((j) => j.profile_id),
        ])
      );

      const profileMap: Record<string, ProfileSummary> = {};
      if (profileIds.length > 0) {
        const profilesRes = await supabase
          .from("profiles")
          .select("id, nickname, avatar_url, style_code, is_admin")
          .in("id", profileIds);
        if (!profilesRes.error && Array.isArray(profilesRes.data)) {
          for (const p of profilesRes.data as ProfileSummary[]) {
            profileMap[p.id] = p;
          }
        }
      }

      setLinks(linkRows);
      setJobs(jobRows);
      setProfilesById(profileMap);
      setImportedCountsByProfile(countMap);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "데이터를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const linksByProfileId = useMemo(() => {
    const map: Record<string, ProfileInstagramLink> = {};
    for (const link of links) map[link.profile_id] = link;
    return map;
  }, [links]);

  const handleUnlink = async (link: ProfileInstagramLink) => {
    const profile = profilesById[link.profile_id];
    const displayName = profile?.nickname || link.profile_id;
    const confirmed = window.confirm(
      `${displayName} 프로필과 인스타그램 @${link.username} 연결을 해제할까요?\n(이미 가져온 LOOX 게시물은 삭제되지 않으며, 사용자가 다시 연결할 수 있습니다.)`
    );
    if (!confirmed) return;

    setUnlinkingProfileId(link.profile_id);
    setNotice(null);
    try {
      const { error } = await supabase
        .from("profile_instagram_links")
        .delete()
        .eq("profile_id", link.profile_id);

      if (error) throw new Error(error.message);

      setLinks((prev) => prev.filter((item) => item.profile_id !== link.profile_id));
      setNotice({
        kind: "ok",
        text: `${displayName} 프로필의 @${link.username} 연결을 해제했습니다.`,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? `연결 해제 실패: ${err.message}` : "연결 해제에 실패했습니다.",
      });
    } finally {
      setUnlinkingProfileId(null);
    }
  };

  const handleRequeue = async (job: InstagramImportJob) => {
    const confirmed = window.confirm(
      `실패한 작업(${job.id.slice(0, 8)}…)을 재시도할까요?\n새 manual 가져오기 작업을 생성하고 instagram_archive.jobs 큐에 등록합니다.`
    );
    if (!confirmed) return;

    setRequeueingJobId(job.id);
    setNotice(null);
    try {
      const res = await authFetch("/api/manager/instagram-imports/requeue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `재시도 요청 실패 (${res.status})`);
      }

      setNotice({
        kind: "ok",
        text: `재시도 작업(${json.job?.id ? String(json.job.id).slice(0, 8) : "생성됨"})을 큐에 등록했습니다.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "재시도에 실패했습니다.",
      });
    } finally {
      setRequeueingJobId(null);
    }
  };

  const toggleExpandJob = (jobId: string) => {
    setExpandedJobIds((prev) => ({ ...prev, [jobId]: !prev[jobId] }));
  };

  const q = search.trim().toLowerCase();

  const filteredLinks = useMemo(() => {
    if (!q) return links;
    return links.filter((link) => {
      const profile = profilesById[link.profile_id];
      return [
        link.username,
        link.instagram_user_id,
        link.profile_id,
        link.archive_account_id,
        profile?.nickname,
        profile?.style_code,
      ].some((v) => v?.toLowerCase().includes(q));
    });
  }, [links, profilesById, q]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (statusFilter !== "all" && job.status !== statusFilter) return false;
      if (triggerFilter !== "all" && job.trigger !== triggerFilter) return false;
      if (!q) return true;
      const profile = profilesById[job.profile_id];
      const link = linksByProfileId[job.profile_id];
      return [
        job.id,
        job.profile_id,
        job.archive_account_id,
        job.error_message,
        profile?.nickname,
        link?.username,
      ].some((v) => v?.toLowerCase().includes(q));
    });
  }, [jobs, statusFilter, triggerFilter, q, profilesById, linksByProfileId]);

  const jobStats = useMemo(() => {
    let running = 0;
    let completed = 0;
    let failed = 0;
    for (const j of jobs) {
      if (j.status === "running") running += 1;
      else if (j.status === "completed") completed += 1;
      else if (j.status === "failed") failed += 1;
    }
    return { running, completed, failed };
  }, [jobs]);

  return (
    <div className="flex flex-col bg-zinc-950 text-white min-h-screen">
      <ManagerNav />

      <div className="flex-grow p-6 flex flex-col max-w-7xl w-full mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-800 mb-6">
          <div>
            <h2 className="text-xl font-bold">Instagram Imports</h2>
            <p className="text-xs text-zinc-400 mt-1">
              인스타그램-LOOX 연결 계정 관리, 가져오기 작업 모니터링 및 실패 작업 재시도
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={ARCHIVE_ADMIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-semibold text-zinc-200 hover:border-[#FAEA4C] hover:text-[#FAEA4C] transition-colors"
            >
              <span>archive.stmx.ai/admin</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => loadAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#FAEA4C] text-[#121318] text-xs font-bold hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer disabled:opacity-40"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>새로고침</span>
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[11px] text-zinc-400">연결된 계정</div>
            <div className="text-2xl font-bold text-[#FAEA4C] mt-1">{links.length}</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[11px] text-zinc-400">진행 중 작업</div>
            <div className="text-2xl font-bold text-amber-300 mt-1">{jobStats.running}</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[11px] text-zinc-400">완료 작업</div>
            <div className="text-2xl font-bold text-emerald-300 mt-1">{jobStats.completed}</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[11px] text-zinc-400">실패 작업</div>
            <div className="text-2xl font-bold text-red-300 mt-1">{jobStats.failed}</div>
          </div>
        </div>

        {/* Feedback Notice */}
        {notice && (
          <div
            className={`mb-4 rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
              notice.kind === "ok"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-red-500/10 border-red-500/30 text-red-300"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {loadError && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {loadError}
          </div>
        )}

        {/* Tabs & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div className="inline-flex rounded-xl bg-zinc-900 border border-zinc-800 p-1 w-fit">
            <button
              type="button"
              onClick={() => setActiveTab("jobs")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === "jobs"
                  ? "bg-[#FAEA4C] text-[#121318]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>가져오기 작업 ({jobs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("links")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === "links"
                  ? "bg-[#FAEA4C] text-[#121318]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>연결된 계정 ({links.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "jobs" && (
              <>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | JobStatus)}
                  className="h-9 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 text-xs text-zinc-200 outline-none focus:border-zinc-600"
                >
                  <option value="all">상태: 전체</option>
                  <option value="running">진행 중 (running)</option>
                  <option value="completed">완료 (completed)</option>
                  <option value="failed">실패 (failed)</option>
                </select>

                <select
                  value={triggerFilter}
                  onChange={(e) => setTriggerFilter(e.target.value as "all" | JobTrigger)}
                  className="h-9 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 text-xs text-zinc-200 outline-none focus:border-zinc-600"
                >
                  <option value="all">트리거: 전체</option>
                  <option value="manual">수동 (manual)</option>
                  <option value="auto">자동 (auto)</option>
                </select>
              </>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="닉네임 · @username · UUID 검색"
                className="h-9 w-64 rounded-lg bg-zinc-900 border border-zinc-800 pl-8 pr-3 text-xs outline-none focus:border-zinc-600"
              />
            </div>
          </div>
        </div>

        {/* Tab 1: Linked Instagram Accounts */}
        {activeTab === "links" && (
          <div className="rounded-xl border border-zinc-800 overflow-x-auto bg-zinc-900/30">
            <table className="w-full text-xs">
              <thead className="bg-zinc-900 text-zinc-400">
                <tr>
                  <th className="text-left font-medium px-4 py-3">프로필</th>
                  <th className="text-left font-medium px-4 py-3">인스타그램 계정</th>
                  <th className="text-left font-medium px-4 py-3">Archive Account ID</th>
                  <th className="text-left font-medium px-4 py-3">가져온 게시물</th>
                  <th className="text-left font-medium px-4 py-3">연결 시각</th>
                  <th className="text-right font-medium px-4 py-3">작업</th>
                </tr>
              </thead>
              <tbody>
                {loading && links.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-zinc-500 animate-pulse">
                      연결된 계정을 불러오는 중...
                    </td>
                  </tr>
                ) : filteredLinks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-zinc-500">
                      {q ? "검색 결과가 없습니다." : "연결된 인스타그램 계정이 없습니다."}
                    </td>
                  </tr>
                ) : (
                  filteredLinks.map((link) => {
                    const profile = profilesById[link.profile_id];
                    const importedCount = importedCountsByProfile[link.profile_id] ?? 0;
                    return (
                      <tr key={link.profile_id} className="border-t border-zinc-800/80 hover:bg-zinc-900/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full overflow-hidden bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0">
                              {profile?.avatar_url ? (
                                <img
                                  src={profile.avatar_url}
                                  alt={profile.nickname || "Profile"}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[11px] font-bold text-zinc-400">
                                  {(profile?.nickname || "?").slice(0, 1).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-white">
                                  {profile?.nickname || "이름 미지정"}
                                </span>
                                {profile?.style_code && (
                                  <span className="bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.2 rounded">
                                    {profile.style_code}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-zinc-500 font-mono">
                                {link.profile_id}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-white">@{link.username}</div>
                          <div className="text-[11px] text-zinc-500 font-mono">
                            IG ID: {link.instagram_user_id}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                          {link.archive_account_id}
                        </td>
                        <td className="px-4 py-3 font-semibold text-zinc-200">
                          {importedCount.toLocaleString("ko-KR")}건
                        </td>
                        <td className="px-4 py-3 text-zinc-400 font-mono text-[11px]">
                          {formatDateTime(link.linked_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleUnlink(link)}
                            disabled={unlinkingProfileId === link.profile_id}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer disabled:opacity-40"
                          >
                            <Unlink className="w-3 h-3" />
                            <span>
                              {unlinkingProfileId === link.profile_id ? "해제 중..." : "연결 해제"}
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Import Jobs */}
        {activeTab === "jobs" && (
          <div className="rounded-xl border border-zinc-800 overflow-x-auto bg-zinc-900/30">
            <table className="w-full text-xs">
              <thead className="bg-zinc-900 text-zinc-400">
                <tr>
                  <th className="w-8 px-3 py-3" />
                  <th className="text-left font-medium px-3 py-3">트리거 / 상태</th>
                  <th className="text-left font-medium px-3 py-3">프로필 / 계정</th>
                  <th className="text-left font-medium px-3 py-3">결과 (가져옴 / 전체 · 건너뜀)</th>
                  <th className="text-left font-medium px-3 py-3">시작 · 소요</th>
                  <th className="text-left font-medium px-3 py-3">오류</th>
                  <th className="text-right font-medium px-4 py-3">작업</th>
                </tr>
              </thead>
              <tbody>
                {loading && jobs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-zinc-500 animate-pulse">
                      가져오기 작업을 불러오는 중...
                    </td>
                  </tr>
                ) : filteredJobs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-zinc-500">
                      {q || statusFilter !== "all" || triggerFilter !== "all"
                        ? "조건에 맞는 작업이 없습니다."
                        : "아직 가져오기 작업이 없습니다."}
                    </td>
                  </tr>
                ) : (
                  filteredJobs.map((job) => {
                    const profile = profilesById[job.profile_id];
                    const link = linksByProfileId[job.profile_id];
                    const items = normalizeItems(job.items);
                    const isExpanded = Boolean(expandedJobIds[job.id]);

                    const reasonCounts: Record<string, number> = {};
                    for (const item of items) {
                      for (const r of item.reasons) {
                        reasonCounts[r] = (reasonCounts[r] ?? 0) + 1;
                      }
                    }

                    return (
                      <React.Fragment key={job.id}>
                        <tr className="border-t border-zinc-800/80 hover:bg-zinc-900/50">
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              onClick={() => toggleExpandJob(job.id)}
                              className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                              title={isExpanded ? "항목 접기" : "항목 상세 펼치기"}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {triggerBadge(job.trigger)}
                              {statusBadge(job.status)}
                            </div>
                            <div className="text-[10px] text-zinc-500 font-mono mt-1">
                              {job.id.slice(0, 8)}…
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-white">
                              {profile?.nickname || "이름 미지정"}
                              {link?.username ? (
                                <span className="ml-1.5 text-zinc-400 font-normal">
                                  @{link.username}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[10px] text-zinc-500 font-mono mt-0.5">
                              UID: {job.profile_id}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-emerald-300">
                                {job.imported_count} / {job.total_count}
                              </span>
                              <span className="text-zinc-500">·</span>
                              <span className="text-zinc-300">건너뜀 {job.skipped_count}</span>
                              {job.status === "running" && (
                                <span className="text-[11px] text-amber-300">
                                  (처리 {job.processed_count})
                                </span>
                              )}
                            </div>
                            {items.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleExpandJob(job.id)}
                                className="text-[11px] text-zinc-400 hover:text-[#FAEA4C] mt-0.5 cursor-pointer"
                              >
                                항목 상세 {items.length}건 {isExpanded ? "접기" : "보기"}
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-mono text-[11px] text-zinc-300">
                              {formatDateTime(job.started_at)}
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-0.5">
                              {formatDuration(job.started_at, job.finished_at)}
                            </div>
                          </td>
                          <td className="px-3 py-3 max-w-xs">
                            {job.error_message ? (
                              <p className="text-[11px] text-red-300 break-words line-clamp-2" title={job.error_message}>
                                {job.error_message}
                              </p>
                            ) : (
                              <span className="text-zinc-600">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {job.status === "failed" ? (
                              <button
                                type="button"
                                onClick={() => handleRequeue(job)}
                                disabled={requeueingJobId === job.id}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#FAEA4C] text-[#121318] px-2.5 py-1.5 text-[11px] font-bold hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer disabled:opacity-40"
                              >
                                <RotateCcw
                                  className={`w-3 h-3 ${requeueingJobId === job.id ? "animate-spin" : ""}`}
                                />
                                <span>
                                  {requeueingJobId === job.id ? "재시도 중..." : "Requeue / Retry"}
                                </span>
                              </button>
                            ) : (
                              <span className="text-zinc-600 text-[11px]">—</span>
                            )}
                          </td>
                        </tr>

                        {/* Expandable per-post items[] drill-down */}
                        {isExpanded && (
                          <tr className="border-t border-zinc-800/60 bg-zinc-950/80">
                            <td colSpan={7} className="px-6 py-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                <div className="text-[11px] text-zinc-400 font-mono">
                                  Job ID: {job.id} · Archive Account: {job.archive_account_id}
                                </div>
                                {Object.keys(reasonCounts).length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {Object.entries(reasonCounts).map(([code, cnt]) => {
                                      const meta = REASON_META[code as InstagramImportReason];
                                      return (
                                        <span
                                          key={code}
                                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium ${reasonBadgeClass(code)}`}
                                        >
                                          <span>{meta ? `${meta.label} (${code})` : code}</span>
                                          <span className="font-bold">×{cnt}</span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {items.length === 0 ? (
                                <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 px-4 py-6 text-center text-xs text-zinc-500">
                                  기록된 개별 게시물 항목(`items[]`)이 없습니다.
                                </div>
                              ) : (
                                <div className="rounded-lg border border-zinc-800 overflow-x-auto">
                                  <table className="w-full text-[11px]">
                                    <thead className="bg-zinc-900/80 text-zinc-400">
                                      <tr>
                                        <th className="text-left font-medium px-3 py-2">Archive Post / IG Media</th>
                                        <th className="text-left font-medium px-3 py-2">결과</th>
                                        <th className="text-left font-medium px-3 py-2">사유 코드 (Reasons)</th>
                                        <th className="text-left font-medium px-3 py-2">publishedAtQuality</th>
                                        <th className="text-left font-medium px-3 py-2">LOOX Post ID</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {items.map((item, idx) => {
                                        const qualityMeta = item.publishedAtQuality
                                          ? QUALITY_META[item.publishedAtQuality as PublishedAtQuality]
                                          : undefined;
                                        return (
                                          <tr
                                            key={`${item.archivePostId}-${idx}`}
                                            className="border-t border-zinc-800/70"
                                          >
                                            <td className="px-3 py-2 font-mono text-zinc-300">
                                              <div>{item.archivePostId}</div>
                                              {item.instagramMediaId && (
                                                <div className="text-[10px] text-zinc-500">
                                                  media: {item.instagramMediaId}
                                                </div>
                                              )}
                                              {item.permalink && (
                                                <a
                                                  href={item.permalink}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="inline-flex items-center gap-1 text-[10px] text-sky-400 hover:underline mt-0.5"
                                                >
                                                  <span>Instagram</span>
                                                  <ExternalLink className="w-2.5 h-2.5" />
                                                </a>
                                              )}
                                            </td>
                                            <td className="px-3 py-2">
                                              <span
                                                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                  item.status === "imported"
                                                    ? "bg-emerald-500/15 text-emerald-300"
                                                    : item.status === "failed"
                                                      ? "bg-red-500/15 text-red-300"
                                                      : "bg-zinc-800 text-zinc-300"
                                                }`}
                                              >
                                                {item.status}
                                              </span>
                                            </td>
                                            <td className="px-3 py-2">
                                              {item.reasons.length > 0 ? (
                                                <div className="flex flex-wrap gap-1">
                                                  {item.reasons.map((code) => {
                                                    const meta =
                                                      REASON_META[code as InstagramImportReason];
                                                    return (
                                                      <span
                                                        key={code}
                                                        className={`inline-block rounded border px-1.5 py-0.5 text-[10px] ${reasonBadgeClass(code)}`}
                                                      >
                                                        {meta ? `${meta.label} (${code})` : code}
                                                      </span>
                                                    );
                                                  })}
                                                </div>
                                              ) : (
                                                <span className="text-zinc-600">—</span>
                                              )}
                                              {item.error && (
                                                <div className="text-[10px] text-red-300 mt-1 break-words">
                                                  {item.error}
                                                </div>
                                              )}
                                            </td>
                                            <td className="px-3 py-2">
                                              {item.publishedAtQuality ? (
                                                <span
                                                  className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-mono ${
                                                    qualityMeta?.className ??
                                                    "bg-zinc-800 text-zinc-300 border-zinc-700"
                                                  }`}
                                                >
                                                  {qualityMeta?.label ?? item.publishedAtQuality}
                                                </span>
                                              ) : (
                                                <span className="text-zinc-600">—</span>
                                              )}
                                              {item.publishedAt && (
                                                <div className="text-[10px] text-zinc-500 font-mono mt-0.5">
                                                  {formatDateTime(item.publishedAt)}
                                                </div>
                                              )}
                                            </td>
                                            <td className="px-3 py-2 font-mono text-zinc-400">
                                              {item.postId || "—"}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
