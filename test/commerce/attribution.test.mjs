/** node --test test/commerce/attribution.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { judgeAttribution, computeCommission } from "../../lib/commerce/attribution.ts";

const NOW = Date.parse("2026-12-12T05:30:00Z");
const click = (o = {}) => ({
  brand_id: "b1",
  is_bot: false,
  attributable: true,
  created_at: new Date(NOW - 3600_000).toISOString(),
  ...o,
});
const purchasedAt = new Date(NOW).toISOString();

test("귀속 판정", () => {
  assert.deepEqual(judgeAttribution({ hasClickId: false, click: null, brandId: "b1", purchasedAt }), { attributed: false, reason: "no_click_id" });
  assert.equal(judgeAttribution({ hasClickId: true, click: null, brandId: "b1", purchasedAt }).reason, "click_not_found");
  assert.equal(judgeAttribution({ hasClickId: true, click: click({ is_bot: true }), brandId: "b1", purchasedAt }).reason, "not_attributable");
  assert.equal(judgeAttribution({ hasClickId: true, click: click({ attributable: false }), brandId: "b1", purchasedAt }).reason, "not_attributable");
  assert.equal(judgeAttribution({ hasClickId: true, click: click({ brand_id: "b2" }), brandId: "b1", purchasedAt }).reason, "brand_mismatch");
  assert.equal(judgeAttribution({ hasClickId: true, click: click({ created_at: new Date(NOW - 8 * 86400_000).toISOString() }), brandId: "b1", purchasedAt }).reason, "click_expired");
  assert.equal(judgeAttribution({ hasClickId: true, click: click({ created_at: new Date(NOW + 1000).toISOString() }), brandId: "b1", purchasedAt }).reason, "click_expired");
  assert.deepEqual(judgeAttribution({ hasClickId: true, click: click(), brandId: "b1", purchasedAt }), { attributed: true });
});

test("커미션 계산", () => {
  const c = computeCommission({ gmvCents: 39000, rateBps: 1500, platformCutBps: 1800, purchasedAt });
  assert.equal(c.gross_cents, 5850);
  assert.equal(c.platform_cut_cents, 1053);
  assert.equal(c.creator_net_cents, 4797);
  assert.equal(c.pending_until, "2027-01-11T05:30:00.000Z");
});
