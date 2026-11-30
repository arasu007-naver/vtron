/** node --test test/brand-flow/drop-upload.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { isCsvFile } from "../../lib/brand-flow/csv-file.ts";

const upload = readFileSync("components/brand-flow/UploadNode.tsx", "utf8");
const page = readFileSync("app/brand-flow/page.tsx", "utf8");
const stream = readFileSync("components/brand-flow/StreamNode.tsx", "utf8");

test("CSV 판정: 확장자 또는 text/csv", () => {
  assert.equal(isCsvFile({ name: "a.csv", type: "" }), true);
  assert.equal(isCsvFile({ name: "A.CSV", type: "application/octet-stream" }), true);
  assert.equal(isCsvFile({ name: "x", type: "text/csv" }), true);
  assert.equal(isCsvFile({ name: "a.png", type: "image/png" }), false);
});

test("블록 A: 제목, 점선 drop zone, preventDefault, 비CSV 안내, 클릭", () => {
  assert.match(upload, /NODE_TITLE\}>파일 선택</);
  assert.ok(!upload.includes("상품 등록"));
  assert.match(upload, /data-upload-dropzone/);
  assert.match(upload, /border-2 border-dashed/);
  for (const h of ["onDragEnter", "onDragOver", "onDrop"]) assert.ok(upload.includes(h));
  assert.ok((upload.match(/e\.preventDefault\(\)/g) ?? []).length >= 3);
  assert.match(upload, /CSV 파일만 올릴 수 있습니다\./);
  assert.match(upload, /blocked \? "opacity-50"/);
  assert.match(upload, /if \(!blocked\) fileRef\.current\?\.click\(\)/);
});

test("블록 B 아래 이동 줄과 링크", () => {
  assert.match(page, /data-flow-stream-footer/);
  assert.match(page, /href="\/admin\/api-log"/);
  assert.match(page, /data-flow-api-log-link/);
  assert.match(page, /aria-label="API 로그로 이동"/);
  assert.match(page, /CircleArrowRight/);
  assert.match(page, /ref=\{streamRef\}/);
  assert.match(page, /data-flow-node="stream"/);
  assert.doesNotMatch(page, /data-flow-items-footer|itemsRef|ItemsNode|data-flow-node="items"/);
  assert.ok(page.indexOf("data-flow-stream-footer") > page.indexOf("ref={streamRef}"));
  assert.match(stream, /NODE_TITLE\}>Response Stream Receiver</);
  assert.match(page, /data-flow-stream-footer className="[^"]*justify-end/);
  assert.doesNotMatch(page, /data-flow-stream-footer className="[^"]*justify-start/);
});
