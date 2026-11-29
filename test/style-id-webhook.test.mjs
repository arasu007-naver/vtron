/** node --test test/style-id-webhook.test.mjs */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { backoffMs, jobSummary, newWebhookSecret, signWebhook, webhookUrlProblem } from "../lib/style-id-api/webhook-core.ts";

test("서명: sha256=hex(HMAC(secret, ts.body))", () => {
  const exp = createHmac("sha256", "whsec_x").update("123.{\"a\":1}").digest("hex");
  assert.equal(signWebhook("whsec_x", 123, '{"a":1}'), `sha256=${exp}`);
  assert.notEqual(signWebhook("whsec_y", 123, '{"a":1}'), `sha256=${exp}`);
});

test("백오프: 1분·5분·15분·1시간·3시간, ±10%", () => {
  const base = [60_000, 300_000, 900_000, 3_600_000, 10_800_000];
  base.forEach((b, i) => {
    assert.equal(backoffMs(i + 1, 0.5), b);
    assert.equal(backoffMs(i + 1, 0), Math.round(b * 0.9));
    assert.equal(backoffMs(i + 1, 1), Math.round(b * 1.1));
  });
  assert.equal(backoffMs(9, 0.5), 10_800_000);
});

test("URL 검증", () => {
  assert.equal(webhookUrlProblem("https://example.com/hook"), null);
  for (const bad of ["http://example.com", "https://localhost/x", "https://127.0.0.1/", "https://10.1.2.3/", "https://172.20.0.1/", "https://192.168.0.1/x", "https://169.254.1.1/", "https://[::1]/", "nope", "https://a.com/" + "x".repeat(2048)])
    assert.ok(webhookUrlProblem(bad), bad);
  assert.equal(webhookUrlProblem("https://172.32.0.1/"), null);
});

test("secret 형식 · 요약", () => {
  assert.match(newWebhookSecret(), /^whsec_[0-9a-f]{64}$/);
  assert.deepEqual(
    jobSummary(4, [
      { status: "done", style_id: ["ECSM"] },
      { status: "done", style_id: [] },
      { status: "done", style_id: null },
      { status: "failed", style_id: null },
    ]),
    { total: 4, style_id_count: 1, error_count: 1 }
  );
});
