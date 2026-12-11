"use client";

/**
 * 이미지 문항 선택 회수 모달.
 *
 * 기간을 정해 user_questionnaire_logs 를 훑고, 그 안의 이미지 문항 답에서
 * 어떤 이미지가 몇 번 골렸는지 센다.
 *
 * 로그를 RPC(get_recent_logs)로 읽는 이유
 *   user_questionnaire_logs 는 '본인 로그만' RLS 라 관리자 세션으로 직접
 *   조회하면 자기 것 몇 건만 온다. 이 화면의 로그 목록이 쓰는 RPC 는
 *   SECURITY DEFINER 라 전체를 돌려준다(sqls/create_get_recent_logs_rpc.sql).
 *   RPC 가 created_at 내림차순이므로, 시작일보다 과거가 나오는 순간 멈춘다.
 *
 * 이미지 문항을 가리는 기준
 *   답안에 imageUrl 이 있으면 이미지 문항이다. 문항 표(questionnaire_items)를
 *   id 로 되짚지 않는다 — 그 표는 복구할 때마다 id 가 새로 매겨져 옛 로그의
 *   id 로는 아무것도 못 찾는다. 화면에 띄울 이미지 주소도 답안에 이미 있다.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/manager/browser-supabase";

interface ImgClickCountModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * 이미지 한 장의 집계.
 *
 * 묶는 기준은 imageUrl 이다. 같은 이미지가 다른 문항 번호로 나타나도
 * (버전을 복구하면 questionnaire_items 의 id 가 새로 매겨진다) 한 장으로 센다.
 * 그래서 questionIds 는 배열이다 — 보통 한 개다.
 */
interface ImageStat {
  imageUrl: string;
  questionIds: string[];
  question: string;
  label: string;
  gender?: string;
  count: number;
}

/** 같은 문항(들)에 속한 이미지 묶음. 문항 안에서의 비율을 보려고 나눈다. */
interface QuestionGroup {
  key: string;
  questionLabel: string;
  question: string;
  total: number;
  images: ImageStat[];
}

/* ------------------------------------------------------------------ 날짜 */

/** KST 기준 'YYYY-MM-DD'. 서버 시각이 UTC 라 반드시 변환해서 끊는다. */
const KST_DAY = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function kstDay(date: Date): string {
  return KST_DAY.format(date);
}

function shiftDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + delta);
  return kstDay(d);
}

/** 기본 기간: 어제까지 일주일(어제 포함 7일). */
function defaultRange(): { from: string; to: string } {
  const yesterday = shiftDays(kstDay(new Date()), -1);
  return { from: shiftDays(yesterday, -6), to: yesterday };
}

/* ------------------------------------------------------------------ 조회 */

const PAGE = 500;
const MAX_PAGES = 40; // 안전장치. 20,000건까지 훑는다.

interface LogRow {
  id: string;
  answers: unknown;
  created_at: string;
}

/**
 * 기간 안의 로그를 모은다.
 * RPC 가 최신순이므로 시작일 이전이 나오면 더 볼 것이 없다.
 */
async function fetchLogsInRange(fromIso: Date, toIso: Date): Promise<LogRow[]> {
  const rows: LogRow[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error } = await supabase.rpc("get_recent_logs", {
      limit_val: PAGE,
      offset_val: page * PAGE,
    });
    if (error) throw error;

    const chunk = (data ?? []) as LogRow[];
    let passedStart = false;

    for (const row of chunk) {
      const at = new Date(row.created_at);
      if (at < fromIso) { passedStart = true; continue; }
      if (at > toIso) continue; // 종료일보다 최신인 것은 건너뛴다
      rows.push(row);
    }

    if (chunk.length < PAGE || passedStart) break;
  }

  return rows;
}

/* ------------------------------------------------------------------ 화면 */

export default function ImgClickCountModal({ visible, onClose }: ImgClickCountModalProps) {
  const initial = defaultRange();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logCount, setLogCount] = useState(0);
  const [stats, setStats] = useState<ImageStat[]>([]);
  const [loadedRange, setLoadedRange] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (from > to) {
      setError("시작일이 종료일보다 뒤입니다.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const fromIso = new Date(`${from}T00:00:00+09:00`);
      const toIso = new Date(`${to}T23:59:59.999+09:00`);
      const rows = await fetchLogsInRange(fromIso, toIso);

      const bucket = new Map<string, ImageStat>();
      for (const row of rows) {
        const answers = row.answers as Record<string, any> | null;
        if (!answers || typeof answers !== "object") continue;

        for (const [questionId, answer] of Object.entries(answers)) {
          if (!answer || typeof answer !== "object") continue;
          const imageUrl: string | undefined = answer.imageUrl ?? answer.image_url;
          if (!imageUrl) continue; // 이미지 문항이 아니다

          // 묶는 기준은 imageUrl 하나다.
          const found = bucket.get(imageUrl);
          if (found) {
            found.count += 1;
            if (!found.questionIds.includes(questionId)) found.questionIds.push(questionId);
          } else {
            bucket.set(imageUrl, {
              imageUrl,
              questionIds: [questionId],
              question: String(answer.Q ?? ""),
              label: String(answer.label ?? ""),
              gender: answer.gender ? String(answer.gender) : undefined,
              count: 1,
            });
          }
        }
      }

      setStats([...bucket.values()]);
      setLogCount(rows.length);
      setLoadedRange(`${from} ~ ${to}`);
    } catch (err) {
      console.error("Failed to count image selections:", err);
      setError(err instanceof Error ? err.message : "집계에 실패했습니다.");
      setStats([]);
      setLogCount(0);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  // 열릴 때 기본 기간으로 한 번 집계한다.
  useEffect(() => {
    if (visible && loadedRange === null && !loading) load();
  }, [visible, loadedRange, loading, load]);

  /**
   * 화면은 문항 단위로 나눈다. 한 문항은 둘 중 하나를 고르는 자리라, 그 안에서의
   * 비율이 읽을 만한 값이기 때문이다. 이미지가 여러 문항에 걸치면 그 조합이
   * 하나의 묶음이 된다(머리에 두 번호가 함께 보인다).
   */
  const groups = useMemo<QuestionGroup[]>(() => {
    const byQuestion = new Map<string, ImageStat[]>();
    for (const stat of stats) {
      const key = [...stat.questionIds].sort((a, b) => Number(a) - Number(b)).join(",");
      const list = byQuestion.get(key);
      if (list) list.push(stat);
      else byQuestion.set(key, [stat]);
    }
    return [...byQuestion.entries()]
      .sort((a, b) => Number(a[0].split(",")[0]) - Number(b[0].split(",")[0]))
      .map(([key, images]) => ({
        key,
        questionLabel: key
          .split(",")
          .map((id) => `#${id}`)
          .join(" · "),
        question: images[0]?.question ?? "",
        total: images.reduce((sum, i) => sum + i.count, 0),
        images: images.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      }));
  }, [stats]);

  const totalClicks = useMemo(() => stats.reduce((s, i) => s + i.count, 0), [stats]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        {/* ------------------------------------------------ 머리 + 기간 */}
        <div className="flex flex-col gap-3 border-b border-zinc-800 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white">이미지 선택 회수</h3>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                기간 안의 진단에서 이미지 문항의 선택지가 몇 번 골렸는지 셉니다.
              </p>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-zinc-900 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">시작일</span>
              <input
                type="date"
                value={from}
                max={to}
                onChange={(e) => setFrom(e.target.value)}
                className="h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-white outline-none focus:border-[#FAEA4C]"
              />
            </label>
            <span className="pb-2 text-xs text-zinc-600">~</span>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">종료일</span>
              <input
                type="date"
                value={to}
                min={from}
                onChange={(e) => setTo(e.target.value)}
                className="h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-white outline-none focus:border-[#FAEA4C]"
              />
            </label>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="h-9 cursor-pointer rounded-lg bg-[#FAEA4C] px-4 text-xs font-bold text-[#121318] transition-all hover:bg-[#FAEA4C]/90 active:scale-95 disabled:opacity-40"
            >
              {loading ? "집계 중..." : "조회"}
            </button>
            <button
              type="button"
              onClick={() => { const d = defaultRange(); setFrom(d.from); setTo(d.to); }}
              disabled={loading}
              className="h-9 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs font-semibold text-zinc-300 transition-all hover:bg-zinc-800 disabled:opacity-40"
            >
              어제까지 일주일
            </button>

            {loadedRange ? (
              <span className="ml-auto pb-2 text-[11px] text-zinc-500">
                {loadedRange} · 진단 {logCount.toLocaleString()}건 · 이미지 선택 {totalClicks.toLocaleString()}회
              </span>
            ) : null}
          </div>
        </div>

        {/* ---------------------------------------------------------- 본문 */}
        <div className="flex-1 overflow-y-auto p-5">
          {error ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>
          ) : loading ? (
            <p className="animate-pulse py-16 text-center text-sm text-zinc-400">집계하는 중...</p>
          ) : groups.length === 0 ? (
            <p className="py-16 text-center text-sm text-zinc-500">
              이 기간에는 이미지 문항 응답이 없습니다.
            </p>
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map((g) => (
                <section key={g.key}>
                  <div className="mb-2 flex items-baseline gap-2">
                    <span className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FAEA4C]">
                      {g.questionLabel}
                    </span>
                    <h4 className="truncate text-xs font-bold text-white">{g.question || "(문항 제목 없음)"}</h4>
                    <span className="ml-auto shrink-0 text-[11px] text-zinc-500">{g.total.toLocaleString()}회</span>
                  </div>

                  {/*
                    * 칸 너비를 px 로 못 박는다. 관리 레이아웃(app/manager/layout.tsx)이
                    * html 글꼴을 24px 로 올려 rem 기반 값이 전부 1.5배가 되는데,
                    * Tailwind 의 sm/md 중단점도 rem 이라 화면이 넓어도 2칸에 머문다.
                    */}
                  <div
                    className="grid gap-3"
                    style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}
                  >
                    {g.images.map((img) => {
                      const share = g.total > 0 ? (img.count / g.total) * 100 : 0;
                      return (
                        <div
                          key={img.imageUrl}
                          className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.imageUrl}
                            alt={img.label}
                            className="w-full bg-zinc-900 object-cover"
                            style={{ height: 180 }}
                          />
                          <div className="flex flex-col gap-1.5 p-2.5">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[11px] font-semibold text-zinc-300">{img.label}</span>
                              {img.gender ? (
                                <span className="shrink-0 rounded bg-zinc-800 px-1 text-[9px] font-bold text-zinc-400">
                                  {img.gender === "F" ? "여성" : img.gender === "M" ? "남성" : img.gender}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex items-baseline gap-1.5">
                              <strong className="text-lg font-bold text-white tabular-nums">{img.count.toLocaleString()}</strong>
                              <span className="text-[10px] text-zinc-500">회 · {share.toFixed(1)}%</span>
                            </div>
                            <span className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                              <span className="block h-full rounded-full bg-[#FAEA4C]" style={{ width: `${share}%` }} />
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-zinc-800 px-5 py-3">
          <p className="text-[10px] text-zinc-600">
            기간은 KST 기준입니다. 이미지 문항은 답안에 <code className="font-mono">imageUrl</code> 이 있는 항목으로 가립니다.
          </p>
        </div>
      </div>
    </div>
  );
}
