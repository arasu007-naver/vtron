import { NextResponse } from "next/server";

import type { NotifyAppReleaseResponse } from "@/lib/stmx-core/api/app-release";

import { jsonError } from "@/lib/manager/server/auth";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { APP_RELEASE_COLUMNS, toManagerAppRelease } from "@/lib/manager/server/app-release";
import { sendAppUpdatePush } from "@/lib/manager/server/app-update-push";
import { requireAdmin } from "@/lib/manager/server/auth";
import { getSupabaseAdmin } from "@/lib/manager/server/auth";

/**
 * 업데이트 푸시 — `POST /api/manager/app-releases/:id/notify`.
 *
 * 그 빌드 플랫폼의 expo 토큰 중 앱 버전이 그 빌드보다 낮은(또는 모르는) 기기 전부에 "새 버전이 나왔어요" 푸시를
 * 보내고 notified_at 을 남긴다. 누르면 앱이 download_url(스토어)을 연다.
 *
 *  - production 채널의 켜진 빌드만 보낸다. 토큰은 채널을 모르므로 test 빌드 링크가 스토어 사용자에게 가면 안 된다.
 *  - 이미 보낸 빌드는 409. 다시 보내려면 `?force=1`.
 */
export const dynamic = "force-dynamic";
/** 기기가 많으면 Expo 호출이 여러 번이다. */
export const maxDuration = 60;

type Context = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Context) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return jsonError("id is invalid", 400);
  const force = new URL(req.url).searchParams.get("force") === "1";

  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("app_releases").select(APP_RELEASE_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    console.error("[manager/app-releases] notify load failed", error);
    return jsonError("Failed to load release", 500);
  }
  if (!data) return jsonError("Release not found", 404);

  const release = toManagerAppRelease(data as Parameters<typeof toManagerAppRelease>[0]);
  if (release.channel !== "production") return jsonError("production 빌드만 업데이트 푸시를 보낼 수 있습니다.", 400);
  if (!release.isActive) return jsonError("꺼진 빌드는 업데이트 푸시를 보낼 수 없습니다.", 400);
  if (release.notifiedAt && !force) return jsonError("이미 업데이트 푸시를 보낸 빌드입니다.", 409);

  try {
    const { targeted, sent } = await sendAppUpdatePush(admin, release);
    const notifiedAt = new Date().toISOString();
    const { error: updErr } = await admin.from("app_releases").update({ notified_at: notifiedAt }).eq("id", id);
    if (updErr) console.error("[manager/app-releases] notified_at update failed", updErr);
    return NextResponse.json<NotifyAppReleaseResponse>({ targeted, sent, notifiedAt });
  } catch (err) {
    console.error("[manager/app-releases] notify failed", err);
    return jsonError("Failed to send update push", 500);
  }
}
