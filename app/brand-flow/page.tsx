"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CircleArrowRight, Workflow } from "lucide-react";
import { authFetch } from "@/lib/auth-client";
import { FlowEdges } from "@/components/brand-flow/FlowEdges";
import { ItemsNode } from "@/components/brand-flow/ItemsNode";
import { StreamNode } from "@/components/brand-flow/StreamNode";
import { UploadNode } from "@/components/brand-flow/UploadNode";
import { NODE_BOX_CLASS, NODE_CLASS, type FlowJob } from "@/components/brand-flow/types";
import type { BusinessUser } from "@/types/business-user";

const ITEM_FLASH_MS = 1500;
/** 시연 업체 — lib/trend-track/demo.ts 의 TREND_DEMO.businessName 과 같은 값(해당 파일은 server-only 라 import 불가). */
const DEMO_BUSINESS_NAME = "쿨라 주식회사";

/**
 * Task Flow(/brand-flow) — CSV 상품 등록 → 작업 진행 스트림(SSE) → 스타일 추출 상품 카드로 이어지는 브랜드 서비스 흐름을 한 화면에. 업체는 "쿨라 주식회사"로 고정(업체 칩 없음).
 * 세 블록(A 파일 선택 · B Stream Receiver · C 상품 목록)을 계단식으로 놓고 SVG edge 로 잇는다.
 */
export default function BrandFlowPage() {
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
        setBizId(list.find((b) => b.business_name === DEMO_BUSINESS_NAME)?.id ?? null);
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

  const noBiz = !bizLoading && !bizError && !bizId;

  return (
    <div className="h-full flex flex-col bg-[#F8F9FA] text-[#1D2330] overflow-hidden">
      <header className="flex-none bg-white border-b border-[#E0E3E8] px-6 py-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 mr-2">
          <div className="w-9 h-9 rounded-xl bg-[rgba(151,71,255,0.12)] text-[#9747FF] flex items-center justify-center">
            <Workflow className="w-5 h-5" />
          </div>
          <h1 className="text-[18px] font-bold">Task Flow</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {noBiz && <span className="text-[12.5px] text-[#E52E2E]">API 키가 활성인 &apos;쿨라 주식회사&apos; 업체가 없습니다.</span>}
          {bizError && <span className="text-[12.5px] text-[#E52E2E]">{bizError}</span>}
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-auto">
        <div ref={canvasRef} className="relative min-w-[4147px] min-h-[2657px] w-full h-full">
          <FlowEdges canvasRef={canvasRef} nodes={nodes} active={{ "upload-stream": uploading || connected, "stream-items": flash }} />
          <div
            ref={uploadRef}
            data-flow-node="upload"
            className={NODE_CLASS}
            style={{ left: 83, top: 77, width: 1120 }}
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
            style={{ left: 1368, top: 551, width: 1202 }}
          >
            <StreamNode key={`${bizId}:${job?.id}`} bizId={bizId} jobId={job?.id ?? null} onItem={onItem} onDone={onDone} onConnectedChange={setConnected} />
          </div>
          <div className="absolute flex flex-col" style={{ left: 2738, top: 1037, width: 1327 }}>
            <div ref={itemsRef} data-flow-node="items" className={NODE_BOX_CLASS} style={{ maxHeight: 1555 }}>
              <ItemsNode key={`${bizId}:${job?.id}`} bizId={bizId} jobId={job?.id ?? null} itemTick={itemTick} doneTick={doneTick} />
            </div>
            <div data-flow-items-footer className="mt-[32px] flex items-center justify-start bg-transparent">
              <Link
                href="/admin/api-log"
                data-flow-api-log-link
                aria-label="API 로그로 이동"
                title="API 로그로 이동"
                className="text-[#9747FF] hover:text-[#7A2CEE]"
              >
                <CircleArrowRight className="w-[72px] h-[72px]" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
