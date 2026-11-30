import { NextRequest } from "next/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { isUuid, jsonError } from "@/lib/business-user/server";
import { createJobStream, STREAM_COLUMNS } from "@/lib/style-id-api/job-stream";
import { getJob, itemView, IMAGE_BUCKET, type ItemRow } from "@/lib/style-id-api/jobs";
import { getAdminSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 800;

const IMAGE_URL_TTL_SEC = 600;

type AdminItemRow = ItemRow & { image_path: string | null };

/**
 * GET /api/admin/business-users/:id/jobs/:jobId/stream[?last_event_id=] — /api/v1/job-stream/:id 와 같은 SSE 를 관리자 세션으로.
 * item data 는 itemView 에 product(상품 행) · image_src(image_url 또는 600초 signed URL)를 더한다.
 * 관리자 조회이므로 api_call_log 에 호출 기록을 남기지 않는다.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; jobId: string }> }) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();
  const { id, jobId } = await params;
  if (!isUuid(id) || !isUuid(jobId)) return jsonError("작업을 찾을 수 없습니다.", 404);
  const first = await getJob(jobId, id);
  if (!first) return jsonError("작업을 찾을 수 없습니다.", 404);

  const lastEventId = req.headers.get("last-event-id") || req.nextUrl.searchParams.get("last_event_id") || undefined;
  const db = getAdminSupabase();

  return createJobStream<AdminItemRow>({
    jobId,
    businessUserId: id,
    first,
    lastEventId,
    signal: req.signal,
    columns: `${STREAM_COLUMNS}, image_path`,
    itemPayload: async (row) => {
      let image_src: string | null = row.image_url ?? null;
      if (!image_src && row.image_path) {
        const { data } = await db.storage.from(IMAGE_BUCKET).createSignedUrl(row.image_path, IMAGE_URL_TTL_SEC);
        image_src = data?.signedUrl ?? null;
      }
      return { ...itemView(row), product: row.product, image_src };
    },
  });
}
