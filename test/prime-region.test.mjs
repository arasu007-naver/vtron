/** node --test test/prime-region.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { findPrimeBox, parseGeminiBox, primeLocateInput, primeSaveNotes, primeThinkingConfig, requestGeminiBox, validBox } from "../lib/style-id-api/prime-region-core.ts";
import { boxStyle, frameStyle, photoSize } from "../components/api-log/prime-box.ts";

test("Gemini 응답: 펜스 · 앞뒤 글 · 배열 형태", () => {
  const want = [200, 100, 900, 800];
  assert.deepEqual(parseGeminiBox('{"box_2d":[100,200,800,900]}'), want);
  assert.deepEqual(parseGeminiBox('```json\n{"box_2d":[100,200,800,900]}\n```'), want);
  assert.deepEqual(parseGeminiBox('Here: {"box_2d":[100,200,800,900]} done'), want);
  assert.deepEqual(parseGeminiBox('[{"box_2d":[100,200,800,900]}]'), want);
  assert.equal(parseGeminiBox('{"box_2d":null}'), null);
  // 키 이름이 바뀐 답 (brand-flow-demo-5 #5 에서 실제로 온 {"box": [...]}) · 객체 모양
  assert.deepEqual(parseGeminiBox('{"box":[100,200,800,900]}'), want);
  assert.deepEqual(parseGeminiBox('{"bbox":[100,200,800,900]}'), want);
  assert.deepEqual(parseGeminiBox('{"box_2d":{"ymin":100,"xmin":200,"ymax":800,"xmax":900}}'), want);
  assert.equal(parseGeminiBox('{"box":null}'), null);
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

const geminiReply = (text, status = 200) => async () =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status });
const call = (fetchImpl, thinkingEnv) =>
  requestGeminiBox({ model: "m", apiKey: "k", prompt: "p", imageBase64: "AA", thinkingEnv, fetchImpl, retryDelayMs: 0 });

test("Gemini 요청 본문: thinkingBudget 고정 없음 · maxOutputTokens >= 8192", async () => {
  const bodies = [];
  const f = async (_u, init) => {
    bodies.push(JSON.parse(init.body));
    return geminiReply('{"box_2d":[100,200,800,900]}')();
  };
  const r = await call(f, undefined);
  assert.deepEqual(r.box, [200, 100, 900, 800]);
  assert.ok(!("thinkingConfig" in bodies[0].generationConfig));
  assert.ok(bodies[0].generationConfig.maxOutputTokens >= 8192);
  await call(f, "0");
  assert.deepEqual(bodies[1].generationConfig.thinkingConfig, { thinkingBudget: 0 });
});

test("Gemini 호출: 503 은 1회 재시도, 400 은 예외", async () => {
  let n = 0;
  const f = async () => (n++ === 0 ? new Response("busy", { status: 503 }) : geminiReply('{"box_2d":[1,2,3,4]}')());
  assert.deepEqual((await call(f)).box, [2, 1, 4, 3]);
  assert.equal(n, 2);
  await assert.rejects(() => call(async () => new Response("bad", { status: 400 })), /HTTP 400/);
});

test("Claude 폴백: Gemini HTTP 400 · 500 · 파싱 실패 · 형식 오류", async () => {
  const claude = async () => ({ box: [1, 2, 3, 4], model: "claude-x" });
  const run = (gem, hasAnthropic = true) =>
    findPrimeBox({ hasGemini: true, hasAnthropic, byGemini: () => gem, byClaude: claude });
  for (const status of [400, 500]) {
    const r = await run(call(async () => new Response("x", { status })));
    assert.equal(r.model, "claude-x");
  }
  assert.equal((await run(call(geminiReply("no json")))).model, "claude-x");
  assert.equal((await run(Promise.resolve({ box: [1, 2, 3], model: "g" }))).model, "claude-x");
  assert.equal((await run(Promise.resolve({ box: [1, 2, 3, 4], model: "g" }))).model, "g");
  await assert.rejects(() => run(call(async () => new Response("x", { status: 500 })), false));
  const none = await findPrimeBox({ hasGemini: false, hasAnthropic: true, byGemini: () => assert.fail(), byClaude: claude });
  assert.equal(none.model, "claude-x");
});

test("savePrimeRegion 입력: targets 없어도 prime_target.category · 상품명이 있으면 호출", () => {
  assert.equal(primeLocateInput(null, null, null), null);
  assert.deepEqual(primeLocateInput(null, "Trouser", null), { category: "Trouser", descriptor: null, productName: null });
  assert.deepEqual(primeLocateInput(null, undefined, "청바지"), { category: null, descriptor: null, productName: "청바지" });
  assert.deepEqual(primeLocateInput({ category: "Top", descriptor: "d" }, "Trouser", "n"), { category: "Top", descriptor: "d", productName: "n" });
});

test("저장 경고: region null · 0행 update", () => {
  assert.deepEqual(primeSaveNotes({ box: {} }, 1), []);
  assert.match(primeSaveNotes(null, 1)[0], /박스를 찾지 못함/);
  assert.match(primeSaveNotes({ box: {} }, 0)[0], /running/);
  assert.equal(primeSaveNotes(null, 0).length, 2);
});

test("ProductImage: image 없이 img.complete 로 mount 돼도 프레임", () => {
  const region = { box_2d: [100, 200, 800, 900] };
  const want = { left: "20%", top: "10%", width: "70%", height: "70%" };
  assert.equal(frameStyle(region, photoSize(null, region)), null); // 크기 모름
  const size = photoSize({ complete: true, naturalWidth: 400, naturalHeight: 300 }, region);
  assert.deepEqual(size, { w: 400, h: 300 });
  assert.deepEqual(frameStyle(region, size), want);
  assert.equal(photoSize({ complete: false, naturalWidth: 0, naturalHeight: 0 }, region), null);
});

test("ProductImage: null · 빈 · 뒤집힌 region 은 프레임 없음 (오류 없음)", () => {
  const size = { w: 10, h: 10 };
  assert.equal(frameStyle(null, size), null);
  assert.equal(frameStyle(undefined, null), null);
  assert.equal(frameStyle({ box: { xmin: 5, ymin: 5, xmax: 5, ymax: 5 } }, size), null);
  assert.equal(frameStyle({ box: { xmin: 900, ymin: 100, xmax: 200, ymax: 100 } }, size), null);
  assert.equal(frameStyle({ box_2d: [] }, size), null);
});
