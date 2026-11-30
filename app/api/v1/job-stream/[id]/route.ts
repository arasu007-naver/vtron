import { NextResponse } from "next/server";
import { withBusinessApi } from "@/lib/business-user/api-call";
import { createJobStream } from "@/lib/style-id-api/job-stream";
import { getJob, itemView } from "@/lib/style-id-api/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 800;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/v1/job-stream/:id — 대량 Style ID 작업 진행 스트림 (SSE)
 *   Authorization: Bearer stmx_live_…   (선택) Last-Event-ID 헤더 또는 ?last_event_id=
 *
 * 이벤트: job(작업 수치) · item(끝난 상품 — id: 는 그 상품의 finished_at) · done(웹훅과 같은 요약, 이어 닫음)
 *         · timeout({ reconnect: true } — 함수 시간 예산, Last-Event-ID 로 다시 연결) · `: ping` 주석(15초 무소식)
 *         · maintenance({ active: true, message: "서버 점검 중", since } — 외부 API 크레딧 소진으로 처리가 멈춤,
 *           해제되면 { active: false } 뒤에 item 이 이어서 온다)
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

  return createJobStream({ jobId: id, businessUserId: ctx.business_user_id, first, lastEventId, signal: req.signal, itemPayload: itemView });
});
