import { NextResponse } from "next/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";

/**
 * /api/manager/* 라우트 공통 — stmx-web 의 `requireAdmin` / `requireUser` 를 대신한다.
 * 관리자 판정은 vtron 의 `authenticate()` 가 한다(Bearer 토큰 + `profiles.is_admin`).
 * 실패하면 `WWW-Authenticate: Bearer` 가 붙은 401 을 그대로 돌려줄 응답으로 준다.
 */

export const jsonError = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

export const getSupabaseAdmin = getAdminSupabase;

export async function requireAdmin(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();
  return { user: auth.user, token: auth.token, client: getAdminSupabase() };
}
