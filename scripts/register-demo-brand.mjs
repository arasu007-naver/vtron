#!/usr/bin/env node
/**
 * ShopMy 비즈니스 모델 플로우 시연용 'ROSA.K' 브랜드(옛 이름 '데모') 등록 스크립트 (멱등).
 *
 *   node scripts/register-demo-brand.mjs
 *
 * supabase/migrations/0034_demo_brand_shopmy.sql 의 브랜드를 stmx-web 의
 * sqls/rename_demo_brand_to_rosak.sql 로 바꾼 이름에 맞춰 Supabase 에 직접 반영한다.
 * 브랜드 행은 이름이 아니라 가상 번호 naver_brand_id=999999901 로 찾으므로 이름을 바꾸기 전에 돌려도
 * 같은 행을 고친다. **0034 를 다시 실행하면 안 된다** — 옛 이름으로 새 행을 넣으려다 번호가 겹쳐 실패한다.
 * - public.brands: display_name='ROSA.K', slug='rosa-k', naver_brand_name='ROSA.K',
 *   aliases=DEMO_ALIASES
 * - brand_commission_rates · brand_subscriptions (테이블이 있을 때)
 * - brand_clothing_categories · brand_catalog_kinds · brand_catalog_categories · brand_catalog_models · products
 */

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./lib/naver-commerce.mjs";

const DEMO_NAVER_BRAND_ID = 999999901;
const DEMO_WEBSITE_URL = "https://brand.qoolla.com";
const DEFAULT_DEMO_PRODUCTS_JSON =
  "/Users/jaesung/.gemini/antigravity/brain/25d18fe6-5e3a-4c28-a270-be6ebd21673c/scratch/demo_products.json";

// 'ㄹㄴㅋㅇ' 는 초성 'ㄹㅅㅋㅇ' 의 오타까지 받으려고 넣은 별칭이다.
const DEMO_ALIASES = ["로사케이", "ROSAK", "ROSA K", "rosa.k", "rosak", "로사 케이", "ㄹㄴㅋㅇ"];

const CATEGORIES = [
  { id: "50000636", name: "여성가방", whole_category_name: "패션잡화>여성가방", clothing_kind: "etc" },
  { id: "50000656", name: "지갑/잡화", whole_category_name: "패션잡화>지갑/잡화", clothing_kind: "etc" },
];

function inferCategory(name) {
  if (/지갑|러기지택|케이스|카드|여권/.test(name)) {
    return CATEGORIES[1];
  }
  return CATEGORIES[0];
}

function loadDemoProducts() {
  const jsonPath = process.env.DEMO_PRODUCTS_JSON || DEFAULT_DEMO_PRODUCTS_JSON;
  const raw = JSON.parse(readFileSync(jsonPath, "utf8"));
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error(`demo_products.json 이 비어 있습니다: ${jsonPath}`);
  }
  return raw.map((item) => {
    const id = `DEMO-${String(item.no).padStart(3, "0")}`;
    const cat = inferCategory(String(item.name ?? ""));
    return {
      id,
      no: item.no,
      productNo: String(item.productNo ?? ""),
      category_id: cat.id,
      clothing_kind: cat.clothing_kind,
      name: String(item.name ?? ""),
      whole_category_name: cat.whole_category_name,
      catalog_url: `${DEMO_WEBSITE_URL}/shop/products/${id}`,
      naver_url: String(item.originalUrl ?? ""),
      sale_price: Number(item.finalPrice ?? item.instantDiscountPrice ?? item.regularPrice ?? 0),
      original_price: Number(item.regularPrice ?? 0),
    };
  });
}

const DEMO_PRODUCTS = loadDemoProducts();

const isMissingTable = (err) =>
  err && (err.code === "PGRST205" || err.code === "42P01" || /Could not find the table/i.test(err.message ?? ""));

async function main() {
  loadEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL 및 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.");
  }

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const now = new Date().toISOString();

  // 1) 기본 네이버 의류 카테고리 보장
  const catRes = await db.from("naver_categories").upsert(
    CATEGORIES.map((c) => ({ ...c, last: true })),
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (catRes.error && !isMissingTable(catRes.error)) {
    console.warn(`naver_categories 경고: ${catRes.error.message}`);
  }

  // 2) 'ROSA.K' 브랜드 등록 / 갱신
  const brandPayload = {
    display_name: "ROSA.K",
    aliases: DEMO_ALIASES,
    slug: "rosa-k",
    naver_brand_id: DEMO_NAVER_BRAND_ID,
    naver_brand_name: "ROSA.K",
    match_status: "manual",
    matched_query: "ROSA.K",
    is_active: true,
    source: "shopmy_demo",
    commerce_status: "active",
    affiliate_ready: true,
    default_commission_rate_bps: 1500,
    default_platform_cut_bps: 1800,
    preferred_style_codes: ["ECSM", "ICSM", "ETSM", "ITRM"],
    website_url: DEMO_WEBSITE_URL,
    contact_name: "STMX 데모 매니저",
    contact_email: "demo-brand@stmx.kr",
    commerce_notes: "ShopMy 비즈니스 모델 플로우 시연용 데모 브랜드",
    category_roots: ["패션잡화"],
    primary_category_id: "50000636",
    catalog_model_count: DEMO_PRODUCTS.length,
    clothing_kinds: ["etc"],
    clothing_model_count: DEMO_PRODUCTS.length,
    clothing_query: "ROSA.K",
    synced_at: now,
    clothing_synced_at: now,
    catalog_synced_at: now,
  };

  const { data: brand, error: brandErr } = await db
    .from("brands")
    .upsert(brandPayload, { onConflict: "naver_brand_id" })
    .select("id, display_name, slug, naver_brand_id, naver_brand_name, aliases, commerce_status, affiliate_ready, default_commission_rate_bps, default_platform_cut_bps, preferred_style_codes")
    .single();

  if (brandErr) {
    throw new Error(`brands 등록 실패: ${brandErr.message}`);
  }
  console.log(`✓ 브랜드 등록 완료: ${brand.display_name} (id=${brand.id}, slug=${brand.slug})`);
  console.log(`  별칭(aliases): ${brand.aliases.join(", ")}`);

  // 3) ShopMy 수수료율 (brand_commission_rates)
  const existingRate = await db
    .from("brand_commission_rates")
    .select("id")
    .eq("brand_id", brand.id)
    .is("category", null)
    .is("effective_to", null)
    .limit(1);
  if (!existingRate.error && (!existingRate.data || existingRate.data.length === 0)) {
    const insRate = await db.from("brand_commission_rates").insert({
      brand_id: brand.id,
      category: null,
      rate_bps: 1500,
      platform_cut_bps: 1800,
    });
    if (!insRate.error) console.log("✓ ShopMy 기본 수수료율(15.00%, 플랫폼 몫 18.00%) 등록 완료");
  } else if (existingRate.error && !isMissingTable(existingRate.error)) {
    console.warn(`brand_commission_rates 경고: ${existingRate.error.message}`);
  }

  // 4) ShopMy 브랜드 구독 (brand_subscriptions)
  const existingSub = await db
    .from("brand_subscriptions")
    .select("id, plan_code, status")
    .eq("brand_id", brand.id)
    .in("status", ["trial", "active", "past_due", "paused"])
    .limit(1);
  if (!existingSub.error && (!existingSub.data || existingSub.data.length === 0)) {
    const nextYear = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
    const insSub = await db.from("brand_subscriptions").insert({
      brand_id: brand.id,
      plan_code: "intro",
      plan_label: "ShopMy Demo (Intro)",
      status: "active",
      billing_period: "monthly",
      amount_cents: 39900,
      currency: "USD",
      gmv_fee_bps: 290,
      current_period_start: now,
      current_period_end: nextYear,
      notes: "ShopMy 비즈니스 모델 플로우 시연용 구독",
    });
    if (!insSub.error) console.log("✓ ShopMy 브랜드 구독(Intro / active / GMV 2.90%) 등록 완료");
  } else if (existingSub.error && !isMissingTable(existingSub.error)) {
    console.warn(`brand_subscriptions 경고: ${existingSub.error.message}`);
  }

  // 카테고리별 모델 수 집계
  const countByCat = new Map();
  for (const p of DEMO_PRODUCTS) {
    countByCat.set(p.category_id, (countByCat.get(p.category_id) ?? 0) + 1);
  }

  // 5) 브랜드 검색(/api/brand-search)용 brand_clothing_categories
  const bccRes = await db.from("brand_clothing_categories").upsert(
    CATEGORIES.map((c) => ({
      brand_id: brand.id,
      category_id: c.id,
      clothing_kind: c.clothing_kind,
      model_count: countByCat.get(c.id) ?? 0,
    })),
    { onConflict: "brand_id,category_id" }
  );
  if (bccRes.error && !isMissingTable(bccRes.error)) {
    console.warn(`brand_clothing_categories 경고: ${bccRes.error.message}`);
  }

  // 6) 착장 상품 검색(/api/product-search-v2)용 카탈로그 계층 (kinds → categories → models)
  const kindsRes = await db.from("brand_catalog_kinds").upsert(
    [
      {
        brand_id: brand.id,
        clothing_kind: "etc",
        label: "기타",
        naver_brand_id: DEMO_NAVER_BRAND_ID,
        category_count: CATEGORIES.length,
        model_count: DEMO_PRODUCTS.length,
        search_names: ["ROSA.K", "로사케이"],
        source: "shopmy_demo",
        synced_at: now,
      },
    ],
    { onConflict: "brand_id,clothing_kind" }
  );
  if (kindsRes.error && !isMissingTable(kindsRes.error)) {
    throw new Error(`brand_catalog_kinds 등록 실패: ${kindsRes.error.message}`);
  }

  const catsRes = await db.from("brand_catalog_categories").upsert(
    CATEGORIES.map((c) => ({
      brand_id: brand.id,
      category_id: c.id,
      clothing_kind: c.clothing_kind,
      whole_category_name: c.whole_category_name,
      model_count: countByCat.get(c.id) ?? 0,
      synced_at: now,
    })),
    { onConflict: "brand_id,category_id" }
  );
  if (catsRes.error && !isMissingTable(catsRes.error)) {
    throw new Error(`brand_catalog_categories 등록 실패: ${catsRes.error.message}`);
  }

  const modelsRes = await db.from("brand_catalog_models").upsert(
    DEMO_PRODUCTS.map((p) => ({
      id: p.id,
      brand_id: brand.id,
      category_id: p.category_id,
      clothing_kind: p.clothing_kind,
      name: p.name,
      naver_brand_id: DEMO_NAVER_BRAND_ID,
      naver_brand_name: "ROSA.K",
      whole_category_name: p.whole_category_name,
      catalog_url: p.catalog_url,
      synced_at: now,
    })),
    { onConflict: "id" }
  );
  if (modelsRes.error && !isMissingTable(modelsRes.error)) {
    throw new Error(`brand_catalog_models 등록 실패: ${modelsRes.error.message}`);
  }
  console.log(
    `✓ 카탈로그 시연 상품 ${DEMO_PRODUCTS.length}건 등록 완료 (${DEMO_PRODUCTS[0].id} ~ ${DEMO_PRODUCTS[DEMO_PRODUCTS.length - 1].id})`
  );

  // 7) 상품 마스터(products) 가격 · 네이버 원본 URL 연결 (stmx-web 의 products_naver_url_check 충족)
  const prodRes = await db.from("products").upsert(
    DEMO_PRODUCTS.map((p) => ({
      brand_name: "ROSA.K",
      name: p.name,
      sale_price: p.sale_price,
      original_price: p.original_price,
      naver_url: p.naver_url,
      naver_product_id: p.id,
    })),
    { onConflict: "naver_product_id" }
  );
  if (!prodRes.error) {
    console.log(`✓ 상품 마스터(products) ${DEMO_PRODUCTS.length}건 동기화 완료`);
  } else if (!isMissingTable(prodRes.error)) {
    throw new Error(`products 동기화 실패: ${prodRes.error.message}`);
  }
}

main().catch((err) => {
  console.error(`실패: ${err.message}`);
  process.exit(1);
});
