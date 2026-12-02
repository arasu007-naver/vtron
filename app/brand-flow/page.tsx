"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleArrowRight, Loader2, Workflow } from "lucide-react";
import { authFetch } from "@/lib/auth-client";
import { FlowEdges } from "@/components/brand-flow/FlowEdges";
import { StreamNode } from "@/components/brand-flow/StreamNode";
import { UploadNode } from "@/components/brand-flow/UploadNode";
import { NODE_BOX_CLASS, NODE_CLASS, type FlowJob } from "@/components/brand-flow/types";
import type { BusinessUser } from "@/types/business-user";

/** 시연 업체 — lib/trend-track/demo.ts 의 TREND_DEMO.businessName 과 같은 값(해당 파일은 server-only 라 import 불가). */
const DEMO_BUSINESS_NAME = "쿨라 주식회사";
/** 스트림 done 후 /admin/api-log 로 자동 이동하기까지의 시간. */
const AUTO_REDIRECT_MS = 12_000;

/**
 * Task Flow(/brand-flow) — CSV 상품 등록 → 작업 진행 스트림(SSE) → 브랜드 서비스 흐름을 한 화면에. 업체는 "쿨라 주식회사"로 고정(업체 칩 없음).
 * 두 블록(A 파일 선택 · B Response Stream Receiver)을 상단을 맞춰 나란히 놓고 SVG edge 로 잇는다. B 아래 오른쪽 화살표로 /admin/api-log 이동.
 * 스트림 done 이벤트를 받으면 화살표가 로딩 인디케이터로 바뀌어 12초 뒤 자동 이동하고, 인디케이터를 클릭하면 취소된다.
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
  const [redirecting, setRedirecting] = useState(false);
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelRedirect = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setRedirecting(false);
  }, []);

  const handleDone = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setRedirecting(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      router.push("/admin/api-log");
    }, AUTO_REDIRECT_MS);
  }, [router]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const canvasRef = useRef<HTMLDivElement>(null);
  const uploadRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<HTMLDivElement>(null);
  const nodes = useMemo(() => ({ upload: uploadRef, stream: streamRef }), []);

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
        <div ref={canvasRef} className="relative min-w-[1606px] min-h-[2657px] w-full h-full">
          <FlowEdges canvasRef={canvasRef} nodes={nodes} active={{ "upload-stream": uploading || connected }} />
          <div
            ref={uploadRef}
            data-flow-node="upload"
            className={NODE_CLASS}
            style={{ left: 42, top: 77, width: 373 }}
          >
            <UploadNode
              bizId={bizId}
              disabled={noBiz}
              job={job}
              onUploadStart={() => {
                cancelRedirect();
                setJob(null);
              }}
              onUploaded={setJob}
              onUploadingChange={setUploading}
            />
          </div>
          <div className="absolute flex flex-col" style={{ left: 621, top: 77, width: 902 }}>
            <div ref={streamRef} data-flow-node="stream" className={NODE_BOX_CLASS}>
              <StreamNode key={`${bizId}:${job?.id}`} bizId={bizId} jobId={job?.id ?? null} onConnectedChange={setConnected} onDone={handleDone} />
            </div>
            <div data-flow-stream-footer className="mt-[32px] flex items-center justify-end bg-transparent">
              {redirecting ? (
                <button
                  type="button"
                  data-flow-api-log-loading
                  aria-label="자동 이동 취소"
                  title="클릭하면 자동 이동을 취소합니다"
                  onClick={cancelRedirect}
                  className="text-[#9747FF]"
                >
                  <Loader2 className="w-[72px] h-[72px] animate-spin text-[#9747FF]" />
                </button>
              ) : (
                <Link
                  href="/admin/api-log"
                  data-flow-api-log-link
                  aria-label="API 로그로 이동"
                  title="API 로그로 이동"
                  className="text-[#9747FF] hover:text-[#7A2CEE]"
                >
                  <CircleArrowRight className="w-[72px] h-[72px]" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
