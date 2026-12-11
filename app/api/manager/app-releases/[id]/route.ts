import { NextResponse } from "next/server";

import { isAppVersion, type ManagerAppRelease, type UpdateAppReleaseRequest } from "@/lib/stmx-core/api/app-release";

import { jsonError } from "@/lib/manager/server/auth";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { APP_RELEASE_COLUMNS, toManagerAppRelease } from "@/lib/manager/server/app-release";
import { requireAdmin } from "@/lib/manager/server/auth";
import { getSupabaseAdmin } from "@/lib/manager/server/auth";

/**
 * 빌드 한 행 고치기 — `PATCH /api/manager/app-releases/:id` `{ isActive?, minVersion?, notes?, downloadUrl? }`.
 * 행은 지우지 않고 isActive 로 끈다(꺼진 행은 최신 계산에서 빠진다).
 */
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Context) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return jsonError("id is invalid", 400);

  const body = (await req.json().catch(() => null)) as UpdateAppReleaseRequest | null;
  if (!body) return jsonError("body is required", 400);

  const patch: Record<string, unknown> = {};
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") return jsonError("isActive must be boolean", 400);
    patch.is_active = body.isActive;
  }
  if (body.minVersion !== undefined) {
    const minVersion = body.minVersion?.trim() || null;
    if (minVersion !== null && !isAppVersion(minVersion)) return jsonError("minVersion must look like 1.2.3", 400);
    patch.min_version = minVersion;
  }
  if (body.notes !== undefined) patch.notes = body.notes?.trim() || null;
  if (body.downloadUrl !== undefined) {
    const url = body.downloadUrl.trim();
    if (!/^https:\/\//i.test(url)) return jsonError("downloadUrl must start with https://", 400);
    patch.download_url = url;
  }
  if (Object.keys(patch).length === 0) return jsonError("nothing to update", 400);

  const { data, error } = await getSupabaseAdmin()
    .from("app_releases")
    .update(patch)
    .eq("id", id)
    .select(APP_RELEASE_COLUMNS)
    .maybeSingle();
  if (error) {
    console.error("[manager/app-releases] update failed", error);
    return jsonError(error.message || "Failed to update release", 500);
  }
  if (!data) return jsonError("Release not found", 404);
  return NextResponse.json<ManagerAppRelease>(toManagerAppRelease(data as Parameters<typeof toManagerAppRelease>[0]));
}
