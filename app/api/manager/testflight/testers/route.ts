import { NextResponse } from "next/server";

import { jsonError } from "@/lib/manager/server/auth";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { addAppTester } from "@/lib/manager/server/app-access";
import {
  AppStoreConnectError,
  inviteTester,
  listTesters,
  removeTester,
} from "@/lib/manager/server/testflight";

/**
 * TestFlight 테스터 관리 — 관리자 전용.
 *
 *  - `GET    /api/manager/testflight/testers`                 그룹의 테스터 목록
 *  - `POST   /api/manager/testflight/testers` `{ email, firstName?, lastName? }`
 *                                                             테스터 초대(Apple 이 초대 메일을 보낸다).
 *                                                             앱 테스터 목록(`app_tester_allowlist`)에도 넣는다
 *  - `DELETE /api/manager/testflight/testers?email=...`       그룹에서 빼기
 *
 * `Authorization: Bearer <access token>` 의 사용자가 `profiles.is_admin` 이어야 한다.
 * App Store Connect 연결과 전제(외부 그룹, 베타 심사 통과 빌드)는 [[lib/server/testflight]] 참고.
 */
export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function failure(error: unknown, action: string) {
  console.error(`[TestFlight] ${action} failed:`, error);
  if (error instanceof AppStoreConnectError) {
    return jsonError(error.message, error.status >= 500 ? 502 : error.status);
  }
  return jsonError(`${action} failed`, 500);
}

export async function GET(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  try {
    return NextResponse.json(await listTesters());
  } catch (error) {
    return failure(error, "Listing testers");
  }
}

export async function POST(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const body = (await req.json().catch(() => null)) as
    | { email?: unknown; firstName?: unknown; lastName?: unknown }
    | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!EMAIL.test(email)) return jsonError("A valid email is required", 400);

  try {
    await addAppTester(email, "manager");
    const result = await inviteTester({
      email,
      firstName: typeof body?.firstName === "string" ? body.firstName : null,
      lastName: typeof body?.lastName === "string" ? body.lastName : null,
    });
    return NextResponse.json(result, { status: result.created ? 201 : 200 });
  } catch (error) {
    return failure(error, "Inviting tester");
  }
}

export async function DELETE(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const email = new URL(req.url).searchParams.get("email")?.trim() ?? "";
  if (!EMAIL.test(email)) return jsonError("A valid email is required", 400);

  try {
    const removed = await removeTester(email);
    return removed ? NextResponse.json({ removed: true }) : jsonError("Tester not found", 404);
  } catch (error) {
    return failure(error, "Removing tester");
  }
}
