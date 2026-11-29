import { NextResponse } from "next/server";
import { withBusinessApi } from "@/lib/business-user/api-call";
import { webhookColumns } from "@/lib/business-user/server";
import { getAdminSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 웹훅 등록 (업체 API 키) — 대량 Style ID 작업이 끝나면 이 URL 로 결과를 POST 한다 (lib/style-id-api/webhook.ts)
 *   GET    → 200 { request_id, webhook_url, has_secret }
 *   PUT    { webhook_url, rotate_secret? } → 200 { request_id, webhook_url, webhook_secret }  (처음 · rotate 면 새 secret)
 *   DELETE → 200 { request_id, ok: true }
 * 400 { request_id, ok: false, error } — https 가 아니거나 localhost · 사설 IP 등
 */
const read = async (id: string) => {
  const { data, error } = await getAdminSupabase()
    .from("business_user")
    .select("webhook_url, webhook_secret")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`웹훅 조회 실패: ${error.message}`);
  return { webhook_url: (data?.webhook_url as string | null) ?? null, webhook_secret: (data?.webhook_secret as string | null) ?? null };
};

export const GET = withBusinessApi(async (_req, ctx) => {
  const cur = await read(ctx.business_user_id);
  return NextResponse.json({ request_id: ctx.request_id, webhook_url: cur.webhook_url, has_secret: Boolean(cur.webhook_secret) });
});

export const PUT = withBusinessApi(async (req, ctx) => {
  const fail = (error: string) => {
    ctx.log.error = error;
    return NextResponse.json({ request_id: ctx.request_id, ok: false, error }, { status: 400 });
  };
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const url = typeof body?.webhook_url === "string" ? body.webhook_url.trim() : "";
  if (!url) return fail("webhook_url 이 필요합니다.");
  const cur = await read(ctx.business_user_id);
  const next = webhookColumns(cur, url, body?.rotate_secret === true);
  if ("error" in next) return fail(next.error);
  let secret = cur.webhook_secret;
  if (Object.keys(next.columns).length) {
    const { error } = await getAdminSupabase().from("business_user").update(next.columns).eq("id", ctx.business_user_id);
    if (error) throw new Error(`웹훅 저장 실패: ${error.message}`);
    secret = next.columns.webhook_secret as string;
  }
  ctx.log.request = { webhook_url: url, rotate_secret: body?.rotate_secret === true };
  return NextResponse.json({ request_id: ctx.request_id, webhook_url: url, webhook_secret: secret });
});

export const DELETE = withBusinessApi(async (_req, ctx) => {
  const { error } = await getAdminSupabase()
    .from("business_user")
    .update({ webhook_url: null, webhook_secret: null, webhook_updated_at: new Date().toISOString() })
    .eq("id", ctx.business_user_id);
  if (error) throw new Error(`웹훅 해제 실패: ${error.message}`);
  return NextResponse.json({ request_id: ctx.request_id, ok: true });
});
