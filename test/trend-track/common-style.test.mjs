/** node --test test/trend-track/common-style.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { computeCommonStyle } from "../../lib/trend-track/common-style.ts";
import { sameEmail } from "../../lib/supabase/brand-gate.ts";

test("다수결 — ETSM ETSM ITSM", () => {
  const r = computeCommonStyle(["ETSM", "ETSM", "ITSM"]);
  assert.equal(r.style_id, "ETSM");
  assert.deepEqual(r.axes.EI.counts, { E: 2, I: 1 });
  assert.equal(r.usedCount, 3);
  assert.equal(r.agreement, 0.92);
  assert.equal(r.style.name, "Design Explorer");
});

test("동률 — ETSM ICSM 은 후보 4개", () => {
  const r = computeCommonStyle(["ETSM", "ICSM"]);
  assert.deepEqual(r.axes.EI.letters, ["E", "I"]);
  assert.deepEqual(r.axes.TC.letters, ["T", "C"]);
  assert.deepEqual(r.candidates.map((c) => c.style_id), ["ETSM", "ECSM", "ITSM", "ICSM"]);
  assert.equal(r.style_id, "ETSM");
});

test("0개면 null", () => assert.equal(computeCommonStyle([]), null));

test("이메일 비교는 대소문자 · 공백 무시", () => {
  assert.ok(sameEmail(" Brand@X.com ", "brand@x.com"));
  assert.ok(!sameEmail("", ""));
  assert.ok(!sameEmail(null, "a@b.c"));
});
