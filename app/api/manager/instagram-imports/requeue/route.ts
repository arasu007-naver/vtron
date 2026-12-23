import { NextResponse } from "next/server";

import { jsonError } from "@/lib/manager/server/auth";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";

/**
 * 실패한 인스타그램 가져오기 작업(`instagram_import_jobs`)을 운영자가 한 번에 재시도(requeue)한다.
 *
 * 1. 관리자 Bearer 토큰(`profiles.is_admin`) 검증
 * 2. 대상 작업이 `failed` 상태이고 해당 프로필의 `profile_instagram_links` 가 살아 있는지 확인
 * 3. 진행 중(`running`) 작업이 없으면 새 `public.instagram_import_jobs` 행 생성
 * 4. `instagram_archive.jobs` 에 `kind = 'publish_loox'` 작업 큐잉
 *    (큐잉이 실패하면 새로 만든 `instagram_import_jobs` 행을 즉시 `failed` 로 마감해 잠금을 방지)
 */
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface FailedImportJobRow {
  id: string;
  profile_id: string;
  archive_account_id: string;
  trigger: "manual" | "auto";
  status: "running" | "completed" | "failed";
}

interface ProfileInstagramLinkRow {
  profile_id: string;
  archive_account_id: string;
  username: string;
}

export async function POST(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const body = (await req.json().catch(() => null)) as { jobId?: unknown } | null;
  const jobId = typeof body?.jobId === "string" ? body.jobId.trim() : "";
  if (!UUID_RE.test(jobId)) {
    return jsonError("유효한 jobId(UUID)가 필요합니다.", 400);
  }

  try {
    const admin = getAdminSupabase();

    const { data: existingJob, error: fetchError } = await admin
      .from("instagram_import_jobs")
      .select("id, profile_id, archive_account_id, trigger, status")
      .eq("id", jobId)
      .maybeSingle();

    if (fetchError) {
      console.error("[manager/instagram-imports/requeue] fetch job failed", fetchError);
      return jsonError(`작업 조회 실패: ${fetchError.message}`, 500);
    }

    const failedJob = existingJob as FailedImportJobRow | null;
    if (!failedJob) {
      return jsonError("대상 가져오기 작업을 찾을 수 없습니다.", 404);
    }
    if (failedJob.status !== "failed") {
      return jsonError("실패(failed) 상태의 작업만 재시도할 수 있습니다.", 400);
    }

    const { data: linkData, error: linkError } = await admin
      .from("profile_instagram_links")
      .select("profile_id, archive_account_id, username")
      .eq("profile_id", failedJob.profile_id)
      .maybeSingle();

    if (linkError) {
      console.error("[manager/instagram-imports/requeue] fetch link failed", linkError);
      return jsonError(`연결 계정 조회 실패: ${linkError.message}`, 500);
    }

    const link = linkData as ProfileInstagramLinkRow | null;
    if (!link) {
      return jsonError("해당 프로필의 인스타그램 연결이 해제되어 재시도할 수 없습니다.", 409);
    }

    const { data: runningJob, error: runningError } = await admin
      .from("instagram_import_jobs")
      .select("id")
      .eq("profile_id", failedJob.profile_id)
      .eq("status", "running")
      .maybeSingle();

    if (runningError) {
      console.error("[manager/instagram-imports/requeue] check running failed", runningError);
      return jsonError(`진행 중 작업 확인 실패: ${runningError.message}`, 500);
    }
    if (runningJob) {
      return jsonError("해당 프로필에 이미 진행 중인 가져오기 작업이 있습니다.", 409);
    }

    const { data: newJob, error: insertJobError } = await admin
      .from("instagram_import_jobs")
      .insert({
        profile_id: failedJob.profile_id,
        archive_account_id: link.archive_account_id,
        trigger: "manual",
        status: "running",
        total_count: 0,
        processed_count: 0,
        imported_count: 0,
        skipped_count: 0,
        items: [],
      })
      .select("id, profile_id, archive_account_id, trigger, status, started_at")
      .single();

    if (insertJobError?.code === "23505") {
      return jsonError("해당 프로필에 이미 진행 중인 가져오기 작업이 있습니다.", 409);
    }
    if (insertJobError || !newJob) {
      console.error("[manager/instagram-imports/requeue] create import job failed", insertJobError);
      return jsonError(
        `새 가져오기 작업 생성 실패: ${insertJobError?.message || "unknown error"}`,
        500
      );
    }

    const { data: archiveJob, error: enqueueError } = await admin
      .schema("instagram_archive")
      .from("jobs")
      .insert({
        account_id: link.archive_account_id,
        kind: "publish_loox",
        status: "queued",
        payload: {
          profileId: failedJob.profile_id,
          importJobId: newJob.id,
          trigger: "manual",
          requeuedFromJobId: failedJob.id,
          requeuedBy: auth.user.id,
        },
      })
      .select("id, account_id, kind, status, created_at")
      .single();

    if (enqueueError) {
      console.error("[manager/instagram-imports/requeue] enqueue archive job failed", enqueueError);
      await admin
        .from("instagram_import_jobs")
        .update({
          status: "failed",
          error_message: `archive job enqueue failed: ${enqueueError.message}`,
          finished_at: new Date().toISOString(),
        })
        .eq("id", newJob.id);

      return jsonError(
        `instagram_archive.jobs 큐 등록에 실패했습니다: ${enqueueError.message}`,
        502
      );
    }

    return NextResponse.json(
      {
        ok: true,
        job: newJob,
        archiveJob,
        username: link.username,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[manager/instagram-imports/requeue] unexpected error", err);
    const message = err instanceof Error ? err.message : "재시도 처리 중 오류가 발생했습니다.";
    return jsonError(message, 500);
  }
}
