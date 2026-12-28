/** node --test test/cafe24/webhook-core.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { apiKeyMatches, parseOrderWebhook } from "../../lib/cafe24/webhook-core.ts";

// Cafe24 개발자센터의 이벤트별 샘플 데이터 (90025) 에서 추린 값
const resource = {
  mall_id: "cafe24bestshop",
  event_shop_no: "1",
  event_code: "paid_order",
  order_id: "20200717-0029236",
  currency: "KRW",
  order_date: "2020-07-17T15:30:14+09:00",
  member_id: "gdhong",
  buyer_name: "홍길동",
  buyer_email: "buyer@example.com",
  buyer_cellphone: "010-0000-0000",
  billing_name: "홍길동",
  bank_account_no: "000-000000-00-000",
  paid: "T",
  payment_date: "2020-07-17T15:24:07+09:00",
  payment_method: "cash",
  order_price_amount: "24680.00",
  actual_payment_amount: "27580",
  ordering_product_code: "P00000BO,P00000DQ",
};

test("인증 키 비교", () => {
  assert.equal(apiKeyMatches("key-1", "key-1"), true);
  assert.equal(apiKeyMatches("key-2", "key-1"), false);
  assert.equal(apiKeyMatches("key-1x", "key-1"), false);
  assert.equal(apiKeyMatches(null, "key-1"), false);
  assert.equal(apiKeyMatches("", ""), false);
});

test("입금상태 변경(90025) — 필요한 값만 담고 개인정보는 뺀다", () => {
  assert.deepEqual(parseOrderWebhook({ event_no: 90025, resource }), {
    kind: "order",
    event: {
      event_no: 90025,
      event_code: "paid_order",
      mall_id: "cafe24bestshop",
      shop_no: "1",
      order_id: "20200717-0029236",
      paid: true,
      ordered_at: "2020-07-17T06:30:14.000Z",
      paid_at: "2020-07-17T06:24:07.000Z",
      currency: "KRW",
      order_price_amount: "24680.00",
      actual_payment_amount: "27580",
      payment_method: "cash",
      product_codes: ["P00000BO", "P00000DQ"],
    },
  });
});

test("주문 접수(90023) — 미입금 · 빈 값", () => {
  const got = parseOrderWebhook({
    event_no: "90023",
    resource: { ...resource, event_code: "create_order", paid: "F", payment_date: "0000-00-00", actual_payment_amount: "", ordering_product_code: null },
  });
  assert.equal(got.kind, "order");
  assert.equal(got.event.event_no, 90023);
  assert.equal(got.event.paid, false);
  assert.equal(got.event.paid_at, null);
  assert.equal(got.event.actual_payment_amount, null);
  assert.deepEqual(got.event.product_codes, []);
});

test("쓰지 않는 이벤트 · 잘못된 본문", () => {
  assert.deepEqual(parseOrderWebhook({ event_no: 90077, resource: {} }), { kind: "ignored", event_no: 90077 });
  for (const bad of [null, [], "x", {}, { event_no: 90023 }, { event_no: 90023, resource: { mall_id: "m" } }, { event_no: 90023, resource: { order_id: "o" } }])
    assert.equal(parseOrderWebhook(bad).kind, "invalid", JSON.stringify(bad));
});
