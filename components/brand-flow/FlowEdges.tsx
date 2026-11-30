"use client";

import { useEffect, useState, type RefObject } from "react";

type Pt = { x: number; y: number };

const curve = (a: Pt, b: Pt) => {
  const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
};

/**
 * 블록 사이 SVG edge — 캔버스 전체를 덮는 svg 위에 cubic bezier path.
 * 앞 블록 오른쪽 가장자리 중앙 → 다음 블록 왼쪽 가장자리 중앙. 블록 · 창 크기가 바뀌면 다시 계산한다.
 */
export function FlowEdges({
  canvasRef,
  nodes,
  active,
}: {
  canvasRef: RefObject<HTMLDivElement | null>;
  nodes: { upload: RefObject<HTMLDivElement | null>; stream: RefObject<HTMLDivElement | null>; items: RefObject<HTMLDivElement | null> };
  active: { "upload-stream": boolean; "stream-items": boolean };
}) {
  const [d, setD] = useState({ "upload-stream": "", "stream-items": "" });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const compute = () => {
      const base = canvas.getBoundingClientRect();
      const pts = (el: HTMLElement | null) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          out: { x: r.right - base.left, y: r.top + r.height / 2 - base.top },
          in: { x: r.left - base.left, y: r.top + r.height / 2 - base.top },
        };
      };
      const a = pts(nodes.upload.current);
      const b = pts(nodes.stream.current);
      const c = pts(nodes.items.current);
      if (!a || !b || !c) return;
      setD({ "upload-stream": curve(a.out, b.in), "stream-items": curve(b.out, c.in) });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(canvas);
    for (const r of [nodes.upload, nodes.stream, nodes.items]) if (r.current) ro.observe(r.current);
    window.addEventListener("resize", compute);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", compute);
    };
  }, [canvasRef, nodes]);

  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" aria-hidden>
      <defs>
        <marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
        </marker>
      </defs>
      {(["upload-stream", "stream-items"] as const).map((k) => (
        <path
          key={k}
          data-flow-edge={k}
          d={d[k]}
          fill="none"
          stroke={active[k] ? "#9747FF" : "#B8BEC8"}
          strokeWidth={active[k] ? 7.5 : 6}
          strokeDasharray={active[k] ? "24 18" : undefined}
          markerEnd="url(#flow-arrow)"
          className={active[k] ? "brand-flow-dash" : undefined}
        />
      ))}
      <style>{`@keyframes brand-flow-dash{to{stroke-dashoffset:-84}}.brand-flow-dash{animation:brand-flow-dash .6s linear infinite}`}</style>
    </svg>
  );
}
