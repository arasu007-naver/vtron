import { getSupabaseAdmin } from "@/lib/manager/server/auth";

/**
 * 공개테스트 동안의 앱 접근 — 표는 `app_tester_allowlist`, 스위치는 `app_access_settings.tester_only`.
 * 앱 전용 라우트(`/api/auth/routing`, `/api/auth/email-status`)만 쓴다. 웹 로그인·가입은 막지 않는다.
 *
 * 두 표 모두 RLS 정책이 없어 service role 로 읽는다.
 */

function normalize(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * 이 이메일로 앱을 쓸 수 있는지.
 *
 * 공개테스트를 하지 않기로 해서 **모든 계정을 테스터로 본다** — 테스터 목록과 `tester_only` 스위치를
 * 읽지 않는다. 앱은 이 값이 false 일 때 '테스트 참여를 신청한 이메일로만…' 안내를 띄우므로, 여기서
 * true 만 돌려주면 앱을 다시 배포하지 않아도 안내가 사라진다. 테스트를 다시 열면 목록 조회를 되살린다.
 */
// 테스트를 다시 열 때 부르는 쪽을 고치지 않도록 이메일 인자는 남겨 둔다.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function hasAppAccess(_email: string | null | undefined): Promise<boolean> {
  return true;
}

/** 테스터 이메일을 목록에 넣는다. 이미 있으면 처음 넣은 출처를 그대로 둔다. 실패하면 던진다. */
export async function addAppTester(email: string, source: "app_links" | "manager"): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("app_tester_allowlist")
    .upsert({ email: normalize(email), source }, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw error;
}
