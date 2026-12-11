"use client";

import React from "react";

export interface SkeletonProps {
  /** 골격 블록의 크기·모양을 정하는 클래스(예: "h-full w-full rounded-[20px]"). */
  className?: string;
  /** 스크린리더에 읽힐 로딩 안내. 비워 두면 아무것도 알리지 않는다. */
  label?: string;
  /**
   * 렌더할 태그. 기본은 `div` 다. `<p>` 처럼 블록 요소를 자식으로 둘 수 없는
   * 자리(문장 중간의 이름 한 칸 등)에서는 `"span"` 을 넘긴다 — 그러지 않으면
   * 브라우저가 태그를 다시 짜맞춰 hydration 이 깨진다.
   */
  as?: "div" | "span";
}

/**
 * 콘텐츠가 도착하기 전까지 자리를 잡아 두는 스켈레톤 블록.
 *
 * 회색 바탕 위로 하이라이트가 좌→우로 훑고 지나간다. 애니메이션은
 * `app/globals.css` 의 `.shimmer-sweep` 이며, `prefers-reduced-motion` 이
 * 켜져 있으면 자동으로 멈추고 회색 바탕만 남는다.
 *
 * 크기는 부모가 `className` 으로 정한다 — 이 컴포넌트는 기본 크기를 갖지
 * 않으므로 `h-full w-full` 같은 값을 반드시 넘겨야 보인다.
 */
export default function Skeleton({ className = "", label, as: Tag = "div" }: SkeletonProps) {
  return (
    <Tag
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={"relative overflow-hidden bg-[#F0F1F3] " + className}
    >
      {/*
        바탕 위를 지나가는 하이라이트. 폭을 100% 로 두고 -100% → 100% 로
        움직이므로 항상 블록 바깥에서 들어와 바깥으로 빠진다.
      */}
      <span className="shimmer-sweep absolute inset-0 bg-[linear-gradient(90deg,transparent_0%,rgba(255,255,255,0.7)_50%,transparent_100%)]" />
      {label ? <span className="sr-only">{label}</span> : null}
    </Tag>
  );
}
