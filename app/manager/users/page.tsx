"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";

interface ProfileItem {
  id: string;
  nickname?: string;
  avatar_url?: string | null;
  gender?: string | null;
  ages?: string | null;
  style_code?: string | null;
  style_intensity?: string | null;
  style_photo_url?: string | null;
  is_admin?: boolean;
  updated_at?: string;
}

export default function UsersPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // Pagination states
  const [users, setUsers] = useState<ProfileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const PAGE_SIZE = 10;

  // Check auth session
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

      // Verify if user is admin
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", session.user.id)
        .maybeSingle();

      if (isMounted) {
        setIsAdmin(profile?.is_admin || false);
        setCheckingAuth(false);
        if (profile?.is_admin) {
          loadUsers(page);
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
  }, []);

  // Reload when page changes
  const loadUsers = async (pageNumber: number) => {
    setLoading(true);
    try {
      const from = (pageNumber - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      // Query profiles ordered by updated_at descending
      const { data, count, error } = await supabase
        .from("profiles")
        .select("*", { count: "exact" })
        .order("updated_at", { ascending: false })
        .range(from, to);

      if (error) throw error;

      setUsers(data || []);
      setTotalCount(count || 0);
      setTotalPages(Math.ceil((count || 0) / PAGE_SIZE) || 1);
    } catch (err) {
      console.error("Failed to load users:", err);
    } finally {
      setLoading(false);
    }
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    setPage(newPage);
    loadUsers(newPage);
  };

  // Label Formatter for Audiences
  const getDemographicsLabel = (ages?: string | null, gender?: string | null) => {
    if (!ages && !gender) return "미지정";
    
    let ageStr = "공통";
    if (ages === "25_below" || ages === "25s_below") ageStr = "25세 미만";
    if (ages === "25_29" || ages === "25~29") ageStr = "25~29";
    if (ages === "30s") ageStr = "30대";
    if (ages === "40s") ageStr = "40대";
    if (ages === "50s_above") ageStr = "50대 이상";
    if (ages === "10s") ageStr = "10대";
    if (ages === "20s") ageStr = "20대";
    if (ages === "40s_above") ageStr = "40대 이상";

    let genderStr = "공용";
    if (gender === "female") genderStr = "여성";
    if (gender === "male") genderStr = "남성";

    return `${ageStr} · ${genderStr}`;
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
          <p className="text-zinc-400 text-sm">관리자 계정만 사용자 조회가 가능합니다.</p>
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
          <h2 className="text-xl font-bold">사용자 관리</h2>
          <p className="text-xs text-zinc-400 mt-1">회원 목록 조회 및 프로필 메타데이터 요약</p>
        </div>
      </div>

      {/* Pagination Button Group Area at the Top */}
      <div className="w-full max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 pb-4 mb-6 border-b border-zinc-800/60">
        <div className="text-xs text-zinc-400">
          총 <span className="text-[#FAEA4C] font-bold">{totalCount}</span>명의 사용자
        </div>
        <div className="flex items-center space-x-1">
          <button
            disabled={page === 1}
            onClick={() => handlePageChange(1)}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors"
          >
            &lt;&lt;
          </button>
          <button
            disabled={page === 1}
            onClick={() => handlePageChange(page - 1)}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors"
          >
            &lt;
          </button>
          
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
            const isActive = p === page;
            return (
              <button
                key={p}
                onClick={() => handlePageChange(p)}
                className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#FAEA4C] text-[#121318]"
                    : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800"
                }`}
              >
                {p}
              </button>
            );
          })}

          <button
            disabled={page === totalPages}
            onClick={() => handlePageChange(page + 1)}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors"
          >
            &gt;
          </button>
          <button
            disabled={page === totalPages}
            onClick={() => handlePageChange(totalPages)}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors"
          >
            &gt;&gt;
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col">
        {loading ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-zinc-400 animate-pulse">사용자 목록을 불러오는 중...</p>
          </div>
        ) : users.length > 0 ? (
          <div className="space-y-4">
            {users.map((user) => (
              <div 
                key={user.id} 
                className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6 shadow-md hover:border-zinc-700/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-6"
              >
                {/* User Left: Avatar + Nickname/UUID */}
                <div className="flex items-center space-x-4">
                  <div 
                    className={`w-12 h-12 rounded-full overflow-hidden bg-zinc-800 flex items-center justify-center shrink-0 border border-zinc-700 ${user.avatar_url ? "cursor-pointer hover:border-zinc-500 transition-colors" : ""}`}
                    onClick={() => user.avatar_url && setPreviewImage(user.avatar_url)}
                    title={user.avatar_url ? "클릭하여 크게 보기" : ""}
                  >
                    {user.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img 
                        src={user.avatar_url} 
                        alt="User Profile" 
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-zinc-400 font-bold text-sm">
                        {user.nickname ? user.nickname.substring(0, 1).toUpperCase() : "?"}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h3 className="font-bold text-sm text-white">
                        {user.nickname || "이름 미지정"}
                      </h3>
                      {user.is_admin ? (
                        <span className="bg-[#FF0099]/15 text-[#FF0099] border border-[#FF0099]/30 text-[10px] font-bold px-1.5 py-0.5 rounded-md">
                          관리자
                        </span>
                      ) : (
                        <span className="bg-zinc-800 text-zinc-400 text-[10px] font-medium px-1.5 py-0.5 rounded-md">
                          일반회원
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500 font-mono mt-1">UID: {user.id}</p>
                  </div>
                </div>

                {/* User Center: Demographics & Style Diagnosis info */}
                <div className="flex flex-wrap items-center gap-4 md:gap-8">
                  {/* Demographics info */}
                  <div className="min-w-[120px]">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-1">인적사항</span>
                    <span className="text-xs text-zinc-300">
                      {getDemographicsLabel(user.ages, user.gender)}
                    </span>
                  </div>

                  {/* Style Code Info */}
                  <div className="min-w-[150px]">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-1">스타일 아이디</span>
                    {user.style_code ? (
                      <div className="flex items-center space-x-1.5">
                        <span className="bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.5 rounded">
                          {user.style_code}
                        </span>
                        {user.style_intensity ? (
                          <span className="text-xs text-[#FAEA4C] font-semibold font-mono">
                            ({user.style_intensity})
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-500 italic">미진단</span>
                    )}
                  </div>

                  {/* Custom Style Photo URL */}
                  <div className="min-w-[150px]">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-1">ID Card</span>
                    {user.style_photo_url ? (
                      <div 
                        className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-800 border border-zinc-700 cursor-pointer hover:border-zinc-500 transition-colors relative"
                        onClick={() => user.style_photo_url && setPreviewImage(user.style_photo_url)}
                        title="클릭하여 크게 보기"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img 
                          src={user.style_photo_url} 
                          alt="Custom Style Photo" 
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-500 italic">없음</span>
                    )}
                  </div>
                </div>

                {/* User Right: Last active timestamp */}
                <div className="text-left md:text-right shrink-0">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-1">최근 업데이트</span>
                  <span className="text-xs text-zinc-400 font-mono">
                    {user.updated_at ? new Date(user.updated_at).toLocaleString("ko-KR") : "-"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-grow flex flex-col items-center justify-center py-20 text-center space-y-4">
            <span className="text-5xl">👥</span>
            <h3 className="text-lg font-bold text-zinc-400">등록된 사용자가 없습니다.</h3>
          </div>
        )}
      </div>

      {/* High-Resolution Image Preview Modal */}
      {previewImage && (
        <div 
          className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[999] flex items-center justify-center p-6 cursor-pointer"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh] w-full h-full flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img 
              src={previewImage} 
              alt="High-Res Preview" 
              className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl border border-zinc-800"
            />
            <button 
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-zinc-900/90 border border-zinc-800 text-white flex items-center justify-center text-lg hover:bg-zinc-800 transition-colors shadow-lg cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                setPreviewImage(null);
              }}
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
