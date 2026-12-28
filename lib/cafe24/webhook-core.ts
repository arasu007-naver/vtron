import { createHash, timingSafeEqual } from "node:crypto";

/** Cafe24 주문 웹훅 순수 로직 — 인증 비교 · 본문 해석 (DB · 네트워크 없음) */

export const MAX_BODY_BYTES = 256 * 1024;

/** 90023 주문이 접수된 경우 · 90025 주문의 입금상태가 변경된 경우 */
export const ORDER_EVENT_NOS: readonly number[] = [90023, 90025];

export interface Cafe24OrderEvent {
  event_no: number;
  event_code: string | null;
  mall_id: string;
  shop_no: string;
  order_id: string;
  paid: boolean | null;
  ordered_at: string | null;
  paid_at: string | null;
  currency: string | null;
  order_price_amount: string | null;
  actual_payment_amount: string | null;
  payment_method: string | null;
  product_codes: string[];
}

export type ParseResult =
  | { kind: "order"; event: Cafe24OrderEvent }
  | { kind: "ignored"; event_no: number }
  | { kind: "invalid"; reason: string };

const sha256 = (s: string) => createHash("sha256").update(s).digest();

/** X-API-Key 비교 — 길이가 달라도 같은 시간이 걸리게 해시끼리 견준다 */
export const apiKeyMatches = (received: string | null, expected: string) =>
  !!received && !!expected && timingSafeEqual(sha256(received), sha256(expected));

const text = (v: unknown): string | null => {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
  return s || null;
};

const amount = (v: unknown): string | null => {
  const s = text(v);
  return s && /^-?\d+(\.\d+)?$/.test(s) ? s : null;
};

/** "0000-00-00" 같은 빈 날짜는 null */
const time = (v: unknown): string | null => {
  const s = text(v);
  const ms = s ? Date.parse(s) : NaN;
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** 필요한 값만 골라 담는다. 구매자 개인정보는 결과에 넣지 않는다 */
export function parseOrderWebhook(body: unknown): ParseResult {
  if (!isRecord(body)) return { kind: "invalid", reason: "body" };
  const eventNo = Number(body.event_no);
  if (!Number.isInteger(eventNo) || eventNo <= 0) return { kind: "invalid", reason: "event_no" };
  if (!ORDER_EVENT_NOS.includes(eventNo)) return { kind: "ignored", event_no: eventNo };

  const r = body.resource;
  if (!isRecord(r)) return { kind: "invalid", reason: "resource" };
  const mallId = text(r.mall_id);
  const orderId = text(r.order_id);
  if (!mallId) return { kind: "invalid", reason: "resource.mall_id" };
  if (!orderId) return { kind: "invalid", reason: "resource.order_id" };

  return {
    kind: "order",
    event: {
      event_no: eventNo,
      event_code: text(r.event_code),
      mall_id: mallId,
      shop_no: text(r.event_shop_no) ?? "1",
      order_id: orderId,
      paid: r.paid === "T" ? true : r.paid === "F" ? false : null,
      ordered_at: time(r.order_date),
      paid_at: time(r.payment_date),
      currency: text(r.currency),
      order_price_amount: amount(r.order_price_amount),
      actual_payment_amount: amount(r.actual_payment_amount),
      payment_method: text(r.payment_method),
      product_codes: (text(r.ordering_product_code) ?? "").split(",").map((c) => c.trim()).filter(Boolean),
    },
  };
}
