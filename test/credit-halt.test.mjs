/** node --test test/credit-halt.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CreditExhaustedError,
  creditErrorFrom,
  creditExhaustedSince,
  detectCreditExhaustion,
  isCreditExhaustedError,
} from "../lib/style-id-api/credits-core.ts";
import { findPrimeBox, requestGeminiBox } from "../lib/style-id-api/prime-region-core.ts";

const SPEND_CAP =
  '{"error":{"code":429,"message":"Your project has exceeded its monthly spending cap. Please go to AI Studio at https://ai.studio/spend to manage your project spend cap.","status":"RESOURCE_EXHAUSTED"}}';

test("크레딧 소진 판별 — Gemini 지출 한도 · Claude 잔액 · JEV 402", () => {
  assert.ok(detectCreditExhaustion("gemini", 429, SPEND_CAP));
  assert.ok(detectCreditExhaustion("anthropic", 400, "Your credit balance is too low to access the Anthropic API."));
  assert.ok(detectCreditExhaustion("jev", 402, ""));
  assert.ok(detectCreditExhaustion("jev", 403, '{"error":"insufficient credits"}'));
});

test("일시적 한도 · 서버 오류는 크레딧 소진이 아니다", () => {
  assert.equal(detectCreditExhaustion("gemini", 429, '{"error":{"message":"Resource has been exhausted (e.g. check quota).","status":"RESOURCE_EXHAUSTED"}}'), null);
  assert.equal(detectCreditExhaustion("anthropic", 429, "rate_limit_error: Number of request tokens has exceeded your per-minute rate limit"), null);
  assert.equal(detectCreditExhaustion("gemini", 503, SPEND_CAP), null);
  assert.equal(detectCreditExhaustion("jev", 500, "credit service down"), null);
});

test("SDK 오류 · 기록", () => {
  const sdk = Object.assign(new Error("400 {\"type\":\"error\",\"error\":{\"message\":\"Your credit balance is too low\"}}"), { status: 400 });
  const e = creditErrorFrom("anthropic", sdk);
  assert.ok(e && isCreditExhaustedError(e) && e.provider === "anthropic");
  assert.equal(creditErrorFrom("anthropic", Object.assign(new Error("overloaded"), { status: 529 })), null);
});

test("Gemini 박스: 지출 한도면 다시 시도하지 않고 던지고, 그 시각이 기록된다", async () => {
  const since = Date.now();
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return new Response(SPEND_CAP, { status: 429 });
  };
  await assert.rejects(
    requestGeminiBox({ model: "m", apiKey: "k", prompt: "p", imageBase64: "AA", fetchImpl, retryDelayMs: 0 }),
    (e) => isCreditExhaustedError(e) && e.provider === "gemini"
  );
  assert.equal(calls, 1);
  assert.ok(creditExhaustedSince(since));
});

test("크레딧 소진이면 Claude 로 폴백하지 않는다", async () => {
  let claude = 0;
  await assert.rejects(
    findPrimeBox({
      hasGemini: true,
      hasAnthropic: true,
      byGemini: async () => {
        throw new CreditExhaustedError("gemini", "spending cap");
      },
      byClaude: async () => (claude++, { box: [1, 2, 3, 4], model: "c" }),
    }),
    (e) => isCreditExhaustedError(e)
  );
  assert.equal(claude, 0);
});
