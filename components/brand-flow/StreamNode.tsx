"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { authFetch } from "@/lib/auth-client";
import { parseSseChunk } from "@/lib/brand-flow/sse";
import { ProductImage } from "@/components/api-log/ItemCard";
import { FLOW_SECONDARY_BTN, JOB_STATUS, NODE_TITLE, type FlowJobStatus } from "./types";

const RETRY_MS = 3000;
const MAX_RETRY = 5;

interface StreamItem {
  seq: number;
  status: string;
  style_id: string | null;
  style_ids?: string[];
  style?: { name: string | null } | null;
  error: string | null;
  elapsed_ms: number | null;
  product?: { name?: string } | null;
  image_src?: string | null;
}

interface JobEvent {
  status: FlowJobStatus;
  total: number;
  done: number;
  failed: number;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), resolve()), { once: true });
  });

/** 블록 B — Response Stream Receiver: 관리자 SSE 를 authFetch 로 읽어 슬라이드로 보인다. 작업이 바뀌면 부모가 key 로 새로 mount 한다 */
export function StreamNode({
  bizId,
  jobId,
  onItem,
  onDone,
  onConnectedChange,
}: {
  bizId: string | null;
  jobId: string | null;
  onItem?: () => void;
  onDone?: () => void;
  onConnectedChange: (connected: boolean) => void;
}) {
  const [slides, setSlides] = useState<StreamItem[]>([]);
  const [index, setIndex] = useState(0);
  const [job, setJob] = useState<JobEvent | null>(null);
  const [finished, setFinished] = useState(false);
  const [lost, setLost] = useState(false);
  /** 서버 점검 중 (event: maintenance — 외부 API 크레딧 소진으로 처리가 멈춤) */
  const [maintenance, setMaintenance] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const followRef = useRef(true);
  const indexRef = useRef(0);
  const countRef = useRef(0);
  const doneNotified = useRef(false);
  const cbs = useRef({ onItem, onDone, onConnectedChange });
  useEffect(() => {
    cbs.current = { onItem, onDone, onConnectedChange };
  });

  const go = useCallback((i: number) => {
    indexRef.current = i;
    followRef.current = i >= countRef.current - 1;
    setIndex(i);
  }, []);

  useEffect(() => {
    if (!bizId || !jobId) return;

    const ctrl = new AbortController();
    const { signal } = ctrl;
    const seen = new Set<number>();
    let lastId: string | null = null;
    let done = false;

    const handle = (name: string, raw: string, id?: string) => {
      if (id) lastId = id;
      let data: unknown;
      try {
        data = JSON.parse(raw);
      } catch {
        return "";
      }
      if (name === "job") {
        const j = data as { status: FlowJobStatus; total: number; done: number; failed: number };
        setJob({ status: j.status, total: j.total, done: j.done, failed: j.failed });
      } else if (name === "item") {
        const it = data as StreamItem;
        if (seen.has(it.seq)) return "";
        seen.add(it.seq);
        const wasLast = followRef.current && indexRef.current >= countRef.current - 1;
        countRef.current += 1;
        setSlides((prev) => [...prev, it]);
        if (wasLast) {
          indexRef.current = countRef.current - 1;
          setIndex(indexRef.current);
        }
        cbs.current.onItem?.();
      } else if (name === "done") {
        done = true;
        const d = data as { status: FlowJobStatus };
        setJob((prev) => (prev ? { ...prev, status: d.status } : prev));
        setFinished(true);
        if (!doneNotified.current) {
          doneNotified.current = true;
          cbs.current.onDone?.();
        }
      } else if (name === "maintenance") {
        const m = data as { active?: boolean; message?: string };
        setMaintenance(m.active ? m.message || "서버 점검 중" : null);
      } else if (name === "timeout") {
        return "reconnect";
      }
      return "";
    };

    (async () => {
      let failures = 0;
      while (!signal.aborted && !done) {
        let reconnectNow = false;
        try {
          const qs = lastId ? `?last_event_id=${encodeURIComponent(lastId)}` : "";
          const res = await authFetch(`/api/admin/business-users/${bizId}/jobs/${jobId}/stream${qs}`, { signal });
          if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
          failures = 0;
          cbs.current.onConnectedChange(true);
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = "";
          for (;;) {
            const { value, done: end } = await reader.read();
            if (end) break;
            buf += dec.decode(value, { stream: true });
            const { events, rest } = parseSseChunk(buf);
            buf = rest;
            for (const ev of events) if (handle(ev.event, ev.data, ev.id) === "reconnect") reconnectNow = true;
            if (done) {
              await reader.cancel().catch(() => {});
              break;
            }
          }
        } catch {
          if (signal.aborted) return;
        } finally {
          cbs.current.onConnectedChange(false);
        }
        if (signal.aborted || done) return;
        if (reconnectNow) continue;
        failures += 1;
        if (failures > MAX_RETRY) {
          setLost(true);
          return;
        }
        await sleep(RETRY_MS, signal);
      }
    })();

    return () => ctrl.abort();
  }, [bizId, jobId, attempt]);

  const status = job ? JOB_STATUS[job.status] : null;
  const processed = job ? job.done + job.failed : 0;
  const pct = job && job.total > 0 ? Math.min(100, Math.round((processed / job.total) * 100)) : 0;
  const cur = slides[index];

  return (
    <>
      <div className={NODE_TITLE}>Response Stream Receiver</div>
      <div className="p-[29px] flex flex-col gap-[22px] min-h-0">
        {!jobId ? (
          <p className="text-[22.5px] text-[#8E96A2]">상품을 등록하면 스타일 추출 결과가 여기로 흘러옵니다.</p>
        ) : (
          <>
            <div className="flex items-center gap-[14px] text-[21.5px]">
              {status && <span className={`px-[14px] py-[4px] rounded-full font-semibold ${status.tone}`}>{status.label}</span>}
              {job && (
                <span className="tabular-nums text-[#555A64]" data-stream-progress>
                  {processed} / {job.total}
                </span>
              )}
            </div>
            <div className="h-[11px] rounded-full bg-[#F0F1F3] overflow-hidden">
              <div className="h-full bg-gradient-to-r from-[#9747FF] to-[#FF0099] transition-[width]" style={{ width: `${pct}%` }} />
            </div>
            {lost && (
              <div className="flex items-center gap-[14px] text-[21.5px] text-[#E52E2E]">
                스트림 연결이 끊겼습니다
                <button type="button" className={FLOW_SECONDARY_BTN} onClick={() => setAttempt((n) => n + 1)}>
                  <RefreshCw className="w-[25px] h-[25px]" />
                  다시 연결
                </button>
              </div>
            )}
            {maintenance && !finished && (
              <div data-stream-maintenance className="px-[18px] py-[11px] rounded-[14px] bg-[#FFF6E6] border border-[#FFE6B3] text-[21.5px] font-semibold text-[#000]">
                {maintenance} — 잠시 후 이어서 처리됩니다
              </div>
            )}
            {finished && !lost && <div className="text-[20.5px] text-[#0E8A42]">스트림 완료</div>}

            <div className="overflow-hidden rounded-[22px] border border-[#F0F1F3]">
              {slides.length ? (
                <div className="flex transition-transform duration-300" style={{ transform: `translateX(-${index * 100}%)` }}>
                  {slides.map((s) => (
                    <div key={s.seq} data-stream-slide className="w-full flex-none p-[22px] flex gap-[22px]">
                      <div className="w-[216px] flex-none bg-[#F4F5F7] rounded-[14px] overflow-hidden">
                        <ProductImage src={s.image_src ?? null} alt={s.product?.name ?? `상품 ${s.seq + 1}`} />
                      </div>
                      <div className="min-w-0 flex-1 text-[21.5px] flex flex-col gap-[7px]">
                        <div className="font-semibold text-[#101317] truncate" title={s.product?.name}>
                          <span className="text-[#8E96A2] font-normal mr-[7px]">#{s.seq + 1}</span>
                          {s.product?.name ?? "(상품명 없음)"}
                        </div>
                        {s.status === "failed" ? (
                          <div className="text-[#E52E2E] break-words">
                            <span className="font-semibold">실패</span> {s.error}
                          </div>
                        ) : (
                          <>
                            <div className="font-mono text-[29px] font-bold tracking-wider text-[#101317]">{s.style_id ?? "—"}</div>
                            {(s.style_ids?.length ?? 0) > 1 && <div className="font-mono text-[#555A64]">{s.style_ids!.join(" · ")}</div>}
                            {s.style?.name && <div className="text-[#555A64]">{s.style.name}</div>}
                          </>
                        )}
                        {s.elapsed_ms != null && <div className="text-[#8E96A2] tabular-nums">{(s.elapsed_ms / 1000).toFixed(1)}s</div>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-[29px] text-[21.5px] text-[#8E96A2]">스타일 추출 결과를 기다리는 중입니다…</p>
              )}
            </div>
            <div className="flex items-center justify-center gap-[22px] text-[21.5px]">
              <button type="button" aria-label="이전" className={FLOW_SECONDARY_BTN} disabled={index <= 0} onClick={() => go(index - 1)}>
                <ChevronLeft className="w-[29px] h-[29px]" />
                이전
              </button>
              <span className="tabular-nums text-[#555A64]" data-stream-counter>
                {cur ? index + 1 : 0} / {slides.length}
              </span>
              <button type="button" aria-label="다음" className={FLOW_SECONDARY_BTN} disabled={index >= slides.length - 1} onClick={() => go(index + 1)}>
                다음
                <ChevronRight className="w-[29px] h-[29px]" />
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
