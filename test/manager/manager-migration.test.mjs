/** node --test test/manager/manager-migration.test.mjs */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { NAV_LINKS } from "../../components/nav-links.ts";
import { MANAGER_NAV_ITEMS } from "../../components/manager/manager-nav-items.ts";
import {
  MANAGER_BUCKETS,
  MANAGER_RPCS,
  MANAGER_TABLES,
  applyOps,
  isQueryOps,
} from "../../lib/manager/server/db-proxy.ts";

const root = new URL("../../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
const walk = (dir) =>
  readdirSync(join(root, dir)).flatMap((n) => {
    const rel = join(dir, n);
    return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
  });

const PAGES = [
  "", "/users", "/assets", "/assets/style-cards", "/env", "/resources", "/signup-stats", "/style-preview",
  "/testflight-tester", "/docs-log", "/support-management", "/app-releases", "/style-code", "/style-card-logs",
  "/style-id-decision-images", "/policy-manager", "/style-calculator", "/questionnaires", "/questionaires-stat",
  "/style-stats",
];

test("스코프 표의 /manager 페이지가 모두 있다", () => {
  for (const p of PAGES) assert.ok(existsSync(join(root, `app/manager${p}/page.tsx`)), `/manager${p}`);
  assert.match(read("app/manager/assets/page.tsx"), /redirect\("\/manager\/assets\/style-cards"\)/);
  assert.ok(existsSync(join(root, "app/manager/layout.tsx")));
});

test("app/manager · components/manager 는 Supabase SDK 를 import 하지 않는다", () => {
  const files = [...walk("app/manager"), ...walk("components/manager"), ...walk("lib/manager").filter((f) => !f.includes("/server/"))];
  for (const f of files) {
    assert.doesNotMatch(read(f), /@supabase\/(supabase-js|ssr)/, f);
  }
});

test("저장소 어디에도 @stmx/core 를 import 하지 않는다", () => {
  const files = [...walk("app/manager"), ...walk("app/api/manager"), ...walk("components/manager"), ...walk("lib/manager"), ...walk("lib/stmx-core")];
  for (const f of files) assert.doesNotMatch(read(f), /@stmx\/core/, f);
  for (const m of ["i18n/config", "i18n/localize", "api/app-release", "api/policy", "api/policy-defaults", "style-id-decision"]) {
    assert.ok(existsSync(join(root, `lib/stmx-core/${m}.ts`)), m);
  }
});

test("/api/manager 라우트는 authenticate 를 부르고 401 을 돌려준다", () => {
  const routes = walk("app/api/manager").filter((f) => f.endsWith("route.ts"));
  assert.ok(routes.length >= 12);
  for (const r of routes) {
    const src = read(r);
    assert.match(src, /authenticate\(/, r);
    assert.match(src, /unauthorized\(/, r);
  }
  assert.ok(!existsSync(join(root, "app/api/manager/videos/sweep/route.ts")));
});

test("NAV_LINKS 에 /manager 가 있고 ManagerNav 링크는 모두 /manager 경로다", () => {
  assert.ok(NAV_LINKS.some((l) => l.href === "/manager" && l.label === "서비스 관리"));
  assert.equal(MANAGER_NAV_ITEMS.length, 17);
  for (const item of MANAGER_NAV_ITEMS) assert.match(item.href, /^\/manager(\/|$)/);
});

test("모든 /manager 페이지(리다이렉트 제외)가 ManagerNav 를 보인다", () => {
  for (const p of PAGES.filter((p) => p !== "/assets")) {
    assert.match(read(`app/manager/${p.slice(1)}/page.tsx`.replace("//", "/")), /<ManagerNav/, p);
  }
});

test("페이지는 스스로 로그인 · 관리자 검사를 하지 않는다", () => {
  for (const f of walk("app/manager").filter((f) => f.endsWith("page.tsx"))) {
    const src = read(f);
    assert.doesNotMatch(src, /로그인 화면으로 이동/, f);
    assert.doesNotMatch(src, /select\("is_admin"\)/, f);
  }
});

test("db 프록시 — 허용 목록과 쿼리 연산 검증", () => {
  for (const t of ["profiles", "style_codes", "docs_log", "app_tester_allowlist", "push_subscriptions"]) assert.ok(MANAGER_TABLES.has(t));
  assert.ok(!MANAGER_TABLES.has("business_user"));
  assert.ok(MANAGER_RPCS.has("get_recent_logs") && MANAGER_RPCS.has("get_recent_logs_count"));
  for (const b of ["style-images", "stmx-docs", "questionaires"]) assert.ok(MANAGER_BUCKETS.has(b));
  assert.ok(isQueryOps([{ m: "select", a: ["*"] }, { m: "eq", a: ["id", 1] }]));
  assert.ok(!isQueryOps([{ m: "constructor", a: [] }]));
  assert.ok(!isQueryOps([{ m: "select" }]));
  const calls = [];
  const builder = { select: (...a) => (calls.push(["select", a]), builder), eq: (...a) => (calls.push(["eq", a]), builder) };
  applyOps(builder, [{ m: "select", a: ["*"] }, { m: "eq", a: ["id", 1] }]);
  assert.deepEqual(calls, [["select", ["*"]], ["eq", ["id", 1]]]);
});

test("package.json 에 xlsx 가 있다", () => {
  assert.ok(JSON.parse(read("package.json")).dependencies.xlsx);
});
