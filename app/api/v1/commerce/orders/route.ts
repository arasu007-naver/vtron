import { NextResponse } from "next/server";
import { z } from "zod";
import { withBusinessApi } from "@/lib/business-user/api-call";
import { getAdminSupabase } from "@/lib/supabase/server";
import { computeCommission, judgeAttribution } from "@/lib/commerce/attribution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/v1/commerce/orders — 브랜드 서버가 전환(구매)을 알린다. last-click 크리에이터에게 주문 · 커미션(pending) 귀속.
 * 계약은 docs/specs/47.md.
 */
const BodySchema = z.object({
  external_order_id: z.string().min(1).max(120),
  click_id: z.string().uuid().nullish(),
  net_gmv_amount: z.number().int().min(0),
  currency: z.string().regex(/^[A-Z]{3}$/).default("KRW"),
  category: z.string().optional(),
  purchased_at: z.string().datetime({ offset: true }),
  line_items: z
    .array(z.object({ sku: z.string(), amount: z.number().int(), quantity: z.number().int() }))
    .optional(),
});

type Db = ReturnType<typeof getAdminSupabase>;

function commissionBody(c: Record<string, unknown>) {
  return {
    status: c.status,
    rate_bps: c.rate_bps,
    platform_cut_bps: c.platform_cut_bps,
    gross_amount: c.gross_cents,
    creator_net_amount: c.creator_net_cents,
    pending_until: c.pending_until,
  };
}

async function existing(db: Db, brandId: string, externalOrderId: string) {
  const { data: order } = await db
    .from("affiliate_orders")
    .select("id, creator_id, affiliate_link_id")
    .eq("brand_id", brandId)
    .eq("external_order_id", externalOrderId)
    .maybeSingle();
  if (!order) return null;
  const { data: commission } = await db.from("commissions").select("*").eq("order_id", order.id).maybeSingle();
  return { order, commission };
}

export const POST = withBusinessApi(async (req, ctx) => {
  const rid = ctx.request_id;
  if (!ctx.brand_id) {
    ctx.log.error = "brand_not_linked";
    return NextResponse.json({ request_id: rid, error: "BRAND_NOT_LINKED" }, { status: 403 });
  }
  const brandId = ctx.brand_id;

  let raw: unknown = null;
  try {
    raw = await req.json();
  } catch {
    /* 아래 검증에서 400 */
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    ctx.log.error = "invalid_request";
    return NextResponse.json(
      {
        request_id: rid,
        error: "INVALID_REQUEST",
        details: parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`),
      },
      { status: 400 }
    );
  }
  const body = parsed.data;
  ctx.log.request = { external_order_id: body.external_order_id, has_click_id: !!body.click_id };

  const db = getAdminSupabase();

  const respondExisting = (found: NonNullable<Awaited<ReturnType<typeof existing>>>) => {
    ctx.log.response = { attributed: true, order_id: found.order.id };
    return NextResponse.json(
      {
        request_id: rid,
        order_id: found.order.id,
        attributed: true,
        duplicate: true,
        creator_id: found.order.creator_id,
        affiliate_link_id: found.order.affiliate_link_id,
        commission: found.commission ? commissionBody(found.commission) : null,
      },
      { status: 200 }
    );
  };

  const dup = await existing(db, brandId, body.external_order_id);
  if (dup) return respondExisting(dup);

  let click: {
    link_id: string;
    creator_id: string;
    brand_id: string | null;
    style_code: string | null;
    is_bot: boolean;
    attributable: boolean;
    created_at: string;
  } | null = null;
  if (body.click_id) {
    const { data, error } = await db
      .from("affiliate_link_clicks")
      .select("link_id, creator_id, brand_id, style_code, is_bot, attributable, created_at")
      .eq("click_id", body.click_id)
      .maybeSingle();
    if (error) throw new Error(`click lookup failed: ${error.message}`);
    click = data;
  }

  const verdict = judgeAttribution({
    hasClickId: !!body.click_id,
    click,
    brandId,
    purchasedAt: body.purchased_at,
  });
  if (!verdict.attributed || !click) {
    const reason = verdict.attributed ? "click_not_found" : verdict.reason;
    ctx.log.response = { attributed: false, order_id: null };
    return NextResponse.json({ request_id: rid, attributed: false, order_id: null, reason }, { status: 200 });
  }

  const { data: brand, error: brandErr } = await db
    .from("brands")
    .select("default_commission_rate_bps, default_platform_cut_bps")
    .eq("id", brandId)
    .single();
  if (brandErr) throw new Error(`brand lookup failed: ${brandErr.message}`);

  const calc = computeCommission({
    gmvCents: body.net_gmv_amount,
    rateBps: brand.default_commission_rate_bps ?? 0,
    platformCutBps: brand.default_platform_cut_bps,
    purchasedAt: body.purchased_at,
  });

  const { data: order, error: orderErr } = await db
    .from("affiliate_orders")
    .insert({
      external_order_id: body.external_order_id,
      brand_id: brandId,
      creator_id: click.creator_id,
      affiliate_link_id: click.link_id,
      style_code: click.style_code,
      gmv_cents: body.net_gmv_amount,
      currency: body.currency,
      attributed_at: click.created_at,
      purchased_at: body.purchased_at,
      metadata: { click_id: body.click_id, category: body.category ?? null, line_items: body.line_items ?? null },
    })
    .select("id")
    .single();
  if (orderErr) {
    if (orderErr.code === "23505") {
      const again = await existing(db, brandId, body.external_order_id);
      if (again) return respondExisting(again);
    }
    throw new Error(`order insert failed: ${orderErr.message}`);
  }

  const { data: commission, error: commErr } = await db
    .from("commissions")
    .insert({
      order_id: order.id,
      creator_id: click.creator_id,
      brand_id: brandId,
      style_code: click.style_code,
      gmv_cents: body.net_gmv_amount,
      rate_bps: calc.rate_bps,
      platform_cut_bps: calc.platform_cut_bps,
      gross_cents: calc.gross_cents,
      platform_cut_cents: calc.platform_cut_cents,
      creator_net_cents: calc.creator_net_cents,
      currency: body.currency,
      status: "pending",
      pending_until: calc.pending_until,
    })
    .select("*")
    .single();
  if (commErr) {
    // 커미션 없는 주문이 남지 않게 되돌린다
    await db.from("affiliate_orders").delete().eq("id", order.id);
    throw new Error(`commission insert failed: ${commErr.message}`);
  }

  ctx.log.response = { attributed: true, order_id: order.id };
  return NextResponse.json(
    {
      request_id: rid,
      order_id: order.id,
      attributed: true,
      duplicate: false,
      creator_id: click.creator_id,
      affiliate_link_id: click.link_id,
      commission: commissionBody(commission),
    },
    { status: 201 }
  );
});
