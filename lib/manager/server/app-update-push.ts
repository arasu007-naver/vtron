import type { SupabaseClient } from "@supabase/supabase-js";

import {
  APP_UPDATE_PUSH_TYPE,
  compareAppVersions,
  isAppVersion,
  type AppPlatform,
} from "@/lib/stmx-core/api/app-release";
/** 한국어 푸시 문구(stmx-web 의 ko 사전 appUpdate.pushTitle / pushBody 와 같다). */
const ko = {
  appUpdate: {
    pushTitle: "STMX 새 버전이 나왔어요",
    pushBody: "{version} 버전으로 업데이트하고 새로워진 STMX 를 만나 보세요.",
  },
};

import { sendExpoPushToTokens } from "./expo-push.ts";

const PAGE_SIZE = 1000;

/**
 * 업데이트 푸시를 받을 토큰 — 그 플랫폼의 expo 토큰 중 앱 버전이 `version` 보다 낮거나 모르는 것.
 * Supabase 는 한 번에 1000행까지 주므로 나눠 읽는다.
 */
export async function listUpdatePushTokens(
  admin: SupabaseClient,
  platform: AppPlatform,
  version: string,
): Promise<string[]> {
  const tokens: string[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("push_subscriptions")
      .select("endpoint, app_version")
      .eq("platform", "expo")
      .eq("device_os", platform)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data ?? []) as { endpoint: string; app_version: string | null }[];
    for (const row of rows) {
      const outdated = !isAppVersion(row.app_version) || compareAppVersions(row.app_version, version) < 0;
      if (outdated) tokens.push(row.endpoint);
    }
    if (rows.length < PAGE_SIZE) break;
  }
  return tokens;
}

/** 새 버전 안내 푸시를 보낸다. 앱은 `data.type === "app_update"` 를 누르면 `data.url` 을 연다. */
export async function sendAppUpdatePush(
  admin: SupabaseClient,
  release: { platform: AppPlatform; version: string; downloadUrl: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ targeted: number; sent: number }> {
  const tokens = await listUpdatePushTokens(admin, release.platform, release.version);
  return sendExpoPushToTokens(
    admin,
    tokens,
    {
      title: ko.appUpdate.pushTitle,
      body: ko.appUpdate.pushBody.replace("{version}", release.version),
      data: { type: APP_UPDATE_PUSH_TYPE, url: release.downloadUrl, version: release.version },
    },
    fetchImpl,
  );
}
