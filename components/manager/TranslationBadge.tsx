import React from "react";

/**
 * 관리 목록의 번역 상태 배지 — 다 채움 / 일부 / 없음(docs/db-i18n-design.md 3.6).
 * 비어 있는 번역은 사용자 화면에 한국어로 나간다.
 */
export default function TranslationBadge({
  filled,
  total,
  label = "EN",
}: {
  filled: number;
  total: number;
  label?: string;
}) {
  const state = total === 0 || filled === 0 ? "none" : filled >= total ? "full" : "partial";
  const style =
    state === "full"
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
      : state === "partial"
        ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
        : "bg-zinc-800 text-zinc-500 border-zinc-700";
  const title = state === "full" ? "영문 다 채움" : state === "partial" ? "영문 일부" : "영문 없음";

  return (
    <span
      title={`${title} (${filled}/${total})`}
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9px] font-black tracking-wide ${style}`}
    >
      {label}
      {state === "partial" ? ` ${filled}/${total}` : ""}
    </span>
  );
}
