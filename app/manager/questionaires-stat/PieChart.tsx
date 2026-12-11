"use client";

/**
 * 관리자 통계용 도넛 차트. 외부 차트 라이브러리 없이 SVG 로 그린다.
 *
 * 조각에 마우스를 올리면 가운데 숫자가 그 조각의 건수·비율로 바뀌고,
 * 범례의 같은 줄이 강조된다. 범례에는 항상 건수와 비율을 글자로 적어
 * 색만으로 구분하지 않게 한다.
 */

import React, { useState } from "react";

export interface PieSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** 조각 사이 틈. 배경색으로 그어 조각 경계를 드러낸다. */
const GAP_COLOR = "#18181b";

function arcPath(cx: number, cy: number, r: number, inner: number, start: number, end: number): string {
  // 한 조각이 원 전체면 호 하나로는 그릴 수 없어 둘로 나눈다.
  if (end - start >= Math.PI * 2 - 1e-6) {
    const mid = start + Math.PI;
    return `${arcPath(cx, cy, r, inner, start, mid)} ${arcPath(cx, cy, r, inner, mid, end)}`;
  }
  const large = end - start > Math.PI ? 1 : 0;
  const p = (radius: number, a: number) => `${cx + radius * Math.sin(a)} ${cy - radius * Math.cos(a)}`;
  return [
    `M ${p(r, start)}`,
    `A ${r} ${r} 0 ${large} 1 ${p(r, end)}`,
    `L ${p(inner, end)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${p(inner, start)}`,
    "Z",
  ].join(" ");
}

export default function PieChart({
  title,
  slices,
  size = 132,
  unit = "건",
  legend = true,
}: {
  title?: string;
  slices: PieSlice[];
  size?: number;
  unit?: string;
  legend?: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const visible = slices.filter((s) => s.value > 0);
  const total = visible.reduce((sum, s) => sum + s.value, 0);

  const r = size / 2;
  const inner = r * 0.58;
  const arcs = visible.reduce<(PieSlice & { start: number; end: number })[]>((acc, s) => {
    const start = acc.length ? acc[acc.length - 1].end : 0;
    acc.push({ ...s, start, end: start + (s.value / total) * Math.PI * 2 });
    return acc;
  }, []);

  const active = arcs.find((a) => a.key === hovered) ?? null;
  const pctOf = (v: number) => (total > 0 ? (v / total) * 100 : 0);

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {title ? <h4 className="text-[12px] font-bold text-zinc-300">{title}</h4> : null}
      {/* 자리가 모자라면 범례가 파이 아래로 내려가고, 파이도 칸 너비까지 줄어든다. */}
      <div className="flex flex-wrap items-center gap-4 min-w-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="shrink-0 max-w-full h-auto"
          role="img"
          aria-label={`${title ?? "분포"}: ${visible
            .map((s) => `${s.label} ${s.value}${unit}`)
            .join(", ")}`}
          onMouseLeave={() => setHovered(null)}
        >
          {total === 0 ? (
            <circle cx={r} cy={r} r={(r + inner) / 2} fill="none" stroke="#27272a" strokeWidth={r - inner} />
          ) : (
            arcs.map((a) => (
              <path
                key={a.key}
                d={arcPath(r, r, r - 2, inner, a.start, a.end)}
                fill={a.color}
                stroke={GAP_COLOR}
                strokeWidth={arcs.length > 1 ? 2 : 0}
                opacity={active && active.key !== a.key ? 0.35 : 1}
                onMouseEnter={() => setHovered(a.key)}
                className="transition-opacity cursor-default"
              >
                <title>{`${a.label} · ${a.value.toLocaleString()}${unit} · ${pctOf(a.value).toFixed(1)}%`}</title>
              </path>
            ))
          )}
          <text
            x={r}
            y={r - 2}
            textAnchor="middle"
            className="fill-white font-black"
            style={{ fontSize: size * 0.15 }}
          >
            {active ? `${pctOf(active.value).toFixed(1)}%` : total.toLocaleString()}
          </text>
          <text
            x={r}
            y={r + size * 0.12}
            textAnchor="middle"
            className="fill-zinc-500"
            style={{ fontSize: size * 0.085 }}
          >
            {active ? `${active.label} ${active.value.toLocaleString()}` : `합계 ${unit}`}
          </text>
        </svg>

        {legend ? (
          <ul className="flex flex-col gap-1 min-w-0 flex-grow basis-32">
            {visible.length === 0 ? (
              <li className="text-[11px] text-zinc-600">데이터 없음</li>
            ) : (
              visible.map((s) => (
                <li
                  key={s.key}
                  onMouseEnter={() => setHovered(s.key)}
                  onMouseLeave={() => setHovered(null)}
                  className={`flex items-center gap-2 text-[11px] rounded px-1 transition-colors ${
                    hovered === s.key ? "bg-zinc-800" : ""
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                  <span className="text-zinc-300 truncate flex-grow" title={s.label}>
                    {s.label}
                  </span>
                  <span className="text-zinc-400 font-mono shrink-0">{s.value.toLocaleString()}</span>
                  <span className="text-zinc-500 font-mono shrink-0 w-12 text-right">
                    {pctOf(s.value).toFixed(1)}%
                  </span>
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
