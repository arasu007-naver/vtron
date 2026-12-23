"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Image as ImageIcon,
  Instagram,
  Link2,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";

import { authFetch } from "@/lib/auth-client";

type TabKey = "imports" | "jobs" | "links";

interface EnrichedImport {
  id: string;
  profileId: string;
  nickname: string | null;
  styleCode: string | null;
  instagramUsername: string | null;
  archivePostId: string;
  instagramMediaId: string | null;
  postId: string | null;
  importedAt: string;
  publishedAt: string | null;
  styleNote: string | null;
  thumbnailUrl: string | null;
  imageCount: number;
  hasVideo: boolean;
  videoDurationSec: number | null;
}

interface RawImportItem {
  archivePostId?: string;
  instagramMediaId?: string | null;
  postId?: string | null;
  status?: string;
  reasons?: string[];
  permalink?: string | null;
  error?: string | null;
}

interface EnrichedJob {
  id: string;
  profile_id: string;
  archive_account_id: string;
  trigger: "manual" | "auto";
  status: "running" | "completed" | "failed";
  total_count: number;
  processed_count: number;
  imported_count: number;
  skipped_count: number;
  items: RawImportItem[] | null;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
  nickname: string | null;
  instagramUsername: string | null;
}

interface EnrichedLink {
  profile_id: string;
  archive_account_id: string;
  instagram_user_id: string;
  username: string;
  linked_at: string;
  nickname: string | null;
  styleCode: string | null;
}

interface InstagramLogResponse {
  summary: {
    linkedAccounts: number;
    importedPostsTotal: number;
    jobsTotal: number;
    runningJobs: number;
    failedJobs: number;
  };
  imports: EnrichedImport[];
  importsTotal: number;
  page: number;
  pageSize: number;
  totalPages: number;
  jobs: EnrichedJob[];
  links: EnrichedLink[];
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${yyyy}.${mm}.${dd} ${hh}:${mi}:${ss}`;
}

export default function InstagramLogPage() {
  const [tab, setTab] = useState<TabKey>("imports");
  const [data, setData] = useState<InstagramLogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [profileFilter, setProfileFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [requeuingJobId, setRequeuingJobId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set("page", String(page));
      qs.set("pageSize", "30");
      if (profileFilter) qs.set("profileId", profileFilter);
      if (statusFilter) qs.set("status", statusFilter);

      const res = await authFetch(`/api/instagram-log?${qs.toString()}`);
      const json = (await res.json().catch(() => null)) as
        | (InstagramLogResponse & { error?: string })
        | null;
      if (!res.ok || !json) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "인스타그램 로그를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [page, profileFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRequeue = async (jobId: string) => {
    setRequeuingJobId(jobId);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch("/api/manager/instagram-imports/requeue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        throw new Error(json?.error || `재시도 실패 (HTTP ${res.status})`);
      }
      setNotice("실패 작업을 큐에 다시 등록했습니다.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "재시도 요청에 실패했습니다.");
    } finally {
      setRequeuingJobId(null);
    }
  };

  const q = search.trim().toLowerCase();

  const filteredImports = useMemo(() => {
    const list = data?.imports ?? [];
    if (!q) return list;
    return list.filter((item) =>
      [
        item.instagramUsername,
        item.nickname,
        item.styleCode,
        item.styleNote,
        item.instagramMediaId,
        item.postId,
        item.profileId,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [data?.imports, q]);

  const filteredJobs = useMemo(() => {
    const list = data?.jobs ?? [];
    if (!q) return list;
    return list.filter((job) =>
      [job.id, job.instagramUsername, job.nickname, job.profile_id, job.error_message]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [data?.jobs, q]);

  const filteredLinks = useMemo(() => {
    const list = data?.links ?? [];
    if (!q) return list;
    return list.filter((link) =>
      [link.username, link.nickname, link.styleCode, link.instagram_user_id, link.profile_id]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [data?.links, q]);

  const summary = data?.summary;

  return (
    <div className="min-h-full bg-[#F8F9FB] px-6 py-6 text-[#1D2330]">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D2330] text-white">
              <Instagram className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-[20px] font-semibold tracking-[-0.4px]">
                Instagram Import 로그
              </h1>
              <p className="text-[13px] text-[#5E6774]">
                인스타그램 게시물 LOOX 이식 내역 · 작업 이력 · 연결 계정 조회
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DDE4] bg-white px-3.5 py-2 text-[13px] font-medium text-[#1D2330] hover:bg-[#F3F5F8] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            새로고침
          </button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E5E8EE] bg-white p-4">
            <p className="text-[12px] text-[#5E6774]">연결된 계정</p>
            <p className="mt-1 text-[22px] font-semibold">{summary?.linkedAccounts ?? "-"}</p>
          </div>
          <div className="rounded-xl border border-[#E5E8EE] bg-white p-4">
            <p className="text-[12px] text-[#5E6774]">이식된 게시물</p>
            <p className="mt-1 text-[22px] font-semibold">{summary?.importedPostsTotal ?? "-"}</p>
          </div>
          <div className="rounded-xl border border-[#E5E8EE] bg-white p-4">
            <p className="text-[12px] text-[#5E6774]">진행 중 작업</p>
            <p className="mt-1 text-[22px] font-semibold text-[#1E6CE0]">
              {summary?.runningJobs ?? "-"}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E8EE] bg-white p-4">
            <p className="text-[12px] text-[#5E6774]">실패 작업</p>
            <p className="mt-1 text-[22px] font-semibold text-[#C62828]">
              {summary?.failedJobs ?? "-"}
            </p>
          </div>
        </div>

        {/* Alerts */}
        {error ? (
          <div className="flex items-center gap-2 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-4 py-3 text-[13px] text-[#B42318]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}
        {notice ? (
          <div className="flex items-center gap-2 rounded-xl border border-[#B7DFB9] bg-[#F1F9F1] px-4 py-3 text-[13px] text-[#1E6B24]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        ) : null}

        {/* Tabs & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E8EE] bg-white p-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab("imports")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                tab === "imports"
                  ? "bg-[#1D2330] text-white"
                  : "text-[#5E6774] hover:bg-[#F3F5F8]"
              }`}
            >
              <ImageIcon className="h-4 w-4" />
              이식 게시물 ({data?.importsTotal ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab("jobs")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                tab === "jobs" ? "bg-[#1D2330] text-white" : "text-[#5E6774] hover:bg-[#F3F5F8]"
              }`}
            >
              <ListChecks className="h-4 w-4" />
              작업 로그 ({data?.jobs.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab("links")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                tab === "links" ? "bg-[#1D2330] text-white" : "text-[#5E6774] hover:bg-[#F3F5F8]"
              }`}
            >
              <Link2 className="h-4 w-4" />
              연결 계정 ({data?.links.length ?? 0})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profileFilter ? (
              <button
                type="button"
                onClick={() => {
                  setProfileFilter("");
                  setPage(1);
                }}
                className="rounded-lg bg-[#EEF2FF] px-2.5 py-1.5 text-[12px] font-medium text-[#3730A3] hover:bg-[#E0E7FF]"
              >
                계정 필터 해제 ✕
              </button>
            ) : null}

            {tab === "jobs" ? (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-lg border border-[#D9DDE4] bg-white px-2.5 text-[13px] text-[#1D2330]"
              >
                <option value="">전체 상태</option>
                <option value="running">진행 중</option>
                <option value="completed">완료</option>
                <option value="failed">실패</option>
              </select>
            ) : null}

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[#8E96A2]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="계정·닉네임·캡션·ID 검색"
                className="h-9 w-[230px] rounded-lg border border-[#D9DDE4] bg-white pr-3 pl-8 text-[13px] outline-none focus:border-[#1D2330]"
              />
            </div>
          </div>
        </div>

        {/* Tab 1: Imported Posts */}
        {tab === "imports" ? (
          <div className="overflow-hidden rounded-xl border border-[#E5E8EE] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-[12px] text-[#5E6774]">
                    <th className="px-4 py-3 font-medium">미리보기</th>
                    <th className="px-4 py-3 font-medium">계정 / 작성자</th>
                    <th className="px-4 py-3 font-medium">캡션 / 스타일</th>
                    <th className="px-4 py-3 font-medium">미디어</th>
                    <th className="px-4 py-3 font-medium">LOOX Post ID</th>
                    <th className="px-4 py-3 font-medium">이식 일시</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && !data ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-[#8E96A2]">
                        불러오는 중...
                      </td>
                    </tr>
                  ) : filteredImports.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-[#8E96A2]">
                        이식된 인스타그램 게시물이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    filteredImports.map((item) => (
                      <tr
                        key={item.id}
                        className="border-b border-[#F0F2F5] last:border-b-0 hover:bg-[#FAFBFD]"
                      >
                        <td className="px-4 py-3">
                          {item.thumbnailUrl ? (
                            <img
                              src={item.thumbnailUrl}
                              alt=""
                              className="h-12 w-12 rounded-lg border border-[#E5E8EE] object-cover"
                            />
                          ) : (
                            <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#E5E8EE] bg-[#F3F5F8] text-[#8E96A2]">
                              {item.hasVideo ? (
                                <Film className="h-5 w-5" />
                              ) : (
                                <ImageIcon className="h-5 w-5" />
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#1D2330]">
                            {item.instagramUsername ? `@${item.instagramUsername}` : "-"}
                          </div>
                          <div className="text-[12px] text-[#5E6774]">
                            {item.nickname || item.profileId.slice(0, 8)}
                          </div>
                        </td>
                        <td className="max-w-[340px] px-4 py-3">
                          <p className="line-clamp-2 text-[#1D2330]">
                            {item.styleNote || <span className="text-[#8E96A2]">(캡션 없음)</span>}
                          </p>
                          {item.styleCode ? (
                            <span className="mt-1 inline-block rounded bg-[#F1F3F7] px-1.5 py-0.5 text-[11px] font-medium text-[#475467]">
                              {item.styleCode}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 text-[12px] text-[#475467]">
                            <span>사진 {item.imageCount}</span>
                            {item.hasVideo ? (
                              <span className="rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[11px] font-medium text-[#3730A3]">
                                영상
                                {item.videoDurationSec
                                  ? ` ${Math.round(item.videoDurationSec)}s`
                                  : ""}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] text-[#5E6774]">
                          <div>{item.postId ? item.postId.slice(0, 12) + "…" : "-"}</div>
                          {item.instagramMediaId ? (
                            <div className="text-[11px] text-[#8E96A2]">
                              IG: {item.instagramMediaId}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-[12px] whitespace-nowrap text-[#5E6774]">
                          <div>{formatDateTime(item.importedAt)}</div>
                          {item.publishedAt ? (
                            <div className="text-[11px] text-[#8E96A2]">
                              원본: {formatDateTime(item.publishedAt)}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {data && data.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-[#E5E8EE] px-4 py-3 text-[13px] text-[#5E6774]">
                <span>
                  총 {data.importsTotal}건 · {data.page} / {data.totalPages} 페이지
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D9DDE4] bg-white disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= data.totalPages}
                    onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D9DDE4] bg-white disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Tab 2: Import Jobs */}
        {tab === "jobs" ? (
          <div className="flex flex-col gap-2.5">
            {filteredJobs.length === 0 ? (
              <div className="rounded-xl border border-[#E5E8EE] bg-white px-4 py-12 text-center text-[13px] text-[#8E96A2]">
                가져오기 작업 로그가 없습니다.
              </div>
            ) : (
              filteredJobs.map((job) => {
                const expanded = expandedJobId === job.id;
                const items = Array.isArray(job.items) ? job.items : [];
                return (
                  <div
                    key={job.id}
                    className="overflow-hidden rounded-xl border border-[#E5E8EE] bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setExpandedJobId(expanded ? null : job.id)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        {expanded ? (
                          <ChevronDown className="h-4 w-4 text-[#5E6774]" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-[#5E6774]" />
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            job.status === "completed"
                              ? "bg-[#E8F5E9] text-[#2E7D32]"
                              : job.status === "failed"
                                ? "bg-[#FFEBEE] text-[#C62828]"
                                : "bg-[#E3F2FD] text-[#1565C0]"
                          }`}
                        >
                          {job.status === "running" ? (
                            <Clock className="h-3 w-3" />
                          ) : job.status === "completed" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <AlertCircle className="h-3 w-3" />
                          )}
                          {job.status}
                        </span>
                        <span className="rounded bg-[#F1F3F7] px-1.5 py-0.5 text-[11px] text-[#475467]">
                          {job.trigger}
                        </span>
                        <span className="text-[13px] font-medium">
                          {job.instagramUsername ? `@${job.instagramUsername}` : job.profile_id.slice(0, 8)}
                        </span>
                        {job.nickname ? (
                          <span className="text-[12px] text-[#5E6774]">({job.nickname})</span>
                        ) : null}
                      </button>

                      <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#5E6774]">
                        <span>
                          이식 <strong className="text-[#1D2330]">{job.imported_count}</strong> / 건너뜀{" "}
                          <strong className="text-[#1D2330]">{job.skipped_count}</strong> / 전체{" "}
                          <strong className="text-[#1D2330]">{job.total_count}</strong>
                        </span>
                        <span>{formatDateTime(job.started_at)}</span>
                        {job.status === "failed" ? (
                          <button
                            type="button"
                            disabled={requeuingJobId === job.id}
                            onClick={() => void handleRequeue(job.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D9DDE4] bg-white px-2.5 py-1 text-[12px] font-medium text-[#1D2330] hover:bg-[#F3F5F8] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            재시도
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {job.error_message ? (
                      <div className="border-t border-[#F5C2C7] bg-[#FFF5F5] px-4 py-2 text-[12px] text-[#B42318]">
                        {job.error_message}
                      </div>
                    ) : null}

                    {expanded ? (
                      <div className="border-t border-[#E5E8EE] bg-[#FAFBFD] px-4 py-3">
                        {items.length === 0 ? (
                          <p className="text-[12px] text-[#8E96A2]">항목별 상세 로그가 없습니다.</p>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            {items.map((it, idx) => (
                              <div
                                key={`${it.archivePostId ?? idx}-${idx}`}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#ECEEF2] bg-white px-3 py-2 text-[12px]"
                              >
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                      it.status === "imported"
                                        ? "bg-[#E8F5E9] text-[#2E7D32]"
                                        : it.status === "failed"
                                          ? "bg-[#FFEBEE] text-[#C62828]"
                                          : "bg-[#FFF3E0] text-[#E65100]"
                                    }`}
                                  >
                                    {it.status ?? "unknown"}
                                  </span>
                                  <span className="font-mono text-[#475467]">
                                    {it.permalink || it.instagramMediaId || it.archivePostId || "-"}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-[#5E6774]">
                                  {Array.isArray(it.reasons) && it.reasons.length > 0 ? (
                                    <span>사유: {it.reasons.join(", ")}</span>
                                  ) : null}
                                  {it.error ? (
                                    <span className="text-[#C62828]">{it.error}</span>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        ) : null}

        {/* Tab 3: Connected Links */}
        {tab === "links" ? (
          <div className="overflow-hidden rounded-xl border border-[#E5E8EE] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-[12px] text-[#5E6774]">
                    <th className="px-4 py-3 font-medium">Instagram 계정</th>
                    <th className="px-4 py-3 font-medium">STMX 사용자</th>
                    <th className="px-4 py-3 font-medium">Style ID</th>
                    <th className="px-4 py-3 font-medium">연결 일시</th>
                    <th className="px-4 py-3 font-medium text-right">조회</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLinks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[#8E96A2]">
                        연결된 인스타그램 계정이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    filteredLinks.map((link) => (
                      <tr
                        key={link.profile_id}
                        className="border-b border-[#F0F2F5] last:border-b-0 hover:bg-[#FAFBFD]"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium">@{link.username}</div>
                          <div className="font-mono text-[11px] text-[#8E96A2]">
                            IG ID: {link.instagram_user_id}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{link.nickname || "-"}</div>
                          <div className="font-mono text-[11px] text-[#8E96A2]">
                            {link.profile_id}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {link.styleCode ? (
                            <span className="rounded bg-[#F1F3F7] px-2 py-0.5 text-[12px] font-medium">
                              {link.styleCode}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="px-4 py-3 text-[12px] text-[#5E6774]">
                          {formatDateTime(link.linked_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setProfileFilter(link.profile_id);
                              setPage(1);
                              setTab("imports");
                            }}
                            className="rounded-lg border border-[#D9DDE4] bg-white px-2.5 py-1 text-[12px] font-medium text-[#1D2330] hover:bg-[#F3F5F8]"
                          >
                            이식 로그 보기
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
