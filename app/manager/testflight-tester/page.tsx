"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@/lib/manager/browser-supabase";

import NavBar from "@/components/manager/ManagerNav";
import { supabase } from "@/lib/manager/browser-supabase";

/**
 * TestFlight 테스터 관리 — 이메일로 초대하고, 그룹의 테스터를 보고, 뺀다.
 *
 * 서버 쪽은 `/api/manager/testflight/testers`([[lib/server/testflight]]). 초대하면 Apple 이 초대 메일을
 * 보낸다. 다만 외부 그룹에 베타 심사를 통과한 빌드가 붙어 있어야 실제로 메일이 나간다.
 */

interface Tester {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  state: string | null;
}

const API = "/api/manager/testflight/testers";

/** App Store Connect 의 betaTester state → 화면 문구 */
const STATE_LABEL: Record<string, string> = {
  NOT_INVITED: "초대 전",
  INVITED: "초대됨",
  ACCEPTED: "수락함",
  INSTALLED: "설치함",
  REVOKED: "취소됨",
};

const STATE_COLOR: Record<string, string> = {
  INVITED: "bg-amber-500/15 text-amber-300",
  ACCEPTED: "bg-sky-500/15 text-sky-300",
  INSTALLED: "bg-emerald-500/15 text-emerald-300",
  REVOKED: "bg-zinc-700 text-zinc-400",
};

export default function TestFlightTesterPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [testers, setTesters] = useState<Tester[]>([]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const fetchTesters = useCallback(async (token: string) => {
    setLoading(true);
    setListError(null);
    try {
      const res = await fetch(API, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `목록을 불러오지 못했습니다 (${res.status})`);
      setTesters(data.testers || []);
    } catch (err) {
      setListError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const checkUser = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!isMounted) return;

      if (!session) {
        setCheckingAuth(false);
        return;
      }
      setSession(session);

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", session.user.id)
        .maybeSingle();

      if (!isMounted) return;
      const admin = profile?.is_admin || false;
      setIsAdmin(admin);
      setCheckingAuth(false);
      if (admin) fetchTesters(session.access_token);
    };

    checkUser();
    return () => {
      isMounted = false;
    };
  }, [fetchTesters]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || submitting) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ email: email.trim(), firstName: firstName.trim(), lastName: lastName.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `초대에 실패했습니다 (${res.status})`);

      setNotice({
        kind: "ok",
        text: data.created
          ? `${email.trim()} 님을 초대했습니다. Apple 이 초대 메일을 보냅니다.`
          : `${email.trim()} 님은 이미 테스터입니다. 그룹에 넣고 초대 메일을 다시 보냈습니다.`,
      });
      setEmail("");
      setFirstName("");
      setLastName("");
      fetchTesters(session.access_token);
    } catch (err) {
      setNotice({ kind: "error", text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (tester: Tester) => {
    if (!session || !tester.email) return;
    if (!window.confirm(`${tester.email} 님을 테스터 그룹에서 뺄까요?`)) return;
    setRemoving(tester.id);
    setNotice(null);
    try {
      const res = await fetch(`${API}?email=${encodeURIComponent(tester.email)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `삭제에 실패했습니다 (${res.status})`);
      setTesters((prev) => prev.filter((t) => t.id !== tester.id));
      setNotice({ kind: "ok", text: `${tester.email} 님을 그룹에서 뺐습니다.` });
    } catch (err) {
      setNotice({ kind: "error", text: (err as Error).message });
    } finally {
      setRemoving(null);
    }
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
          <p className="text-zinc-400 text-sm">관리자 계정만 TestFlight 테스터를 관리할 수 있습니다.</p>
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

  const q = search.trim().toLowerCase();
  const filtered = q
    ? testers.filter((t) =>
        [t.email, t.firstName, t.lastName].some((v) => v?.toLowerCase().includes(q)),
      )
    : testers;

  return (
    <div className="flex flex-col bg-zinc-950 text-white min-h-screen">
      <NavBar />

      <div className="flex-grow p-6 flex flex-col max-w-5xl w-full mx-auto">
        <div className="pb-6 border-b border-zinc-800 mb-6">
          <h2 className="text-xl font-bold">TestFlight 테스터</h2>
          <p className="text-zinc-400 text-xs mt-1">
            이메일로 iOS 베타 테스터를 초대합니다. 받은 사람은 TestFlight 앱에서 STMX 를 설치할 수 있습니다.
          </p>
        </div>

        {/* 초대 양식 */}
        <form
          onSubmit={handleInvite}
          className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4 mb-8"
        >
          <h3 className="text-sm font-bold">테스터 초대</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1.5 md:col-span-3">
              <span className="text-xs text-zinc-400">이메일 (Apple ID 로 쓰는 주소)</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tester@example.com"
                className="h-10 rounded-lg bg-zinc-950 border border-zinc-700 px-3 text-sm outline-none focus:border-[#FAEA4C]"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">이름 (선택)</span>
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="h-10 rounded-lg bg-zinc-950 border border-zinc-700 px-3 text-sm outline-none focus:border-[#FAEA4C]"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">성 (선택)</span>
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="h-10 rounded-lg bg-zinc-950 border border-zinc-700 px-3 text-sm outline-none focus:border-[#FAEA4C]"
              />
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting || !email.trim()}
                className="w-full h-10 rounded-lg font-bold text-xs bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitting ? "초대하는 중..." : "초대 보내기"}
              </button>
            </div>
          </div>

          {notice && (
            <p
              className={`text-xs rounded-lg px-3 py-2 ${
                notice.kind === "ok" ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"
              }`}
            >
              {notice.text}
            </p>
          )}
          <p className="text-[11px] text-zinc-500">
            외부 테스트 그룹에 베타 심사를 통과한 빌드가 있어야 초대 메일이 실제로 발송됩니다.
          </p>
        </form>

        {/* 목록 */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
          <h3 className="text-sm font-bold">
            테스터 목록 <span className="text-zinc-500 font-normal">({testers.length})</span>
          </h3>
          <div className="flex gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="이메일·이름 검색"
              className="h-9 w-56 rounded-lg bg-zinc-900 border border-zinc-800 px-3 text-xs outline-none focus:border-zinc-600"
            />
            <button
              type="button"
              onClick={() => fetchTesters(session.access_token)}
              disabled={loading}
              className="h-9 px-3 rounded-lg border border-zinc-700 text-xs hover:bg-zinc-800 cursor-pointer disabled:opacity-40"
            >
              새로고침
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-zinc-900 text-zinc-400">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">이메일</th>
                <th className="text-left font-medium px-4 py-2.5">이름</th>
                <th className="text-left font-medium px-4 py-2.5">상태</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-zinc-500 animate-pulse">
                    불러오는 중...
                  </td>
                </tr>
              ) : listError ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-red-300">
                    {listError}
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                    {q ? "검색 결과가 없습니다." : "아직 테스터가 없습니다."}
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="border-t border-zinc-800">
                    <td className="px-4 py-2.5 break-all">{t.email || "—"}</td>
                    <td className="px-4 py-2.5">
                      {[t.firstName, t.lastName].filter(Boolean).join(" ") || "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] ${
                          STATE_COLOR[t.state ?? ""] ?? "bg-zinc-800 text-zinc-300"
                        }`}
                      >
                        {STATE_LABEL[t.state ?? ""] ?? t.state ?? "알 수 없음"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemove(t)}
                        disabled={removing === t.id || !t.email}
                        className="text-red-300 hover:text-red-200 cursor-pointer disabled:opacity-40"
                      >
                        {removing === t.id ? "빼는 중..." : "빼기"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
