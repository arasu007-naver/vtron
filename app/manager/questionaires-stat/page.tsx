"use client";

/**
 * /manager/questionaires-stat — 스타일 계산 통계
 *
 * 설문을 풀어 스타일 아이디가 계산된 모든 기록을 한데 모아 본다.
 *   · 회원 계산   user_questionnaire_logs      (성별·연령대는 profiles 에서 가져온다)
 *   · 비회원 계산 anonymous_questionnaire_logs (계산 시점의 성별·연령대가 행에 있다)
 *
 * 비회원 기록은 가입하면 user_questionnaire_logs 로 한 행이 복사되고 user_log_id 가
 * 채워진다. 그 행은 회원 쪽에서 이미 세므로 비회원 쪽에서는 뺀다(이중 집계 방지).
 * 회원 로그를 읽을 수 없는 상태면 뺄 짝이 없으니 비회원 행을 모두 센다.
 *
 * 맨 아래 '일일 계산 통계' 는 한국 시각 09:00 을 하루의 경계로 삼아
 * 전일 09:00 ~ 당일 09:00, 당일 09:00 ~ 현재 두 구간을 따로 센다(기간 필터와 무관).
 *
 * 집계는 브라우저에서 한다(/manager/style-stats 와 같은 이유).
 * 두 로그 표 모두 관리자 읽기 정책이 있어야 전체가 보인다.
 *   sqls/add_questionnaire_logs_admin_read.sql
 *   sqls/add_anonymous_logs_admin_read.sql
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";
import { AGES_ORDER, GENDER_ORDER, UNSET, agesLabel, fmtPct, genderLabel, pct } from "../style-stats/types";
import BarList from "./BarList";
import LineChart, { type LinePoint } from "./LineChart";
import PieChart, { type PieSlice } from "./PieChart";
import type { CodeCard, DailyWindow, PieSpec, QuestionnaireStatsSnapshot, SummaryCard } from "./types";

/* ------------------------------------------------------------------ 색 */

/** 어두운 배경용 범주 색 8개. 순서대로만 쓴다. */
const SERIES = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"];
/** 미지정·기타. 범주 색과 겹치지 않는 회색. */
const MUTED = "#71717a";

/** 연령대는 값마다 색을 고정한다. 필터를 바꿔도 같은 연령대는 같은 색이다. */
const AGES_COLOR: Record<string, string> = {
  "25_below": SERIES[0],
  "25_29": SERIES[1],
  "30s": SERIES[2],
  "40s": SERIES[3],
  "50s_above": SERIES[4],
  "10s": SERIES[5],
  "20s": SERIES[6],
  "40s_above": SERIES[7],
};
const GENDER_COLOR: Record<string, string> = { female: SERIES[4], male: SERIES[0] };

/** 파이 지름. 아이디별 카드(112)를 뺀 나머지는 기본 크기의 2.88배(2.4 × 1.2)로 크게 그린다. */
const LARGE_PIE = Math.round(132 * 2.4 * 1.2);
const DAILY_PIE = Math.round(112 * 2.4 * 1.2);

/** 통계에서 빼는 예전 연령 구간 값. */
const LEGACY_AGES = new Set(["10s", "20s", "40s_above"]);

const agesColor = (a: string) => AGES_COLOR[a] ?? MUTED;
const genderColor = (g: string) => GENDER_COLOR[g] ?? MUTED;

/**
 * 순위 i 번째 조각의 색. 8개까지는 SERIES, 그 뒤는 황금각으로 색상환을 돌려
 * 이웃한 조각끼리 겹치지 않는 색을 만든다(기타로 묶지 않고 모두 보여 주므로).
 */
function rankColor(i: number): string {
  if (i < SERIES.length) return SERIES[i];
  const n = i - SERIES.length;
  const hue = Math.round((n * 137.508 + 20) % 360);
  const light = n % 2 === 0 ? 62 : 48;
  return `hsl(${hue}, 60%, ${light}%)`;
}

/* ------------------------------------------------------------------ 타입 */

interface UserLogRow {
  id: string;
  user_id: string;
  style_code: string;
  style_intensity: string | null;
  version: number | null;
  created_at: string;
}

interface AnonLogRow {
  id: string;
  style_code: string;
  style_intensity: string | null;
  gender: string | null;
  ages: string | null;
  version: number | null;
  user_log_id: string | null;
  claimed_by: string | null;
  claimed_at: string | null;
  created_at: string;
}

interface ProfileRow {
  id: string;
  gender: string | null;
  ages: string | null;
}

interface CodeRow {
  style_code: string;
  name: string | null;
}

type Source = "user" | "anon";

/** 두 로그 표를 한 모양으로 맞춘 계산 한 건. */
interface CalcRecord {
  source: Source;
  userId: string | null;
  code: string;
  intensity: string;
  gender: string;
  ages: string;
  version: number | null;
  createdAt: number;
}

/* ------------------------------------------------------------------ 조회 */

const PAGE_SIZE = 1000;

/** PostgREST 는 한 번에 1000행까지만 준다. 페이지가 흔들리지 않게 id 로 정렬해서 모두 받는다. */
async function fetchAll<T>(
  table: string,
  columns: string,
  eq?: readonly [column: string, value: string]
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from(table).select(columns);
    if (eq) query = query.eq(eq[0], eq[1]);
    const { data, error } = await query
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const chunk = (data ?? []) as unknown as T[];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) break;
  }
  return rows;
}

/* ------------------------------------------------------------------ 집계 도우미 */

function countBy<T>(items: T[], keyOf: (item: T) => string): Record<string, number> {
  const counter: Record<string, number> = {};
  items.forEach((item) => {
    const key = keyOf(item);
    counter[key] = (counter[key] || 0) + 1;
  });
  return counter;
}

/** 알려진 순서 먼저, 낯선 값은 가나다순, 미지정은 맨 뒤. */
function orderKeys(seen: Iterable<string>, known: string[]): string[] {
  const set = new Set(seen);
  const head = known.filter((k) => set.has(k));
  const extra = [...set].filter((k) => k !== UNSET && !known.includes(k)).sort();
  return set.has(UNSET) ? [...head, ...extra, UNSET] : [...head, ...extra];
}

function agesSlices(counter: Record<string, number>): PieSlice[] {
  return orderKeys(Object.keys(counter), AGES_ORDER).map((a) => ({
    key: a,
    label: agesLabel(a),
    value: counter[a] || 0,
    color: agesColor(a),
  }));
}

function genderSlices(counter: Record<string, number>): PieSlice[] {
  return orderKeys(Object.keys(counter), GENDER_ORDER).map((g) => ({
    key: g,
    label: genderLabel(g),
    value: counter[g] || 0,
    color: genderColor(g),
  }));
}

/** 값이 많은 순으로 색을 입힌다. '기타' 로 묶지 않고 모든 키를 보여 준다. */
function rankedSlices(counter: Record<string, number>, labelOf: (k: string) => string): PieSlice[] {
  return Object.entries(counter)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, v], i) => ({
      key: k,
      label: labelOf(k),
      value: v,
      color: k === UNSET ? MUTED : rankColor(i),
    }));
}

/** 한 묶음의 계산 기록을 아이디 · 성별 · 연령대로 나눈 파이. 전체 분포와 일일 구간이 함께 쓴다. */
function distributionPies(list: CalcRecord[], codeLabel: (code: string) => string): PieSpec[] {
  return [
    { key: "code", title: "스타일 아이디", slices: rankedSlices(countBy(list, (r) => r.code), codeLabel) },
    { key: "gender", title: "성별", slices: genderSlices(countBy(list, (r) => r.gender)) },
    { key: "ages", title: "연령대", slices: agesSlices(countBy(list, (r) => r.ages)) },
  ];
}

/** 회원은 가장 마지막 계산 하나만 남긴다. 비회원은 사람을 알 수 없어 그대로 둔다. */
function latestPerMember(list: CalcRecord[]): CalcRecord[] {
  const latest = new Map<string, CalcRecord>();
  const anon: CalcRecord[] = [];
  list.forEach((r) => {
    if (!r.userId) {
      anon.push(r);
      return;
    }
    const prev = latest.get(r.userId);
    if (!prev || r.createdAt > prev.createdAt) latest.set(r.userId, r);
  });
  return [...latest.values(), ...anon];
}

/* ------------------------------------------------------------------ 시각 */

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 한국 시각으로 그날의 09:00. 보는 사람의 브라우저 시간대와 무관하다(KST 09:00 = UTC 자정). */
const kstNineOf = (ms: number) => Math.floor((ms + KST_OFFSET_MS) / DAY_MS) * DAY_MS;

/** 한국 시각으로 "10.1(목) 09:00". */
function fmtKst(ms: number): string {
  const d = new Date(ms + KST_OFFSET_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]}) ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** 한국 시각 날짜를 date input 값("YYYY-MM-DD") 으로. day 를 주면 그 달의 그날로 바꾼다. */
function kstDateInput(ms: number, day?: number): string {
  const d = new Date(ms + KST_OFFSET_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(day ?? d.getUTCDate())}`;
}

/** 그 시각이 속한 한국 날짜의 00:00. */
const kstMidnightOf = (ms: number) => Math.floor((ms + KST_OFFSET_MS) / DAY_MS) * DAY_MS - KST_OFFSET_MS;

/** 그 시각이 속한 한국 시각 주(월 ~ 일)의 월요일 00:00. */
function kstMondayOf(ms: number): number {
  const midnight = kstMidnightOf(ms);
  const weekday = new Date(midnight + KST_OFFSET_MS).getUTCDay(); // 0 = 일
  return midnight - ((weekday + 6) % 7) * DAY_MS;
}

/** date input 값의 한국 시각 00:00. */
function kstStartOf(value: string): number {
  const [y, m, d] = value.split("-").map(Number);
  return Date.UTC(y, m - 1, d) - KST_OFFSET_MS;
}

/* ------------------------------------------------------------------ 필터 */

const PERIODS = [
  { key: "all", label: "전체 기간", days: null },
  { key: "90", label: "최근 90일", days: 90 },
  { key: "30", label: "최근 30일", days: 30 },
  { key: "7", label: "최근 7일", days: 7 },
] as const;
/** "custom" 은 날짜 입력으로 '조회' 한 구간. 그때는 기간 버튼이 하나도 켜지지 않는다. */
type PeriodKey = (typeof PERIODS)[number]["key"] | "custom";

interface DateRange {
  from: number; // 시작일 00:00 (KST)
  to: number; // 최종일 다음날 00:00 (KST) — 미만
  label: string;
}

const SOURCES = [
  { key: "all", label: "회원 + 비회원" },
  { key: "user", label: "회원만" },
  { key: "anon", label: "비회원만" },
] as const;
type SourceKey = (typeof SOURCES)[number]["key"];

const COUNT_MODES = [
  { key: "every", label: "모든 계산" },
  { key: "latest", label: "회원당 최신 1건" },
] as const;
type CountMode = (typeof COUNT_MODES)[number]["key"];

function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {options.map((opt) => (
        <button
          key={opt.key}
          onClick={() => onChange(opt.key)}
          className={`h-8 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            value === opt.key
              ? "bg-[#FAEA4C] text-[#121318]"
              : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function Section({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-sm font-bold">{title}</h3>
          {description ? <p className="text-[11px] text-zinc-500 mt-1">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ 화면 */

export default function QuestionnaireStatsPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);

  const [codes, setCodes] = useState<CodeRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [userLogs, setUserLogs] = useState<UserLogRow[]>([]);
  const [anonLogs, setAnonLogs] = useState<AnonLogRow[]>([]);
  const [userBlocked, setUserBlocked] = useState(false);
  const [anonBlocked, setAnonBlocked] = useState(false);

  const [period, setPeriod] = useState<PeriodKey>("all");
  // 날짜 입력은 고치는 중인 값이고, '조회' 를 눌러야 appliedRange 로 옮겨져 통계에 쓰인다.
  const [startDate, setStartDate] = useState(() => kstDateInput(Date.now(), 1));
  const [endDate, setEndDate] = useState(() => kstDateInput(Date.now()));
  const [appliedRange, setAppliedRange] = useState<DateRange | null>(null);
  const rangeInvalid = !startDate || !endDate || startDate > endDate;
  const [sourceFilter, setSourceFilter] = useState<SourceKey>("all");
  const [countMode, setCountMode] = useState<CountMode>("every");
  const [versionFilter, setVersionFilter] = useState<string>("all");
  const [showCross, setShowCross] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadStats = useCallback(async (adminId: string) => {
    setLoading(true);
    setError(null);
    try {
      const [codeRows, profileRows] = await Promise.all([
        fetchAll<CodeRow>("style_codes", "style_code, name").catch(() => [] as CodeRow[]),
        fetchAll<ProfileRow>("profiles", "id, gender, ages"),
      ]);
      setCodes(codeRows);
      setProfiles(profileRows);

      // 관리자 읽기 정책이 없으면 '본인 로그' 정책만 걸려 관리자 자신의 로그만 온다.
      // 다른 사람 로그가 한 건도 없으면 정책이 없는 것으로 보고 안내로 대체한다.
      try {
        const rows = await fetchAll<UserLogRow>(
          "user_questionnaire_logs",
          "id, user_id, style_code, style_intensity, version, created_at"
        );
        const blocked = !rows.some((r) => r.user_id !== adminId);
        setUserLogs(blocked ? [] : rows);
        setUserBlocked(blocked);
      } catch {
        setUserLogs([]);
        setUserBlocked(true);
      }

      // 비회원 로그는 정책이 없으면 RLS 가 0건을 돌려준다.
      try {
        const rows = await fetchAll<AnonLogRow>(
          "anonymous_questionnaire_logs",
          "id, style_code, style_intensity, gender, ages, version, user_log_id, claimed_by, claimed_at, created_at",
          ["site", "stmx"]
        );
        setAnonLogs(rows);
        setAnonBlocked(rows.length === 0);
      } catch {
        setAnonLogs([]);
        setAnonBlocked(true);
      }
    } catch (err) {
      console.error("Failed to load questionnaire stats:", err);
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
      if (profile?.is_admin) loadStats(session.user.id);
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

  /* ------------------------------------------------------------ 통합 */

  const nameByCode = useMemo(() => new Map(codes.map((c) => [c.style_code, c.name || ""])), [codes]);
  const codeLabel = useCallback(
    (code: string) => {
      const name = nameByCode.get(code);
      return name ? `${code} ${name}` : code;
    },
    [nameByCode]
  );

  /** 두 로그 표를 합친 전체 계산 기록. 필터 전. */
  const allRecords = useMemo<CalcRecord[]>(() => {
    const profileById = new Map(profiles.map((p) => [p.id, p]));
    const fromUsers: CalcRecord[] = userLogs.map((l) => {
      const p = profileById.get(l.user_id);
      return {
        source: "user",
        userId: l.user_id,
        code: l.style_code,
        intensity: l.style_intensity || UNSET,
        gender: p?.gender || UNSET,
        ages: p?.ages || UNSET,
        version: l.version,
        createdAt: new Date(l.created_at).getTime(),
      };
    });
    // 회원 로그로 옮겨 간 비회원 행은 회원 쪽에서 이미 센다.
    const fromAnon: CalcRecord[] = anonLogs
      .filter((l) => userBlocked || !l.user_log_id)
      .map((l) => ({
        source: "anon",
        userId: null,
        code: l.style_code,
        intensity: l.style_intensity || UNSET,
        gender: l.gender || UNSET,
        ages: l.ages || UNSET,
        version: l.version,
        createdAt: new Date(l.created_at).getTime(),
      }));
    // 예전 연령 구간(10대·20대·40대 이상 (구))으로 남은 기록은 통계에서 뺀다.
    return [...fromUsers, ...fromAnon].filter((r) => !LEGACY_AGES.has(r.ages));
  }, [profiles, userLogs, anonLogs, userBlocked]);

  const versions = useMemo(
    () =>
      [...new Set(allRecords.map((r) => r.version).filter((v): v is number => v !== null))].sort(
        (a, b) => b - a
      ),
    [allRecords]
  );

  /** 기간을 뺀 나머지 필터(회원/비회원 · 설문 버전)를 통과한 기록. 일일 구간도 여기서 자른다. */
  const scopedRecords = useMemo<CalcRecord[]>(
    () =>
      allRecords.filter((r) => {
        if (sourceFilter !== "all" && r.source !== sourceFilter) return false;
        if (versionFilter === "none" && r.version !== null) return false;
        if (versionFilter !== "all" && versionFilter !== "none" && String(r.version) !== versionFilter)
          return false;
        return true;
      }),
    [allRecords, sourceFilter, versionFilter]
  );

  /** 필터를 적용한 계산 기록. 일일 구간을 뺀 모든 차트가 이것 하나를 본다. */
  const records = useMemo<CalcRecord[]>(() => {
    let list = scopedRecords;
    if (period === "custom" && appliedRange) {
      const { from, to } = appliedRange;
      list = scopedRecords.filter((r) => r.createdAt >= from && r.createdAt < to);
    } else {
      const days = PERIODS.find((p) => p.key === period)?.days ?? null;
      const since = days && loadedAt ? loadedAt - days * DAY_MS : null;
      if (since !== null) list = scopedRecords.filter((r) => r.createdAt >= since);
    }
    // 회원은 조건 안에서 가장 마지막 계산 하나만 남긴다.
    return countMode === "latest" ? latestPerMember(list) : list;
  }, [scopedRecords, period, appliedRange, countMode, loadedAt]);

  /** '조회': 시작일 00:00 ~ 최종일 24:00 (한국 시각) 을 기간 필터로 건다. */
  const applyDateRange = () => {
    if (rangeInvalid) return;
    setAppliedRange({
      from: kstStartOf(startDate),
      to: kstStartOf(endDate) + DAY_MS,
      label: `${startDate} ~ ${endDate}`,
    });
    setPeriod("custom");
  };

  /* ------------------------------------------------------------ 집계 */

  const total = records.length;
  const userCount = records.filter((r) => r.source === "user").length;
  const anonCount = total - userCount;
  const uniqueMembers = useMemo(
    () => new Set(records.map((r) => r.userId).filter(Boolean)).size,
    [records]
  );
  const claimedAnon = anonLogs.filter((l) => !!l.user_log_id).length;

  const byGender = useMemo(() => countBy(records, (r) => r.gender), [records]);
  const byAges = useMemo(() => countBy(records, (r) => r.ages), [records]);

  const genderKeys = useMemo(() => orderKeys(Object.keys(byGender), GENDER_ORDER), [byGender]);
  const agesKeys = useMemo(() => orderKeys(Object.keys(byAges), AGES_ORDER), [byAges]);

  /** 코드별 묶음. style_codes 에 있는 코드는 0건이어도 보여준다. */
  const codeGroups = useMemo(() => {
    const groups = new Map<string, CalcRecord[]>();
    codes.forEach((c) => groups.set(c.style_code, []));
    records.forEach((r) => {
      if (!groups.has(r.code)) groups.set(r.code, []);
      groups.get(r.code)!.push(r);
    });
    return [...groups.entries()]
      .map(([code, list]) => ({ code, name: nameByCode.get(code) || "", list }))
      .sort((a, b) => b.list.length - a.list.length || a.code.localeCompare(b.code));
  }, [codes, records, nameByCode]);

  const usedCodes = codeGroups.filter((g) => g.list.length > 0).length;

  /* ------------------------------------------------ 차트 데이터 (화면·PDF 공용) */

  const summaryCards = useMemo<SummaryCard[]>(
    () => [
      { label: "계산 건수", value: total.toLocaleString(), sub: "필터 적용 후 합계" },
      {
        label: "회원 계산",
        value: userCount.toLocaleString(),
        sub: `회원 ${uniqueMembers.toLocaleString()}명 · ${fmtPct(pct(userCount, total))}`,
      },
      {
        label: "비회원 계산",
        value: anonCount.toLocaleString(),
        sub: `전체의 ${fmtPct(pct(anonCount, total))}`,
      },
      {
        label: "가입 전환분",
        value: claimedAnon.toLocaleString(),
        sub: "회원 로그로 옮겨져 회원 쪽에서 셈",
      },
      {
        label: "등장한 아이디",
        value: `${usedCodes} / ${codeGroups.length}`,
        sub: "계산 1건 이상",
      },
    ],
    [total, userCount, anonCount, uniqueMembers, claimedAnon, usedCodes, codeGroups.length]
  );

  const overviewPies = useMemo<PieSpec[]>(() => distributionPies(records, codeLabel), [records, codeLabel]);

  /**
   * 09:00(한국 시각) 기준 두 구간. 기간 필터는 무시하고 나머지 필터는 그대로 따른다.
   * 09:00 전에 열면 '당일 09:00' 이 아직 오지 않아 둘째 구간은 비어 있다.
   */
  const dailyWindows = useMemo<DailyWindow[]>(() => {
    if (!loadedAt) return [];
    const todayNine = kstNineOf(loadedAt);
    const spans = [
      {
        key: "prev",
        title: "전일 09:00 ~ 당일 09:00",
        conversionLabel: "가입전환자(전일)",
        from: todayNine - DAY_MS,
        to: todayNine,
        range: `${fmtKst(todayNine - DAY_MS)} ~ ${fmtKst(todayNine)}`,
      },
      {
        key: "today",
        title: "당일 09:00 ~ 현재",
        conversionLabel: "가입전환자(당일)",
        from: todayNine,
        to: loadedAt + 1, // 조회 시각까지 포함
        range:
          loadedAt < todayNine
            ? `${fmtKst(todayNine)} 이후 · 아직 09:00 전`
            : `${fmtKst(todayNine)} ~ ${fmtKst(loadedAt)} (조회 시각)`,
      },
    ];
    return spans.map(({ key, title, conversionLabel, from, to, range }) => {
      const inSpan = scopedRecords.filter((r) => r.createdAt >= from && r.createdAt < to);
      // 가입전환자는 계산한 때가 아니라 가입해서 기록을 가져간 때(claimed_at)로 센다.
      // 사람 수이므로 한 계정이 여러 기록을 가져가도 1명이고, 화면의 필터는 타지 않는다.
      const converted = new Set(
        anonLogs
          .filter((l) => {
            if (!l.claimed_at) return false;
            const at = new Date(l.claimed_at).getTime();
            return at >= from && at < to;
          })
          .map((l) => l.claimed_by ?? l.id)
      ).size;
      const list = countMode === "latest" ? latestPerMember(inSpan) : inSpan;
      const members = list.filter((r) => r.source === "user").length;
      const people = new Set(list.map((r) => r.userId).filter(Boolean)).size;
      return {
        key,
        title,
        range,
        conversion: { label: conversionLabel, people: converted },
        cards: [
          { label: "계산 건수", value: list.length.toLocaleString(), sub: "이 구간 합계" },
          {
            label: "회원 계산",
            value: members.toLocaleString(),
            sub: `회원 ${people.toLocaleString()}명 · ${fmtPct(pct(members, list.length))}`,
          },
          {
            label: "비회원 계산",
            value: (list.length - members).toLocaleString(),
            sub: `구간의 ${fmtPct(pct(list.length - members, list.length))}`,
          },
          {
            label: "등장한 아이디",
            value: `${new Set(list.map((r) => r.code)).size}`,
            sub: "계산 1건 이상",
          },
        ],
        pies: distributionPies(list, codeLabel),
      };
    });
  }, [scopedRecords, anonLogs, countMode, loadedAt, codeLabel]);

  /**
   * 기간 안의 주간별(월 ~ 일, 한국 시각 00:00 경계) 설문 응답 횟수. 응답이 없는 주도 0 으로 채운다.
   * '전체 기간' 은 첫 계산일부터, 날짜 조회는 고른 구간(오늘 이후는 자른다), 최근 N일은 N일 전부터 조회일까지.
   * 기간의 첫 주와 마지막 주는 기간 안에 든 날만 센다(주 전체가 아닐 수 있다).
   */
  const weeklyCounts = useMemo<LinePoint[]>(() => {
    if (!loadedAt || records.length === 0) return [];
    const todayEnd = kstMidnightOf(loadedAt) + DAY_MS;
    let from: number;
    let to = todayEnd;
    if (period === "custom" && appliedRange) {
      from = appliedRange.from;
      to = Math.min(appliedRange.to, todayEnd);
    } else {
      const days = PERIODS.find((p) => p.key === period)?.days ?? null;
      from = days
        ? kstMidnightOf(loadedAt - days * DAY_MS)
        : kstMidnightOf(records.reduce((min, r) => Math.min(min, r.createdAt), Infinity));
    }
    const counter = countBy(records, (r) => String(kstMondayOf(r.createdAt)));
    const points: LinePoint[] = [];
    for (let monday = kstMondayOf(from); monday < to; monday += 7 * DAY_MS) {
      const start = Math.max(monday, from);
      const end = Math.min(monday + 7 * DAY_MS, to) - DAY_MS; // 그 주의 마지막 날
      const md = (ms: number) => kstDateInput(ms).slice(5).replace("-", ".");
      points.push({
        key: `${kstDateInput(start)} ~ ${kstDateInput(end)}`,
        label: `${md(start)}~${md(end)}`,
        value: counter[String(monday)] || 0,
      });
    }
    return points;
  }, [records, period, appliedRange, loadedAt]);

  const genderAgesPies = useMemo<PieSpec[]>(
    () =>
      genderKeys.map((g) => {
        const list = records.filter((r) => r.gender === g);
        return {
          key: g,
          title: `${genderLabel(g)} · ${list.length.toLocaleString()}건`,
          slices: agesSlices(countBy(list, (r) => r.ages)),
        };
      }),
    [genderKeys, records]
  );

  const codeByGenderPies = useMemo<PieSpec[]>(
    () =>
      genderKeys.map((g) => {
        const list = records.filter((r) => r.gender === g);
        return {
          key: g,
          title: `${genderLabel(g)} · ${list.length.toLocaleString()}건`,
          slices: rankedSlices(countBy(list, (r) => r.code), codeLabel),
        };
      }),
    [genderKeys, records, codeLabel]
  );

  const codeByAgesPies = useMemo<PieSpec[]>(
    () =>
      agesKeys.map((a) => {
        const list = records.filter((r) => r.ages === a);
        return {
          key: a,
          title: `${agesLabel(a)} · ${list.length.toLocaleString()}건`,
          slices: rankedSlices(countBy(list, (r) => r.code), codeLabel),
        };
      }),
    [agesKeys, records, codeLabel]
  );

  const codeCards = useMemo<CodeCard[]>(
    () =>
      codeGroups.map(({ code, name, list }) => {
        const members = list.filter((r) => r.source === "user").length;
        return {
          code,
          name,
          total: list.length,
          share: pct(list.length, total),
          members,
          anonymous: list.length - members,
          basic: [
            { key: "gender", title: "성별", slices: genderSlices(countBy(list, (r) => r.gender)) },
            { key: "ages", title: "연령대", slices: agesSlices(countBy(list, (r) => r.ages)) },
          ],
          cross: genderKeys.flatMap((g) => {
            const sub = list.filter((r) => r.gender === g);
            if (sub.length === 0) return [];
            return [
              {
                key: g,
                title: `${genderLabel(g)}의 연령대 · ${sub.length}건`,
                slices: agesSlices(countBy(sub, (r) => r.ages)),
              },
            ];
          }),
        };
      }),
    [codeGroups, genderKeys, total]
  );

  /* -------------------------------------------------------- PDF 내려받기 */

  const exportPdf = async () => {
    setExportingPdf(true);
    setError(null);
    try {
      // 기본값('모든 설문 버전')은 PDF 조건 줄에 적지 않는다.
      const versionText =
        versionFilter === "all" ? "" : versionFilter === "none" ? "버전 없음" : `설문 v${versionFilter}`;
      const snapshot: QuestionnaireStatsSnapshot = {
        generatedAt: new Date(),
        filters: [
          period === "custom" && appliedRange
            ? appliedRange.label
            : (PERIODS.find((p) => p.key === period)?.label ?? ""),
          // 기본값('회원 + 비회원', '모든 계산')은 PDF 조건 줄에 적지 않는다.
          sourceFilter === "all" ? "" : (SOURCES.find((s) => s.key === sourceFilter)?.label ?? ""),
          countMode === "every" ? "" : (COUNT_MODES.find((m) => m.key === countMode)?.label ?? ""),
          versionText,
        ].filter(Boolean),
        notes: [
          ...(userBlocked ? ["회원 계산 로그를 읽지 못해 빠져 있습니다 (관리자 읽기 정책 필요)."] : []),
          ...(anonBlocked ? ["비회원 계산 로그가 없거나 읽지 못했습니다."] : []),
        ],
        cards: summaryCards,
        overview: overviewPies,
        weeklyCounts,
        genderAges: genderAgesPies,
        codeByGender: codeByGenderPies,
        codeByAges: codeByAgesPies,
        codeCards,
        showCross,
      };
      // jsPDF 는 이 버튼을 누를 때만 필요하다. 모듈째 동적으로 불러온다.
      const { downloadQuestionnaireStatsPdf } = await import("./pdf");
      await downloadQuestionnaireStatsPdf(snapshot);
    } catch (err) {
      console.error("Failed to export questionnaire stats PDF:", err);
      setError(err instanceof Error ? err.message : "PDF 를 만들지 못했습니다.");
    } finally {
      setExportingPdf(false);
    }
  };

  /* -------------------------------------------------------- CSV 내보내기 */

  const exportCsv = () => {
    const crossCols = agesKeys.flatMap((a) =>
      genderKeys.map((g) => ({ key: `${a}|${g}`, label: `${agesLabel(a)} ${genderLabel(g)}` }))
    );
    const header = [
      "style_code",
      "name",
      "total",
      "share_pct",
      "member",
      "anonymous",
      ...genderKeys.map(genderLabel),
      ...agesKeys.map(agesLabel),
      ...crossCols.map((c) => c.label),
    ];
    const lines = codeGroups.map(({ code, name, list }) => {
      const g = countBy(list, (r) => r.gender);
      const a = countBy(list, (r) => r.ages);
      const cross = countBy(list, (r) => `${r.ages}|${r.gender}`);
      const members = list.filter((r) => r.source === "user").length;
      return [
        code,
        name,
        list.length,
        pct(list.length, total).toFixed(2),
        members,
        list.length - members,
        ...genderKeys.map((k) => g[k] || 0),
        ...agesKeys.map((k) => a[k] || 0),
        ...crossCols.map((c) => cross[c.key] || 0),
      ]
        .map((v) => {
          const cell = String(v);
          return /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
        })
        .join(",");
    });
    // Excel 이 UTF-8 로 열도록 BOM 을 붙인다.
    const blob = new Blob(["﻿" + [header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `questionnaire-stats-${new Date().toISOString().slice(0, 10)}.csv`;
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
          <h2 className="text-xl font-bold">스타일 계산 통계</h2>
          <p className="text-xs text-zinc-400 mt-1">
            회원(user_questionnaire_logs) + 비회원(anonymous_questionnaire_logs) 계산을 합쳐 아이디별 성별 ·
            연령대 분포를 본다
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportPdf}
            disabled={loading || exportingPdf || total === 0}
            className="h-9 px-4 rounded-lg text-xs font-bold bg-zinc-800 text-white hover:bg-zinc-700 disabled:opacity-30 active:scale-95 transition-all cursor-pointer"
          >
            {exportingPdf ? "PDF 만드는 중..." : "PDF 내려받기"}
          </button>
          <button
            onClick={exportCsv}
            disabled={loading || total === 0}
            className="h-9 px-4 rounded-lg text-xs font-bold bg-zinc-800 text-white hover:bg-zinc-700 disabled:opacity-30 active:scale-95 transition-all cursor-pointer"
          >
            CSV 내보내기
          </button>
          <button
            onClick={() => session && loadStats(session.user.id)}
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

        {userBlocked || anonBlocked ? (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 text-xs text-amber-200 space-y-1">
            {userBlocked ? (
              <p>
                회원 계산 로그를 읽을 수 없습니다. SQL 편집기에서{" "}
                <code className="font-mono">sqls/add_questionnaire_logs_admin_read.sql</code> 을 실행하세요.
              </p>
            ) : null}
            {anonBlocked ? (
              <p>
                비회원 계산 로그가 없거나 읽을 수 없습니다. 정책이 없다면{" "}
                <code className="font-mono">sqls/add_anonymous_logs_admin_read.sql</code> 을 실행하세요.
              </p>
            ) : null}
          </div>
        ) : null}

        {/* ------------------------------------------------------- 필터 */}
        <div className="flex flex-wrap items-center gap-3">
          <Segmented options={PERIODS} value={period} onChange={setPeriod} />
          <Segmented options={SOURCES} value={sourceFilter} onChange={setSourceFilter} />
          <Segmented options={COUNT_MODES} value={countMode} onChange={setCountMode} />
          <select
            value={versionFilter}
            onChange={(e) => setVersionFilter(e.target.value)}
            className="h-8 px-3 rounded-lg text-xs font-bold bg-zinc-900 border border-zinc-800 text-zinc-300 cursor-pointer"
          >
            <option value="all">모든 설문 버전</option>
            {versions.map((v) => (
              <option key={v} value={String(v)}>
                v{v}
              </option>
            ))}
            <option value="none">버전 없음</option>
          </select>

          {/* 날짜 구간 조회: 시작일 00:00 ~ 최종일 24:00 (한국 시각) */}
          <div className="flex items-center gap-2 ml-auto">
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="시작일"
              className="h-8 px-2 rounded-lg text-xs font-bold bg-zinc-900 border border-zinc-800 text-zinc-300 [color-scheme:dark]"
            />
            <span className="text-xs text-zinc-500">~</span>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="최종일"
              className="h-8 px-2 rounded-lg text-xs font-bold bg-zinc-900 border border-zinc-800 text-zinc-300 [color-scheme:dark]"
            />
            <button
              onClick={applyDateRange}
              disabled={rangeInvalid}
              title={rangeInvalid ? "시작일이 최종일보다 늦습니다." : undefined}
              className={`h-8 px-4 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap disabled:opacity-30 disabled:cursor-not-allowed ${
                period === "custom"
                  ? "bg-[#FAEA4C] text-[#121318]"
                  : "bg-zinc-800 text-white hover:bg-zinc-700"
              }`}
            >
              조회
            </button>
          </div>
        </div>
        {period === "custom" && appliedRange ? (
          <p className="text-[11px] text-zinc-500 -mt-3 text-right">
            조회 구간 {appliedRange.label} (한국 시각 00:00 ~ 24:00)
          </p>
        ) : null}

        {loading && allRecords.length === 0 ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-zinc-400 animate-pulse">통계를 집계하는 중...</p>
          </div>
        ) : (
          <>
            {/* ---------------------------------------------- 요약 카드 */}
            <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {summaryCards.map((card) => (
                <div key={card.label} className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-5">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase block tracking-wider mb-2">
                    {card.label}
                  </span>
                  <div className="text-2xl font-black text-[#FAEA4C]">{card.value}</div>
                  <p className="text-[11px] text-zinc-500 mt-1">{card.sub}</p>
                </div>
              ))}
            </section>

            {/* -------------------------------------------- 1. 전체 분포 */}
            <Section
              title="전체 분포"
              description="회원의 성별·연령대는 현재 프로필 값이고, 비회원은 계산 당시 입력한 값이다."
            >
              {/* /manager/style-stats 와 같은 가로 막대. 아이디는 한 줄 전체, 성별 · 연령대는 나란히. */}
              <div className="space-y-8">
                {overviewPies
                  .filter((p) => p.key === "code")
                  .map((p) => (
                    <BarList key={p.key} title={p.title} slices={p.slices} codeBadge />
                  ))}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {overviewPies
                    .filter((p) => p.key !== "code")
                    .map((p) => (
                      <BarList key={p.key} title={p.title} slices={p.slices} />
                    ))}
                </div>
              </div>
            </Section>

            {/* ------------------------------------ 주간별 설문 응답 횟수 */}
            <Section
              title="주간별 설문 응답 횟수"
              description="위 필터를 적용한 설문 응답을 조회 기간 안에서 한국 시각 주(월 ~ 일)로 나눠 센다. 기간의 첫 주와 마지막 주는 기간에 든 날만 세고, 설문 응답이 없는 주는 0."
            >
              <LineChart title="설문 응답 횟수" points={weeklyCounts} unit="주" />
            </Section>

            {/* ---------------------------------- 2. 성별 안의 연령대 */}
            <Section title="성별 × 연령대" description="성별마다 연령대가 어떻게 나뉘는지.">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {genderAgesPies.map((p) => (
                  <PieChart key={p.key} title={p.title} size={LARGE_PIE} slices={p.slices} />
                ))}
              </div>
            </Section>

            {/* ----------------------------- 3. 그룹별로 나온 스타일 아이디 */}
            <Section
              title="그룹별 스타일 아이디"
              description="같은 성별 · 연령대 안에서 어떤 아이디가 많이 나오는지. 나온 아이디를 모두 보여 준다."
            >
              <div className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {codeByGenderPies.map((p) => (
                    <PieChart key={p.key} title={p.title} size={LARGE_PIE} slices={p.slices} />
                  ))}
                </div>
                <div className="border-t border-zinc-800/60 pt-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                  {codeByAgesPies.map((p) => (
                    <PieChart key={p.key} title={p.title} size={LARGE_PIE} slices={p.slices} />
                  ))}
                </div>
              </div>
            </Section>

            {/* ------------------------------------------ 4. 아이디별 상세 */}
            <Section
              title="스타일 아이디별 성별 · 연령대"
              description="아이디마다 그 아이디를 받은 사람들의 성별 · 연령대 구성. 계산이 많은 순."
              action={
                <Segmented
                  options={[
                    { key: "on", label: "성별 × 연령대 교차 보기" },
                    { key: "off", label: "간단히" },
                  ]}
                  value={showCross ? "on" : "off"}
                  onChange={(k) => setShowCross(k === "on")}
                />
              }
            >
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {codeCards.map((card) => (
                  <div
                    key={card.code}
                    className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-5 flex flex-col gap-5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="bg-[#FAEA4C] text-[#121318] text-[11px] font-black px-2 py-0.5 rounded">
                        {card.code}
                      </span>
                      <span className="text-sm font-bold truncate flex-grow" title={card.name}>
                        {card.name || "-"}
                      </span>
                      <span className="text-sm font-black font-mono">{card.total.toLocaleString()}건</span>
                      <span className="text-xs text-zinc-500 font-mono w-14 text-right">{fmtPct(card.share)}</span>
                    </div>

                    {card.total === 0 ? (
                      <p className="text-xs text-zinc-600 text-center py-6">이 조건에서 계산된 적 없음</p>
                    ) : (
                      <>
                        <p className="text-[11px] text-zinc-500 -mt-3">
                          회원 {card.members.toLocaleString()} · 비회원 {card.anonymous.toLocaleString()}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                          {card.basic.map((p) => (
                            <PieChart key={p.key} title={p.title} size={112} slices={p.slices} />
                          ))}
                        </div>
                        {showCross ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-zinc-800/60 pt-5">
                            {card.cross.map((p) => (
                              <PieChart key={p.key} title={p.title} size={112} slices={p.slices} />
                            ))}
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                ))}
              </div>
            </Section>

            {/* --------------------------------- 5. 09:00 기준 일일 구간 */}
            <Section
              title="일일 계산 통계 (09:00 기준)"
              description="한국 시각 09:00 을 하루의 경계로 본다. 위의 기간 필터와 무관하고, 회원/비회원 · 집계 방식 · 설문 버전 필터는 그대로 적용된다."
            >
              <div className="grid grid-cols-1 gap-4">
                {dailyWindows.map((w) => (
                  <div
                    key={w.key}
                    className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-5 flex flex-col gap-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold">{w.title}</h4>
                        <p className="text-[11px] text-zinc-500 font-mono mt-1">{w.range}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="text-[10px] font-bold text-zinc-500 block">{w.conversion.label}</span>
                        <span className="text-lg font-black text-[#FAEA4C]">
                          {w.conversion.people.toLocaleString()}
                          <span className="text-[11px] font-bold text-zinc-400 ml-0.5">명</span>
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {w.cards.map((card) => (
                        <div key={card.label} className="bg-zinc-900/60 border border-zinc-800/80 rounded-lg p-3">
                          <span className="text-[10px] font-bold text-zinc-500 block tracking-wider mb-1">
                            {card.label}
                          </span>
                          <div className="text-lg font-black text-[#FAEA4C]">{card.value}</div>
                          <p className="text-[10px] text-zinc-500 mt-0.5">{card.sub}</p>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-zinc-800/60 pt-5">
                      {w.pies.map((p) => (
                        <PieChart key={p.key} title={p.title} size={DAILY_PIE} slices={p.slices} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}
