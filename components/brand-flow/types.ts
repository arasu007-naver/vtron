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

export const NODE_CLASS = "absolute bg-white rounded-2xl border border-[#E5E7EB] shadow-sm flex flex-col overflow-hidden";
export const NODE_TITLE = "px-4 py-2.5 border-b border-[#F0F1F3] text-[13px] font-bold text-[#101317]";
