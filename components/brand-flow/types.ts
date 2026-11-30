export type FlowJobStatus = "queued" | "priming" | "running" | "done" | "partial" | "failed";

/** /admin/api-log 의 JOB_STATUS 와 같은 레이블 */
export const JOB_STATUS: Record<FlowJobStatus, { label: string; tone: string }> = {
  queued: { label: "대기", tone: "bg-[#F4F5F7] text-[#555A64]" },
  priming: { label: "대표 의복", tone: "bg-[#EDE8FF] text-[#7A2CEE]" },
  running: { label: "관찰 중", tone: "bg-[#EDE8FF] text-[#7A2CEE]" },
  done: { label: "완료", tone: "bg-[#E6F8ED] text-[#0E8A42]" },
  partial: { label: "일부 실패", tone: "bg-[#FFF6E6] text-[#D97706]" },
  failed: { label: "실패", tone: "bg-[#FFECEC] text-[#E52E2E]" },
};

/** 업로드로 만든 작업 */
export interface FlowJob {
  id: string;
  fileName: string;
  total: number;
}

export const NODE_BOX_CLASS = "bg-white rounded-2xl border border-[#E5E7EB] shadow-sm flex flex-col overflow-hidden";
export const NODE_CLASS = `absolute ${NODE_BOX_CLASS}`;
export const NODE_TITLE = "px-[29px] py-[18px] border-b border-[#F0F1F3] text-[23.5px] font-bold text-[#101317]";

/** brand-flow 전용 버튼 — 공용 PRIMARY_BTN·SECONDARY_BTN 의 1.8배 (모양은 같다) */
export const FLOW_PRIMARY_BTN =
  "px-[25px] py-[11px] h-[65px] rounded-[14px] bg-gradient-to-r from-[#9747FF] to-[#FF0099] text-white text-[23.5px] font-bold flex items-center gap-[11px] cursor-pointer disabled:opacity-50";
export const FLOW_SECONDARY_BTN =
  "px-[22px] py-[11px] h-[65px] rounded-[14px] bg-white border border-[#E0E3E8] hover:bg-[#F4F5F7] text-[23.5px] font-medium flex items-center gap-[11px] cursor-pointer disabled:opacity-50";
