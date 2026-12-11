"use client";

/**
 * 관리자 통계용 날짜별 · 주간별 꺾은선. 한 계열만 그린다(제목이 계열 이름이라 범례는 없다).
 * 마우스를 올리면 가장 가까운 날짜에 세로선과 툴팁을 띄운다.
 *
 * 폭은 부모를 따라간다. viewBox 를 실제 폭으로 다시 잡아 글자가 늘어나지 않게 한다.
 */

import React, { useEffect, useRef, useState } from "react";

export interface LinePoint {
  key: string; // 툴팁에 쓰는 전체 날짜. "YYYY-MM-DD" 또는 주간이면 "YYYY-MM-DD ~ YYYY-MM-DD"
  label: string; // x 축에 쓰는 짧은 날짜
  value: number;
}

const HEIGHT = 240;
const PAD = { top: 24, right: 16, bottom: 28, left: 44 };
const LINE = "#FAEA4C";

/** 0 부터 max 를 덮는 1·2·5 단위 눈금. PDF 도 같은 눈금을 쓴다. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) ticks.push(v);
  return ticks;
}

/**
 * 점과 그 위 값 글자를 찍을 날짜인지. 점 사이가 minGap 보다 좁으면 건너뛰며 찍고,
 * 마지막 날은 늘 찍는다(그 바로 앞에 찍힌 점이 너무 가까우면 그 점을 뺀다). PDF 도 같은 규칙을 쓴다.
 */
export function pointMarked(i: number, count: number, plotW: number, minGap: number): boolean {
  const last = count - 1;
  if (i === last) return true;
  const gap = count <= 1 ? plotW : plotW / last;
  const every = Math.max(1, Math.ceil(minGap / gap));
  return i % every === 0 && last - i >= every / 2;
}

export default function LineChart({
  title,
  points,
  unit = "일",
}: {
  title: string;
  points: LinePoint[];
  unit?: string; // 점 하나의 단위. "일" · "주"
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const total = points.reduce((sum, p) => sum + p.value, 0);
  const ticks = niceTicks(Math.max(0, ...points.map((p) => p.value)));
  const yMax = ticks[ticks.length - 1];

  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;

  // x 축 글자는 겹치지 않을 만큼만 건너뛰며 적는다(날짜 하나 약 56px, 주간 범위는 그 두 배).
  const labelW = points.some((p) => p.label.length > 5) ? 96 : 56;
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / labelW))));
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    if (points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    setHover(points.length <= 1 ? 0 : Math.round(Math.min(1, Math.max(0, ratio)) * (points.length - 1)));
  };

  const hp = hover !== null ? points[hover] : null;

  return (
    <div ref={wrapRef}>
      <div className="flex items-baseline justify-between mb-3">
        <h4 className="text-xs font-bold text-zinc-300">{title}</h4>
        <span className="text-[11px] text-zinc-500">
          {`${points.length.toLocaleString()}${unit}`} · 합계 {total.toLocaleString()}건
        </span>
      </div>
      {points.length === 0 ? (
        <p className="text-xs text-zinc-600 text-center py-6">이 조건에서 설문 응답 없음</p>
      ) : (
        <div className="relative w-full">
          <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} className="block">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#27272a" strokeWidth={1} />
                <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-zinc-500 text-[10px] font-mono">
                  {t.toLocaleString()}
                </text>
              </g>
            ))}
            {points.map((p, i) =>
              i % labelEvery === 0 || i === points.length - 1 ? (
                <text
                  key={p.key}
                  x={x(i)}
                  y={HEIGHT - 8}
                  textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
                  className="fill-zinc-500 text-[10px] font-mono"
                >
                  {/* 마지막 날짜와 간격 글자가 겹치면 간격 글자를 뺀다 */}
                  {i !== points.length - 1 && points.length - 1 - i < labelEvery / 2 ? "" : p.label}
                </text>
              ) : null
            )}

            <path d={path} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {/* 날짜마다 점과 그 위에 그날의 횟수. 점이 촘촘하면 건너뛰며 찍는다. */}
            {points.map((p, i) =>
              pointMarked(i, points.length, plotW, 28) ? (
                <g key={p.key}>
                  <circle cx={x(i)} cy={y(p.value)} r={2.5} fill={LINE} />
                  <text
                    x={x(i)}
                    y={y(p.value) - 8}
                    textAnchor="middle"
                    className={`fill-zinc-300 text-[10px] font-mono font-bold ${hover === i ? "opacity-0" : ""}`}
                  >
                    {p.value.toLocaleString()}
                  </text>
                </g>
              ) : null
            )}

            {hp && hover !== null ? (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="#52525b" strokeWidth={1} />
                <circle cx={x(hover)} cy={y(hp.value)} r={4.5} fill={LINE} stroke="#09090b" strokeWidth={2} />
              </g>
            ) : null}

            <rect
              x={PAD.left}
              y={PAD.top}
              width={plotW}
              height={plotH}
              fill="transparent"
              onMouseMove={onMove}
              onMouseLeave={() => setHover(null)}
            />
          </svg>

          {hp && hover !== null ? (
            <div
              className="absolute pointer-events-none bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-[11px] whitespace-nowrap shadow-lg"
              style={{
                left: x(hover),
                top: Math.max(0, y(hp.value) - 56),
                transform: `translateX(${x(hover) > width / 2 ? "calc(-100% - 10px)" : "10px"})`,
              }}
            >
              <div className="text-zinc-400 font-mono">{hp.key}</div>
              <div className="font-bold text-white font-mono">{hp.value.toLocaleString()}건</div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
