"use client";

import React from "react";

import Skeleton from "@/components/manager/Skeleton";

/** 관리자 화면은 한국어 고정이라 stmx-web 의 번역 사전(useT) 대신 ko 문구를 쓴다. */
const KO_TEXT: Record<string, string> = {
  "styleId.loadingCode": "Style ID 를 불러오는 중",
  "styleId.defaultTagline": "디자인이 특별해서? 나니까 특별해 보이는 거야.",
};
const useT = () => (key: string) => KO_TEXT[key] ?? key;

/** One style spectrum: a left↔right axis with a positioned code marker. */
export interface StyleAxis {
  /** Left-pole label, e.g. "Introverted". */
  left: string;
  /** Right-pole label, e.g. "Expressive". */
  right: string;
  /** Marker code, e.g. "E7" (dominant-pole letter + 1–9 intensity). */
  code: string;
  /** Marker position on the 1–9 scale. */
  value: number;
  /**
   * Optional 0–100 position toward the right pole, shown inside the marker.
   * Defaults to `value` mapped onto 0–100 (1 → 0%, 5 → 50%, 9 → 100%).
   */
  percent?: number;
}

export interface StyleIdentityInfomixCard01Props {
  /** 4-letter style code shown as the hero title, e.g. "ECSM". */
  styleCode?: string;
  /** Style name under the code, e.g. "Style Master". */
  name?: string;
  /** Supporting tagline under the name. */
  tagline?: string;
  /** The four style axes (rendered as tabs + sliders). */
  axes?: StyleAxis[];
  /** Extra classes appended to the outer wrapper. */
  className?: string;
  /**
   * 이 카드의 어느 부분을 그릴지.
   * - `"all"`(기본) — 히어로 + 축 카드 4장을 붙여서.
   * - `"hero"` — 스타일 코드·이름·태그라인만.
   * - `"axes"` — 축 카드 4장만. 글 사이에 끼워 넣으려고 바깥 여백(px-5·pt-5)을
   *   빼고 내보내므로, 부르는 쪽이 자리와 간격을 준다.
   *
   * 결과 화면이 히어로는 맨 위에, 그래프는 Description 과 Analysis 사이에 두려고
   * 나눠 부른다.
   */
  part?: StyleIdentityCardPart;
  /**
   * 히어로 코드를 슬롯머신 롤로 리빌할지. 기본값 true.
   * false 면 코드 4글자를 정적 텍스트로 그린다 — 롤 스트립은 h1 에 후보 글자를
   * 함께 담아 크롤러가 코드를 그대로 읽을 수 없다(공개 /fashion-style-id 용).
   */
  reveal?: boolean;
}

/** [[StyleIdentityInfomixCard01Props.part]] 참고. */
export type StyleIdentityCardPart = "all" | "hero" | "axes";

const DEFAULT_AXES: StyleAxis[] = [
  { left: "Introverted", right: "Expressive", code: "E7", value: 7, percent: 75 },
  { left: "Classic", right: "Transformative", code: "C3", value: 3, percent: 98 },
  { left: "Relaxed", right: "Structured", code: "S6", value: 6, percent: 25 },
  { left: "Minimal", right: "Detailed", code: "M2", value: 2, percent: 2 },
];

/** Diameter of the round percentage marker, matching the Figma circle. */
const MARKER_SIZE = 34;
/** Hairline gap splitting the two spectrum halves at the midpoint. */
const GAP_WIDTH = 1.5;

/** 축 순서대로 뽑히는 두 극의 이니셜. 히어로 코드와 배지가 같은 표를 쓴다. */
const AXIS_LETTERS: string[][] = [
  ["I", "E"],
  ["C", "T"],
  ["R", "S"],
  ["M", "D"],
];

/**
 * 리빌 타이밍.
 *
 * 예전 구현은 `isAnimating` 불리언 하나가 1200ms 뒤 뒤집히면서 12개 엘리먼트를
 * 한 커밋에 전부 다른 DOM 으로 갈아끼웠다. 무한 루프 애니메이션이 임의의
 * 프레임에서 잘리는 데다 그 끊김이 한 순간에 몰려 크게 튀어 보였다.
 *
 * 지금은 스트립의 마지막 칸이 처음부터 실제 값이라, 롤이 감속하며 그 칸 위로
 * 내려앉는 것으로 리빌이 끝난다. 교체되는 DOM 이 없으니 스냅 지점도 없다.
 */
const ROLL_MS = 1200;
/** 축마다 착지 시점을 어긋내는 간격. 넷이 동시에 멈추면 그 순간이 툭 튄다. */
const STAGGER_MS = 80;
/** 마커가 중앙에서 최종 위치까지 미끄러지는 시간. */
const SETTLE_MS = 900;
/** 롤이 끝나기 전에 마커를 먼저 출발시켜, 사이에 멈춘 박자가 생기지 않게 한다. */
const SETTLE_LEAD_MS = 200;
/** 롤: 빠르게 돌다가 끝에서 감속해 목표 글자 위로 내려앉는다. */
const ROLL_EASE = "cubic-bezier(0.16, 0.72, 0.2, 1)";
/** easeOutCubic. MarkerLabel 의 JS 이징과 같은 곡선이라 숫자와 위치가 같이 도착한다. */
const SETTLE_EASE = "cubic-bezier(0.215, 0.61, 0.355, 1)";

/** 0–100 position toward the right pole for an axis (1–9 value → 0–100%). */
function axisPercent(axis: StyleAxis): number {
  if (axis.value === 5) {
    return 50;
  }
  if (axis.value > 5) {
    if (typeof axis.percent === "number" && Number.isFinite(axis.percent)) {
      return Math.min(100, Math.max(50, axis.percent));
    }
    return ((Math.min(9, Math.max(1, axis.value)) - 1) / 8) * 100;
  } else {
    if (typeof axis.percent === "number" && Number.isFinite(axis.percent)) {
      return Math.min(50, Math.max(0, 100 - axis.percent));
    }
    return ((Math.min(9, Math.max(1, axis.value)) - 1) / 8) * 100;
  }
}

/**
 * 마커 안에 찍는 수치.
 *
 * 위치는 오른쪽 극 기준 0~100 이지만, 표시하는 값은 "치우친 쪽 극에 얼마나
 * 가까운가"다. 시안에서 왼쪽에 붙은 마커가 25%가 아니라 75%로 적혀 있는 이유다.
 */
function markerPercent(pct: number): number {
  return Math.round(Math.max(pct, 100 - pct));
}

/**
 * 마지막 칸이 `target` 인 `length` 길이의 롤 스트립.
 *
 * `pool` 을 순환시키되 끝에서 역산해 시작점을 잡으므로, 중간이 랜덤하게 튀지
 * 않고 자연스럽게 이어지다가 정확히 실제 값 위에서 끝난다.
 */
function buildStrip(pool: string[], target: string, length: number): string[] {
  const items = pool.includes(target) ? pool : [...pool, target];
  const n = items.length;
  const targetIdx = items.indexOf(target);
  const start = (((targetIdx - (length - 1)) % n) + n) % n;
  return Array.from({ length }, (_, i) => items[(start + i) % n]);
}

/** 세로로 굴러가 마지막 칸(=실제 값)에서 감속해 멈추는 슬롯머신 스트립. */
function RollStrip({
  pool,
  target,
  length,
  line,
  delayMs,
}: {
  /** 굴러갈 후보 문자들. */
  pool: string[];
  /** 마지막에 내려앉을 실제 값. */
  target: string;
  /** 스트립 칸 수 — 많을수록 빠르게 도는 느낌. */
  length: number;
  /** 한 칸의 높이. 바깥 텍스트의 line-height 와 같아야 자리가 안 밀린다. */
  line: string;
  /** 롤 시작을 늦추는 시간. 축/글자마다 어긋내 착지가 겹치지 않게 한다. */
  delayMs: number;
}) {
  const items = buildStrip(pool, target, length);

  return (
    <span
      className="inline-flex flex-col overflow-hidden"
      style={{ height: line, verticalAlign: "bottom" }}
    >
      <span
        className="style-roll flex flex-col"
        style={
          {
            "--roll-end": `calc(-1 * ${items.length - 1} * ${line})`,
            animation: `styleRoll ${ROLL_MS}ms ${ROLL_EASE} ${delayMs}ms both`,
            willChange: "transform",
          } as React.CSSProperties
        }
      >
        {items.map((ch, i) => (
          <span key={i} className="shrink-0" style={{ height: line, lineHeight: line }}>
            {ch}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Pole label with a medium-weight initial and a light remainder. */
function PoleLabel({ text }: { text: string }) {
  return (
    <p className="whitespace-nowrap text-[16px] leading-[17px] tracking-[-0.08px] text-[#2D3440]">
      <span className="font-medium">{text.charAt(0)}</span>
      <span className="font-light">{text.slice(1)}</span>
    </p>
  );
}

/**
 * 배지 안의 코드(예: "E7").
 *
 * 예전에는 letter 가 `rotateY` 무한 회전이라 글자가 옆으로 서 있는 각도에서
 * 잘렸고, 숫자는 60ms 랜덤이라 정답으로 점프했다. 지금은 letter·digit 모두
 * 히어로와 같은 세로 롤이라 감속하며 실제 코드 위에 내려앉는다.
 */
function BadgeContent({ axis, index }: { axis: StyleAxis; index: number }) {
  const letters = AXIS_LETTERS[index] ?? [axis.code.charAt(0)];
  const digit = axis.code.slice(1);
  const delay = index * STAGGER_MS;

  return (
    /*
      롤 스트립(overflow-hidden inline-flex)은 베이스라인이 제 아래쪽 모서리에
      잡힌다. 그대로 두면 라인 박스가 그 밑으로 디센더 공간을 더 벌려 배지가
      높아질 수 있어, 히어로 스트립과 같이 bottom 정렬로 못박는다.
    */
    <span
      className="inline-flex items-center justify-center [font-variant-numeric:tabular-nums]"
      style={{ verticalAlign: "bottom" }}
    >
      <RollStrip
        pool={letters}
        target={axis.code.charAt(0)}
        length={13}
        line="17px"
        delayMs={delay}
      />
      {/^[1-9]$/.test(digit) ? (
        <RollStrip
          pool={["1", "2", "3", "4", "5", "6", "7", "8", "9"]}
          target={digit}
          length={19}
          line="17px"
          delayMs={delay}
        />
      ) : (
        <span>{digit}</span>
      )}
    </span>
  );
}

/**
 * 마커 안의 퍼센트. 50% 에서 실제 값까지 세어 올라간다.
 *
 * 프레임마다 setState 하면 슬라이더 4개가 초당 240회 리렌더돼 그 자체로 버벅인다.
 * ref 로 textContent 만 갈아끼우고, 이징은 마커 위치의 CSS 곡선(easeOutCubic)과
 * 같은 식을 써서 숫자와 위치가 같은 순간에 도착하게 한다.
 */
function MarkerLabel({ targetPct, delayMs }: { targetPct: number; delayMs: number }) {
  const ref = React.useRef<HTMLSpanElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = `${markerPercent(targetPct)}%`;
      return;
    }

    let raf = 0;
    let startTs = 0;
    el.textContent = `${markerPercent(50)}%`;

    const update = (ts: number) => {
      if (!startTs) startTs = ts;
      const elapsed = ts - startTs - delayMs;
      if (elapsed < 0) {
        raf = requestAnimationFrame(update);
        return;
      }
      const progress = Math.min(1, elapsed / SETTLE_MS);
      const ease = 1 - Math.pow(1 - progress, 3); // easeOutCubic
      el.textContent = `${markerPercent(50 + (targetPct - 50) * ease)}%`;
      if (progress < 1) {
        raf = requestAnimationFrame(update);
      }
    };

    raf = requestAnimationFrame(update);

    /*
      탭이 백그라운드면 rAF 는 멈추지만 마커의 CSS 애니메이션은 시간 기준으로
      끝나 있다. 돌아왔을 때 숫자만 뒤처져 있지 않도록 종료 시점에 실제 값을
      한 번 못박아 둔다.
    */
    const settled = setTimeout(() => {
      el.textContent = `${markerPercent(targetPct)}%`;
    }, delayMs + SETTLE_MS);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settled);
    };
  }, [targetPct, delayMs]);

  return (
    <span ref={ref} className="[font-variant-numeric:tabular-nums]">
      {markerPercent(50)}%
    </span>
  );
}

/** Green→blue spectrum bar with a positioned marker showing the percentage. */
function AxisSlider({ axis, index }: { axis: StyleAxis; index: number }) {
  const pct = axisPercent(axis);
  const settleDelay = ROLL_MS - SETTLE_LEAD_MS + index * STAGGER_MS;

  return (
    <div className="rounded-2xl bg-white px-4 pt-4 pb-5 shadow-[0_1px_2px_rgba(12,12,13,0.05)]">
      <div className="px-1">
        {/* 라벨 줄: 왼쪽 극 · 코드 배지 · 오른쪽 극 */}
        <div className="relative flex items-center justify-between gap-2 h-8">
          <PoleLabel text={axis.left} />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex justify-center">
            <span className="shrink-0 rounded-full bg-[#1D2330] px-4 py-1.5 text-[13px] font-bold leading-[17px] tracking-[-0.325px] text-white min-w-[56px] text-center block">
              <BadgeContent axis={axis} index={index} />
            </span>
          </div>
          <PoleLabel text={axis.right} />
        </div>

        {/* Spectrum bar + percentage marker */}
        <div className="relative mt-4 h-6">
          {/* Two gradient halves split by a hairline gap at the midpoint. */}
          <div className="absolute inset-x-0 top-1/2 flex h-[18px] -translate-y-1/2 items-center">
            <div
              className="h-[18px] shrink-0 rounded-l-full"
              style={{
                width: `calc(50% - ${GAP_WIDTH / 2}px)`,
                backgroundImage: "linear-gradient(90deg, #A2CDA0 0%, #E2FFE2 100%)",
              }}
            />
            <div
              className="h-6 shrink-0 rounded-full bg-[#FAFAFA]"
              style={{ width: `${GAP_WIDTH}px` }}
            />
            <div
              className="h-[18px] shrink-0 rounded-r-full"
              style={{
                width: `calc(50% - ${GAP_WIDTH / 2}px)`,
                backgroundImage: "linear-gradient(90deg, #D2D5E5 0%, #99A9EC 100%)",
              }}
            />
          </div>

          {/*
            Marker is inset by its own width so it never overflows the bar.
            중앙(50%)에서 대기하다 실제 위치로 미끄러지는 것까지 하나의 keyframe
            으로 처리한다 — `both` 로 대기 구간을 채우므로, 리렌더로 값이 바뀌며
            트랜지션이 시작되던 예전 방식과 달리 출발 지점이 튀지 않는다.
          */}
          <div
            className="marker-settle absolute top-1/2 -translate-y-1/2"
            style={
              {
                "--marker-from": `calc(0.5 * (100% - ${MARKER_SIZE}px))`,
                "--marker-to": `calc(${pct / 100} * (100% - ${MARKER_SIZE}px))`,
                animation: `markerSettle ${SETTLE_MS}ms ${SETTLE_EASE} ${settleDelay}ms both`,
                willChange: "left",
              } as React.CSSProperties
            }
          >
            <span className="flex size-[34px] items-center justify-center rounded-full bg-[#2B78EB] text-[10px] font-medium leading-[17px] tracking-[-0.05px] text-white ring-2 ring-[#2B78EB]/20">
              <MarkerLabel targetPct={pct} delayMs={settleDelay} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Slot-machine style roll-up letter loader */
function StyleCodeLetter({ index, targetLetter }: { index: number; targetLetter: string }) {
  const letters = AXIS_LETTERS[index] ?? [targetLetter];

  return (
    <RollStrip
      key={targetLetter}
      pool={letters}
      target={targetLetter}
      length={15}
      line="1.05em"
      delayMs={index * STAGGER_MS}
    />
  );
}

/**
 * 위 카드가 아직 자리를 잡기 전에 대신 세워 두는 골격.
 *
 * 결과 화면이 카드 시트를 먼저 띄우는 동안 쓴다. 진짜 카드를 시트 뒤에서
 * 그려 두면 코드 리빌 애니메이션이 아무도 안 보는 사이에 끝나 버린다. 골격으로
 * 자리만 잡아 두었다가 시트가 닫힐 때 진짜 카드를 새로 마운트해, 그 순간
 * 리빌이 재생되게 한다.
 *
 * 치수는 위 카드와 같다 — 여백·모서리·그림자를 그대로 옮겼으므로 골격에서
 * 카드로 바뀔 때 레이아웃이 밀리지 않는다. 위 카드를 고치면 여기도 같이
 * 고쳐야 해서 한 파일에 둔다.
 */
export function StyleIdentityInfomixCard01Skeleton({
  className = "",
  part = "all",
}: {
  className?: string;
  /** 진짜 카드와 같은 뜻 — [[StyleIdentityInfomixCard01Props.part]] 참고. */
  part?: StyleIdentityCardPart;
}) {
  const t = useT();
  return (
    <div className={"flex flex-col " + className}>
      {/* Hero header — px-5 pt-6 pb-2, 항목 사이 4px(mt-1) */}
      {part !== "axes" && (
        <div className="px-5 pt-6 pb-2">
          <div className="flex flex-col items-center gap-1">
            {/* 56px 코드 한 줄(leading 1.05) */}
            <Skeleton
              className="h-[59px] w-[196px] rounded-xl"
              label={t("styleId.loadingCode")}
            />
            <Skeleton className="h-6 w-[132px] rounded-md" />
            <Skeleton className="h-[17px] w-[216px] rounded-md" />
          </div>
        </div>
      )}

      {/* Spectrum sliders — 축 카드 4장 */}
      {part !== "hero" && (
      <div className={"flex flex-col gap-3" + (part === "all" ? " px-5 pt-5" : "")}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-2xl bg-white px-4 pt-4 pb-5 shadow-[0_1px_2px_rgba(12,12,13,0.05)]"
          >
            <div className="px-1">
              {/* 라벨 줄: 왼쪽 극 · 코드 배지 · 오른쪽 극 */}
              <div className="flex h-8 items-center justify-between gap-2">
                <Skeleton className="h-4 w-[72px] rounded" />
                <Skeleton className="h-[29px] w-[56px] rounded-full" />
                <Skeleton className="h-4 w-[72px] rounded" />
              </div>
              {/* Spectrum bar */}
              <div className="relative mt-4 h-6">
                <Skeleton className="absolute inset-x-0 top-1/2 h-[18px] -translate-y-1/2 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
}

/**
 * StyleIdentityInfomixCard01 — Style Identity 결과 화면의 상단.
 *   히어로(스타일 코드 · 이름 · 태그라인) → 축 카드 4개.
 */
export default function StyleIdentityInfomixCard01({
  styleCode = "ECSM",
  name = "Style Master",
  tagline,
  axes = DEFAULT_AXES,
  className = "",
  part = "all",
  reveal = true,
}: StyleIdentityInfomixCard01Props) {
  const t = useT();
  return (
    <div className={"flex flex-col " + className}>
      {/* 리빌 keyframes — 롤(세로 슬롯머신)과 마커 착지. */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes styleRoll {
          from { transform: translateY(0); }
          to   { transform: translateY(var(--roll-end)); }
        }
        @keyframes markerSettle {
          from { left: var(--marker-from); }
          to   { left: var(--marker-to); }
        }
        @media (prefers-reduced-motion: reduce) {
          .style-roll, .marker-settle {
            animation-duration: 1ms !important;
            animation-delay: 0ms !important;
          }
        }
      ` }} />

      {/* Hero header */}
      {part !== "axes" && (
        <div className="px-5 pt-6 pb-2">
          <div className="flex flex-col items-center text-center">
            <h1 className="text-[56px] font-bold leading-[1.05] tracking-[-1px] text-[#101317]">
              {reveal
                ? styleCode.split("").map((letter, idx) => (
                    <StyleCodeLetter key={idx} index={idx} targetLetter={letter} />
                  ))
                : styleCode}
            </h1>
            <p className="mt-1 text-[20px] font-medium leading-6 tracking-[-0.5px] text-[#3A4149]">
              {name}
            </p>
            <p className="mt-1 text-[12px] leading-[17px] tracking-[-0.3px] text-[#8E96A2]">
              {tagline || t("styleId.defaultTagline")}
            </p>
          </div>
        </div>
      )}

      {/* Spectrum sliders — 홀로 나갈 때는 부르는 쪽이 자리를 잡도록 바깥 여백을 뺀다. */}
      {part !== "hero" && (
        <div className={"flex flex-col gap-3" + (part === "all" ? " px-5 pt-5" : "")}>
          {axes.map((axis, index) => (
            <AxisSlider key={axis.code} axis={axis} index={index} />
          ))}
        </div>
      )}
    </div>
  );
}
