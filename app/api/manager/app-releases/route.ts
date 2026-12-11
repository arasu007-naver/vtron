import { NextResponse } from "next/server";

import {
  APP_PLATFORMS,
  APP_RELEASE_CHANNELS,
  isAppVersion,
  type AppPlatform,
  type AppReleaseChannel,
  type CreateAppReleaseRequest,
  type ManagerAppRelease,
  type ManagerAppReleasesResponse,
} from "@/lib/stmx-core/api/app-release";

import { jsonError } from "@/lib/manager/server/auth";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { APP_RELEASE_COLUMNS, toManagerAppRelease } from "@/lib/manager/server/app-release";
import { requireAdmin } from "@/lib/manager/server/auth";
import { getSupabaseAdmin } from "@/lib/manager/server/auth";

/**
 * 앱 버전 관리 — 관리자 전용.
 *
 *  - `GET  /api/manager/app-releases`   빌드 목록(최신순) + 플랫폼별 푸시 토큰 수
 *  - `POST /api/manager/app-releases`   빌드 한 행 더하기. 켜진 채로 들어가 곧바로 그 (platform, channel) 의 최신이 된다
 *
 * 앱은 `GET /api/app-releases/check` 로 최신 행의 version · min_version 을 읽는다.
 * 쓰기는 service role 로 한다(표에 쓰기 RLS 정책이 없다).
 */
export const dynamic = "force-dynamic";

async function countTokens(platform: AppPlatform): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("platform", "expo")
    .eq("device_os", platform);
  if (error) throw error;
  return count ?? 0;
}

export async function GET(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("app_releases")
      .select(APP_RELEASE_COLUMNS)
      .order("released_at", { ascending: false })
      .limit(200);
    if (error) throw error;

    const [ios, android] = await Promise.all([countTokens("ios"), countTokens("android")]);
    return NextResponse.json<ManagerAppReleasesResponse>({
      releases: (data ?? []).map((row) => toManagerAppRelease(row as Parameters<typeof toManagerAppRelease>[0])),
      pushTokenCounts: { ios, android },
    });
  } catch (error) {
    console.error("[manager/app-releases] list failed", error);
    return jsonError("Failed to load app releases", 500);
  }
}

export async function POST(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const body = (await req.json().catch(() => null)) as Partial<CreateAppReleaseRequest> | null;
  if (!APP_PLATFORMS.includes(body?.platform as AppPlatform)) return jsonError("platform is invalid", 400);
  if (!APP_RELEASE_CHANNELS.includes(body?.channel as AppReleaseChannel)) return jsonError("channel is invalid", 400);
  if (!isAppVersion(body?.version)) return jsonError("version must look like 1.2.3", 400);
  const minVersion = body?.minVersion?.trim() || null;
  if (minVersion !== null && !isAppVersion(minVersion)) return jsonError("minVersion must look like 1.2.3", 400);
  const downloadUrl = body?.downloadUrl?.trim() ?? "";
  if (!/^https:\/\//i.test(downloadUrl)) return jsonError("downloadUrl must start with https://", 400);
  const buildNumber = body?.buildNumber ?? null;
  if (buildNumber !== null && (!Number.isInteger(buildNumber) || buildNumber < 0)) {
    return jsonError("buildNumber must be a non-negative integer", 400);
  }

  const { data, error } = await getSupabaseAdmin()
    .from("app_releases")
    .insert({
      platform: body!.platform,
      channel: body!.channel,
      version: body!.version,
      build_number: buildNumber,
      download_url: downloadUrl,
      min_version: minVersion,
      notes: body?.notes?.trim() || null,
    })
    .select(APP_RELEASE_COLUMNS)
    .single();
  if (error || !data) {
    console.error("[manager/app-releases] insert failed", error);
    return jsonError(error?.message || "Failed to add release", 500);
  }
  return NextResponse.json<ManagerAppRelease>(
    toManagerAppRelease(data as Parameters<typeof toManagerAppRelease>[0]),
    { status: 201 },
  );
}
