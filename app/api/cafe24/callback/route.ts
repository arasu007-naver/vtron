import { NextResponse, type NextRequest } from "next/server";
import { REDIRECT_URI, STATE_COOKIE, STATE_COOKIE_PATH, mallIdFromState, tokenUrl } from "@/lib/cafe24/oauth-core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const page = (status: number, title: string, message: string) => {
  const res = new NextResponse(
    `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>` +
      `<body style="font:25.2px sans-serif;color:#000;padding:48px"><h1 style="font-size:36px">${title}</h1><p>${message}</p></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } }
  );
  res.cookies.set(STATE_COOKIE, "", { path: STATE_COOKIE_PATH, maxAge: 0 });
  return res;
};

/**
 * GET /api/cafe24/callback?code=…&state=… — Cafe24 권한 동의 뒤 돌아오는 Redirect URI.
 * 인증 코드(1분 유효)를 토큰으로 바꿔 설치를 끝낸다. 웹훅만 받으므로 토큰은 저장하지 않는다.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const clientId = process.env.CAFE24_CLIENT_ID;
  const clientSecret = process.env.CAFE24_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    console.error("[cafe24-install] CAFE24_CLIENT_ID · CAFE24_CLIENT_SECRET 가 없습니다.");
    return page(503, "설치하지 못했습니다", "앱 설정이 끝나지 않았습니다.");
  }

  const mallId = mallIdFromState(req.cookies.get(STATE_COOKIE)?.value, q.get("state"));
  if (!mallId) return page(400, "설치하지 못했습니다", "요청이 만료되었거나 올바르지 않습니다. 앱을 다시 실행해 주세요.");
  const code = q.get("code");
  if (!code) {
    console.warn(`[cafe24-install] ${mallId} 동의 안 됨: ${(q.get("error") ?? "no_code").slice(0, 100)}`);
    return page(400, "설치하지 못했습니다", "권한 동의가 끝나지 않았습니다. 앱을 다시 실행해 주세요.");
  }

  try {
    const res = await fetch(tokenUrl(mallId), {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await res.body?.cancel();
  } catch (e) {
    console.error(`[cafe24-install] ${mallId} 토큰 발급 실패:`, e instanceof Error ? e.message : String(e));
    return page(502, "설치하지 못했습니다", "Cafe24 인증에 실패했습니다. 앱을 다시 실행해 주세요.");
  }
  console.info(`[cafe24-install] ${mallId} 설치 완료`);
  return page(200, "설치되었습니다", "이제 이 쇼핑몰의 주문과 입금 알림을 STMX 가 받습니다. 이 창을 닫아도 됩니다.");
}
