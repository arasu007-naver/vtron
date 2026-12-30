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

import QRCode from "qrcode";
import sharp from "sharp";
import { mergeQr } from "../../lib/creator-tag/merge.ts";
import { isUnreadable } from "../../lib/creator-tag/core.ts";

const qrPng = (text) => QRCode.toBuffer(text, { margin: 4, scale: 8, errorCorrectionLevel: "M" });

test("decodeQr: 일반·회전·EXIF·반전 QR", async () => {
  const png = await qrPng("4006381333931");
  assert.equal(await decodeQr(png), "4006381333931");
  assert.equal(await decodeQr(await sharp(png).rotate(90).png().toBuffer()), "4006381333931");
  assert.equal(await decodeQr(await sharp(png).negate({ alpha: false }).png().toBuffer()), "4006381333931");
  // EXIF 방향 6 = 시계 90도 표시 필요
  const exif = await sharp(await sharp(png).rotate(270).png().toBuffer()).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  assert.equal(await decodeQr(exif), "4006381333931");
});

test("decodeQr: 512자 초과 · QR 없음은 null", async () => {
  assert.equal(await decodeQr(await qrPng("A".repeat(600))), null);
  const blank = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#fff" } }).png().toBuffer();
  assert.equal(await decodeQr(blank), null);
});

test("mergeQr 병합 규칙", () => {
  const tag = { brandName: null, productName: null, styleCode: null, barcode: "111", confidence: 0.5 };
  assert.equal(mergeQr(tag, "4006381333931").merged.barcode, "4006381333931");
  assert.equal(mergeQr({ ...tag, styleCode: "V-1" }, "https://e.com/p?sku=AB-123").merged.styleCode, "V-1");
  assert.equal(mergeQr(tag, "https://e.com/p?sku=AB-123").merged.styleCode, "AB-123");
  assert.equal(mergeQr(tag, "https://smartstore.naver.com/x/products/5").naverProductNo, "5");
  const none = mergeQr({ ...tag, barcode: null }, "a b c");
  assert.equal(none.merged.qrCode, "a b c");
  assert.equal(isUnreadable(none.merged), true);
  assert.equal(mergeQr(tag, null).merged.qrCode, null);
});
