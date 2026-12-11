"use client";

/**
 * 관리자 통계용 가로 막대 목록. /manager/style-stats 의 '아이디별 사용자 수 · 비율' 과
 * 같은 모양이다: 이름 · 막대(가장 많은 값 기준) · 건수 · 비율(합계 기준).
 *
 * 파이와 같은 조각(PieSlice)을 받는다. 스타일 아이디 목록은 조각 key 가 아이디이고
 * label 이 "아이디 이름" 이라, codeBadge 를 켜면 아이디를 노란 배지로 떼어 보여 준다.
 */

import React from "react";
import type { PieSlice } from "./PieChart";

const pctText = (part: number, total: number) => `${(total > 0 ? (part / total) * 100 : 0).toFixed(1)}%`;

export default function BarList({
  title,
  slices,
  codeBadge = false,
}: {
  title: string;
  slices: PieSlice[];
  codeBadge?: boolean;
}) {
  const rows = slices.filter((s) => s.value > 0);
  const total = rows.reduce((sum, s) => sum + s.value, 0);
  const max = Math.max(1, ...rows.map((s) => s.value));

  return (
    <div>
      <div className="flex items-baseline justify-between mb-3">
        <h4 className="text-xs font-bold text-zinc-300">{title}</h4>
        <span className="text-[11px] text-zinc-500">합계 {total.toLocaleString()}건</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-zinc-600 text-center py-6">이 조건에서 계산된 적 없음</p>
      ) : (
        <div className="space-y-2">
          {rows.map((s) => {
            const name = codeBadge && s.label.startsWith(`${s.key} `) ? s.label.slice(s.key.length + 1) : s.label;
            return (
              <div key={s.key} className="flex items-center gap-3">
                {codeBadge && (
                  <span className="w-14 shrink-0 bg-[#FAEA4C] text-[#121318] text-[10px] font-black px-1.5 py-0.5 rounded text-center">
                    {s.key}
                  </span>
                )}
                <span
                  className={`${codeBadge ? "w-40" : "w-24"} shrink-0 text-xs text-zinc-400 truncate`}
                  title={name}
                >
                  {codeBadge && name === s.label ? "-" : name}
                </span>
                <div className="flex-grow h-5 bg-zinc-800/60 rounded-md overflow-hidden">
                  <div
                    className="h-full rounded-md bg-[#FAEA4C]/80 transition-all"
                    style={{ width: `${(s.value / max) * 100}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right text-xs font-bold text-white font-mono">
                  {s.value.toLocaleString()}
                </span>
                <span className="w-16 shrink-0 text-right text-xs text-zinc-400 font-mono">
                  {pctText(s.value, total)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
