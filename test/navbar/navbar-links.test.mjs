import test from "node:test";
import assert from "node:assert/strict";
import { NAV_LINKS, NAVBAR_LINKS } from "../../components/nav-links.ts";

test("NavBar 에는 Task Flow 링크 하나만 있다", () => {
  assert.equal(NAVBAR_LINKS.length, 1);
  assert.equal(NAVBAR_LINKS[0].href, "/brand-flow");
  assert.equal(NAVBAR_LINKS[0].label, "Task Flow");
  assert.ok(NAVBAR_LINKS[0].match.includes("/brand-flow"));
});

test("NAV_LINKS 에는 API 로그와 Task Flow 가 남아 있다", () => {
  const byHref = Object.fromEntries(NAV_LINKS.map((l) => [l.href, l.label]));
  assert.equal(byHref["/admin/api-log"], "API 로그");
  assert.equal(byHref["/brand-flow"], "Task Flow");
});
