"use client";

import React, { useRef, useState } from "react";
import { StyleAxis } from "@/components/manager/StyleIdentityInfomixCard01";

export interface StyleIdentityInfomixCard04Props {
  /** 4-letter style code shown as the hero title, e.g. "ECSM". */
  styleCode?: string;
  /** Style name under the code, e.g. "Style Master". */
  name?: string;
  /** Supporting tagline under the name. */
  tagline?: string;
  /** The four style axes (rendered as pill tabs + spectrum cards). */
  axes?: StyleAxis[];
  /** Extra classes appended to the outer wrapper. */
  className?: string;
}

const DEFAULT_AXES: StyleAxis[] = [
  { left: "Introverted", right: "Expressive", code: "E7", value: 7 },
  { left: "Classic", right: "Transformative", code: "C3", value: 3 },
  { left: "Relaxed", right: "Structured", code: "S6", value: 6 },
  { left: "Minimal", right: "Detailed", code: "M2", value: 2 },
];

const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function clampValue(value: number): number {
  return Math.min(9, Math.max(1, Math.round(value)));
}

/** Pole chip — outlined pill whose initial is accented in blue. */
function PoleChip({ label }: { label: string }) {
  return (
    <div className="flex w-[102px] shrink-0 items-center justify-center rounded-[20px] border border-[#E0E3E8] px-3 py-1.5">
      <p className="whitespace-nowrap text-center text-[14px] leading-[17px] tracking-[-0.07px] text-[#2D3440]">
        <span className="font-medium text-[#2B78EB]">{label.charAt(0)}</span>
        <span className="font-light">{label.slice(1)}</span>
      </p>
    </div>
  );
}

/**
 * The soft triangular "beam" that sits under each pole chip. Purely
 * decorative — the left beam is mint, the right one periwinkle.
 */
function Beam({ tone }: { tone: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 102 43"
      preserveAspectRatio="none"
      className="block h-[43px] w-full"
      aria-hidden
    >
      <polygon points="51,0 102,43 0,43" fill={`url(#smxBeam-${tone})`} />
    </svg>
  );
}

/** Shared gradient defs for the beams — rendered once per card component. */
function BeamDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        {(
          [
            ["left", "#7CC98A"],
            ["right", "#7E9AE8"],
          ] as const
        ).map(([tone, color]) => (
          <linearGradient
            key={tone}
            id={`smxBeam-${tone}`}
            x1="0"
            y1="0"
            x2="0"
            y2="43"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor={color} stopOpacity="0.34" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

/**
 * One axis card: the axis code, the two pole chips, the decorative beams and
 * the 1–9 scale with the value marker rendered as a filled blue pill.
 */
function AxisCard({ axis }: { axis: StyleAxis }) {
  const value = clampValue(axis.value);

  return (
    <div className="rounded-2xl bg-white px-4 pb-8 pt-4 shadow-[0_1px_2px_rgba(12,12,13,0.05)]">
      <div className="flex flex-col gap-3 px-3">
        {/* Axis code */}
        <p className="text-[20px] font-bold leading-[28px] tracking-[-0.5px] text-[#4E51E8]">
          {axis.code}
        </p>

        <div className="flex flex-col">
          {/* Pole chips */}
          <div className="flex items-center justify-between">
            <PoleChip label={axis.left} />
            <PoleChip label={axis.right} />
          </div>

          {/* Decorative beams */}
          <div className="flex items-start justify-between">
            <div className="w-[97px] shrink-0">
              <Beam tone="left" />
            </div>
            <div className="w-[102px] shrink-0">
              <Beam tone="right" />
            </div>
          </div>

          {/* 1–9 scale with the value marker */}
          <div className="flex h-[33px] items-end justify-between">
            {SCALE.map((n) => {
              const isActive = n === value;
              const isMid = n === 5 && !isActive;
              return (
                <div key={n} className="flex shrink-0 flex-col items-center gap-1">
                  <span
                    className={
                      "rounded-full " +
                      (isActive
                        ? "h-5 w-3 bg-[#2B78EB]"
                        : isMid
                          ? "h-1.5 w-0.5 bg-[#E0E3E8]"
                          : "h-3 w-0.5 bg-[#D9D9D9]")
                    }
                  />
                  <span
                    className={
                      "text-center text-[12px] italic leading-[17px] tracking-[-0.3px] " +
                      (isMid ? "text-[#E0E3E8]" : "text-[#8E96A2]")
                    }
                  >
                    {n}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * StyleIdentityInfomixCard04 — IDC-001 시안03, everything above the
 * "Definition" block: the hero style code on a soft pastel blob backdrop, the
 * axis pill tabs, and the four spectrum cards.
 *
 * Data-driven; defaults render the "ECSM · Style Master" example from Figma.
 */
export default function StyleIdentityInfomixCard04({
  styleCode = "ECSM",
  name = "Style Master",
  tagline = "디자인이 특별해서? 나니까 특별해 보이는 거야.",
  axes = DEFAULT_AXES,
  className = "",
}: StyleIdentityInfomixCard04Props) {
  const [activeTab, setActiveTab] = useState(0);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);

  const selectTab = (i: number) => {
    setActiveTab(i);
    cardRefs.current[i]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <div className={"relative flex flex-col bg-[#F7F8FA] " + className}>
      <BeamDefs />

      {/* Hero — style code over three blurred pastel blobs */}
      <div className="relative overflow-hidden pb-[42px] pt-[82px]">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <span
            className="absolute size-[197px] rounded-full blur-[40px]"
            style={{
              left: 8,
              top: 30,
              background: "radial-gradient(circle, #F7FFB4 0%, rgba(247,255,180,0) 70%)",
            }}
          />
          <span
            className="absolute size-[197px] rounded-full blur-[40px]"
            style={{
              left: 81,
              top: 40,
              background: "radial-gradient(circle, #FBC0C3 0%, rgba(251,192,195,0) 70%)",
            }}
          />
          <span
            className="absolute size-[197px] rounded-full blur-[40px]"
            style={{
              left: 150,
              top: 34,
              background: "radial-gradient(circle, #BEF7EC 0%, rgba(190,247,236,0) 70%)",
            }}
          />
        </div>

        <div className="relative mx-auto flex w-[224px] max-w-full flex-col gap-6">
          <h1 className="text-center text-[80px] font-extrabold leading-[45px] tracking-[-2.5px] text-[#1D2330]">
            {styleCode}
          </h1>
          <div className="flex flex-col gap-[5px] text-center text-[#2D3440]">
            <p className="text-[20px] font-normal leading-[19px] tracking-[-0.5px]">{name}</p>
            <p className="text-[12px] font-medium leading-[17px] tracking-[-0.3px]">{tagline}</p>
          </div>
        </div>
      </div>

      {/* Axis pill tabs */}
      <div className="flex items-center gap-1.5 px-5">
        {axes.map((axis, i) => {
          const isActive = i === activeTab;
          return (
            <button
              key={axis.code}
              type="button"
              onClick={() => selectTab(i)}
              className={
                "cursor-pointer rounded-full px-4 py-2 text-center text-[14px] font-medium leading-[19px] tracking-[-0.35px] transition-colors " +
                (isActive
                  ? "bg-[#101317] text-white"
                  : "bg-[#F0F1F3] text-[#5E6774] hover:text-[#2D3440]")
              }
            >
              {axis.code}
            </button>
          );
        })}
      </div>

      {/* Spectrum cards */}
      <div className="flex flex-col gap-4 px-5 pt-[21px]">
        {axes.map((axis, i) => (
          <div
            key={axis.code}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            className="scroll-mt-4"
          >
            <AxisCard axis={axis} />
          </div>
        ))}
      </div>
    </div>
  );
}
