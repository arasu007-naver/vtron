/** node --test test/brand-flow/layout.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../../app/brand-flow/page.tsx", import.meta.url), "utf8");
const edges = readFileSync(new URL("../../components/brand-flow/FlowEdges.tsx", import.meta.url), "utf8");

test("캔버스 최소 크기 4147x2657", () => {
  assert.match(page, /min-w-\[4147px\]/);
  assert.match(page, /min-h-\[2657px\]/);
  assert.doesNotMatch(page, /2304|1476/);
});

test("세 블록 style 값", () => {
  assert.match(page, /left:\s*83,\s*top:\s*77,\s*width:\s*1120/);
  assert.match(page, /left:\s*1368,\s*top:\s*551,\s*width:\s*1202/);
  // 블록 C 는 아래 이동 줄(#28)과 함께 감싸는 래퍼가 위치·너비를, 안쪽 박스가 maxHeight 를 갖는다.
  assert.match(page, /left:\s*2738,\s*top:\s*1037,\s*width:\s*1327\s*\}/);
  assert.match(page, /data-flow-node="items"[^>]*maxHeight:\s*1555/);
});

test("캔버스는 overflow-auto 래퍼 안에서 스크롤", () => {
  assert.match(page, /overflow-auto/);
});

test("edge 두께 3배, dash, 애니메이션 offset", () => {
  assert.match(edges, /strokeWidth=\{active\[k\] \? 7\.5 : 6\}/);
  assert.match(edges, /strokeDasharray=\{active\[k\] \? "24 18" : undefined\}/);
  assert.match(edges, /stroke-dashoffset:-84/);
  assert.doesNotMatch(edges, /\? 2\.5 : 2\}|"8 6"|dashoffset:-28/);
});

test("화살표 marker 유지", () => {
  assert.match(edges, /markerWidth="8" markerHeight="8"/);
  assert.match(edges, /markerEnd="url\(#flow-arrow\)"/);
});
