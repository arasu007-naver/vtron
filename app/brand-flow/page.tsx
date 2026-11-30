"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Workflow } from "lucide-react";
import { authFetch } from "@/lib/auth-client";
import { FlowEdges } from "@/components/brand-flow/FlowEdges";
import { ItemsNode } from "@/components/brand-flow/ItemsNode";
import { StreamNode } from "@/components/brand-flow/StreamNode";
import { UploadNode } from "@/components/brand-flow/UploadNode";
import { NODE_CLASS, type FlowJob } from "@/components/brand-flow/types";
import type { BusinessUser } from "@/types/business-user";

const ITEM_FLASH_MS = 1500;

/**
 * Brand Flow — CSV 상품 등록 → 작업 진행 스트림(SSE) → 스타일 추출 상품 카드로 이어지는 브랜드 서비스 흐름을 한 화면에.
 * 세 블록(A 상품 등록 · B Stream Receiver · C 상품 카드 목록)을 계단식으로 놓고 SVG edge 로 잇는다.
 */
export default function BrandFlowPage() {
  const [bizList, setBizList] = useState<BusinessUser[]>([]);
  const [bizId, setBizId] = useState<string | null>(null);
  const [bizLoading, setBizLoading] = useState(true);
  const [bizError, setBizError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch("/api/admin/business-users?page=1&pageSize=50&hasToken=1");
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);
        if (cancelled) return;
        const list: BusinessUser[] = (data.items || []).filter((b: BusinessUser) => b.status === "active" && b.token_prefix);
        setBizList(list);
        setBizId(list[0]?.id ?? null);
      } catch (err) {
        if (!cancelled) setBizError(err instanceof Error ? err.message : "업체 목록을 불러오지 못했습니다.");
      } finally {
        if (!cancelled) setBizLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const [job, setJob] = useState<FlowJob | null>(null);
  const [uploading, setUploading] = useState(false);
  const [connected, setConnected] = useState(false);
  const [itemTick, setItemTick] = useState(0);
  const [doneTick, setDoneTick] = useState(0);
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onItem = useCallback(() => {
    setItemTick((n) => n + 1);
    setFlash(true);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(false), ITEM_FLASH_MS);
  }, []);
  const onDone = useCallback(() => setDoneTick((n) => n + 1), []);
  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

  const canvasRef = useRef<HTMLDivElement>(null);
  const uploadRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);
  const nodes = useMemo(() => ({ upload: uploadRef, stream: streamRef, items: itemsRef }), []);

  const noBiz = !bizLoading && !bizList.length;

  return (
    <div className="h-full flex flex-col bg-[#F8F9FA] text-[#1D2330] overflow-hidden">
      <header className="flex-none bg-white border-b border-[#E0E3E8] px-6 py-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 mr-2">
          <div className="w-9 h-9 rounded-xl bg-[rgba(151,71,255,0.12)] text-[#9747FF] flex items-center justify-center">
            <Workflow className="w-5 h-5" />
          </div>
          <h1 className="text-[18px] font-bold">Brand Flow</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {bizList.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBizId(b.id)}
              className={`px-3 h-8 rounded-full text-[12.5px] border cursor-pointer ${
                b.id === bizId ? "bg-[#F5F0FF] border-[#9747FF] text-[#7A2CEE] font-semibold" : "bg-white border-[#E0E3E8] text-[#555A64] hover:bg-[#F4F5F7]"
              }`}
            >
              {b.business_name}
            </button>
          ))}
          {noBiz && <span className="text-[12.5px] text-[#E52E2E]">API 키가 활성인 업체가 없습니다.</span>}
          {bizError && <span className="text-[12.5px] text-[#E52E2E]">{bizError}</span>}
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-auto">
        <div ref={canvasRef} className="relative min-w-[1280px] min-h-[820px] w-full h-full">
          <FlowEdges canvasRef={canvasRef} nodes={nodes} active={{ "upload-stream": uploading || connected, "stream-items": flash }} />
          <div
            ref={uploadRef}
            data-flow-node="upload"
            className={NODE_CLASS}
            style={{ left: "2%", top: 24, width: "27%" }}
          >
            <UploadNode
              bizId={bizId}
              disabled={noBiz}
              job={job}
              onUploadStart={() => setJob(null)}
              onUploaded={setJob}
              onUploadingChange={setUploading}
            />
          </div>
          <div
            ref={streamRef}
            data-flow-node="stream"
            className={NODE_CLASS}
            style={{ left: "33%", top: 170, width: "29%" }}
          >
            <StreamNode key={`${bizId}:${job?.id}`} bizId={bizId} jobId={job?.id ?? null} onItem={onItem} onDone={onDone} onConnectedChange={setConnected} />
          </div>
          <div
            ref={itemsRef}
            data-flow-node="items"
            className={NODE_CLASS}
            style={{ left: "66%", top: 320, width: "32%", maxHeight: 480 }}
          >
            <ItemsNode key={`${bizId}:${job?.id}`} bizId={bizId} jobId={job?.id ?? null} itemTick={itemTick} doneTick={doneTick} />
          </div>
        </div>
      </div>
    </div>
  );
}
