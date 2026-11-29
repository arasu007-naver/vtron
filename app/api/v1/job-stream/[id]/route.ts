import { NextResponse } from "next/server";
import { withBusinessApi } from "@/lib/business-user/api-call";
import { getJob, itemView, jobView, ITEMS_TABLE, type ItemRow } from "@/lib/style-id-api/jobs";
import { jobSummary } from "@/lib/style-id-api/webhook-core";
import { getAdminSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 800;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUDGET_MS = 760_000;
const PING_MS = 15_000;
const PAGE = 500;
const pollMs = () => Math.max(200, Math.trunc(Number(process.env.STYLE_ID_STREAM_POLL_MS)) || 2000);

const COLUMNS = "seq, ref, product, image_url, status, prime_group, attempts, style_id, result, error, elapsed_ms, finished_at";

/**
 * GET /api/v1/job-stream/:id — 대량 Style ID 작업 진행 스트림 (SSE)
 *   Authorization: Bearer stmx_live_…   (선택) Last-Event-ID 헤더 또는 ?last_event_id=
 *
 * 이벤트: job(작업 수치) · item(끝난 상품 — id: 는 그 상품의 finished_at) · done(웹훅과 같은 요약, 이어 닫음)
 *         · timeout({ reconnect: true } — 함수 시간 예산, Last-Event-ID 로 다시 연결) · `: ping` 주석(15초 무소식)
 * Last-Event-ID 를 주면 finished_at >= 그 값인 상품부터 보낸다. 경계가 같은 상품은 중복될 수 있으므로
 * 클라이언트가 seq 로 중복을 걸러야 한다. 한 연결 안에서는 이미 보낸 seq 를 다시 보내지 않는다.
 * 404 JSON — id 가 UUID 가 아니거나 · 다른 업체의 작업이거나 · 작업 행이 아닌 경우
 */
export const GET = withBusinessApi(async (req, ctx, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const notFound = () => {
    ctx.log.error = "작업 없음";
    return NextResponse.json({ request_id: ctx.request_id, ok: false, error: "작업을 찾을 수 없습니다." }, { status: 404 });
  };
  if (!UUID.test(id)) return notFound();
  const first = await getJob(id, ctx.business_user_id);
  if (!first) return notFound();

  const url = new URL(req.url);
  const lastEventId = req.headers.get("last-event-id") || url.searchParams.get("last_event_id") || undefined;
  ctx.log.request = { job_id: id, ...(lastEventId && { last_event_id: lastEventId }) };
  ctx.log.response = { stream: true, job_status: first.job_status };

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
  req.signal.addEventListener("abort", stop);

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

      // 새로 끝난 상품 — finished_at, seq 순
      const sendItems = async () => {
        for (;;) {
          let q = db.from(ITEMS_TABLE).select(COLUMNS).eq("call_id", id).in("status", ["done", "failed"]).not("finished_at", "is", null);
          if (cursor) q = q.gte("finished_at", cursor);
          const { data, error } = await q.order("finished_at").order("seq").limit(PAGE + sent.size);
          if (error) throw new Error(error.message);
          const rows = ((data ?? []) as ItemRow[]).filter((r) => !sent.has(r.seq));
          for (const r of rows) {
            sent.add(r.seq);
            event("item", itemView(r), r.finished_at ?? undefined);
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
        let job = first;
        sendJob(job);
        await sendItems();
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
          const next = await getJob(id, ctx.business_user_id);
          if (!next) break;
          job = next;
          // 끝난 작업은 상품을 다 보낸 뒤 done
          await sendItems();
          sendJob(job);
          if (!closed && Date.now() - lastSent >= PING_MS) write(": ping\n\n");
        }
      } catch (e) {
        console.error(`[job-stream] ${id}:`, e instanceof Error ? e.message : String(e));
      } finally {
        stop();
        req.signal.removeEventListener("abort", stop);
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
});
