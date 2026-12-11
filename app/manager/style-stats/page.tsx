"use client";

/**
 * /manager/style-stats — Style ID 카드 통계
 *
 * 카드가 실제로 누구에게 쓰이고 있는지를 한 화면에서 본다.
 *   1) 16개 코드별 사용자 수·비율   (profiles.style_code)
 *   2) 성별·연령대 교차 분포        (카드 아트가 (code, ages, gender) 단위라 한 칸이 카드 한 장이다)
 *   3) 카드 공유 통계               (style_card_shares)
 *   4) 코드 변경 이력               (profile_style_code_history)
 *   5) 비회원 진단                  (anonymous_questionnaire_logs)
 *
 * 집계는 브라우저에서 한다. service_role 키가 없어 서버 집계 RPC 를 쓸 수 없고,
 * 관리자 세션이 RLS 를 통과해 읽을 수 있는 범위가 곧 통계 범위다.
 * 4) 는 기본 RLS 가 '본인 이력만' 이라 관리자 읽기 정책이 있어야 전체가 보인다.
 * 정책이 없으면 그 섹션만 안내로 대체하고 나머지는 그대로 보여준다.
 * (sqls/add_style_stats_admin_read.sql)
 * 5) 도 기본적으로 아무도 읽을 수 없어 관리자 읽기 정책이 필요하다
 * (sqls/add_anonymous_logs_admin_read.sql). 없으면 같은 방식으로 안내로 대체한다.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";
import {
  AGES_ORDER,
  GENDER_ORDER,
  UNSET,
  agesLabel,
  fmtPct,
  genderLabel,
  pct,
  type CodeStat,
  type StatsSnapshot,
} from "./types";

/* ------------------------------------------------------------------ 타입 */

interface ProfileRow {
  style_code: string | null;
  gender: string | null;
  ages: string | null;
}

interface ShareRow {
  style_code: string | null;
  with_style_id: boolean | null;
  clicks_count: number | null;
}

interface HistoryRow {
  user_id: string;
  from_style_code: string | null;
  to_style_code: string;
  changed_at: string;
}

interface AnonRow {
  style_code: string;
  gender: string | null;
  ages: string | null;
  share_id: string | null;
  claimed_by: string | null;
  created_at: string;
}

interface CodeRow {
  style_code: string;
  name: string | null;
}

/* ------------------------------------------------------------------ 조회 */

/** PostgREST 는 한 번에 1000행까지만 준다. 전부 받아서 브라우저에서 집계한다. */
const PAGE_SIZE = 1000;

async function fetchAll<T>(
  table: string,
  columns: string,
  eq?: readonly [column: string, value: string]
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from(table).select(columns);
    if (eq) query = query.eq(eq[0], eq[1]);
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const chunk = (data ?? []) as unknown as T[];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) break;
  }
  return rows;
}

/* ------------------------------------------------------------------ 화면 */

export default function StyleStatsPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyBlocked, setHistoryBlocked] = useState(false);

  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [codes, setCodes] = useState<CodeRow[]>([]);
  const [anonLogs, setAnonLogs] = useState<AnonRow[]>([]);
  const [anonBlocked, setAnonBlocked] = useState(false);

  const [crossView, setCrossView] = useState<"gender" | "ages" | "both">("both");
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    setHistoryBlocked(false);
    setAnonBlocked(false);
    try {
      const [codeRows, profileRows, shareRows] = await Promise.all([
        fetchAll<CodeRow>("style_codes", "style_code, name"),
        fetchAll<ProfileRow>("profiles", "style_code, gender, ages"),
        fetchAll<ShareRow>("style_card_shares", "style_code, with_style_id, clicks_count").catch(
          () => [] as ShareRow[]
        ),
      ]);

      setCodes(codeRows);
      setProfiles(profileRows);
      setShares(shareRows);

      // 코드 변경 이력은 관리자 읽기 정책이 있어야 전체가 보인다.
      try {
        const historyRows = await fetchAll<HistoryRow>(
          "profile_style_code_history",
          "user_id, from_style_code, to_style_code, changed_at"
        );
        setHistory(historyRows);
        // 정책이 '본인 이력만' 이면 관리자 자신의 몇 건만 온다. 0건이면 안내로 대체한다.
        setHistoryBlocked(historyRows.length === 0);
      } catch {
        setHistory([]);
        setHistoryBlocked(true);
      }

      // 비회원 진단도 관리자 읽기 정책이 있어야 보인다. 정책이 없으면 RLS 가
      // 오류 대신 0건을 돌려주므로 0건이면 안내로 대체한다.
      try {
        const anonRows = await fetchAll<AnonRow>(
          "anonymous_questionnaire_logs",
          "style_code, gender, ages, share_id, claimed_by, created_at",
          ["site", "stmx"]
        );
        setAnonLogs(anonRows);
        setAnonBlocked(anonRows.length === 0);
      } catch {
        setAnonLogs([]);
        setAnonBlocked(true);
      }
    } catch (err) {
      console.error("Failed to load style stats:", err);
      setError(err instanceof Error ? err.message : "통계를 불러오지 못했습니다.");
    } finally {
      setLoadedAt(Date.now());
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

      if (!isMounted) return;
      setIsAdmin(profile?.is_admin || false);
      setCheckingAuth(false);
      if (profile?.is_admin) loadStats();
    };

    checkUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (isMounted) {
        setSession(newSession);
        if (!newSession) setIsAdmin(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadStats]);

  /* ------------------------------------------------------------ 집계 */

  const totalUsers = profiles.length;
  const diagnosed = useMemo(() => profiles.filter((p) => !!p.style_code), [profiles]);
  const undiagnosed = totalUsers - diagnosed.length;

  /** 데이터에 실제로 등장한 값만 축으로 세운다. 알려진 값 먼저, 낯선 값은 뒤에. */
  const agesKeys = useMemo(() => {
    const seen = new Set(profiles.map((p) => p.ages || UNSET));
    const known = AGES_ORDER.filter((a) => seen.has(a));
    const extra = [...seen].filter((a) => a !== UNSET && !AGES_ORDER.includes(a)).sort();
    return seen.has(UNSET) ? [...known, ...extra, UNSET] : [...known, ...extra];
  }, [profiles]);

  const genderKeys = useMemo(() => {
    const seen = new Set(profiles.map((p) => p.gender || UNSET));
    const known = GENDER_ORDER.filter((g) => seen.has(g));
    const extra = [...seen].filter((g) => g !== UNSET && !GENDER_ORDER.includes(g)).sort();
    return seen.has(UNSET) ? [...known, ...extra, UNSET] : [...known, ...extra];
  }, [profiles]);

  const stats = useMemo<CodeStat[]>(() => {
    const nameByCode = new Map(codes.map((c) => [c.style_code, c.name || ""]));

    // style_codes 의 16개를 기본으로 두고, 표에 없는 코드가 데이터에 있으면 더한다.
    const allCodes = new Set<string>(codes.map((c) => c.style_code));
    diagnosed.forEach((p) => p.style_code && allCodes.add(p.style_code));
    shares.forEach((s) => s.style_code && allCodes.add(s.style_code));
    history.forEach((h) => {
      allCodes.add(h.to_style_code);
      if (h.from_style_code) allCodes.add(h.from_style_code);
    });
    anonLogs.forEach((l) => l.style_code && allCodes.add(l.style_code));

    const base = new Map<string, CodeStat>();
    allCodes.forEach((code) =>
      base.set(code, {
        code,
        name: nameByCode.get(code) || "",
        users: 0,
        share: 0,
        byGender: {},
        byAges: {},
        cross: {},
        shares: 0,
        cardShares: 0,
        clicks: 0,
        historyIn: 0,
        historyOut: 0,
        anonymous: 0,
        anonymousClaimed: 0,
      })
    );

    diagnosed.forEach((p) => {
      const stat = base.get(p.style_code as string);
      if (!stat) return;
      const g = p.gender || UNSET;
      const a = p.ages || UNSET;
      stat.users += 1;
      stat.byGender[g] = (stat.byGender[g] || 0) + 1;
      stat.byAges[a] = (stat.byAges[a] || 0) + 1;
      const key = `${a}|${g}`;
      stat.cross[key] = (stat.cross[key] || 0) + 1;
    });

    shares.forEach((s) => {
      if (!s.style_code) return;
      const stat = base.get(s.style_code);
      if (!stat) return;
      stat.shares += 1;
      if (s.with_style_id) stat.cardShares += 1;
      stat.clicks += s.clicks_count || 0;
    });

    history.forEach((h) => {
      const to = base.get(h.to_style_code);
      if (to) to.historyIn += 1;
      if (h.from_style_code) {
        const from = base.get(h.from_style_code);
        if (from) from.historyOut += 1;
      }
    });

    anonLogs.forEach((l) => {
      const stat = base.get(l.style_code);
      if (!stat) return;
      stat.anonymous += 1;
      if (l.claimed_by) stat.anonymousClaimed += 1;
    });

    const list = [...base.values()];
    list.forEach((s) => (s.share = pct(s.users, diagnosed.length)));
    return list.sort((a, b) => b.users - a.users || a.code.localeCompare(b.code));
  }, [codes, diagnosed, shares, history, anonLogs]);

  const maxUsers = useMemo(() => Math.max(1, ...stats.map((s) => s.users)), [stats]);
  const maxCross = useMemo(
    () => Math.max(1, ...stats.flatMap((s) => Object.values(s.cross))),
    [stats]
  );

  const usedCodes = stats.filter((s) => s.users > 0).length;
  const totalShares = shares.length;
  const totalCardShares = shares.filter((s) => s.with_style_id).length;
  const totalClicks = shares.reduce((sum, s) => sum + (s.clicks_count || 0), 0);

  /** 재진단 이동 경로 상위 (from → to). */
  const transitions = useMemo(() => {
    const counter = new Map<string, number>();
    history.forEach((h) => {
      if (!h.from_style_code) return;
      const key = `${h.from_style_code}→${h.to_style_code}`;
      counter.set(key, (counter.get(key) || 0) + 1);
    });
    return [...counter.entries()]
      .map(([key, count]) => {
        const [from, to] = key.split("→");
        return { from, to, count };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }, [history]);

  const historyUsers = useMemo(() => new Set(history.map((h) => h.user_id)).size, [history]);
  // '최근 30일' 의 기준 시각은 렌더가 아니라 조회 시점이다. 렌더 중에 Date.now() 를
  // 부르면 리렌더마다 값이 흔들린다(react-hooks/purity).
  const historyRecent = useMemo(() => {
    if (!loadedAt) return 0;
    const since = loadedAt - 30 * 24 * 60 * 60 * 1000;
    return history.filter((h) => new Date(h.changed_at).getTime() >= since).length;
  }, [history, loadedAt]);

  /* ---------------------------------------------------- 비회원 진단 집계 */

  const anonTotal = anonLogs.length;
  const anonClaimed = anonLogs.filter((l) => !!l.claimed_by).length;
  const anonViaInvite = anonLogs.filter((l) => !!l.share_id).length;
  const anonRecent = useMemo(() => {
    if (!loadedAt) return 0;
    const since = loadedAt - 30 * 24 * 60 * 60 * 1000;
    return anonLogs.filter((l) => new Date(l.created_at).getTime() >= since).length;
  }, [anonLogs, loadedAt]);

  const anonByGender = useMemo(() => {
    const counter: Record<string, number> = {};
    anonLogs.forEach((l) => {
      const g = l.gender || UNSET;
      counter[g] = (counter[g] || 0) + 1;
    });
    return counter;
  }, [anonLogs]);

  const anonByAges = useMemo(() => {
    const counter: Record<string, number> = {};
    anonLogs.forEach((l) => {
      const a = l.ages || UNSET;
      counter[a] = (counter[a] || 0) + 1;
    });
    return counter;
  }, [anonLogs]);

  /** 비회원 분포 표의 축. 알려진 값 먼저, 낯선 값은 뒤에. */
  const anonGenderKeys = useMemo(() => {
    const seen = Object.keys(anonByGender);
    return [...GENDER_ORDER.filter((g) => seen.includes(g)), ...seen.filter((g) => !GENDER_ORDER.includes(g)).sort()];
  }, [anonByGender]);
  const anonAgesKeys = useMemo(() => {
    const seen = Object.keys(anonByAges);
    return [...AGES_ORDER.filter((a) => seen.includes(a)), ...seen.filter((a) => !AGES_ORDER.includes(a)).sort()];
  }, [anonByAges]);

  /* -------------------------------------------------------- CSV 내보내기 */

  const exportCsv = () => {
    const crossCols = agesKeys.flatMap((a) =>
      genderKeys.map((g) => ({ key: `${a}|${g}`, label: `${agesLabel(a)} ${genderLabel(g)}` }))
    );
    const header = [
      "style_code",
      "name",
      "users",
      "share_pct",
      ...crossCols.map((c) => c.label),
      "shares",
      "card_shares",
      "clicks",
      "history_in",
      "history_out",
      "anonymous",
      "anonymous_claimed",
    ];
    const lines = stats.map((s) =>
      [
        s.code,
        s.name,
        s.users,
        s.share.toFixed(2),
        ...crossCols.map((c) => s.cross[c.key] || 0),
        s.shares,
        s.cardShares,
        s.clicks,
        s.historyIn,
        s.historyOut,
        s.anonymous,
        s.anonymousClaimed,
      ]
        .map((v) => {
          const cell = String(v);
          return /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
        })
        .join(",")
    );
    // Excel 이 UTF-8 로 열도록 BOM 을 붙인다.
    const blob = new Blob(["﻿" + [header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `style-id-stats-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* -------------------------------------------------------- PDF 내보내기 */

  /** 화면이 이미 집계해 둔 값을 그대로 PDF 로 넘긴다. 리포트가 다시 세지 않는다. */
  const snapshot = (): StatsSnapshot => ({
    generatedAt: new Date(),
    totalUsers,
    diagnosedUsers: diagnosed.length,
    undiagnosedUsers: undiagnosed,
    usedCodes,
    totalCodes: stats.length,
    totalShares,
    totalCardShares,
    totalClicks,
    agesKeys,
    genderKeys,
    stats,
    historyBlocked,
    historyTotal: history.length,
    historyUsers,
    historyRecent,
    transitions,
    anonBlocked,
    anonTotal,
    anonClaimed,
    anonViaInvite,
    anonRecent,
    anonByGender,
    anonByAges,
  });

  const exportPdf = async () => {
    setExportingPdf(true);
    setError(null);
    try {
      // jsPDF 는 이 시점에만 필요하다. 모듈째 동적으로 불러온다.
      const { downloadStatsPdf } = await import("./pdf");
      await downloadStatsPdf(snapshot());
    } catch (err) {
      console.error("Failed to export stats PDF:", err);
      setError(err instanceof Error ? err.message : "PDF 를 만들지 못했습니다.");
    } finally {
      setExportingPdf(false);
    }
  };

  /* ------------------------------------------------------------ 렌더 */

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
          <p className="text-zinc-400 text-sm">관리자 계정만 통계를 조회할 수 있습니다.</p>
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

      <div className="w-full max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-zinc-800 gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold">Style ID 카드 통계</h2>
          <p className="text-xs text-zinc-400 mt-1">
            아이디별 사용자 분포 · 성별/연령대 교차 · 카드 공유 · 아이디 변경 이력 · 비회원 진단
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportPdf}
            disabled={loading || exportingPdf || stats.length === 0}
            className="h-9 px-4 rounded-lg text-xs font-bold bg-zinc-800 text-white hover:bg-zinc-700 disabled:opacity-30 active:scale-95 transition-all cursor-pointer"
          >
            {exportingPdf ? "PDF 만드는 중..." : "PDF 내보내기"}
          </button>
          <button
            onClick={exportCsv}
            disabled={loading || stats.length === 0}
            className="h-9 px-4 rounded-lg text-xs font-bold bg-zinc-800 text-white hover:bg-zinc-700 disabled:opacity-30 active:scale-95 transition-all cursor-pointer"
          >
            CSV 내보내기
          </button>
          <button
            onClick={loadStats}
            disabled={loading}
            className="h-9 px-4 rounded-lg text-xs font-bold bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 disabled:opacity-40 active:scale-95 transition-all cursor-pointer"
          >
            {loading ? "불러오는 중..." : "새로고침"}
          </button>
        </div>
      </div>

      <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col gap-6">
        {error ? (
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-6 text-sm text-red-300">
            통계를 불러오지 못했습니다: {error}
          </div>
        ) : null}

        {loading && stats.length === 0 ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-zinc-400 animate-pulse">통계를 집계하는 중...</p>
          </div>
        ) : (
          <>
            {/* ---------------------------------------------- 요약 카드 */}
            <section className="grid grid-cols-2 lg:grid-cols-6 gap-4">
              {[
                { label: "전체 사용자", value: totalUsers.toLocaleString(), sub: "profiles 전체" },
                {
                  label: "카드 보유(진단 완료)",
                  value: diagnosed.length.toLocaleString(),
                  sub: `전체의 ${fmtPct(pct(diagnosed.length, totalUsers))}`,
                },
                { label: "미진단", value: undiagnosed.toLocaleString(), sub: "style_code 없음" },
                {
                  label: "사용 중인 아이디",
                  value: `${usedCodes} / ${stats.length}`,
                  sub: "사용자 1명 이상",
                },
                {
                  label: "카드 공유",
                  value: totalCardShares.toLocaleString(),
                  sub: `전체 공유 ${totalShares.toLocaleString()}건 · 클릭 ${totalClicks.toLocaleString()}`,
                },
                {
                  label: "비회원 진단",
                  value: anonBlocked ? "-" : anonTotal.toLocaleString(),
                  sub: anonBlocked
                    ? "관리자 읽기 정책 필요"
                    : `가입 전환 ${anonClaimed.toLocaleString()} (${fmtPct(pct(anonClaimed, anonTotal))})`,
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5"
                >
                  <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-2">
                    {card.label}
                  </span>
                  <div className="text-2xl font-black text-[#FAEA4C]">{card.value}</div>
                  <p className="text-[11px] text-zinc-500 mt-1">{card.sub}</p>
                </div>
              ))}
            </section>

            {/* -------------------------------- 1. 아이디별 사용자 수·비율 */}
            <section className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6">
              <div className="flex items-baseline justify-between mb-5">
                <h3 className="text-sm font-bold">아이디별 사용자 수 · 비율</h3>
                <span className="text-[11px] text-zinc-500">
                  비율은 카드 보유 사용자 {diagnosed.length.toLocaleString()}명 기준
                </span>
              </div>

              {diagnosed.length === 0 ? (
                <p className="text-xs text-zinc-500 py-8 text-center">
                  아직 카드를 받은 사용자가 없습니다.
                </p>
              ) : (
                <div className="space-y-2">
                  {stats.map((s) => (
                    <div key={s.code} className="flex items-center gap-3">
                      <span className="w-14 shrink-0 bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.5 rounded text-center">
                        {s.code}
                      </span>
                      <span className="w-40 shrink-0 text-xs text-zinc-400 truncate" title={s.name}>
                        {s.name || "-"}
                      </span>
                      <div className="flex-grow h-5 bg-zinc-800/60 rounded-md overflow-hidden">
                        <div
                          className="h-full rounded-md bg-[#FAEA4C]/80 transition-all"
                          style={{ width: `${pct(s.users, maxUsers)}%` }}
                        />
                      </div>
                      <span className="w-16 shrink-0 text-right text-xs font-bold text-white font-mono">
                        {s.users.toLocaleString()}
                      </span>
                      <span className="w-16 shrink-0 text-right text-xs text-zinc-400 font-mono">
                        {fmtPct(s.share)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* --------------------------- 2. 성별·연령대 교차 분포 */}
            <section className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <h3 className="text-sm font-bold">성별 · 연령대 교차 분포</h3>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    카드 아트가 (아이디 × 연령대 × 성별) 단위라, 한 칸이 카드 한 장의 실사용량이다.
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { key: "gender", label: "성별" },
                      { key: "ages", label: "연령대" },
                      { key: "both", label: "교차" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setCrossView(tab.key)}
                      className={`h-8 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        crossView === tab.key
                          ? "bg-[#FAEA4C] text-[#121318]"
                          : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="text-zinc-500">
                      <th className="text-left font-bold py-2 pr-3 sticky left-0 bg-zinc-900">
                        아이디
                      </th>
                      {crossView === "gender" &&
                        genderKeys.map((g) => (
                          <th key={g} className="text-right font-bold py-2 px-3 whitespace-nowrap">
                            {genderLabel(g)}
                          </th>
                        ))}
                      {crossView === "ages" &&
                        agesKeys.map((a) => (
                          <th key={a} className="text-right font-bold py-2 px-3 whitespace-nowrap">
                            {agesLabel(a)}
                          </th>
                        ))}
                      {crossView === "both" &&
                        agesKeys.flatMap((a) =>
                          genderKeys.map((g) => (
                            <th
                              key={`${a}|${g}`}
                              className="text-right font-bold py-2 px-3 whitespace-nowrap"
                            >
                              {agesLabel(a)} {genderLabel(g)}
                            </th>
                          ))
                        )}
                      <th className="text-right font-bold py-2 pl-3">합계</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.map((s) => (
                      <tr key={s.code} className="border-t border-zinc-800/60">
                        <td className="py-2 pr-3 sticky left-0 bg-zinc-900">
                          <span className="bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.5 rounded">
                            {s.code}
                          </span>
                        </td>

                        {crossView === "gender" &&
                          genderKeys.map((g) => (
                            <td key={g} className="text-right py-2 px-3 font-mono text-zinc-300">
                              {(s.byGender[g] || 0).toLocaleString()}
                            </td>
                          ))}

                        {crossView === "ages" &&
                          agesKeys.map((a) => (
                            <td key={a} className="text-right py-2 px-3 font-mono text-zinc-300">
                              {(s.byAges[a] || 0).toLocaleString()}
                            </td>
                          ))}

                        {crossView === "both" &&
                          agesKeys.flatMap((a) =>
                            genderKeys.map((g) => {
                              const value = s.cross[`${a}|${g}`] || 0;
                              return (
                                <td key={`${a}|${g}`} className="py-1 px-1">
                                  <div
                                    className="rounded-md py-1 px-2 text-right font-mono"
                                    style={{
                                      backgroundColor:
                                        value > 0
                                          ? `rgba(250, 234, 76, ${0.08 + 0.5 * (value / maxCross)})`
                                          : "transparent",
                                      color: value > 0 ? "#fff" : "#52525b",
                                    }}
                                  >
                                    {value}
                                  </div>
                                </td>
                              );
                            })
                          )}

                        <td className="text-right py-2 pl-3 font-mono font-bold text-[#FAEA4C]">
                          {s.users.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* ----------------------------------- 3. 카드 공유 통계 */}
            <section className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6">
              <div className="flex items-baseline justify-between mb-5">
                <h3 className="text-sm font-bold">카드 공유 통계</h3>
                <span className="text-[11px] text-zinc-500">style_card_shares 기준</span>
              </div>

              {totalShares === 0 ? (
                <p className="text-xs text-zinc-500 py-8 text-center">공유 기록이 없습니다.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="text-zinc-500">
                        <th className="text-left font-bold py-2 pr-3">아이디</th>
                        <th className="text-left font-bold py-2 px-3">이름</th>
                        <th className="text-right font-bold py-2 px-3">사용자</th>
                        <th className="text-right font-bold py-2 px-3">공유</th>
                        <th className="text-right font-bold py-2 px-3">카드 공유</th>
                        <th className="text-right font-bold py-2 px-3">카드 공유 비율</th>
                        <th className="text-right font-bold py-2 px-3">클릭</th>
                        <th className="text-right font-bold py-2 pl-3">공유당 클릭</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...stats]
                        .sort((a, b) => b.shares - a.shares || b.users - a.users)
                        .map((s) => (
                          <tr key={s.code} className="border-t border-zinc-800/60">
                            <td className="py-2 pr-3">
                              <span className="bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.5 rounded">
                                {s.code}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-zinc-400 truncate max-w-[200px]">
                              {s.name || "-"}
                            </td>
                            <td className="text-right py-2 px-3 font-mono text-zinc-300">
                              {s.users.toLocaleString()}
                            </td>
                            <td className="text-right py-2 px-3 font-mono text-zinc-300">
                              {s.shares.toLocaleString()}
                            </td>
                            <td className="text-right py-2 px-3 font-mono text-white">
                              {s.cardShares.toLocaleString()}
                            </td>
                            <td className="text-right py-2 px-3 font-mono text-zinc-400">
                              {s.shares > 0 ? fmtPct(pct(s.cardShares, s.shares)) : "-"}
                            </td>
                            <td className="text-right py-2 px-3 font-mono text-zinc-300">
                              {s.clicks.toLocaleString()}
                            </td>
                            <td className="text-right py-2 pl-3 font-mono text-zinc-400">
                              {s.shares > 0 ? (s.clicks / s.shares).toFixed(1) : "-"}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* --------------------------------- 4. 아이디 변경 이력 */}
            <section className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6">
              <div className="flex items-baseline justify-between mb-5">
                <h3 className="text-sm font-bold">아이디 변경 이력 (재진단)</h3>
                <span className="text-[11px] text-zinc-500">profile_style_code_history 기준</span>
              </div>

              {historyBlocked ? (
                <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-5 text-xs text-zinc-400 leading-relaxed">
                  <p className="font-bold text-zinc-300 mb-2">이력 데이터가 비어 있습니다.</p>
                  <p>
                    아직 아이디가 바뀐 사용자가 없거나,{" "}
                    <code className="text-[#FAEA4C]">profile_style_code_history</code> 의 RLS 가
                    &lsquo;본인 이력만 조회&rsquo; 라 관리자도 전체를 읽지 못하는 상태입니다. 후자라면
                    Supabase Studio 에서{" "}
                    <code className="text-[#FAEA4C]">sqls/add_style_stats_admin_read.sql</code> 을 한
                    번 실행한 뒤 새로고침하세요.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { label: "총 변경", value: history.length },
                        { label: "변경 경험 사용자", value: historyUsers },
                        { label: "최근 30일", value: historyRecent },
                      ].map((c) => (
                        <div
                          key={c.label}
                          className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-4"
                        >
                          <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-1">
                            {c.label}
                          </span>
                          <div className="text-lg font-black text-[#FAEA4C]">
                            {c.value.toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-zinc-400 mb-2">아이디별 순증감</h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="text-zinc-500">
                              <th className="text-left font-bold py-2 pr-3">아이디</th>
                              <th className="text-right font-bold py-2 px-3">유입</th>
                              <th className="text-right font-bold py-2 px-3">유출</th>
                              <th className="text-right font-bold py-2 pl-3">순증감</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[...stats]
                              .filter((s) => s.historyIn > 0 || s.historyOut > 0)
                              .sort(
                                (a, b) => b.historyIn - b.historyOut - (a.historyIn - a.historyOut)
                              )
                              .map((s) => {
                                const net = s.historyIn - s.historyOut;
                                return (
                                  <tr key={s.code} className="border-t border-zinc-800/60">
                                    <td className="py-2 pr-3">
                                      <span className="bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.5 rounded">
                                        {s.code}
                                      </span>
                                    </td>
                                    <td className="text-right py-2 px-3 font-mono text-zinc-300">
                                      {s.historyIn}
                                    </td>
                                    <td className="text-right py-2 px-3 font-mono text-zinc-300">
                                      {s.historyOut}
                                    </td>
                                    <td
                                      className={`text-right py-2 pl-3 font-mono font-bold ${
                                        net > 0
                                          ? "text-[#FAEA4C]"
                                          : net < 0
                                          ? "text-[#FF0099]"
                                          : "text-zinc-500"
                                      }`}
                                    >
                                      {net > 0 ? `+${net}` : net}
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-zinc-400 mb-2">
                      많이 일어난 이동 경로 (상위 12)
                    </h4>
                    {transitions.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-4">
                        최초 진단만 있고 아이디가 바뀐 기록은 없습니다.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {transitions.map((t) => (
                          <div key={`${t.from}-${t.to}`} className="flex items-center gap-3">
                            <span className="w-14 shrink-0 bg-zinc-800 text-zinc-300 text-[10px] font-black px-1.5 py-0.5 rounded text-center">
                              {t.from}
                            </span>
                            <span className="text-zinc-600">→</span>
                            <span className="w-14 shrink-0 bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.5 rounded text-center">
                              {t.to}
                            </span>
                            <div className="flex-grow h-4 bg-zinc-800/60 rounded-md overflow-hidden">
                              <div
                                className="h-full bg-[#FAEA4C]/70 rounded-md"
                                style={{ width: `${pct(t.count, transitions[0].count)}%` }}
                              />
                            </div>
                            <span className="w-10 shrink-0 text-right text-xs font-mono text-zinc-300">
                              {t.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* ----------------------------------- 5. 비회원 진단 */}
            <section className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6">
              <div className="flex items-baseline justify-between mb-5">
                <h3 className="text-sm font-bold">비회원 진단 (로그인 전)</h3>
                <span className="text-[11px] text-zinc-500">anonymous_questionnaire_logs 기준</span>
              </div>

              {anonBlocked ? (
                <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-5 text-xs text-zinc-400 leading-relaxed">
                  <p className="font-bold text-zinc-300 mb-2">비회원 진단 데이터가 비어 있습니다.</p>
                  <p>
                    아직 로그인 없이 설문을 끝낸 방문자가 없거나,{" "}
                    <code className="text-[#FAEA4C]">anonymous_questionnaire_logs</code> 에 관리자
                    읽기 정책이 없어 관리자도 읽지 못하는 상태입니다. 후자라면 Supabase Studio 에서{" "}
                    <code className="text-[#FAEA4C]">sqls/add_anonymous_logs_admin_read.sql</code> 을
                    한 번 실행한 뒤 새로고침하세요.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    {[
                      { label: "비회원 진단", value: anonTotal.toLocaleString(), sub: "누적 건수" },
                      {
                        label: "가입 전환",
                        value: anonClaimed.toLocaleString(),
                        sub: "계정으로 옮겨진 건수",
                      },
                      {
                        label: "전환율",
                        value: fmtPct(pct(anonClaimed, anonTotal)),
                        sub: `미전환 ${(anonTotal - anonClaimed).toLocaleString()}건`,
                      },
                      {
                        label: "초대 링크 경유",
                        value: anonViaInvite.toLocaleString(),
                        sub: `전체의 ${fmtPct(pct(anonViaInvite, anonTotal))}`,
                      },
                      { label: "최근 30일", value: anonRecent.toLocaleString(), sub: "조회 시점 기준" },
                    ].map((c) => (
                      <div key={c.label} className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-4">
                        <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-1">
                          {c.label}
                        </span>
                        <div className="text-lg font-black text-[#FAEA4C]">{c.value}</div>
                        <p className="text-[11px] text-zinc-500 mt-1">{c.sub}</p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2">
                      <h4 className="text-xs font-bold text-zinc-400 mb-2">아이디별 비회원 진단 · 가입 전환</h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="text-zinc-500">
                              <th className="text-left font-bold py-2 pr-3">아이디</th>
                              <th className="text-left font-bold py-2 px-3">이름</th>
                              <th className="text-right font-bold py-2 px-3">비회원 진단</th>
                              <th className="text-right font-bold py-2 px-3">비율</th>
                              <th className="text-right font-bold py-2 px-3">가입 전환</th>
                              <th className="text-right font-bold py-2 pl-3">전환율</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[...stats]
                              .filter((s) => s.anonymous > 0)
                              .sort((a, b) => b.anonymous - a.anonymous || a.code.localeCompare(b.code))
                              .map((s) => (
                                <tr key={s.code} className="border-t border-zinc-800/60">
                                  <td className="py-2 pr-3">
                                    <span className="bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.5 rounded">
                                      {s.code}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-zinc-400 truncate max-w-[200px]">
                                    {s.name || "-"}
                                  </td>
                                  <td className="text-right py-2 px-3 font-mono text-white">
                                    {s.anonymous.toLocaleString()}
                                  </td>
                                  <td className="text-right py-2 px-3 font-mono text-zinc-400">
                                    {fmtPct(pct(s.anonymous, anonTotal))}
                                  </td>
                                  <td className="text-right py-2 px-3 font-mono text-zinc-300">
                                    {s.anonymousClaimed.toLocaleString()}
                                  </td>
                                  <td className="text-right py-2 pl-3 font-mono text-zinc-400">
                                    {fmtPct(pct(s.anonymousClaimed, s.anonymous))}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="space-y-5">
                      {[
                        { title: "성별", keys: anonGenderKeys, counts: anonByGender, label: genderLabel },
                        { title: "연령대", keys: anonAgesKeys, counts: anonByAges, label: agesLabel },
                      ].map((group) => (
                        <div key={group.title}>
                          <h4 className="text-xs font-bold text-zinc-400 mb-2">{group.title}</h4>
                          <div className="space-y-2">
                            {group.keys.map((k) => {
                              const value = group.counts[k] || 0;
                              return (
                                <div key={k} className="flex items-center gap-3">
                                  <span className="w-20 shrink-0 text-xs text-zinc-400">{group.label(k)}</span>
                                  <div className="flex-grow h-4 bg-zinc-800/60 rounded-md overflow-hidden">
                                    <div
                                      className="h-full bg-[#FAEA4C]/70 rounded-md"
                                      style={{ width: `${pct(value, anonTotal)}%` }}
                                    />
                                  </div>
                                  <span className="w-10 shrink-0 text-right text-xs font-mono text-zinc-300">
                                    {value.toLocaleString()}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
