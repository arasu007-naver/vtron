"use client";

import { useEffect } from "react";
import { ProductImage, type JobItem } from "@/components/api-log/ItemCard";

/** 카드 hover 모달 — 왼쪽 상품 이미지 | 오른쪽 스타일 아이디 추론 응답 */
export function ItemHoverModal({
  it,
  onPointerEnter,
  onPointerLeave,
  onClose,
}: {
  it: JobItem;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const axes = it.result?.axes ?? {};
  const styleIds = it.style_id ?? [];
  // ItemCard 의 judged 와 같은 구성
  const judged = {
    style_id: it.style_id,
    style: it.result?.style ?? null,
    candidates: it.result?.candidates ?? [],
    axes: it.result?.axes ?? null,
    scoring: it.scoring ?? null,
    prime_target: it.prime_target,
    prime_region: it.prime_region ?? null,
    vision_model: it.result?.vision_model ?? null,
    observe_prompt_version: it.result?.observe_prompt_version ?? null,
    elapsed_ms: it.elapsed_ms,
  };
  const name = it.product.name ?? "(상품명 없음)";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <div
        role="dialog"
        aria-label={`#${it.seq + 1} ${name}`}
        data-brand-flow-modal
        className="bg-white rounded-2xl shadow-2xl w-[min(960px,92vw)] h-[min(640px,86vh)] flex flex-col overflow-hidden"
      >
        <div className="flex-none px-5 py-3 border-b border-[#F0F1F3] text-[14px] font-bold text-[#101317] truncate">
          <span className="text-[#8E96A2] font-normal mr-1.5">#{it.seq + 1}</span>
          {name}
        </div>
        <div className="flex-1 min-h-0 grid grid-cols-2">
          <div data-modal-pane="image" className="bg-[#F4F5F7] flex items-center justify-center p-4 min-h-0 overflow-hidden">
            <div className="w-full max-h-full">
              <ProductImage src={it.image_src} alt={name} region={it.prime_region} />
            </div>
          </div>
          <div data-modal-pane="inference" className="min-w-0 min-h-0 flex flex-col border-l border-[#F0F1F3]">
            <div className="flex-none px-4 py-3 border-b border-[#F0F1F3] flex flex-col gap-1.5">
              <div className="font-mono text-[20px] font-bold tracking-wider text-[#101317] select-text">{styleIds[0] ?? "—"}</div>
              {styleIds.length > 1 && <div className="font-mono text-[12px] text-[#555A64] select-text">{styleIds.join(" · ")}</div>}
              <div className="text-[13px] text-[#323843]">
                {it.result?.style?.name}
                {it.result?.style?.sub_title && <span className="text-[#8E96A2]"> — {it.result.style.sub_title}</span>}
              </div>
              <span className="flex flex-wrap items-center gap-1">
                {Object.entries(axes).map(([k, a]) => (
                  <span
                    key={k}
                    title={a.source ? `${k} · ${a.source}` : k}
                    className={`px-1.5 rounded border text-[11px] font-mono ${
                      a.letters.length > 1 ? "bg-[#FFF6E6] text-[#D97706] border-[#FFE6B3]" : "bg-[#F5F0FF] text-[#7A2CEE] border-[#E4D8FF]"
                    }`}
                  >
                    {k} {a.letters.length > 1 ? a.letters.join("/") : a.letter ?? "?"}
                  </span>
                ))}
              </span>
            </div>
            <pre className="flex-1 min-h-0 overflow-auto p-4 text-[11.5px] leading-relaxed font-mono text-[#323843] select-text">
              {JSON.stringify(judged, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
