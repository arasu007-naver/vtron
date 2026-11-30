"use client";

import { useRef, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { authFetch } from "@/lib/auth-client";
import { FLOW_PRIMARY_BTN, NODE_TITLE, type FlowJob } from "./types";

/** 블록 A — 상품 등록: CSV 를 고르면 곧바로 POST /api/admin/business-users/:id/jobs */
export function UploadNode({
  bizId,
  disabled,
  job,
  onUploadStart,
  onUploaded,
  onUploadingChange,
}: {
  bizId: string | null;
  disabled: boolean;
  job: FlowJob | null;
  /** 업로드를 시작할 때 — 앞 작업을 비운다 */
  onUploadStart: () => void;
  onUploaded: (job: FlowJob) => void;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    if (!bizId) return;
    setUploading(true);
    onUploadingChange(true);
    setError(null);
    onUploadStart();
    try {
      const form = new FormData();
      form.append("csv", file, file.name);
      const res = await authFetch(`/api/admin/business-users/${bizId}/jobs`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);
      onUploaded({ id: data.job_id, fileName: file.name, total: data.total });
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV 를 보내지 못했습니다.");
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  };

  return (
    <>
      <div className={NODE_TITLE}>상품 등록</div>
      <div className="p-[29px] flex flex-col gap-[22px]">
        <div className="text-[21.5px] text-[#8E96A2]">상품 목록</div>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void upload(f);
          }}
        />
        <button type="button" className={`${FLOW_PRIMARY_BTN} self-start`} disabled={disabled || uploading || !bizId} onClick={() => fileRef.current?.click()}>
          {uploading ? <Loader2 className="w-[29px] h-[29px] animate-spin" /> : <FileUp className="w-[29px] h-[29px]" />}
          CSV 선택
        </button>
        {error && <p className="text-[21.5px] text-[#E52E2E] break-words">{error}</p>}
        {job && !error && (
          <dl className="grid grid-cols-[max-content_1fr] gap-x-[22px] gap-y-[7px] text-[21.5px]">
            <dt className="text-[#8E96A2]">파일</dt>
            <dd className="text-[#323843] break-all">{job.fileName}</dd>
            <dt className="text-[#8E96A2]">상품 수</dt>
            <dd className="text-[#323843] tabular-nums">{job.total}</dd>
            <dt className="text-[#8E96A2]">job_id</dt>
            <dd className="font-mono text-[#323843] break-all select-text">{job.id}</dd>
          </dl>
        )}
      </div>
    </>
  );
}
