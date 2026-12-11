"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";

export default function EnvPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [envData, setEnvData] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [showAllValues, setShowAllValues] = useState(false);
  const [visibleValues, setVisibleValues] = useState<Record<string, boolean>>({});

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
        const adminStatus = profile?.is_admin || false;
        setIsAdmin(adminStatus);
        setCheckingAuth(false);
        if (adminStatus) {
          fetchEnvs(session.access_token);
        }
      }
    };

    checkUser();
  }, []);

  const fetchEnvs = async (token: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/manager/env", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setEnvData(data.env || {});
      } else {
        console.error("Failed to load environment variables");
      }
    } catch (err) {
      console.error("Error fetching env:", err);
    } finally {
      setLoading(false);
    }
  };

  const isSensitive = (key: string) => {
    const uppercaseKey = key.toUpperCase();
    return (
      uppercaseKey.includes("SECRET") ||
      uppercaseKey.includes("KEY") ||
      uppercaseKey.includes("PASSWORD") ||
      uppercaseKey.includes("JWT") ||
      uppercaseKey.includes("TOKEN") ||
      uppercaseKey.includes("DATABASE") ||
      uppercaseKey.includes("URL")
    );
  };

  const handleCopy = (text: string, type: "key" | "value") => {
    navigator.clipboard.writeText(text);
    alert(`${type === "key" ? "변수명" : "변수값"}이 클립보드에 복사되었습니다.`);
  };

  const toggleValueVisibility = (key: string) => {
    setVisibleValues((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  if (checkingAuth) {
    return (
      <div className="flex-grow flex items-center justify-center bg-zinc-950 text-white min-h-screen">
        <p className="text-zinc-400 text-sm font-medium animate-pulse">인증 세션 확인 중...</p>
      </div>
    );
  }

  if (!session || !isAdmin) {
    return (
      <div className="flex-grow flex flex-col items-center justify-center bg-zinc-950 text-white min-h-screen px-6">
        <div className="max-w-md w-full text-center space-y-4">
          <h2 className="text-xl font-bold text-red-400">접근 권한이 없습니다.</h2>
          <p className="text-zinc-400 text-sm">관리자 계정만 환경변수 조회가 가능합니다.</p>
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

  // Filter keys based on search input
  const filteredKeys = Object.keys(envData).filter((key) =>
    key.toLowerCase().includes(search.toLowerCase())
  ).sort();

  return (
    <div className="flex flex-col bg-zinc-950 text-white min-h-screen">
      <NavBar />
      
      <div className="flex-grow p-6 flex flex-col max-w-7xl w-full mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-zinc-800 gap-4 mb-6">
          <div>
            <h2 className="text-xl font-bold">환경변수 관리</h2>
            <p className="text-xs text-zinc-400 mt-1">서버에서 실행 중인 Next.js 애플리케이션의 환경변수 목록</p>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAllValues(!showAllValues)}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-zinc-800 hover:bg-zinc-700 active:scale-95 transition-all cursor-pointer border border-zinc-700"
            >
              {showAllValues ? "모든 값 숨기기" : "모든 값 보이기"}
            </button>
          </div>
        </div>

        {/* Filter Input */}
        <div className="mb-6 flex gap-4">
          <div className="flex-1 relative">
            <input
              type="text"
              placeholder="환경변수명 검색..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-11 px-4 bg-zinc-900 border border-zinc-800 rounded-lg text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-700 transition-colors"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Env Table */}
        {loading ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-800 border-t-white" />
          </div>
        ) : filteredKeys.length > 0 ? (
          <div className="border border-zinc-800/80 rounded-xl overflow-hidden bg-zinc-900/20">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-900/50">
                    <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider w-1/3">환경변수명</th>
                    <th className="px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider w-2/3">값</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {filteredKeys.map((key) => {
                    const value = envData[key] || "";
                    const isSecured = isSensitive(key);
                    const isVisible = showAllValues || visibleValues[key];
                    
                    return (
                      <tr key={key} className="hover:bg-zinc-900/30 transition-colors">
                        <td className="px-6 py-4 align-top">
                          <div className="flex items-center gap-2 group">
                            <span className="text-sm font-semibold font-mono text-zinc-200 select-all">{key}</span>
                            <button
                              onClick={() => handleCopy(key, "key")}
                              className="opacity-0 group-hover:opacity-100 text-xs text-zinc-500 hover:text-white transition-opacity px-1.5 py-0.5 rounded bg-zinc-800 cursor-pointer"
                              title="변수명 복사"
                            >
                              복사
                            </button>
                          </div>
                          {isSecured && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 text-[9px] font-bold bg-amber-500/10 text-amber-500 rounded border border-amber-500/20">
                              민감한 정보
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 align-top">
                          <div className="flex items-start gap-3">
                            <div className="flex-1 font-mono text-xs text-zinc-300 break-all select-all whitespace-pre-wrap pt-0.5">
                              {isSecured && !isVisible ? "••••••••••••••••" : value || <span className="text-zinc-600 italic">빈 값</span>}
                            </div>
                            
                            <div className="flex items-center gap-1 shrink-0">
                              {isSecured && (
                                <button
                                  onClick={() => toggleValueVisibility(key)}
                                  className="px-2 py-1 rounded text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                                >
                                  {isVisible ? "숨기기" : "보기"}
                                </button>
                              )}
                              {value && (isVisible || !isSecured) && (
                                <button
                                  onClick={() => handleCopy(value, "value")}
                                  className="px-2 py-1 rounded text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                                >
                                  복사
                                </button>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="flex-grow flex flex-col items-center justify-center py-20 text-center space-y-4">
            <span className="text-5xl">⚙️</span>
            <h3 className="text-lg font-bold text-zinc-400">환경변수가 없거나 검색 결과가 없습니다.</h3>
          </div>
        )}
      </div>
    </div>
  );
}
