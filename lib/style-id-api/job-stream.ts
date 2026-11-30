import { getJob, jobView, ITEMS_TABLE, type ItemRow } from "@/lib/style-id-api/jobs";
import { jobSummary } from "@/lib/style-id-api/webhook-core";
import { getAdminSupabase } from "@/lib/supabase/server";
import { MAINTENANCE_MESSAGE } from "@/lib/style-id-api/credits-core";
import { getServiceHalt } from "@/lib/style-id-api/service-halt";

const BUDGET_MS = 760_000;
const PING_MS = 15_000;
const PAGE = 500;
const pollMs = () => Math.max(200, Math.trunc(Number(process.env.STYLE_ID_STREAM_POLL_MS)) || 2000);

export const STREAM_COLUMNS = "seq, ref, product, image_url, status, prime_group, attempts, style_id, result, error, elapsed_ms, finished_at";

export interface JobStreamOptions<Row extends ItemRow = ItemRow> {
  jobId: string;
  businessUserId: string;
  /** 첫 getJob 결과 — 호출한 쪽이 이미 읽었으면 다시 읽지 않는다 */
  first?: NonNullable<Awaited<ReturnType<typeof getJob>>>;
  lastEventId?: string;
  signal: AbortSignal;
  /** item 이벤트 data 를 만든다 */
  itemPayload: (row: Row) => unknown | Promise<unknown>;
  /** 상품 조회 컬럼 (기본 STREAM_COLUMNS) */
  columns?: string;
}

/**
 * 대량 Style ID 작업 진행 스트림 (SSE) — /api/v1/job-stream/:id 와 관리자용 …/jobs/:jobId/stream 이 같이 쓴다.
 * 이벤트: job · item(id: finished_at) · maintenance · done · timeout({ reconnect: true }) · `: ping` 주석
 *
 * maintenance — 외부 API 크레딧 소진으로 큐가 멈췄을 때(service_halt, 0033) 끝나지 않은 작업에 보낸다. 상태가 바뀔 때만:
 *   { active: true, message: "서버 점검 중", since }   멈춤 — 스트림은 닫지 않는다(점검이 끝나면 이어서 item 이 온다)
 *   { active: false }                                   해제
 */
export function createJobStream<Row extends ItemRow = ItemRow>({
  jobId: id,
  businessUserId,
  first,
  lastEventId,
  signal,
  itemPayload,
  columns = STREAM_COLUMNS,
}: JobStreamOptions<Row>): Response {
  const db = getAdminSupabase();
  const enc = new TextEncoder();
  const started = Date.now();
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let wake: (() => void) | null = null;
  const stop = () => {
    closed = true;
    if (timer) clearTimeout(timer);
    wake?.();
  };
  signal.addEventListener("abort", stop);

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let lastSent = Date.now();
      const write = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(text));
          lastSent = Date.now();
        } catch {
          stop();
        }
      };
      const event = (name: string, data: unknown, eid?: string) =>
        write(`${eid ? `id: ${eid}\n` : ""}event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
      const sleep = (ms: number) =>
        new Promise<void>((r) => {
          wake = r;
          timer = setTimeout(r, ms);
        });

      const sent = new Set<number>();
      let cursor: string | null = lastEventId && !Number.isNaN(Date.parse(lastEventId)) ? lastEventId : null;
      let lastJobKey = "";
      let maintenance = false;
      // 점검 상태가 바뀌었으면 알린다 — 처음 연결 때는 점검 중일 때만
      const sendMaintenance = async () => {
        const halt = await getServiceHalt().catch(() => null);
        if (!!halt === maintenance) return;
        maintenance = !!halt;
        event("maintenance", halt ? { active: true, message: MAINTENANCE_MESSAGE, since: halt.halted_at } : { active: false });
      };

      // 새로 끝난 상품 — finished_at, seq 순
      const sendItems = async () => {
        for (;;) {
          let q = db.from(ITEMS_TABLE).select(columns).eq("call_id", id).in("status", ["done", "failed"]).not("finished_at", "is", null);
          if (cursor) q = q.gte("finished_at", cursor);
          const { data, error } = await q.order("finished_at").order("seq").limit(PAGE + sent.size);
          if (error) throw new Error(error.message);
          const rows = ((data ?? []) as unknown as Row[]).filter((r) => !sent.has(r.seq));
          for (const r of rows) {
            sent.add(r.seq);
            event("item", await itemPayload(r), r.finished_at ?? undefined);
            cursor = r.finished_at;
          }
          if (rows.length < PAGE) return;
        }
      };
      const sendJob = (j: NonNullable<Awaited<ReturnType<typeof getJob>>>) => {
        const key = `${j.job_status}/${j.item_done}/${j.item_failed}`;
        if (key === lastJobKey) return;
        lastJobKey = key;
        event("job", jobView(j));
      };
      const finishWith = async (j: NonNullable<Awaited<ReturnType<typeof getJob>>>) => {
        const all: { status: string; style_id: string[] | null }[] = [];
        for (let o = 0; ; o += 1000) {
          const { data } = await db.from(ITEMS_TABLE).select("status, style_id").eq("call_id", id).order("seq").range(o, o + 999);
          all.push(...((data ?? []) as typeof all));
          if ((data ?? []).length < 1000) break;
        }
        event("done", { job_id: id, status: j.job_status, ...jobSummary(j.item_total, all), finished_at: j.finished_at });
      };

      write("retry: 3000\n\n");
      try {
        const start = first ?? (await getJob(id, businessUserId));
        if (!start) return;
        let job = start;
        sendJob(job);
        await sendItems();
        if (!job.finished_at) await sendMaintenance();
        while (!closed) {
          if (job.finished_at) {
            await finishWith(job);
            break;
          }
          if (Date.now() - started >= BUDGET_MS) {
            event("timeout", { reconnect: true });
            break;
          }
          await sleep(pollMs());
          if (closed) break;
          const next = await getJob(id, businessUserId);
          if (!next) break;
          job = next;
          // 끝난 작업은 상품을 다 보낸 뒤 done
          await sendItems();
          sendJob(job);
          if (!job.finished_at) await sendMaintenance();
          if (!closed && Date.now() - lastSent >= PING_MS) write(": ping\n\n");
        }
      } catch (e) {
        console.error(`[job-stream] ${id}:`, e instanceof Error ? e.message : String(e));
      } finally {
        stop();
        signal.removeEventListener("abort", stop);
        try {
          controller.close();
        } catch {}
      }
    },
    cancel: stop,
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
