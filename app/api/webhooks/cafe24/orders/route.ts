import { NextResponse } from "next/server";
import { MAX_BODY_BYTES, apiKeyMatches, parseOrderWebhook } from "@/lib/cafe24/webhook-core";
import { getAdminSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TABLE = "cafe24_webhook_events";

/**
 * POST /api/webhooks/cafe24/orders — Cafe24 앱(createorder webhook)의 주문 접수(90023) · 입금상태 변경(90025) 알림.
 * X-API-Key 가 개발자센터의 WebHook 인증정보(CAFE24_WEBHOOK_API_KEY)와 같아야 받는다.
 *   200 { ok: true, action: "stored" | "duplicate" | "ignored" }
 *   400 본문 오류 · 401 인증 실패 · 413 너무 큰 본문 · 500 저장 실패 · 503 인증 키 미설정
 */
export async function POST(req: Request) {
  const fail = (status: number, error: string) => NextResponse.json({ ok: false, error }, { status });

  const expected = process.env.CAFE24_WEBHOOK_API_KEY ?? "";
  if (!expected) {
    console.error("[cafe24-webhook] CAFE24_WEBHOOK_API_KEY 가 없습니다.");
    return fail(503, "NOT_CONFIGURED");
  }
  if (!apiKeyMatches(req.headers.get("x-api-key"), expected)) return fail(401, "UNAUTHORIZED");

  if (Number(req.headers.get("content-length")) > MAX_BODY_BYTES) return fail(413, "PAYLOAD_TOO_LARGE");
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return fail(413, "PAYLOAD_TOO_LARGE");

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "INVALID_JSON");
  }

  const traceId = req.headers.get("x-trace-id");
  const parsed = parseOrderWebhook(body);
  if (parsed.kind === "invalid") {
    console.warn(`[cafe24-webhook] ${traceId} 본문 오류: ${parsed.reason}`);
    return fail(400, `INVALID_${parsed.reason}`);
  }
  // 실패로 답하면 Cafe24 가 웹훅을 끌 수 있으므로 쓰지 않는 이벤트도 200 으로 받는다
  if (parsed.kind === "ignored") return NextResponse.json({ ok: true, action: "ignored" });

  const { error } = await getAdminSupabase().from(TABLE).insert({ trace_id: traceId, ...parsed.event });
  if (error?.code === "23505") return NextResponse.json({ ok: true, action: "duplicate" });
  if (error) {
    console.error(`[cafe24-webhook] ${traceId} 저장 실패:`, error.message);
    return fail(500, "STORE_FAILED");
  }
  return NextResponse.json({ ok: true, action: "stored" });
}
