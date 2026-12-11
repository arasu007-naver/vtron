"use client";

import React from "react";
import { StyleAxis } from "@/components/manager/StyleIdentityInfomixCard01";

export interface StyleIdentityInfomixCard02Props {
  styleCode?: string;
  name?: string;
  tagline?: string;
  axes?: StyleAxis[];
  className?: string;
}

const DEFAULT_AXES: StyleAxis[] = [
  { left: "Introverted", right: "Expressive", code: "E7", value: 7 },
  { left: "Classic", right: "Transformative", code: "C3", value: 3 },
  { left: "Relaxed", right: "Structured", code: "S6", value: 6 },
  { left: "Minimal", right: "Detailed", code: "M2", value: 2 },
];

const INFO_LEAD = "각 축은 서로 반대되는 두 스타일 성향 사이의 위치를 보여줘요.";
const INFO_BODY_1 = "표시된 숫자가 어느 쪽 텍스트에 가까울수록 해당 성향이 더 강해요.";
const INFO_BODY_2 = "네 축의 조합으로 나만의 STMX 타입이 완성됩니다.";

// Gauge geometry, taken 1:1 from the Figma arc (Group 37071 / Ellipse 513).
const GAUGE_W = 125;
const GAUGE_H = 72;
const CX = 62.18;
const CY = 64.86;
const R = 59.97;
const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Point on the gauge arc for a 1–9 value (1 = left end, 9 = right end). */
function pointAt(value: number): [number, number] {
  const rad = ((180 - ((value - 1) / 8) * 180) * Math.PI) / 180;
  return [CX + R * Math.cos(rad), CY - R * Math.sin(rad)];
}

function clampValue(value: number): number {
  return Math.min(9, Math.max(1, Math.round(value)));
}

/** Pole label with a colored initial — red on the left pole, blue on the right. */
function PoleLabel({ text, tone }: { text: string; tone: "left" | "right" }) {
  return (
    <p className="whitespace-nowrap text-center text-[12px] leading-[17px] tracking-[-0.06px] text-[#2D3440]">
      <span
        className={
          "font-medium " + (tone === "left" ? "text-[#FF2D55]" : "text-[#2B78EB]")
        }
      >
        {text.charAt(0)}
      </span>
      <span className="font-light">{text.slice(1)}</span>
    </p>
  );
}

/**
 * Semicircular gauge for one axis: the arc with its 1–9 scale ticks, the value
 * marker, and the axis code sitting on a soft red/blue gradient glow.
 */
function GaugeCard({ axis }: { axis: StyleAxis }) {
  const value = clampValue(axis.value);
  const [mx, my] = pointAt(value);

  return (
    <div className="flex flex-col items-center justify-center rounded-lg bg-white p-2 shadow-[0_1px_2px_rgba(12,12,13,0.05)]">
      <div className="flex flex-col items-center gap-1">
        {/* Arc + ticks + marker, with the code glow overlaid */}
        <div className="relative w-[125px]">
          <svg viewBox={`0 0 ${GAUGE_W} ${GAUGE_H}`} className="block w-full" aria-hidden>
            {/* Arc */}
            <path
              d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
              fill="none"
              stroke="#C3C9D1"
              strokeWidth={1}
            />
            {/* Center (value 5) tick — a short bar across the top of the arc */}
            <rect x={62} y={0} width={2} height={9} rx={1} fill="#D9D9D9" />
            {/* Scale ticks */}
            {SCALE.filter((n) => n !== 5 && n !== value).map((n) => {
              const [x, y] = pointAt(n);
              return <circle key={n} cx={x} cy={y} r={2.07} fill="#C3C9D1" />;
            })}
            {/* Value marker */}
            <circle cx={mx} cy={my} r={3.9} fill="#2B78EB" />
          </svg>

          {/* Axis code over the red/blue gradient glow */}
          <div className="pointer-events-none absolute left-1/2 top-[70.7%] flex h-[43px] w-[85px] -translate-x-1/2 -translate-y-1/2 items-center justify-center">
            <span
              aria-hidden
              className="absolute left-0 top-0 h-[43px] w-[39px] rounded-[80px] bg-[#FF2D55] opacity-20 blur-[11.5px]"
            />
            <span
              aria-hidden
              className="absolute right-0 top-0 h-[43px] w-[46px] rounded-[80px] bg-[#2B78EB] opacity-20 blur-[11.5px]"
            />
            <span className="relative text-[32px] font-bold leading-[45px] tracking-[-0.3px] text-[#4E51E8]">
              {axis.code}
            </span>
          </div>
        </div>

        {/* Scale end labels */}
        <div className="-mt-[12px] flex w-[126px] items-start justify-between text-[12px] font-medium leading-[17px] tracking-[-0.3px] text-[#8E96A2]">
          <span>1</span>
          <span>9</span>
        </div>

        {/* Pole labels */}
        <div className="flex w-[127px] items-center justify-between">
          <PoleLabel text={axis.left} tone="left" />
          <PoleLabel text={axis.right} tone="right" />
        </div>
      </div>
    </div>
  );
}

function InfoIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 16 16"
      fill="none"
      className="shrink-0"
      aria-hidden
    >
      <circle cx="8" cy="8" r="7" stroke="#8E96A2" strokeWidth="1.4" />
      <path d="M8 7v4.2" stroke="#8E96A2" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="4.6" r="1" fill="#8E96A2" />
    </svg>
  );
}

/**
 * StyleIdentityInfomixCard02 — IDC-001 시안02 (everything above "Definition").
 * Indigo hero card, a 2×2 grid of semicircular axis gauges, and the info note.
 */
export default function StyleIdentityInfomixCard02({
  styleCode = "ECSM",
  name = "Style Master",
  tagline = "디자인이 특별해서? 나니까 특별해 보이는 거야.",
  axes = DEFAULT_AXES,
  className = "",
}: StyleIdentityInfomixCard02Props) {
  return (
    <div className={"flex flex-col bg-[#F2F3F5] " + className}>
      {/* Indigo hero card */}
      <div className="px-5 pt-6">
        <div className="rounded-3xl bg-[#4E51E8] px-6 py-6">
          <h1 className="text-[52px] font-bold leading-none tracking-[-1px] text-white">
            {styleCode}
          </h1>
          <p className="mt-3 text-[20px] font-semibold leading-6 tracking-[-0.5px] text-white">
            {name}
          </p>
          <p className="mt-1.5 text-[12px] leading-[17px] tracking-[-0.3px] text-white/85">
            {tagline}
          </p>
        </div>
      </div>

      {/* Semicircular axis gauges */}
      <div className="grid grid-cols-2 gap-3 px-5 pt-4">
        {axes.map((axis) => (
          <GaugeCard key={axis.code} axis={axis} />
        ))}
      </div>

      {/* Info note — Figma "Frame 37511" */}
      <div className="px-5 pt-4">
        <div className="flex flex-col items-start justify-center rounded-[12px] border border-[#E0E3E8] bg-white p-3">
          <div className="flex items-center justify-center gap-1">
            <InfoIcon />
            <p className="text-[12px] leading-[17px] tracking-[-0.3px] text-[#48505D]">
              {INFO_LEAD}
            </p>
          </div>
          <p className="text-[12px] leading-[17px] tracking-[-0.3px] text-[#48505D]">
            {INFO_BODY_1}
            <br />
            {INFO_BODY_2}
          </p>
        </div>
      </div>
    </div>
  );
}
