#!/usr/bin/env node
/**
 * ShopMy 비즈니스 모델 플로우 시연용 '데모' 브랜드 등록 스크립트 (멱등).
 *
 *   node scripts/register-demo-brand.mjs
 *
 * supabase/migrations/0034_demo_brand_shopmy.sql 과 동일한 데이터를 Supabase 에 직접 반영한다:
 * - public.brands: display_name='데모', slug='demo', naver_brand_name='DEMO',
 *   aliases=['DEMO', 'demo', 'Demo', 'DM', 'dm', '데모브랜드', '데모 브랜드', 'DEMO BRAND', 'demo brand', 'STMX DEMO', 'stmx demo']
 * - brand_commission_rates · brand_subscriptions (테이블이 있을 때)
 * - brand_clothing_categories · brand_catalog_kinds · brand_catalog_categories · brand_catalog_models · products
 */

import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./lib/naver-commerce.mjs";

const DEMO_NAVER_BRAND_ID = 999999901;

const DEMO_ALIASES = [
  "DEMO",
  "demo",
  "Demo",
  "DM",
  "dm",
  "데모브랜드",
  "데모 브랜드",
  "DEMO BRAND",
  "demo brand",
  "STMX DEMO",
  "stmx demo",
];

const CATEGORIES = [
  { id: "50000804", name: "블라우스/셔츠", whole_category_name: "패션의류>여성의류>블라우스/셔츠", clothing_kind: "top" },
  { id: "50000809", name: "바지", whole_category_name: "패션의류>여성의류>바지", clothing_kind: "bottom" },
  { id: "50000812", name: "레깅스", whole_category_name: "패션의류>여성의류>레깅스", clothing_kind: "bottom" },
  { id: "50000807", name: "원피스", whole_category_name: "패션의류>여성의류>원피스", clothing_kind: "etc" },
  { id: "50000837", name: "재킷", whole_category_name: "패션의류>남성의류>아우터>재킷", clothing_kind: "etc" },
];

const DEMO_PRODUCTS = [
  {
    id: "DEMO-001",
    category_id: "50000804",
    clothing_kind: "top",
    name: "[DEMO] 릴렉스 실크 블라우스 셔츠",
    whole_category_name: "패션의류>여성의류>블라우스/셔츠",
    catalog_url: "https://search.shopping.naver.com/catalog/55053066880",
    image_url:
      "https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/a4a09620-f79a-46cf-989e-0196ac6cf3f3.jpg?v=1789705953",
    sale_price: 129000,
    original_price: 159000,
  },
  {
    id: "DEMO-002",
    category_id: "50000837",
    clothing_kind: "etc",
    name: "[DEMO] 오버사이즈 비데일 워크 자켓",
    whole_category_name: "패션의류>남성의류>아우터>재킷",
    catalog_url: "https://search.shopping.naver.com/catalog/57727594942",
    image_url:
      "https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/9cef4575-13bb-4031-9693-e66d478bf6e7.jpg?v=1789705029",
    sale_price: 289000,
    original_price: 340000,
  },
  {
    id: "DEMO-003",
    category_id: "50000807",
    clothing_kind: "etc",
    name: "[DEMO] 하운즈투스 벨트 미디 드레스",
    whole_category_name: "패션의류>여성의류>원피스",
    catalog_url: "https://search.shopping.naver.com/catalog/61474082396",
    image_url:
      "https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/307d637b-7a51-465a-a853-379411d66c7d.jpg?v=1789692378",
    sale_price: 340000,
    original_price: 390000,
  },
  {
    id: "DEMO-004",
    category_id: "50000809",
    clothing_kind: "bottom",
    name: "[DEMO] 테일러드 와이드 슬랙스 바지",
    whole_category_name: "패션의류>여성의류>바지",
    catalog_url: "https://search.shopping.naver.com/catalog/60542018973",
    image_url:
      "https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/acb86ce9-427b-4562-9b90-012d14c8a3b0.jpg?v=1789709219",
    sale_price: 159000,
    original_price: 189000,
  },
  {
    id: "DEMO-005",
    category_id: "50000812",
    clothing_kind: "bottom",
    name: "[DEMO] 크롭 레더 레깅스 팬츠",
    whole_category_name: "패션의류>여성의류>레깅스",
    catalog_url: "https://search.shopping.naver.com/catalog/59790496667",
    image_url:
      "https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/363983ff-c7de-438c-b8a4-557b81cb5bef.jpg?v=1789707266",
    sale_price: 119000,
    original_price: 149000,
  },
];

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

  // 2) '데모' 브랜드 등록 / 갱신
  const brandPayload = {
    display_name: "데모",
    aliases: DEMO_ALIASES,
    slug: "demo",
    naver_brand_id: DEMO_NAVER_BRAND_ID,
    naver_brand_name: "DEMO",
    match_status: "manual",
    matched_query: "DEMO",
    is_active: true,
    source: "shopmy_demo",
    commerce_status: "active",
    affiliate_ready: true,
    default_commission_rate_bps: 1500,
    default_platform_cut_bps: 1800,
    preferred_style_codes: ["ECSM", "ICSM", "ETSM", "ITRM"],
    website_url: "https://stmx.kr",
    contact_name: "STMX 데모 매니저",
    contact_email: "demo-brand@stmx.kr",
    commerce_notes: "ShopMy 비즈니스 모델 플로우 시연용 데모 브랜드",
    category_roots: ["패션의류"],
    primary_category_id: "50000837",
    catalog_model_count: DEMO_PRODUCTS.length,
    clothing_kinds: ["top", "bottom", "etc"],
    clothing_model_count: DEMO_PRODUCTS.length,
    clothing_query: "DEMO",
    synced_at: now,
    clothing_synced_at: now,
    catalog_synced_at: now,
  };

  const { data: brand, error: brandErr } = await db
    .from("brands")
    .upsert(brandPayload, { onConflict: "display_name" })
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

  // 5) 브랜드 검색(/api/brand-search)용 brand_clothing_categories
  const bccRes = await db.from("brand_clothing_categories").upsert(
    CATEGORIES.map((c) => ({
      brand_id: brand.id,
      category_id: c.id,
      clothing_kind: c.clothing_kind,
      model_count: 1,
    })),
    { onConflict: "brand_id,category_id" }
  );
  if (bccRes.error && !isMissingTable(bccRes.error)) {
    console.warn(`brand_clothing_categories 경고: ${bccRes.error.message}`);
  }

  // 6) 착장 상품 검색(/api/product-search-v2)용 카탈로그 계층 (kinds → categories → models)
  const kindsRes = await db.from("brand_catalog_kinds").upsert(
    [
      { brand_id: brand.id, clothing_kind: "top", label: "상의", naver_brand_id: DEMO_NAVER_BRAND_ID, category_count: 1, model_count: 1, search_names: ["데모", "DEMO", "demo"], source: "shopmy_demo", synced_at: now },
      { brand_id: brand.id, clothing_kind: "bottom", label: "하의", naver_brand_id: DEMO_NAVER_BRAND_ID, category_count: 2, model_count: 2, search_names: ["데모", "DEMO", "demo"], source: "shopmy_demo", synced_at: now },
      { brand_id: brand.id, clothing_kind: "etc", label: "기타", naver_brand_id: DEMO_NAVER_BRAND_ID, category_count: 2, model_count: 2, search_names: ["데모", "DEMO", "demo"], source: "shopmy_demo", synced_at: now },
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
      model_count: 1,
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
      naver_brand_name: "DEMO",
      whole_category_name: p.whole_category_name,
      catalog_url: p.catalog_url,
      synced_at: now,
    })),
    { onConflict: "id" }
  );
  if (modelsRes.error && !isMissingTable(modelsRes.error)) {
    throw new Error(`brand_catalog_models 등록 실패: ${modelsRes.error.message}`);
  }
  console.log(`✓ 카탈로그 시연 상품 ${DEMO_PRODUCTS.length}건 등록 완료 (DEMO-001 ~ DEMO-005)`);

  // 7) 상품 마스터(products) 사진 · 가격 연결
  const prodRes = await db.from("products").upsert(
    DEMO_PRODUCTS.map((p) => ({
      brand_name: "데모",
      name: p.name,
      sale_price: p.sale_price,
      original_price: p.original_price,
      image_url: p.image_url,
      naver_url: p.catalog_url,
      naver_product_id: p.id,
    })),
    { onConflict: "naver_product_id" }
  );
  if (!prodRes.error) {
    console.log(`✓ 상품 마스터(products) ${DEMO_PRODUCTS.length}건 동기화 완료`);
  } else if (!isMissingTable(prodRes.error)) {
    console.warn(`products 경고: ${prodRes.error.message}`);
  }
}

main().catch((err) => {
  console.error(`실패: ${err.message}`);
  process.exit(1);
});
