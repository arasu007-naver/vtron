"use client";

import React, { useMemo, useState } from "react";
import ManagerNav from "@/components/manager/ManagerNav";
import StyleIdentityInfomixCard01, {
  StyleAxis,
} from "@/components/manager/StyleIdentityInfomixCard01";
import StyleIdentityInfomixCard02 from "@/components/manager/StyleIdentityInfomixCard02";
import StyleIdentityInfomixCard03 from "@/components/manager/StyleIdentityInfomixCard03";
import StyleIdentityInfomixCard04 from "@/components/manager/StyleIdentityInfomixCard04";

const CARD_VARIANTS = [
  "StyleIdentityInfomixCard01",
  "StyleIdentityInfomixCard02",
  "StyleIdentityInfomixCard03",
  "StyleIdentityInfomixCard04",
] as const;

// The four fixed style axes. The dominant-pole letter (used in the style code)
// is derived from each axis value: value ≥ 5 → right pole, otherwise left pole.
const AXES_POLES = [
  { left: "Introverted", right: "Expressive" },
  { left: "Classic", right: "Transformative" },
  { left: "Relaxed", right: "Structured" },
  { left: "Minimal", right: "Detailed" },
];

const NAME_PRESETS = [
  "Style Master",
  "Trend Pioneer",
  "Quiet Icon",
  "Bold Maverick",
  "Effortless Muse",
];

const TAGLINE_PRESETS = [
  "디자인이 특별해서? 나니까 특별해 보이는 거야.",
  "평범함 속에서도 나만의 시선을 남긴다.",
  "규칙을 아는 사람만이 규칙을 비튼다.",
  "덜어낼수록 선명해지는 취향.",
];

const DEFAULT_DEFINITION =
  "강한 자신감과 압도적인 존재감으로 무대의 중심을 차지하는 타입입니다. 화려함과 대담함을 자신만의 스타일로 완성해, 어디에서든 뚜렷한 인상을 남깁니다.";

function letterFor(pole: { left: string; right: string }, value: number): string {
  return value >= 5 ? pole.right[0] : pole.left[0];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export default function StylePreviewPage() {
  const [values, setValues] = useState<number[]>([7, 3, 6, 2]);
  const [name, setName] = useState(NAME_PRESETS[0]);
  const [tagline, setTagline] = useState(TAGLINE_PRESETS[0]);
  const [definition, setDefinition] = useState(DEFAULT_DEFINITION);
  const [variant, setVariant] = useState(0);

  const axes: StyleAxis[] = useMemo(
    () =>
      AXES_POLES.map((pole, i) => {
        const value = values[i];
        return {
          left: pole.left,
          right: pole.right,
          code: `${letterFor(pole, value)}${value}`,
          value,
        };
      }),
    [values]
  );

  const styleCode = axes.map((a) => a.code[0]).join("");

  const setValue = (i: number, v: number) =>
    setValues((prev) => prev.map((cur, idx) => (idx === i ? v : cur)));

  const randomize = () => {
    setValues(AXES_POLES.map(() => randInt(1, 9)));
    setName(NAME_PRESETS[randInt(0, NAME_PRESETS.length - 1)]);
    setTagline(TAGLINE_PRESETS[randInt(0, TAGLINE_PRESETS.length - 1)]);
  };

  const reset = () => {
    setValues([7, 3, 6, 2]);
    setName(NAME_PRESETS[0]);
    setTagline(TAGLINE_PRESETS[0]);
    setDefinition(DEFAULT_DEFINITION);
  };

  return (
    <div className="min-h-screen bg-[#0E0F12] text-white">
      <ManagerNav />
      {/* Top toggle button group — card variant selector (right-aligned) */}
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-2 px-6 py-4">
          {CARD_VARIANTS.map((label, i) => {
            const isActive = i === variant;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setVariant(i)}
                className={
                  "h-9 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer " +
                  (isActive
                    ? "bg-white text-[#0E0F12]"
                    : "bg-white/5 text-white/60 hover:text-white")
                }
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10 lg:flex-row">
        {/* Controls */}
        <div className="flex w-full shrink-0 flex-col gap-5 lg:w-[360px]">
          <div>
            <h1 className="text-xl font-bold">스타일 결과 미리보기</h1>
            <p className="mt-1 text-sm text-white/50">
              축 값을 조절해 임의의 스타일과 스타일 밸류를 미리 볼 수 있습니다.
            </p>
          </div>

          {/* Derived style code */}
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-white/40">
              Style Code
            </span>
            <span className="font-mono text-lg font-bold tracking-widest text-[#FF6FD8]">
              {styleCode}
            </span>
          </div>

          {/* Axis value sliders */}
          <div className="flex flex-col gap-4">
            {AXES_POLES.map((pole, i) => (
              <div key={pole.left} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-white/60">
                  <span>{pole.left}</span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-white">
                    {axes[i].code}
                  </span>
                  <span>{pole.right}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={9}
                  step={1}
                  value={values[i]}
                  onChange={(e) => setValue(i, Number(e.target.value))}
                  className="w-full accent-[#4E7DF0]"
                  aria-label={`${pole.left} to ${pole.right}`}
                />
              </div>
            ))}
          </div>

          {/* Text fields */}
          <label className="flex flex-col gap-1 text-xs text-white/60">
            이름
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[#4E7DF0]"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs text-white/60">
            태그라인
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[#4E7DF0]"
            />
          </label>

          {variant === 0 && (
            <label className="flex flex-col gap-1 text-xs text-white/60">
              Definition
              <textarea
                value={definition}
                onChange={(e) => setDefinition(e.target.value)}
                rows={4}
                className="resize-none rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[#4E7DF0]"
              />
            </label>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={randomize}
              className="h-11 flex-1 rounded-xl bg-[linear-gradient(135deg,#9747FF_0%,#FF0099_100%)] text-sm font-bold text-white transition-transform active:scale-[0.98] cursor-pointer"
            >
              랜덤 생성
            </button>
            <button
              type="button"
              onClick={reset}
              className="h-11 rounded-xl border border-white/15 px-4 text-sm font-semibold text-white/70 transition-colors hover:text-white cursor-pointer"
            >
              초기화
            </button>
          </div>
        </div>

        {/* Live preview inside a phone-width frame */}
        <div className="flex flex-1 justify-center">
          <div className="w-[390px] max-w-full self-start overflow-hidden rounded-[28px] border border-white/10 bg-white shadow-[0_24px_60px_rgba(0,0,0,0.5)]">
            {variant === 0 && (
              <StyleIdentityInfomixCard01
                styleCode={styleCode}
                name={name}
                tagline={tagline}
                axes={axes}
                className="pb-6"
              />
            )}
            {variant === 1 && (
              <StyleIdentityInfomixCard02
                styleCode={styleCode}
                name={name}
                tagline={tagline}
                axes={axes}
                className="pb-6"
              />
            )}
            {variant === 2 && (
              <StyleIdentityInfomixCard03
                styleCode={styleCode}
                name={name}
                tagline={tagline}
                axes={axes}
                className="pb-6"
              />
            )}
            {variant === 3 && (
              <StyleIdentityInfomixCard04
                styleCode={styleCode}
                name={name}
                tagline={tagline}
                axes={axes}
                className="pb-6"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
