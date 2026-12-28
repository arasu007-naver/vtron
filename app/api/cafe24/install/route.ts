import { NextResponse, type NextRequest } from "next/server";
import { STATE_COOKIE, STATE_COOKIE_PATH, STATE_MAX_AGE, authorizeUrl, isMallId, newState } from "@/lib/cafe24/oauth-core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/cafe24/install?mall_id=… — Cafe24 앱(createorder webhook)의 App URL.
 * 쇼핑몰 운영자가 앱을 실행하면 Cafe24 권한 동의 화면으로 보낸다. 동의하면 /api/cafe24/callback 으로 돌아온다.
 */
export async function GET(req: NextRequest) {
  const clientId = process.env.CAFE24_CLIENT_ID;
  if (!clientId) {
    console.error("[cafe24-install] CAFE24_CLIENT_ID 가 없습니다.");
    return new NextResponse("앱 설정이 끝나지 않았습니다.", { status: 503 });
  }
  const mallId = req.nextUrl.searchParams.get("mall_id");
  if (!isMallId(mallId)) return new NextResponse("mall_id 가 올바르지 않습니다.", { status: 400 });

  const state = newState();
  const res = NextResponse.redirect(authorizeUrl(mallId, clientId, state));
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set(STATE_COOKIE, `${state}.${mallId}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: STATE_COOKIE_PATH,
    maxAge: STATE_MAX_AGE,
  });
  return res;
}
