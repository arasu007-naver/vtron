/** node --test test/brand-flow/layout.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../../app/brand-flow/page.tsx", import.meta.url), "utf8");
const edges = readFileSync(new URL("../../components/brand-flow/FlowEdges.tsx", import.meta.url), "utf8");

test("캔버스 최소 크기 1606x2657", () => {
  assert.match(page, /min-w-\[1606px\]/);
  assert.match(page, /min-h-\[2657px\]/);
  assert.doesNotMatch(page, /2653|4147|1120|1368|1202/);
});

test("두 블록 style 값", () => {
  assert.match(page, /left:\s*83,\s*top:\s*77,\s*width:\s*373/);
  assert.match(page, /left:\s*621,\s*top:\s*551,\s*width:\s*902/);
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
