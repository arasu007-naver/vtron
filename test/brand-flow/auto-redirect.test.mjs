/** node --test test/brand-flow/auto-redirect.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../../app/brand-flow/page.tsx", import.meta.url), "utf8");
const stream = readFileSync(new URL("../../components/brand-flow/StreamNode.tsx", import.meta.url), "utf8");

test("done 수신 시 로딩 버튼(animate-spin)으로 교체되고 링크는 사라진다", () => {
  assert.match(page, /onDone=\{handleDone\}/);
  assert.match(page, /redirecting \? \([\s\S]*data-flow-api-log-loading[\s\S]*\) : \([\s\S]*data-flow-api-log-link/);
  assert.match(page, /Loader2 className="w-\[72px\] h-\[72px\] animate-spin/);
});

test("12000ms 뒤 router.push('/admin/api-log')", () => {
  assert.match(page, /AUTO_REDIRECT_MS = 12_000/);
  assert.match(page, /setTimeout\(\(\) => \{[\s\S]*router\.push\("\/admin\/api-log"\);[\s\S]*\}, AUTO_REDIRECT_MS\)/);
});

test("로딩 버튼 클릭 시 타이머 취소 + 화살표 복귀", () => {
  assert.match(page, /onClick=\{cancelRedirect\}/);
  assert.match(page, /cancelRedirect = useCallback\(\(\) => \{\s*if \(timerRef\.current\) clearTimeout\(timerRef\.current\);[\s\S]*setRedirecting\(false\)/);
});

test("onUploadStart 에서 타이머 취소", () => {
  assert.match(page, /onUploadStart=\{\(\) => \{\s*cancelRedirect\(\);/);
});

test("unmount 시 타이머 정리", () => {
  assert.match(page, /useEffect\(\s*\(\) => \(\) => \{\s*if \(timerRef\.current\) clearTimeout\(timerRef\.current\);\s*\},\s*\[\],?\s*\)/);
});

test("StreamNode 는 onDone 을 한 번만 부른다", () => {
  assert.match(stream, /if \(!doneNotified\.current\) \{\s*doneNotified\.current = true;\s*cbs\.current\.onDone\?\.\(\);/);
  assert.equal((stream.match(/cbs\.current\.onDone\?\.\(\)/g) ?? []).length, 1);
});
