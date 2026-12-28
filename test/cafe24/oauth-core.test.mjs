/** node --test test/cafe24/oauth-core.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { REDIRECT_URI, authorizeUrl, isMallId, mallIdFromState, newState } from "../../lib/cafe24/oauth-core.ts";

test("mall_id — 다른 호스트로 새는 값은 막는다", () => {
  assert.equal(isMallId("rosakfashion"), true);
  for (const bad of [null, "", "a", "evil.com/", "a.b", "x@y", "a#b", "UPPER", "-ab", "a/b"]) assert.equal(isMallId(bad), false, String(bad));
});

test("동의 화면 주소", () => {
  const u = new URL(authorizeUrl("rosakfashion", "cid", "st"));
  assert.equal(u.origin + u.pathname, "https://rosakfashion.cafe24api.com/api/v2/oauth/authorize");
  assert.equal(u.searchParams.get("client_id"), "cid");
  assert.equal(u.searchParams.get("state"), "st");
  assert.equal(u.searchParams.get("redirect_uri"), REDIRECT_URI);
  assert.match(u.searchParams.get("scope"), /mall\.read_order/);
  assert.doesNotMatch(u.searchParams.get("scope"), /write/);
});

test("state 가 같을 때만 mall_id 를 돌려준다", () => {
  const s = newState();
  assert.equal(mallIdFromState(`${s}.rosakfashion`, s), "rosakfashion");
  assert.equal(mallIdFromState(`${s}.rosakfashion`, newState()), null);
  assert.equal(mallIdFromState(undefined, s), null);
  assert.equal(mallIdFromState(`${s}.rosakfashion`, null), null);
  assert.equal(mallIdFromState(".rosakfashion", ""), null);
  assert.equal(mallIdFromState(`${s}.evil/x`, s), null);
});
