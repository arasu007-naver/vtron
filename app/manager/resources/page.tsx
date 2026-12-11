"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";
import ResourceFormModal, { ResourceItem } from "@/components/manager/ResourceFormModal";

export default function ResourcesPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // Data States
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const PAGE_SIZE = 10;

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedResource, setSelectedResource] = useState<ResourceItem | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Load Resources Function
  const loadResources = useCallback(
    async (pageNumber: number, filter: string = typeFilter, query: string = searchQuery) => {
      setLoading(true);
      try {
        const from = (pageNumber - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        let req = supabase
          .from("resources")
          .select("*", { count: "exact" })
          .order("created_at", { ascending: false });

        if (filter && filter !== "all") {
          req = req.eq("resource_type", filter);
        }

        if (query.trim()) {
          req = req.or(`name.ilike.%${query.trim()}%,description.ilike.%${query.trim()}%`);
        }

        const { data, count, error } = await req.range(from, to);

        if (error) throw error;

        setResources(data || []);
        const total = count || 0;
        setTotalCount(total);
        setTotalPages(Math.ceil(total / PAGE_SIZE) || 1);
      } catch (err) {
        console.error("Failed to load resources:", err);
      } finally {
        setLoading(false);
      }
    },
    [typeFilter, searchQuery]
  );

  // Check auth session
  useEffect(() => {
    let isMounted = true;

    const checkUser = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!isMounted) return;

      if (!session) {
        setSession(null);
        setIsAdmin(false);
        setCheckingAuth(false);
        return;
      }

      setSession(session);

      // Verify admin role
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", session.user.id)
        .maybeSingle();

      if (isMounted) {
        const userIsAdmin = profile?.is_admin || false;
        setIsAdmin(userIsAdmin);
        setCheckingAuth(false);
        if (userIsAdmin) {
          loadResources(1);
        }
      }
    };

    checkUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (isMounted) {
        setSession(newSession);
        if (!newSession) {
          setIsAdmin(false);
        }
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadResources]);

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    setPage(newPage);
    loadResources(newPage);
  };

  const handleFilterChange = (filter: string) => {
    setTypeFilter(filter);
    setPage(1);
    loadResources(1, filter, searchQuery);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadResources(1, typeFilter, searchQuery);
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleDelete = async (resource: ResourceItem) => {
    if (!resource.id) return;
    if (!confirm(`'${resource.name}' 리소스를 정말 삭제하시겠습니까?`)) return;

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error("로그인 세션이 만료되었습니다. 다시 로그인해 주세요.");
      }

      const res = await fetch(`/api/manager/resources?id=${resource.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "리소스 삭제에 실패했습니다.");
      }

      loadResources(page);
    } catch (err: any) {
      alert("삭제 실패: " + (err.message || "오류가 발생했습니다."));
    }
  };

  const getTypeBadge = (type: string) => {
    switch (type) {
      case "image":
        return (
          <span className="bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
            🖼️ image
          </span>
        );
      case "text":
        return (
          <span className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
            📝 text
          </span>
        );
      case "link":
        return (
          <span className="bg-purple-500/15 text-purple-400 border border-purple-500/30 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
            🔗 link
          </span>
        );
      case "json":
        return (
          <span className="bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
            📦 json
          </span>
        );
      case "html":
        return (
          <span className="bg-pink-500/15 text-pink-400 border border-pink-500/30 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
            🌐 html
          </span>
        );
      default:
        return (
          <span className="bg-zinc-800 text-zinc-400 text-[10px] font-medium px-2 py-0.5 rounded-md">
            {type}
          </span>
        );
    }
  };

  if (checkingAuth) {
    return (
      <div className="flex-grow flex items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)]">
        <p className="text-zinc-400 text-sm font-medium animate-pulse">인증 세션 확인 중...</p>
      </div>
    );
  }

  if (!session || !isAdmin) {
    return (
      <div className="flex-grow flex flex-col items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)] px-6">
        <div className="max-w-md w-full text-center space-y-4">
          <h2 className="text-xl font-bold text-red-400">접근 권한이 없습니다.</h2>
          <p className="text-zinc-400 text-sm">관리자 계정만 리소스 관리가 가능합니다.</p>
          <button
            onClick={() => router.push("/login")}
            className="w-full h-11 rounded-lg font-bold text-xs bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer flex items-center justify-center"
          >
            로그인 화면으로 이동
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-grow bg-zinc-950 text-white p-6 min-h-[calc(100vh-64px)] flex flex-col">
      <NavBar />

      {/* Top Header Row */}
      <div className="w-full max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-zinc-800 gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold">리소스 관리 (Resources)</h2>
          <p className="text-xs text-zinc-400 mt-1">
            서비스 내에서 사용되는 문자열, 이미지 링크, 데이터 리소스를 통합 관리합니다.
          </p>
        </div>
      </div>

      {/* Action Bar with '추가' Button and Pagination Controls on One Row */}
      <div className="w-full max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 pb-4 mb-6 border-b border-zinc-800/60">
        {/* Left Side: '추가' Button & Type Filter */}
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={() => {
              setSelectedResource(null);
              setIsModalOpen(true);
            }}
            className="h-9 px-4 rounded-lg bg-[#FAEA4C] text-[#121318] text-xs font-bold hover:bg-[#FAEA4C]/90 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <span className="text-sm font-black">+</span>
            <span>추가</span>
          </button>

          {/* Type Filter Select */}
          <select
            value={typeFilter}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="h-9 bg-zinc-900 border border-zinc-800 rounded-lg px-3 text-xs text-zinc-300 focus:outline-none focus:border-[#FAEA4C] transition-colors cursor-pointer"
          >
            <option value="all">전체 타입</option>
            <option value="image">이미지 (image)</option>
            <option value="text">텍스트 (text)</option>
            <option value="link">링크 (link)</option>
            <option value="json">JSON (json)</option>
            <option value="html">HTML (html)</option>
          </select>

          {/* Search Form */}
          <form onSubmit={handleSearch} className="flex items-center">
            <input
              type="text"
              placeholder="이름 또는 설명 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-40 sm:w-56 bg-zinc-900 border border-zinc-800 rounded-l-lg px-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FAEA4C] transition-colors font-mono"
            />
            <button
              type="submit"
              className="h-9 px-3 bg-zinc-800 hover:bg-zinc-700 border border-l-0 border-zinc-800 rounded-r-lg text-xs text-zinc-300 font-semibold cursor-pointer transition-colors"
            >
              검색
            </button>
          </form>
        </div>

        {/* Right Side: Total Count & Pagination Button Group */}
        <div className="flex items-center space-x-4">
          <div className="text-xs text-zinc-400">
            총 <span className="text-[#FAEA4C] font-bold">{totalCount}</span>개의 리소스
          </div>

          {/* Pagination Button Group */}
          <div className="flex items-center space-x-1">
            <button
              disabled={page === 1}
              onClick={() => handlePageChange(1)}
              title="첫 페이지"
              className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors"
            >
              &lt;&lt;
            </button>
            <button
              disabled={page === 1}
              onClick={() => handlePageChange(page - 1)}
              title="이전 페이지"
              className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors"
            >
              &lt;
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => Math.abs(p - page) <= 2 || p === 1 || p === totalPages)
              .map((p, idx, arr) => {
                const isGap = idx > 0 && p - arr[idx - 1] > 1;
                const isActive = p === page;
                return (
                  <React.Fragment key={p}>
                    {isGap && <span className="text-zinc-600 px-1 text-xs">...</span>}
                    <button
                      onClick={() => handlePageChange(p)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? "bg-[#FAEA4C] text-[#121318]"
                          : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800"
                      }`}
                    >
                      {p}
                    </button>
                  </React.Fragment>
                );
              })}

            <button
              disabled={page === totalPages}
              onClick={() => handlePageChange(page + 1)}
              title="다음 페이지"
              className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors"
            >
              &gt;
            </button>
            <button
              disabled={page === totalPages}
              onClick={() => handlePageChange(totalPages)}
              title="마지막 페이지"
              className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors"
            >
              &gt;&gt;
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area (Body) */}
      <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col">
        {loading ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-zinc-400 animate-pulse">리소스 목록을 불러오는 중...</p>
          </div>
        ) : resources.length > 0 ? (
          <div className="space-y-3">
            {resources.map((res) => (
              <div
                key={res.id || res.name}
                className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5 shadow-md hover:border-zinc-700/60 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                {/* Left: Type, Name, Description */}
                <div className="flex items-start space-x-3.5 max-w-sm shrink-0">
                  <div className="mt-0.5">{getTypeBadge(res.resource_type)}</div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm text-white font-mono tracking-tight">
                        {res.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleCopy(res.name, `name-${res.id}`)}
                        className="text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                        title="이름 복사"
                      >
                        {copiedKey === `name-${res.id}` ? "✓ 복사됨" : "📋"}
                      </button>
                    </div>
                    {res.description && (
                      <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                        {res.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Center: Value preview / text display */}
                <div className="flex-1 min-w-0 bg-zinc-950/70 border border-zinc-800/60 rounded-xl p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-zinc-300 font-mono break-all line-clamp-2 select-all">
                      {res.value}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(res.value, `val-${res.id}`)}
                    className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300 shrink-0 cursor-pointer transition-colors"
                  >
                    {copiedKey === `val-${res.id}` ? "✓ 복사됨" : "값 복사"}
                  </button>
                </div>

                {/* Right: Preview button (if image), edit, delete, timestamp */}
                <div className="flex items-center justify-end space-x-3 shrink-0">
                  {/* Image Preview Button */}
                  {res.resource_type === "image" && (
                    <button
                      type="button"
                      onClick={() => setPreviewImage(res.value)}
                      className="h-8 px-3 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-xs font-semibold hover:bg-cyan-500/25 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>🔍</span>
                      <span>미리보기</span>
                    </button>
                  )}

                  {/* Link Open Button */}
                  {res.resource_type === "link" && (
                    <a
                      href={res.value}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-3 rounded-lg bg-purple-500/15 text-purple-300 border border-purple-500/30 text-xs font-semibold hover:bg-purple-500/25 active:scale-95 transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <span>↗</span>
                      <span>열기</span>
                    </a>
                  )}

                  {/* Edit Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedResource(res);
                      setIsModalOpen(true);
                    }}
                    className="h-8 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white border border-zinc-700 active:scale-95 transition-all cursor-pointer"
                  >
                    수정
                  </button>

                  {/* Delete Button */}
                  <button
                    type="button"
                    onClick={() => handleDelete(res)}
                    className="h-8 px-3 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-xs font-semibold text-red-400 border border-red-500/20 active:scale-95 transition-all cursor-pointer"
                  >
                    삭제
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-grow flex flex-col items-center justify-center py-20 text-center space-y-4">
            <span className="text-5xl">📦</span>
            <h3 className="text-lg font-bold text-zinc-400">등록된 리소스가 없습니다.</h3>
            <p className="text-xs text-zinc-500 max-w-sm">
              상단의 &apos;추가&apos; 버튼을 눌러 새로운 문자열 또는 이미지 리소스를 등록해 보세요.
            </p>
          </div>
        )}
      </div>

      {/* High-Resolution Image Preview Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[999] flex items-center justify-center p-6 cursor-pointer"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[85vh] w-full h-full flex flex-col items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImage}
              alt="High-Res Resource Preview"
              className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl border border-zinc-800 bg-zinc-950"
            />
            <div className="mt-4 flex items-center space-x-3">
              <a
                href={previewImage}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-xs text-white font-medium rounded-lg transition-colors"
              >
                새 탭에서 원본 열기 ↗
              </a>
              <button
                type="button"
                className="px-4 py-2 bg-[#FAEA4C] text-[#121318] text-xs font-bold rounded-lg hover:bg-[#FAEA4C]/90 transition-colors cursor-pointer"
                onClick={() => setPreviewImage(null)}
              >
                닫기
              </button>
            </div>
            <button
              className="absolute top-2 right-2 w-10 h-10 rounded-full bg-zinc-900/90 border border-zinc-800 text-white flex items-center justify-center text-lg hover:bg-zinc-800 transition-colors shadow-lg cursor-pointer"
              onClick={() => setPreviewImage(null)}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Resource Form Modal (Create / Edit) */}
      <ResourceFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => loadResources(page)}
        resourceToEdit={selectedResource}
      />
    </div>
  );
}
