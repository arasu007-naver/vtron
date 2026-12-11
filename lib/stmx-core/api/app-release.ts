/**
 * 앱 버전·설치 링크 API 의 요청·응답 모양. 표는 `app_releases`.
 *
 * 라우트
 *  - `GET /api/app-releases/latest?platform=android&channel=test` → [[AppReleaseResponse]]
 *    해당 (platform, channel) 에 켜진 빌드가 없으면 404. 로그인 불필요(설치 링크는 공개 정보다).
 *  - `GET /api/app-releases/check?platform=ios&version=1.0.5&channel=production` → [[AppVersionCheckResponse]]
 *    앱이 켜질 때·앞으로 나올 때 부른다. 로그인 불필요(로그인 화면에서도 막아야 한다).
 *    켜진 빌드가 없으면 404 가 아니라 "업데이트 없음" 으로 답한다.
 *  - `POST   /api/me/push-token` [[RegisterPushTokenRequest]] → `{ ok: true }`   (Bearer 필요)
 *  - `DELETE /api/me/push-token` [[UnregisterPushTokenRequest]] → `{ ok: true }` (Bearer 필요)
 *
 * 관리자 라우트(`profiles.is_admin`)
 *  - `GET   /api/manager/app-releases`               → [[ManagerAppReleasesResponse]]
 *  - `POST  /api/manager/app-releases`               [[CreateAppReleaseRequest]] → [[ManagerAppRelease]]
 *  - `PATCH /api/manager/app-releases/:id`           [[UpdateAppReleaseRequest]] → [[ManagerAppRelease]]
 *  - `POST  /api/manager/app-releases/:id/notify`    → [[NotifyAppReleaseResponse]]
 */

export type AppPlatform = "android" | "ios";
export type AppReleaseChannel = "test" | "production";

export const APP_PLATFORMS: readonly AppPlatform[] = ["android", "ios"];
export const APP_RELEASE_CHANNELS: readonly AppReleaseChannel[] = ["test", "production"];

/** 스토어 주소 기본값 — 관리자 화면이 production 빌드를 더할 때 채워 둔다. */
export const APP_STORE_URLS: Record<AppPlatform, string> = {
  ios: "https://apps.apple.com/app/id6824379177",
  android: "https://play.google.com/store/apps/details?id=ai.stmx.app",
};

/** 푸시 `data.type` — 앱이 이 값을 보고 눌렀을 때 스토어를 연다. */
export const APP_UPDATE_PUSH_TYPE = "app_update";

export interface AppReleaseResponse {
  platform: AppPlatform;
  channel: AppReleaseChannel;
  /** 사용자에게 보이는 버전. 예: `1.0.0` */
  version: string;
  /** 안드로이드 versionCode / iOS buildNumber. 모르면 null */
  buildNumber: number | null;
  /** 설치 페이지 주소 */
  downloadUrl: string;
  notes: string | null;
  /** 최소 지원 버전. 이보다 낮은 앱은 업데이트 전까지 막힌다. null = 강제 안 함 */
  minVersion: string | null;
  /** ISO 8601 */
  releasedAt: string;
}

export interface AppVersionCheckResponse {
  platform: AppPlatform;
  channel: AppReleaseChannel;
  /** 앱이 보낸 버전 */
  currentVersion: string;
  /** 켜진 최신 빌드의 버전. 없으면 null */
  latestVersion: string | null;
  minVersion: string | null;
  /** current < latest */
  updateAvailable: boolean;
  /** current < min — 앱은 업데이트 전까지 막는다 */
  updateRequired: boolean;
  /** 업데이트할 곳(스토어·설치 페이지). 최신 빌드가 없으면 null */
  updateUrl: string | null;
  notes: string | null;
}

export interface RegisterPushTokenRequest {
  /** `ExponentPushToken[…]` */
  token: string;
  deviceOs: AppPlatform;
  appVersion: string;
}

export interface UnregisterPushTokenRequest {
  token: string;
}

export interface ManagerAppRelease extends AppReleaseResponse {
  id: number;
  isActive: boolean;
  easBuildId: string | null;
  notifiedAt: string | null;
}

export interface ManagerAppReleasesResponse {
  releases: ManagerAppRelease[];
  /** 플랫폼별 푸시 토큰 수(expo). 업데이트 푸시가 닿을 수 있는 최대치 */
  pushTokenCounts: Record<AppPlatform, number>;
}

export interface CreateAppReleaseRequest {
  platform: AppPlatform;
  channel: AppReleaseChannel;
  version: string;
  buildNumber?: number | null;
  downloadUrl: string;
  minVersion?: string | null;
  notes?: string | null;
}

export interface UpdateAppReleaseRequest {
  isActive?: boolean;
  minVersion?: string | null;
  notes?: string | null;
  downloadUrl?: string;
}

export interface NotifyAppReleaseResponse {
  /** 보낼 대상 토큰 수 */
  targeted: number;
  /** Expo 가 받았다고 답한 수 */
  sent: number;
  notifiedAt: string;
}

/** `1`, `1.2`, `1.2.3` 만 받는다. */
const VERSION_SHAPE = /^\d+(\.\d+){0,2}$/;

export function isAppVersion(value: unknown): value is string {
  return typeof value === "string" && VERSION_SHAPE.test(value);
}

/**
 * 버전 비교. a < b → 음수, 같으면 0, a > b → 양수. 빠진 자리는 0 으로 본다(`1.2` = `1.2.0`).
 * 숫자가 아닌 조각은 0 으로 본다 — 부르는 쪽이 [[isAppVersion]] 으로 먼저 거른다.
 */
export function compareAppVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** 최신 빌드와 앱 버전으로 안내 여부를 정한다. 서버 라우트가 쓰고, 시험하기 쉽게 따로 둔다. */
export function evaluateAppVersion(
  platform: AppPlatform,
  channel: AppReleaseChannel,
  currentVersion: string,
  latest: Pick<AppReleaseResponse, "version" | "minVersion" | "downloadUrl" | "notes"> | null,
): AppVersionCheckResponse {
  const minVersion = latest?.minVersion ?? null;
  return {
    platform,
    channel,
    currentVersion,
    latestVersion: latest?.version ?? null,
    minVersion,
    updateAvailable: !!latest && compareAppVersions(currentVersion, latest.version) < 0,
    updateRequired: !!minVersion && compareAppVersions(currentVersion, minVersion) < 0,
    updateUrl: latest?.downloadUrl ?? null,
    notes: latest?.notes ?? null,
  };
}
