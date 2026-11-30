/** node --test test/brand-flow/sse.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSseChunk } from "../../lib/brand-flow/sse.ts";

test("완성된 이벤트와 남은 조각", () => {
  const r = parseSseChunk('event: item\nid: t1\ndata: {"seq":1}\n\nevent: job\nda');
  assert.deepEqual(r.events, [{ event: "item", id: "t1", data: '{"seq":1}' }]);
  assert.equal(r.rest, "event: job\nda");
});

test("ping 주석과 retry 줄은 이벤트가 아니다", () => {
  const r = parseSseChunk("retry: 3000\n\n: ping\n\nevent: done\ndata: {}\n\n");
  assert.deepEqual(r.events, [{ event: "done", data: "{}" }]);
  assert.equal(r.rest, "");
});

test("CRLF 와 여러 data 줄", () => {
  const r = parseSseChunk("event: x\r\ndata: a\r\ndata: b\r\n\r\n");
  assert.deepEqual(r.events, [{ event: "x", data: "a\nb" }]);
});
