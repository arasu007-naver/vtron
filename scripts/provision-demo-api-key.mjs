#!/usr/bin/env node
/**
 * DEMO 브랜드용 business_user 및 stmx_live_... API 키 발급 스크립트 (멱등).
 *
 *   node scripts/provision-demo-api-key.mjs [--out /path/to/demo_api_key.txt]
 *
 * - public.brands 에서 naver_brand_id=999999901 브랜드(ROSA.K, 옛 이름 '데모')를 조회
 * - public.business_user 에 DEMO 브랜드 연결(brand_id) + active 상태 + 새 stmx_live_... 토큰 저장
 * - 발급된 평문 토큰을 --out 파일(기본 DEMO_API_KEY_OUT 환경변수)에 기록
 */

import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./lib/naver-commerce.mjs";

const TOKEN_PREFIX = "stmx_live_";
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BODY_LENGTH = 43;
const DEMO_BUSINESS_NUMBER = "9999999901";
/** scripts/register-demo-brand.mjs 가 넣는 가상 번호. 브랜드 이름이 바뀌어도 그대로다. */
const DEMO_NAVER_BRAND_ID = 999999901;

function toBase62(bytes) {
  let n = BigInt(`0x${Buffer.from(bytes).toString("hex") || "0"}`);
  let out = "";
  while (n > BigInt(0)) {
    out = BASE62[Number(n % BigInt(62))] + out;
    n /= BigInt(62);
  }
  return out.padStart(BODY_LENGTH, "0");
}

function issueToken() {
  const token = TOKEN_PREFIX + toBase62(randomBytes(32));
  return {
    token,
    token_hash: createHash("sha256").update(token, "utf8").digest("hex"),
    token_prefix: token.slice(0, TOKEN_PREFIX.length + 4),
    token_issued_at: new Date().toISOString(),
  };
}

function getOutPath() {
  const idx = process.argv.indexOf("--out");
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return process.env.DEMO_API_KEY_OUT || "";
}

async function main() {
  loadEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL 및 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.");
  }

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: brand, error: brandErr } = await db
    .from("brands")
    .select("id, display_name, slug, website_url")
    .eq("naver_brand_id", DEMO_NAVER_BRAND_ID)
    .maybeSingle();

  if (brandErr || !brand) {
    throw new Error(`시연 브랜드(naver_brand_id=${DEMO_NAVER_BRAND_ID})를 찾지 못했습니다: ${brandErr?.message ?? "not found"}`);
  }

  const issued = issueToken();

  const { data: existing, error: findErr } = await db
    .from("business_user")
    .select("id, business_name, business_number, brand_id, status")
    .or(`brand_id.eq.${brand.id},business_number.eq.${DEMO_BUSINESS_NUMBER}`)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();

  if (findErr) {
    throw new Error(`business_user 조회 실패: ${findErr.message}`);
  }

  let businessUserId;
  if (existing) {
    const { data: updated, error: updErr } = await db
      .from("business_user")
      .update({
        brand_id: brand.id,
        status: "active",
        contact_email: "demo-brand@stmx.kr",
        token_hash: issued.token_hash,
        token_prefix: issued.token_prefix,
        token_issued_at: issued.token_issued_at,
        token_last_used_at: null,
      })
      .eq("id", existing.id)
      .select("id, business_name, brand_id, status, token_prefix")
      .single();
    if (updErr) throw new Error(`business_user 갱신 실패: ${updErr.message}`);
    businessUserId = updated.id;
    console.log(
      `✓ 기존 business_user 갱신 완료: id=${updated.id}, brand_id=${updated.brand_id}, prefix=${updated.token_prefix}`
    );
  } else {
    const { data: inserted, error: insErr } = await db
      .from("business_user")
      .insert({
        business_name: "STMX DEMO BRAND",
        business_number: DEMO_BUSINESS_NUMBER,
        contact_email: "demo-brand@stmx.kr",
        status: "active",
        brand_id: brand.id,
        token_hash: issued.token_hash,
        token_prefix: issued.token_prefix,
        token_issued_at: issued.token_issued_at,
        memo: "ShopMy 직연동 데모(stmx-brand) 전환 웹훅용 API 키",
      })
      .select("id, business_name, brand_id, status, token_prefix")
      .single();
    if (insErr) throw new Error(`business_user 생성 실패: ${insErr.message}`);
    businessUserId = inserted.id;
    console.log(
      `✓ 새 business_user 생성 완료: id=${inserted.id}, brand_id=${inserted.brand_id}, prefix=${inserted.token_prefix}`
    );
  }

  const outPath = getOutPath();
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, issued.token, { encoding: "utf8", mode: 0o600 });
    console.log(`✓ API 키를 파일에 저장했습니다: ${outPath} (business_user_id=${businessUserId})`);
  } else {
    console.log(`✓ API 키 발급 완료 (prefix=${issued.token_prefix}, business_user_id=${businessUserId})`);
  }
}

main().catch((err) => {
  console.error(`실패: ${err.message}`);
  process.exit(1);
});
