"use client";

import React from "react";
import { StyleAxis } from "@/components/manager/StyleIdentityInfomixCard01";

export interface StyleIdentityInfomixCard03Props {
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

const INFO_TEXT =
  "네 축의 값을 하나의 다각형으로 이어 나만의 스타일 지문을 보여줘요. 중심에서 멀어질수록 해당 성향이 더 강해요.";

// 4 spokes: top, right, bottom, left (math degrees).
const ANGLES = [90, 0, 270, 180];
const CX = 100;
const CY = 100;
const MAX_R = 72;

function polar(i: number, r: number): [number, number] {
  const t = (ANGLES[i] * Math.PI) / 180;
  return [CX + r * Math.cos(t), CY - r * Math.sin(t)];
}

/** Radar / spider chart plotting the four axis values as one polygon. */
function Radar({ axes }: { axes: StyleAxis[] }) {
  const four = axes.slice(0, 4);
  const valuePts = four.map((a, i) =>
    polar(i, (Math.min(9, Math.max(1, a.value)) / 9) * MAX_R)
  );
  const poly = valuePts.map((p) => p.join(",")).join(" ");
  const rings = [0.33, 0.66, 1].map((f) =>
    ANGLES.map((_, i) => polar(i, MAX_R * f).join(",")).join(" ")
  );

  return (
    <svg viewBox="0 0 200 200" className="w-full">
      <defs>
        <linearGradient id="smxRadar" x1="0" y1="0" x2="200" y2="200" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#9747FF" />
          <stop offset="1" stopColor="#FF0099" />
        </linearGradient>
      </defs>
      {rings.map((r, i) => (
        <polygon key={i} points={r} fill="none" stroke="#E5E7EB" strokeWidth={1} />
      ))}
      {ANGLES.map((_, i) => {
        const [x, y] = polar(i, MAX_R);
        return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="#E5E7EB" strokeWidth={1} />;
      })}
      <polygon points={poly} fill="url(#smxRadar)" fillOpacity={0.22} stroke="url(#smxRadar)" strokeWidth={2} />
      {valuePts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={4} fill="url(#smxRadar)" />
      ))}
    </svg>
  );
}

// Chip anchor positions (% of the square) just outside each spoke tip.
const TIP_POS = [
  { top: "4%", left: "50%" },
  { top: "50%", left: "92%" },
  { top: "96%", left: "50%" },
  { top: "50%", left: "8%" },
];

function InfoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="mt-[1px] shrink-0" aria-hidden>
      <circle cx="8" cy="8" r="7" stroke="#A9AEB6" strokeWidth="1.2" />
      <path d="M8 7v4" stroke="#A9AEB6" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="8" cy="4.8" r="0.9" fill="#A9AEB6" />
    </svg>
  );
}

/**
 * StyleIdentityInfomixCard03 — third IDC-001 variant (everything above
 * "Definition"): a dark gradient-bordered hero, a radar chart of the four axes,
 * a compact axis legend, and the info note.
 *
 * NOTE: the exact 시안03 frame could not be located in the shared Figma file,
 * so this is a distinct interpretation. Swap the axis visual once the reference
 * is available.
 */
export default function StyleIdentityInfomixCard03({
  styleCode = "ECSM",
  name = "Style Master",
  tagline = "디자인이 특별해서? 나니까 특별해 보이는 거야.",
  axes = DEFAULT_AXES,
  className = "",
}: StyleIdentityInfomixCard03Props) {
  return (
    <div className={"flex flex-col bg-white " + className}>
      {/* Dark gradient-bordered hero */}
      <div className="px-5 pt-6">
        <div className="rounded-2xl bg-[linear-gradient(135deg,#9747FF_0%,#FF0099_100%)] p-px">
          <div className="rounded-[15px] bg-[#1D2330] px-6 py-5">
            <h1 className="text-[48px] font-bold leading-none tracking-[-1px] text-white">
              {styleCode}
            </h1>
            <p className="mt-2 text-[18px] font-semibold leading-6 tracking-[-0.5px] text-white">
              {name}
            </p>
            <p className="mt-1 text-[12px] leading-[17px] tracking-[-0.3px] text-white/70">
              {tagline}
            </p>
          </div>
        </div>
      </div>

      {/* Radar chart */}
      <div className="px-5 pt-6">
        <div className="relative mx-auto aspect-square w-[260px] max-w-full">
          <Radar axes={axes} />
          {axes.slice(0, 4).map((axis, i) => (
            <span
              key={axis.code}
              style={{ top: TIP_POS[i].top, left: TIP_POS[i].left }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#101317] px-2 py-0.5 text-[11px] font-bold text-white"
            >
              {axis.code}
            </span>
          ))}
        </div>
      </div>

      {/* Axis legend */}
      <div className="flex flex-col gap-1.5 px-5 pt-5">
        {axes.map((axis) => (
          <div key={axis.code} className="flex items-center gap-2 text-[12px] tracking-[-0.3px]">
            <span className="w-7 shrink-0 font-bold text-[#4E51E8]">{axis.code}</span>
            <span className="text-[#5E6774]">
              {axis.left} · {axis.right}
            </span>
          </div>
        ))}
      </div>

      {/* Info note */}
      <div className="px-5 pt-4">
        <div className="flex gap-2 rounded-2xl bg-[#F2F3F5] px-3.5 py-3">
          <InfoIcon />
          <p className="text-[12px] leading-[18px] tracking-[-0.3px] text-[#8E96A2]">
            {INFO_TEXT}
          </p>
        </div>
      </div>
    </div>
  );
}
