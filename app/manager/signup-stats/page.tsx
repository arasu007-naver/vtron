"use client";

/**
 * /manager/signup-stats — 가입자 통계 (드릴다운)
 *
 * 월 → 주 → 일 로 내려가면서, 각 단계마다
 *   1) 그 구간의 신규 가입자 수(델타)
 *   2) 그 구간의 코드별 가입자 분포
 * 를 같이 본다. 구간을 고르면 한 단계 더 내려간다.
 *
 * 가입 시각의 출처
 *   profiles 에는 created_at 이 없고 updated_at 은 전부 비어 있다. 진짜 가입
 *   시각은 auth.users.created_at 인데 service_role 키가 있어야 읽을 수 있다.
 *   클라이언트가 볼 수 있는 시각 중 가입 시점에 가장 가까운 것은
 *   registration_completed_at(등록 완료 시각, sqls/add_signup_status.sql)이라
 *   이 값을 기준으로 센다. 그래서 아직 등록을 마치지 않은 계정
 *   (signup_step <> 'done')은 집계에서 빠지며, 그 수를 화면에 함께 표시한다.
 *
 * 날짜 경계는 KST 다. UTC 로 끊으면 밤 9시 이후 가입이 전날로 밀린다.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";

/* ------------------------------------------------------------------ 타입 */

interface ProfileRow {
  style_code: string | null;
  signup_step: string | null;
  registration_completed_at: string | null;
}

interface CodeRow {
  style_code: string;
  name: string | null;
}

/** 집계의 최소 단위. 가입자 한 명이 언제·어느 코드로 들어왔는지. */
interface Signup {
  month: string; // 'YYYY-MM'
  week: number; // 그 달의 몇 번째 7일 묶음인지 (1부터)
  day: string; // 'YYYY-MM-DD'
  code: string | null;
}

/** 어디까지 파고들었는지. 아무것도 없으면 전체 기간이다. */
interface Scope {
  month?: string;
  week?: number;
  day?: string;
}

/** 한 구간의 집계 결과. 목록의 행 하나에 대응한다. */
interface Bucket {
  key: string;
  label: string;
  sub: string;
  count: number;
  diagnosed: number;
}

const UNSET_CODE = "__unset__";

/* ------------------------------------------------------------------ 날짜 */

/**
 * KST 기준 'YYYY-MM-DD'.
 *
 * sv-SE 로케일이 ISO 와 같은 표기를 준다. timeZone 을 넘기면 변환까지 해 주므로
 * 직접 9시간을 더하는 것보다 안전하다.
 */
const KST_DAY = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function kstDayKey(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return KST_DAY.format(date);
}

/** 그 달의 며칠까지 있는지. 마지막 주가 7일이 안 되는 경우를 정확히 끊는다. */
function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * 그 달 1일부터 7일씩 묶은 주차.
 *
 * ISO 주(월요일 시작)를 쓰면 한 주가 두 달에 걸쳐 월 아래로 깔끔히 들어가지
 * 않는다. 여기서는 월 → 주 → 일 이 계층이어야 하므로, 모든 날이 자기 달의 주
 * 하나에만 속하도록 1~7 / 8~14 / 15~21 / 22~28 / 29~ 로 끊는다.
 */
function weekOfMonth(day: string): number {
  return Math.floor((Number(day.slice(8, 10)) - 1) / 7) + 1;
}

function weekRange(month: string, week: number): { start: string; end: string } {
  const last = daysInMonth(month);
  const startDay = (week - 1) * 7 + 1;
  const endDay = Math.min(week * 7, last);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { start: `${month}-${pad(startDay)}`, end: `${month}-${pad(endDay)}` };
}

function monthLabel(month: string): string {
  const [y, m] = month.split("-");
  return `${y}년 ${Number(m)}월`;
}

function dayLabel(day: string): string {
  const weekday = new Date(`${day}T00:00:00+09:00`).toLocaleDateString("ko-KR", {
    weekday: "short",
    timeZone: "Asia/Seoul",
  });
  return `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일 (${weekday})`;
}

const fmtPct = (part: number, total: number) =>
  total > 0 ? `${((part / total) * 100).toFixed(1)}%` : "-";

/* ------------------------------------------------------------------ 조회 */

/** PostgREST 는 한 번에 1000행까지만 준다. 전부 받아서 브라우저에서 집계한다. */
const PAGE_SIZE = 1000;

async function fetchAll<T>(table: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const chunk = (data ?? []) as unknown as T[];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) break;
  }
  return rows;
}

/* ------------------------------------------------------------------ 화면 */

export default function SignupStatsPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [codes, setCodes] = useState<CodeRow[]>([]);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);

  const [scope, setScope] = useState<Scope>({});

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [codeRows, profileRows] = await Promise.all([
        fetchAll<CodeRow>("style_codes", "style_code, name").catch(() => [] as CodeRow[]),
        fetchAll<ProfileRow>("profiles", "style_code, signup_step, registration_completed_at"),
      ]);
      setCodes(codeRows);
      setProfiles(profileRows);
    } catch (err) {
      console.error("Failed to load signup stats:", err);
      setError(err instanceof Error ? err.message : "가입자 통계를 불러오지 못했습니다.");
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

  /** 가입 시각이 있는 사람만 센다. 없는 사람 수는 따로 보여 준다. */
  const signups = useMemo<Signup[]>(() => {
    const rows: Signup[] = [];
    for (const p of profiles) {
      if (!p.registration_completed_at) continue;
      const day = kstDayKey(p.registration_completed_at);
      if (!day) continue;
      rows.push({
        month: day.slice(0, 7),
        week: weekOfMonth(day),
        day,
        code: p.style_code || null,
      });
    }
    return rows;
  }, [profiles]);

  const undated = profiles.length - signups.length;

  const codeName = useMemo(() => {
    const map = new Map<string, string>();
    codes.forEach((c) => map.set(c.style_code, c.name || ""));
    return map;
  }, [codes]);

  /** 현재 구간에 속한 가입자만. 아무 것도 안 고르면 전체다. */
  const scoped = useMemo(() => {
    return signups.filter((s) => {
      if (scope.month && s.month !== scope.month) return false;
      if (scope.week !== undefined && s.week !== scope.week) return false;
      if (scope.day && s.day !== scope.day) return false;
      return true;
    });
  }, [signups, scope]);

  /** 지금 화면에서 한 단계 더 내려갈 수 있는 단위. */
  const childLevel: "month" | "week" | "day" | null = scope.day
    ? null
    : scope.week !== undefined
      ? "day"
      : scope.month
        ? "week"
        : "month";

  /** 하위 구간별 신규 가입자(델타). 목록이자 드릴다운 버튼이 된다. */
  const buckets = useMemo<Bucket[]>(() => {
    if (!childLevel) return [];

    const grouped = new Map<string, Signup[]>();
    for (const s of scoped) {
      const key =
        childLevel === "month" ? s.month : childLevel === "week" ? String(s.week) : s.day;
      const list = grouped.get(key);
      if (list) list.push(s);
      else grouped.set(key, [s]);
    }

    const keys = [...grouped.keys()].sort((a, b) =>
      childLevel === "week" ? Number(a) - Number(b) : a.localeCompare(b)
    );

    return keys.map((key) => {
      const rows = grouped.get(key) ?? [];
      const diagnosed = rows.filter((r) => r.code).length;

      if (childLevel === "month") {
        return { key, label: monthLabel(key), sub: key, count: rows.length, diagnosed };
      }
      if (childLevel === "week") {
        const { start, end } = weekRange(scope.month as string, Number(key));
        return {
          key,
          label: `${key}주차`,
          sub: `${start.slice(5)} ~ ${end.slice(5)}`,
          count: rows.length,
          diagnosed,
        };
      }
      return { key, label: dayLabel(key), sub: key, count: rows.length, diagnosed };
    });
  }, [scoped, childLevel, scope.month]);

  const maxBucket = useMemo(() => Math.max(1, ...buckets.map((b) => b.count)), [buckets]);

  /** 현재 구간의 코드별 분포. 사람이 있는 코드를 많은 순으로 세운다. */
  const codeStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of scoped) {
      const key = s.code || UNSET_CODE;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => {
        if (a.code === UNSET_CODE) return 1;
        if (b.code === UNSET_CODE) return -1;
        return b.count - a.count || a.code.localeCompare(b.code);
      });
  }, [scoped]);

  const maxCode = useMemo(() => Math.max(1, ...codeStats.map((c) => c.count)), [codeStats]);

  const diagnosedCount = scoped.filter((s) => s.code).length;

  /** 현재 구간 이름. 요약 카드와 CSV 파일 이름에 쓴다. */
  const scopeTitle = useMemo(() => {
    if (scope.day) return dayLabel(scope.day);
    if (scope.week !== undefined && scope.month) {
      const { start, end } = weekRange(scope.month, scope.week);
      return `${monthLabel(scope.month)} ${scope.week}주차 (${start.slice(5)} ~ ${end.slice(5)})`;
    }
    if (scope.month) return monthLabel(scope.month);
    return "전체 기간";
  }, [scope]);

  const crumbs = useMemo(() => {
    const list: { label: string; scope: Scope }[] = [{ label: "전체 기간", scope: {} }];
    if (scope.month) list.push({ label: monthLabel(scope.month), scope: { month: scope.month } });
    if (scope.week !== undefined && scope.month) {
      list.push({
        label: `${scope.week}주차`,
        scope: { month: scope.month, week: scope.week },
      });
    }
    if (scope.day) {
      list.push({
        label: dayLabel(scope.day),
        scope: { month: scope.month, week: scope.week, day: scope.day },
      });
    }
    return list;
  }, [scope]);

  const drillInto = (bucketKey: string) => {
    if (childLevel === "month") setScope({ month: bucketKey });
    else if (childLevel === "week") setScope({ month: scope.month, week: Number(bucketKey) });
    else if (childLevel === "day")
      setScope({ month: scope.month, week: scope.week, day: bucketKey });
  };

  const exportCsv = () => {
    const lines: string[] = [];
    lines.push(`# 가입자 통계 · ${scopeTitle}`);
    lines.push(`# 기준: profiles.registration_completed_at (KST)`);
    lines.push("");
    if (buckets.length > 0) {
      lines.push("구간,신규 가입자,진단 완료");
      buckets.forEach((b) => lines.push(`"${b.label} (${b.sub})",${b.count},${b.diagnosed}`));
      lines.push("");
    }
    lines.push("아이디,이름,가입자");
    codeStats.forEach((c) =>
      lines.push(
        `${c.code === UNSET_CODE ? "미진단" : c.code},"${codeName.get(c.code) ?? ""}",${c.count}`
      )
    );

    const blob = new Blob([`﻿${lines.join("\n")}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `signup-stats-${scope.day ?? (scope.month ? `${scope.month}${scope.week !== undefined ? `-w${scope.week}` : ""}` : "all")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
          <p className="text-zinc-400 text-sm">관리자 계정만 가입자 통계를 조회할 수 있습니다.</p>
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
          <h2 className="text-xl font-bold">가입자 통계</h2>
          <p className="text-xs text-zinc-400 mt-1">
            월 → 주 → 일 로 내려가며 신규 가입자(델타)와 아이디별 분포를 본다. 구간을 누르면 한 단계
            더 들어간다.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportCsv}
            disabled={loading || scoped.length === 0}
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
            가입자 통계를 불러오지 못했습니다: {error}
          </div>
        ) : null}

        {loading && signups.length === 0 ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-zinc-400 animate-pulse">가입자를 집계하는 중...</p>
          </div>
        ) : (
          <>
            {/* -------------------------------------------- 드릴다운 경로 */}
            <nav className="flex items-center gap-2 flex-wrap text-xs">
              {crumbs.map((crumb, index) => {
                const isLast = index === crumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${index}`}>
                    {index > 0 ? <span className="text-zinc-600">›</span> : null}
                    <button
                      onClick={() => setScope(crumb.scope)}
                      disabled={isLast}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                        isLast
                          ? "bg-[#FAEA4C] text-[#121318] cursor-default"
                          : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800 cursor-pointer active:scale-95"
                      }`}
                    >
                      {crumb.label}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>

            {/* -------------------------------------------------- 요약 카드 */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: "신규 가입자",
                  value: scoped.length.toLocaleString(),
                  sub: scopeTitle,
                },
                {
                  label: "진단 완료",
                  value: diagnosedCount.toLocaleString(),
                  sub: `이 구간의 ${fmtPct(diagnosedCount, scoped.length)}`,
                },
                {
                  label: "미진단",
                  value: (scoped.length - diagnosedCount).toLocaleString(),
                  sub: "style_code 없음",
                },
                {
                  label: "전체 대비",
                  value: fmtPct(scoped.length, signups.length),
                  sub: `전체 가입자 ${signups.length.toLocaleString()}명`,
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5"
                >
                  <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-2">
                    {card.label}
                  </span>
                  <strong className="text-2xl font-bold text-white block">{card.value}</strong>
                  <span className="text-[11px] text-zinc-500 mt-1 block">{card.sub}</span>
                </div>
              ))}
            </section>

            {undated > 0 ? (
              <p className="text-[11px] text-amber-300/80 bg-amber-400/5 border border-amber-400/20 rounded-xl px-4 py-3">
                가입 완료 시각(<code className="font-mono">registration_completed_at</code>)이 없는{" "}
                <strong>{undated}명</strong>은 집계에서 빠졌습니다. 등록을 아직 마치지 않은
                계정입니다.
              </p>
            ) : null}

            {/* ------------------------------------ 구간별 신규 가입자(델타) */}
            <section className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6">
              <div className="flex items-baseline justify-between mb-4">
                <h3 className="text-sm font-bold">
                  {childLevel === "month"
                    ? "월별 신규 가입자"
                    : childLevel === "week"
                      ? "주간 신규 가입자"
                      : childLevel === "day"
                        ? "일별 신규 가입자"
                        : "가장 아래 구간입니다"}
                </h3>
                {childLevel ? (
                  <span className="text-[11px] text-zinc-500">눌러서 한 단계 더 보기</span>
                ) : null}
              </div>

              {!childLevel ? (
                <p className="text-xs text-zinc-500 py-4">
                  하루보다 더 잘게 나누지 않습니다. 위 경로를 눌러 상위 구간으로 돌아가세요.
                </p>
              ) : buckets.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">이 구간에 가입자가 없습니다.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {buckets.map((bucket, index) => {
                    const previous = index > 0 ? buckets[index - 1].count : null;
                    const delta = previous === null ? null : bucket.count - previous;
                    return (
                      <li key={bucket.key}>
                        <button
                          onClick={() => drillInto(bucket.key)}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-zinc-800/60 transition-colors cursor-pointer text-left group"
                        >
                          <span className="w-40 shrink-0">
                            <span className="text-xs font-bold text-white block group-hover:text-[#FAEA4C] transition-colors">
                              {bucket.label}
                            </span>
                            <span className="text-[10px] text-zinc-500 font-mono">{bucket.sub}</span>
                          </span>

                          <span className="flex-1 h-2.5 bg-zinc-800/60 rounded-full overflow-hidden">
                            <span
                              className="block h-full bg-[#FAEA4C] rounded-full"
                              style={{ width: `${(bucket.count / maxBucket) * 100}%` }}
                            />
                          </span>

                          <span className="w-16 shrink-0 text-right text-sm font-bold text-white tabular-nums">
                            {bucket.count.toLocaleString()}
                          </span>
                          <span className="w-14 shrink-0 text-right text-[11px] tabular-nums">
                            {delta === null ? (
                              <span className="text-zinc-600">-</span>
                            ) : delta > 0 ? (
                              <span className="text-emerald-400">+{delta}</span>
                            ) : delta < 0 ? (
                              <span className="text-red-400">{delta}</span>
                            ) : (
                              <span className="text-zinc-500">0</span>
                            )}
                          </span>
                          <span className="w-20 shrink-0 text-right text-[11px] text-zinc-500 tabular-nums">
                            진단 {bucket.diagnosed}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* ------------------------------------- 현재 구간의 아이디별 분포 */}
            <section className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6">
              <div className="flex items-baseline justify-between mb-4">
                <h3 className="text-sm font-bold">아이디별 가입자</h3>
                <span className="text-[11px] text-zinc-500">{scopeTitle}</span>
              </div>

              {codeStats.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">이 구간에 가입자가 없습니다.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {codeStats.map((stat) => {
                    const isUnset = stat.code === UNSET_CODE;
                    return (
                      <li key={stat.code} className="flex items-center gap-3 px-3 py-2">
                        <span className="w-40 shrink-0">
                          <span
                            className={`text-xs font-bold font-mono block ${
                              isUnset ? "text-zinc-500" : "text-white"
                            }`}
                          >
                            {isUnset ? "미진단" : stat.code}
                          </span>
                          <span className="text-[10px] text-zinc-500 truncate block">
                            {isUnset ? "style_code 없음" : (codeName.get(stat.code) ?? "")}
                          </span>
                        </span>

                        <span className="flex-1 h-2.5 bg-zinc-800/60 rounded-full overflow-hidden">
                          <span
                            className={`block h-full rounded-full ${
                              isUnset ? "bg-zinc-600" : "bg-[#FAEA4C]"
                            }`}
                            style={{ width: `${(stat.count / maxCode) * 100}%` }}
                          />
                        </span>

                        <span className="w-16 shrink-0 text-right text-sm font-bold text-white tabular-nums">
                          {stat.count.toLocaleString()}
                        </span>
                        <span className="w-16 shrink-0 text-right text-[11px] text-zinc-500 tabular-nums">
                          {fmtPct(stat.count, scoped.length)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <p className="text-[11px] text-zinc-600 pb-4">
              가입 시각 기준: <code className="font-mono">profiles.registration_completed_at</code>{" "}
              (KST). 주차는 그 달 1일부터 7일 단위로 끊는다.
              {loadedAt ? ` · 불러온 시각 ${new Date(loadedAt).toLocaleString("ko-KR")}` : ""}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
