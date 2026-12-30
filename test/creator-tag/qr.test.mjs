/** node --test test/creator-tag/qr.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseQrPayload, isValidGtin } from "../../lib/creator-tag/qr-parse.ts";
import { decodeQr } from "../../lib/creator-tag/qr.ts";
import { filterAndRank } from "../../lib/creator-tag/rank.ts";

test("GTIN 체크 디지트", () => {
  assert.equal(isValidGtin("4006381333931"), true);
  assert.equal(isValidGtin("4006381333932"), false);
  assert.equal(isValidGtin("4006381333"), false);
});
test("parseQrPayload", () => {
  assert.equal(parseQrPayload("4006381333931").barcode, "4006381333931");
  assert.equal(parseQrPayload("4006381333932").barcode, null);
  assert.equal(parseQrPayload("https://id.example.com/01/04006381333931").barcode, "04006381333931");
  assert.equal(parseQrPayload("https://example.com/p?sku=AB-123").styleCode, "AB-123");
  assert.equal(parseQrPayload("https://example.com/p?EAN=4006381333931").barcode, "4006381333931");
  assert.equal(parseQrPayload("https://smartstore.naver.com/x/products/123").naverProductNo, "123");
  assert.equal(parseQrPayload("https://smartstore.naver.com.evil.com/x/products/123").naverProductNo, null);
  assert.equal(parseQrPayload("AB-123").styleCode, "AB-123");
  assert.equal(parseQrPayload("https://example.com/p?sku=AB-123").barcode, null);
  assert.deepEqual(parseQrPayload("a b"), { barcode: null, styleCode: null, naverProductNo: null });
});
test("decodeQr: 손상 버퍼는 null", async () => {
  assert.equal(await decodeQr(Buffer.from("not an image")), null);
});
test("filterAndRank preferProductNo", () => {
  const mk = (i) => ({
    title: "나이키 " + i, link: `https://smartstore.naver.com/s/products/${i}`, image: "", lprice: "1",
    mallName: "m", productId: String(i), productType: "2", brand: "나이키", maker: "",
  });
  const items = [1, 2, 3, 4, 5, 6, 7].map(mk);
  items.push({ ...mk(9), brand: "x", title: "other", link: "https://smartstore.naver.com/s/products/9" });
  const r = filterAndRank(items, { brandTerms: ["나이키"], styleCode: null, preferProductNo: "7" });
  assert.equal(r[0].productId, "7");
  assert.equal(r.length, 5);
  const r2 = filterAndRank(items, { brandTerms: ["나이키"], styleCode: null, preferProductNo: "9" });
  assert.ok(!r2.some((c) => c.productId === "9"));
  assert.equal(filterAndRank(items, { brandTerms: ["나이키"], styleCode: null })[0].productId, "1");
});
