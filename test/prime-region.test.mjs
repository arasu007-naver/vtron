/** node --test test/prime-region.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseGeminiBox, primeThinkingConfig, validBox } from "../lib/style-id-api/prime-region-core.ts";
import { boxStyle } from "../components/api-log/prime-box.ts";

test("Gemini 응답: 펜스 · 앞뒤 글 · 배열 형태", () => {
  const want = [200, 100, 900, 800];
  assert.deepEqual(parseGeminiBox('{"box_2d":[100,200,800,900]}'), want);
  assert.deepEqual(parseGeminiBox('```json\n{"box_2d":[100,200,800,900]}\n```'), want);
  assert.deepEqual(parseGeminiBox('Here: {"box_2d":[100,200,800,900]} done'), want);
  assert.deepEqual(parseGeminiBox('[{"box_2d":[100,200,800,900]}]'), want);
  assert.equal(parseGeminiBox('{"box_2d":null}'), null);
  assert.throws(() => parseGeminiBox("no json"));
  assert.throws(() => parseGeminiBox('{"box_2d":[1,2'));
});

test("형식 검사 · thinking 환경변수", () => {
  assert.ok(validBox([1, 2, 3, 4]));
  assert.ok(!validBox([1, 2, 3]));
  assert.ok(!validBox([1, 2, "a", 4]));
  assert.equal(primeThinkingConfig(undefined), undefined);
  assert.equal(primeThinkingConfig(""), undefined);
  assert.deepEqual(primeThinkingConfig("0"), { thinkingBudget: 0 });
});

test("boxStyle: 세 모양이 같은 위치", () => {
  const want = { left: "20%", top: "10%", width: "70%", height: "70%" };
  assert.deepEqual(boxStyle({ box: { xmin: 200, ymin: 100, xmax: 900, ymax: 800 } }), want);
  assert.deepEqual(boxStyle({ box_2d: [100, 200, 800, 900] }), want);
  assert.deepEqual(boxStyle({ box_px: { x: 200, y: 100, width: 700, height: 700 }, image: { width: 1000, height: 1000 } }), want);
});

test("boxStyle: 없음 · 비었음 · 뒤집힘 · clamp", () => {
  assert.equal(boxStyle(null), null);
  assert.equal(boxStyle({ box: { xmin: 5, ymin: 5, xmax: 5, ymax: 50 } }), null);
  assert.equal(boxStyle({ box_px: { x: 1, y: 1, width: 5, height: 5 } }), null);
  assert.deepEqual(boxStyle({ box: { xmin: -50, ymin: 0, xmax: 1200, ymax: 500 } }), { left: "0%", top: "0%", width: "100%", height: "50%" });
});
