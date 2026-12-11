import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  AppPlatform,
  AppReleaseChannel,
  AppReleaseResponse,
  ManagerAppRelease,
} from "@/lib/stmx-core/api/app-release";

const COLUMNS =
  "id, platform, channel, version, build_number, download_url, notes, min_version, released_at, is_active, eas_build_id, notified_at";

type Row = {
  id: number;
  platform: AppPlatform;
  channel: AppReleaseChannel;
  version: string;
  build_number: number | null;
  download_url: string;
  notes: string | null;
  min_version: string | null;
  released_at: string;
  is_active: boolean;
  eas_build_id: string | null;
  notified_at: string | null;
};

export function toManagerAppRelease(row: Row): ManagerAppRelease {
  return {
    id: row.id,
    platform: row.platform,
    channel: row.channel,
    version: row.version,
    buildNumber: row.build_number,
    downloadUrl: row.download_url,
    notes: row.notes,
    minVersion: row.min_version,
    releasedAt: row.released_at,
    isActive: row.is_active,
    easBuildId: row.eas_build_id,
    notifiedAt: row.notified_at,
  };
}

export const APP_RELEASE_COLUMNS = COLUMNS;

/**
 * (platform, channel) 의 최신 빌드 — `app_releases` 에서 켜진 행 중 released_at 이 가장 늦은 것.
 * 없으면 null. 조회가 실패하면 던진다.
 */
export async function fetchLatestAppRelease(
  client: SupabaseClient,
  platform: AppPlatform,
  channel: AppReleaseChannel,
): Promise<AppReleaseResponse | null> {
  const { data, error } = await client
    .from("app_releases")
    .select(COLUMNS)
    .eq("platform", platform)
    .eq("channel", channel)
    .eq("is_active", true)
    .order("released_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const { platform: p, channel: c, version, buildNumber, downloadUrl, notes, minVersion, releasedAt } =
    toManagerAppRelease(data as Row);
  return { platform: p, channel: c, version, buildNumber, downloadUrl, notes, minVersion, releasedAt };
}
