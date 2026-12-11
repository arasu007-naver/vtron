"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@/lib/manager/browser-supabase";

import {
  APP_STORE_URLS,
  compareAppVersions,
  type AppPlatform,
  type AppReleaseChannel,
  type ManagerAppRelease,
  type ManagerAppReleasesResponse,
  type NotifyAppReleaseResponse,
} from "@/lib/stmx-core/api/app-release";

import NavBar from "@/components/manager/ManagerNav";
import { supabase } from "@/lib/manager/browser-supabase";

/**
 * 앱 버전 관리 — 새 빌드를 알리고, 최소 지원 버전을 정하고, 업데이트 푸시를 보낸다.
 *
 *  - 빌드 추가: (platform, channel) 의 최신이 된다. 앱은 켜질 때 `/api/app-releases/check` 로 이 행을 읽어
 *    더 낮은 버전이면 '업데이트' 창을 띄우고, min_version 보다 낮으면 업데이트 전까지 막는다.
 *  - 업데이트 푸시: production 빌드에서만. 그 플랫폼의 기기 중 아직 낮은 버전인 곳에 보낸다.
 *
 * 서버 쪽은 `/api/manager/app-releases`.
 */

const API = "/api/manager/app-releases";

const inputClass =
  "h-10 rounded-lg bg-zinc-950 border border-zinc-700 px-3 text-sm outline-none focus:border-[#FAEA4C]";

/** (platform, channel) 마다 최신 켜진 행 id — 앱이 실제로 읽는 행 */
function latestIds(releases: ManagerAppRelease[]): Set<number> {
  const seen = new Map<string, ManagerAppRelease>();
  for (const r of releases) {
    if (!r.isActive) continue;
    const key = `${r.platform}:${r.channel}`;
    const prev = seen.get(key);
    if (!prev || r.releasedAt > prev.releasedAt) seen.set(key, r);
  }
  return new Set([...seen.values()].map((r) => r.id));
}

export default function AppReleasesPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [data, setData] = useState<ManagerAppReleasesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [platform, setPlatform] = useState<AppPlatform>("ios");
  const [channel, setChannel] = useState<AppReleaseChannel>("production");
  const [version, setVersion] = useState("");
  const [buildNumber, setBuildNumber] = useState("");
  const [downloadUrl, setDownloadUrl] = useState(APP_STORE_URLS.ios);
  const [minVersion, setMinVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchList = useCallback(async (token: string) => {
    setLoading(true);
    setListError(null);
    try {
      const res = await fetch(API, { headers: { Authorization: `Bearer ${token}` } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `목록을 불러오지 못했습니다 (${res.status})`);
      setData(body as ManagerAppReleasesResponse);
    } catch (err) {
      setListError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    (async () => {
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
      if (admin) fetchList(session.access_token);
    })();
    return () => {
      isMounted = false;
    };
  }, [fetchList]);

  // 플랫폼·채널을 바꾸면 스토어 주소 기본값을 맞춘다(직접 고친 주소는 그대로 둔다).
  const pickTarget = (nextPlatform: AppPlatform, nextChannel: AppReleaseChannel) => {
    const defaults = Object.values(APP_STORE_URLS) as string[];
    if (!downloadUrl || defaults.includes(downloadUrl)) {
      setDownloadUrl(nextChannel === "production" ? APP_STORE_URLS[nextPlatform] : "");
    }
    setPlatform(nextPlatform);
    setChannel(nextChannel);
  };

  const call = async (url: string, init: RequestInit) => {
    if (!session) throw new Error("세션이 없습니다.");
    const res = await fetch(url, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(body.error || `요청 실패 (${res.status})`), { status: res.status });
    return body;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || submitting) return;
    setSubmitting(true);
    setNotice(null);
    try {
      await call(API, {
        method: "POST",
        body: JSON.stringify({
          platform,
          channel,
          version: version.trim(),
          buildNumber: buildNumber.trim() ? Number(buildNumber) : null,
          downloadUrl: downloadUrl.trim(),
          minVersion: minVersion.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      setNotice({ kind: "ok", text: `${platform} ${channel} ${version.trim()} 을(를) 최신 빌드로 등록했습니다.` });
      setVersion("");
      setBuildNumber("");
      setMinVersion("");
      setNotes("");
      fetchList(session.access_token);
    } catch (err) {
      setNotice({ kind: "error", text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatch = async (r: ManagerAppRelease, patch: Record<string, unknown>, done: string) => {
    if (!session) return;
    setBusyId(r.id);
    setNotice(null);
    try {
      await call(`${API}/${r.id}`, { method: "PATCH", body: JSON.stringify(patch) });
      setNotice({ kind: "ok", text: done });
      fetchList(session.access_token);
    } catch (err) {
      setNotice({ kind: "error", text: (err as Error).message });
    } finally {
      setBusyId(null);
    }
  };

  const handleEditMin = (r: ManagerAppRelease) => {
    const next = window.prompt(
      `${r.platform} ${r.channel} 최소 지원 버전 (비우면 강제하지 않음)\n이보다 낮은 앱은 업데이트 전까지 사용할 수 없습니다.`,
      r.minVersion ?? "",
    );
    if (next === null) return;
    const value = next.trim() || null;
    if (value && compareAppVersions(value, r.version) > 0) {
      window.alert("최소 지원 버전은 이 빌드 버전보다 높을 수 없습니다.");
      return;
    }
    handlePatch(r, { minVersion: value }, `최소 지원 버전을 ${value ?? "없음"}(으)로 바꿨습니다.`);
  };

  const handleNotify = async (r: ManagerAppRelease) => {
    if (!session) return;
    const count = data?.pushTokenCounts[r.platform] ?? 0;
    const again = !!r.notifiedAt;
    const msg = again
      ? `이미 ${new Date(r.notifiedAt!).toLocaleString()} 에 보냈습니다. 다시 보낼까요?`
      : `${r.platform} 기기(등록 토큰 ${count}개 중 ${r.version} 미만)에 "새 버전이 나왔어요" 푸시를 보낼까요?`;
    if (!window.confirm(msg)) return;

    setBusyId(r.id);
    setNotice(null);
    try {
      const result = (await call(`${API}/${r.id}/notify${again ? "?force=1" : ""}`, {
        method: "POST",
      })) as NotifyAppReleaseResponse;
      setNotice({ kind: "ok", text: `푸시 대상 ${result.targeted}대 중 ${result.sent}대에 보냈습니다.` });
      fetchList(session.access_token);
    } catch (err) {
      setNotice({ kind: "error", text: (err as Error).message });
    } finally {
      setBusyId(null);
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
          <p className="text-zinc-400 text-sm">관리자 계정만 앱 버전을 관리할 수 있습니다.</p>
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

  const releases = data?.releases ?? [];
  const latest = latestIds(releases);

  return (
    <div className="flex flex-col bg-zinc-950 text-white min-h-screen">
      <NavBar />

      <div className="flex-grow p-6 flex flex-col max-w-6xl w-full mx-auto">
        <div className="pb-6 border-b border-zinc-800 mb-6">
          <h2 className="text-xl font-bold">앱 버전 관리</h2>
          <p className="text-zinc-400 text-xs mt-1">
            스토어에 새 버전이 열리면 여기에 빌드를 등록합니다. 앱을 여는 사용자는 업데이트 안내를 받고, 최소 지원
            버전보다 낮으면 업데이트 전까지 앱을 쓸 수 없습니다. 업데이트 푸시는 앱을 열지 않은 사용자에게도 알립니다.
          </p>
          <p className="text-zinc-500 text-[11px] mt-2">
            푸시 토큰: iOS {data?.pushTokenCounts.ios ?? "—"}대 · Android {data?.pushTokenCounts.android ?? "—"}대
            (알림을 허용하고 로그인한 기기만 등록됩니다)
          </p>
        </div>

        <form onSubmit={handleCreate} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4 mb-8">
          <h3 className="text-sm font-bold">빌드 등록</h3>
          <p className="text-[11px] text-amber-300">
            스토어 심사를 통과해 실제로 받을 수 있게 된 뒤에 등록하세요. 등록하는 즉시 낮은 버전 사용자에게 안내가 뜹니다.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">플랫폼</span>
              <select
                value={platform}
                onChange={(e) => pickTarget(e.target.value as AppPlatform, channel)}
                className={inputClass}
              >
                <option value="ios">iOS</option>
                <option value="android">Android</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">채널</span>
              <select
                value={channel}
                onChange={(e) => pickTarget(platform, e.target.value as AppReleaseChannel)}
                className={inputClass}
              >
                <option value="production">production (스토어)</option>
                <option value="test">test (내부 배포)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">버전</span>
              <input required value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.5" className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">빌드 번호 (선택)</span>
              <input
                inputMode="numeric"
                value={buildNumber}
                onChange={(e) => setBuildNumber(e.target.value.replace(/\D/g, ""))}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 md:col-span-3">
              <span className="text-xs text-zinc-400">업데이트 주소 (스토어 · 설치 페이지)</span>
              <input required value={downloadUrl} onChange={(e) => setDownloadUrl(e.target.value)} placeholder="https://" className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">최소 지원 버전 (선택)</span>
              <input value={minVersion} onChange={(e) => setMinVersion(e.target.value)} placeholder="비우면 강제 안 함" className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5 md:col-span-3">
              <span className="text-xs text-zinc-400">메모 (선택)</span>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting || !version.trim() || !downloadUrl.trim()}
                className="w-full h-10 rounded-lg font-bold text-xs bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitting ? "등록하는 중..." : "최신 빌드로 등록"}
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
        </form>

        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold">
            빌드 목록 <span className="text-zinc-500 font-normal">({releases.length})</span>
          </h3>
          <button
            type="button"
            onClick={() => fetchList(session.access_token)}
            disabled={loading}
            className="h-9 px-3 rounded-lg border border-zinc-700 text-xs hover:bg-zinc-800 cursor-pointer disabled:opacity-40"
          >
            새로고침
          </button>
        </div>

        <div className="rounded-xl border border-zinc-800 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-zinc-900 text-zinc-400">
              <tr>
                <th className="text-left font-medium px-3 py-2.5">플랫폼 · 채널</th>
                <th className="text-left font-medium px-3 py-2.5">버전</th>
                <th className="text-left font-medium px-3 py-2.5">최소 지원</th>
                <th className="text-left font-medium px-3 py-2.5">등록</th>
                <th className="text-left font-medium px-3 py-2.5">푸시</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-zinc-500 animate-pulse">불러오는 중...</td>
                </tr>
              ) : listError ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-red-300">{listError}</td>
                </tr>
              ) : releases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">아직 등록한 빌드가 없습니다.</td>
                </tr>
              ) : (
                releases.map((r) => {
                  const isLatest = latest.has(r.id);
                  const busy = busyId === r.id;
                  return (
                    <tr key={r.id} className={`border-t border-zinc-800 ${r.isActive ? "" : "opacity-50"}`}>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {r.platform} · {r.channel}
                        {isLatest && (
                          <span className="ml-2 inline-block rounded-full px-2 py-0.5 text-[11px] bg-emerald-500/15 text-emerald-300">
                            최신
                          </span>
                        )}
                        {!r.isActive && <span className="ml-2 text-[11px] text-zinc-500">(꺼짐)</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        <a href={r.downloadUrl} target="_blank" rel="noreferrer" className="underline decoration-zinc-600">
                          {r.version}
                        </a>
                        {r.buildNumber !== null && <span className="text-zinc-500"> ({r.buildNumber})</span>}
                        {r.notes && <div className="text-[11px] text-zinc-500 max-w-xs truncate">{r.notes}</div>}
                      </td>
                      <td className="px-3 py-2.5">{r.minVersion ?? "—"}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{new Date(r.releasedAt).toLocaleString()}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {r.notifiedAt ? new Date(r.notifiedAt).toLocaleString() : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => handleEditMin(r)}
                          disabled={busy}
                          className="text-sky-300 hover:text-sky-200 cursor-pointer disabled:opacity-40"
                        >
                          최소 버전
                        </button>
                        {r.channel === "production" && r.isActive && (
                          <button
                            type="button"
                            onClick={() => handleNotify(r)}
                            disabled={busy}
                            className="text-[#FAEA4C] hover:opacity-80 cursor-pointer disabled:opacity-40"
                          >
                            {busy ? "보내는 중..." : r.notifiedAt ? "푸시 다시 보내기" : "업데이트 푸시"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handlePatch(
                              r,
                              { isActive: !r.isActive },
                              r.isActive ? `${r.version} 을(를) 껐습니다.` : `${r.version} 을(를) 켰습니다.`,
                            )
                          }
                          disabled={busy}
                          className="text-zinc-400 hover:text-zinc-200 cursor-pointer disabled:opacity-40"
                        >
                          {r.isActive ? "끄기" : "켜기"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
