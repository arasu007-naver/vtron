import { NextResponse } from "next/server";
import { withBusinessApi } from "@/lib/business-user/api-call";
import { getAdminSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/commerce/tracking?limit=50&click_id=<uuid>
 * 인증된 브랜드(ctx.brand_id)의 클릭 로그(affiliate_link_clicks), 전환 주문(affiliate_orders),
 * 커미션(commissions)을 읽기 전용으로 조회한다.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET = withBusinessApi(async (req, ctx) => {
  const rid = ctx.request_id;
  if (!ctx.brand_id) {
    ctx.log.error = "brand_not_linked";
    return NextResponse.json({ request_id: rid, error: "BRAND_NOT_LINKED" }, { status: 403 });
  }

  const url = new URL(req.url);
  const rawLimit = Number(url.searchParams.get("limit") ?? "50");
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.trunc(rawLimit)), 200) : 50;
  const clickId = url.searchParams.get("click_id")?.trim() || null;

  if (clickId && !UUID_RE.test(clickId)) {
    ctx.log.error = "invalid_click_id";
    return NextResponse.json(
      { request_id: rid, error: "INVALID_REQUEST", details: ["click_id: must be a valid UUID"] },
      { status: 400 }
    );
  }

  const db = getAdminSupabase();

  let clicksQuery = db
    .from("affiliate_link_clicks")
    .select("click_id, link_id, creator_id, brand_id, style_code, route, src, is_bot, attributable, created_at")
    .eq("brand_id", ctx.brand_id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (clickId) {
    clicksQuery = clicksQuery.eq("click_id", clickId);
  }

  let ordersQuery = db
    .from("affiliate_orders")
    .select(
      "id, external_order_id, brand_id, creator_id, affiliate_link_id, style_code, gmv_cents, currency, attributed_at, purchased_at, metadata, created_at"
    )
    .eq("brand_id", ctx.brand_id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (clickId) {
    ordersQuery = ordersQuery.contains("metadata", { click_id: clickId });
  }

  const [clicksRes, ordersRes, commissionsRes] = await Promise.all([
    clicksQuery,
    ordersQuery,
    db
      .from("commissions")
      .select(
        "id, order_id, creator_id, brand_id, style_code, gmv_cents, rate_bps, platform_cut_bps, gross_cents, platform_cut_cents, creator_net_cents, currency, status, pending_until, locked_at, paid_at, created_at"
      )
      .eq("brand_id", ctx.brand_id)
      .order("created_at", { ascending: false })
      .limit(limit),
  ]);

  if (clicksRes.error) throw new Error(`clicks lookup failed: ${clicksRes.error.message}`);
  if (ordersRes.error) throw new Error(`orders lookup failed: ${ordersRes.error.message}`);
  if (commissionsRes.error) throw new Error(`commissions lookup failed: ${commissionsRes.error.message}`);

  const orderIds = new Set((ordersRes.data ?? []).map((o) => o.id));
  const commissions = clickId
    ? (commissionsRes.data ?? []).filter((c) => orderIds.has(c.order_id))
    : (commissionsRes.data ?? []);

  ctx.log.request = { limit, click_id: clickId };
  ctx.log.response = {
    clicks: clicksRes.data?.length ?? 0,
    orders: ordersRes.data?.length ?? 0,
    commissions: commissions.length,
  };

  return NextResponse.json({
    request_id: rid,
    brand_id: ctx.brand_id,
    clicks: clicksRes.data ?? [],
    orders: ordersRes.data ?? [],
    commissions,
  });
});
