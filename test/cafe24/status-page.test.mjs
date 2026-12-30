/** node --test test/cafe24/status-page.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { messagePage, statusPage } from "../../lib/cafe24/status-page.ts";

const order = { order_id: "20261230-0000011", ordered_at: "2026-12-30T01:00:00Z", received_at: "2026-12-30T01:00:01Z", order_price_amount: 51000, currency: "KRW" };

test("주문 수와 최근 주문을 한국 시간으로 보여 준다", () => {
  const h = statusPage("rosakfashion", { total: 1234, recent: [order] });
  for (const s of ["rosakfashion", "1,234건", "20261230-0000011", "51,000원", "10:00"]) assert.ok(h.includes(s), s);
});

test("주문이 없을 때 · 조회에 실패했을 때", () => {
  assert.match(statusPage("m1", { total: 0, recent: [] }), /아직 받은 주문이 없습니다/);
  const failed = statusPage("m1", null);
  assert.match(failed, /불러오지 못했습니다/);
  assert.doesNotMatch(failed, /0건/);
});

test("값은 이스케이프하고, 빈 금액 · 외화를 구분한다", () => {
  const h = statusPage("m1", { total: 2, recent: [{ ...order, order_id: "<script>x" , order_price_amount: null }, { ...order, order_price_amount: "12.5", currency: "USD" }] });
  assert.doesNotMatch(h, /<script>/);
  assert.match(h, /<td>-<\/td>/);
  assert.match(h, /12\.5 USD/);
  assert.match(messagePage("a", "<b>"), /&lt;b&gt;/);
});
