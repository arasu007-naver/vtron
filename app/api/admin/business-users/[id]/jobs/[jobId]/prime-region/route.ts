import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { anthropicApiKey, geminiApiKey } from "@/lib/style-ex/api-key";
import { audit, isUuid, jsonError } from "@/lib/business-user/server";
import { getJob } from "@/lib/style-id-api/jobs";
import { primeRegionEnabled } from "@/lib/style-id-api/prime-region";
import { fillMissingPrimeRegions } from "@/lib/style-id-api/prime-region-fill";
import { MAINTENANCE_MESSAGE } from "@/lib/style-id-api/credits-core";
import { getServiceHalt, mayRunQueue } from "@/lib/style-id-api/service-halt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 800;

/**
 * POST /api/admin/business-users/:id/jobs/:jobId/prime-region — 완료된 상품 중 대표 의복 영역(prime_region)이
 * 비어 있는 것을 다시 찾아 채운다 (lib/style-id-api/prime-region-fill.ts). /admin/api-log 의 [영역 다시 찾기].
 * 200 { missing, filled, notFound, noImage, failed, errors }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; jobId: string }> }) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();
  const { id, jobId } = await params;
  if (!isUuid(id) || !isUuid(jobId)) return jsonError("작업을 찾을 수 없습니다.", 404);
  if (!primeRegionEnabled()) return jsonError("STYLE_ID_PRIME_REGION=off 라 대표 의복 영역을 찾지 않습니다.", 409);
  if (!geminiApiKey() && !anthropicApiKey()) return jsonError("Gemini · Anthropic API 키가 없어 영역을 찾을 수 없습니다.", 503);

  const halt = await getServiceHalt();
  if (!mayRunQueue(halt)) return jsonError(`${MAINTENANCE_MESSAGE} — ${halt!.provider} 크레딧이 소진되어 영역을 찾지 않습니다.`, 503);

  const job = await getJob(jobId, id);
  if (!job) return jsonError("작업을 찾을 수 없습니다.", 404);

  let result: Awaited<ReturnType<typeof fillMissingPrimeRegions>>;
  try {
    result = await fillMissingPrimeRegions(jobId);
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : String(e), 500);
  }
  await audit(getAdminSupabase(), auth, "style_id_job_prime_region_fill", id, { job_id: jobId, ...result, errors: undefined });
  return NextResponse.json(result);
}
