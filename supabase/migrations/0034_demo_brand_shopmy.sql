-- ShopMy 비즈니스 모델 플로우 시연용 '데모' 브랜드 및 검색 별칭 · 시연 상품 등록
--
-- 1) public.brands 에 '데모' 브랜드 등록 (ShopMy 제휴 활성 + 관련어/준말 'DEMO', 'demo', 'DM' 등)
-- 2) ShopMy 수수료율(brand_commission_rates) · 브랜드 구독(brand_subscriptions) 시연 기본값 연결
-- 3) 브랜드 검색(/api/brand-search) 및 착장 상품 검색(/api/product-search-v2 · search_catalog_products)에서
--    '데모', 'ㄷㅁ', 'DEMO', 'demo', 'DM' 등으로 브랜드와 시연 상품이 바로 검색되도록 카탈로그 계층 시드
--
-- 여러 번 실행해도 안전하다(멱등).

-- 1) 네이버 기본 의류 카테고리 보장 (0002 / 0004 기준) ------------------------------
insert into public.naver_categories (id, name, whole_category_name, last, clothing_kind)
values
  ('50000804', '블라우스/셔츠', '패션의류>여성의류>블라우스/셔츠', true, 'top'),
  ('50000809', '바지', '패션의류>여성의류>바지', true, 'bottom'),
  ('50000812', '레깅스', '패션의류>여성의류>레깅스', true, 'bottom'),
  ('50000807', '원피스', '패션의류>여성의류>원피스', true, 'etc'),
  ('50000837', '재킷', '패션의류>남성의류>아우터>재킷', true, 'etc')
on conflict (id) do nothing;

-- 2) '데모' 브랜드 등록 (0002 + 0004 + 0005 + 0008 컬럼) ---------------------------
insert into public.brands (
  display_name,
  aliases,
  slug,
  naver_brand_id,
  naver_brand_name,
  match_status,
  matched_query,
  is_active,
  source,
  commerce_status,
  affiliate_ready,
  default_commission_rate_bps,
  default_platform_cut_bps,
  preferred_style_codes,
  website_url,
  contact_name,
  contact_email,
  commerce_notes,
  category_roots,
  primary_category_id,
  catalog_model_count,
  clothing_kinds,
  clothing_model_count,
  clothing_query,
  synced_at,
  clothing_synced_at,
  catalog_synced_at
)
values (
  '데모',
  array['DEMO', 'demo', 'Demo', 'DM', 'dm', '데모브랜드', '데모 브랜드', 'DEMO BRAND', 'demo brand', 'STMX DEMO', 'stmx demo'],
  'demo',
  999999901,
  'DEMO',
  'manual',
  'DEMO',
  true,
  'shopmy_demo',
  'active',
  true,
  1500,
  1800,
  array['ECSM', 'ICSM', 'ETSM', 'ITRM'],
  'https://stmx.kr',
  'STMX 데모 매니저',
  'demo-brand@stmx.kr',
  'ShopMy 비즈니스 모델 플로우 시연용 데모 브랜드',
  array['패션의류'],
  '50000837',
  5,
  array['top', 'bottom', 'etc'],
  5,
  'DEMO',
  now(),
  now(),
  now()
)
on conflict (display_name) do update set
  aliases                     = excluded.aliases,
  slug                        = coalesce(public.brands.slug, excluded.slug),
  naver_brand_id              = coalesce(public.brands.naver_brand_id, excluded.naver_brand_id),
  naver_brand_name            = excluded.naver_brand_name,
  match_status                = excluded.match_status,
  matched_query               = excluded.matched_query,
  is_active                   = true,
  commerce_status             = 'active',
  affiliate_ready             = true,
  default_commission_rate_bps = coalesce(public.brands.default_commission_rate_bps, excluded.default_commission_rate_bps),
  default_platform_cut_bps    = coalesce(public.brands.default_platform_cut_bps, excluded.default_platform_cut_bps),
  preferred_style_codes       = case
                                  when cardinality(public.brands.preferred_style_codes) > 0 then public.brands.preferred_style_codes
                                  else excluded.preferred_style_codes
                                end,
  clothing_kinds              = excluded.clothing_kinds,
  clothing_model_count        = greatest(public.brands.clothing_model_count, excluded.clothing_model_count),
  catalog_model_count         = greatest(public.brands.catalog_model_count, excluded.catalog_model_count),
  clothing_query              = excluded.clothing_query,
  catalog_synced_at           = coalesce(public.brands.catalog_synced_at, now()),
  clothing_synced_at          = coalesce(public.brands.clothing_synced_at, now()),
  synced_at                   = now();

-- 3) ShopMy 수수료율 · 구독 · 브랜드 상품 검색 카탈로그 연결 ------------------------
do $$
declare
  v_brand_id uuid;
begin
  select id into v_brand_id from public.brands where display_name = '데모';
  if v_brand_id is null then
    raise exception '데모 브랜드 행을 찾지 못했습니다.';
  end if;

  -- 3-1) ShopMy 기본 수수료율 이력 (0008)
  if to_regclass('public.brand_commission_rates') is not null then
    if not exists (
      select 1 from public.brand_commission_rates
      where brand_id = v_brand_id and category is null and effective_to is null
    ) then
      insert into public.brand_commission_rates (brand_id, category, rate_bps, platform_cut_bps)
      values (v_brand_id, null, 1500, 1800);
    end if;
  end if;

  -- 3-2) ShopMy 브랜드 SaaS 구독 활성 행 (0009)
  if to_regclass('public.brand_subscriptions') is not null then
    if not exists (
      select 1 from public.brand_subscriptions
      where brand_id = v_brand_id and status in ('trial', 'active', 'past_due', 'paused')
    ) then
      insert into public.brand_subscriptions (
        brand_id, plan_code, plan_label, status, billing_period,
        amount_cents, currency, gmv_fee_bps,
        current_period_start, current_period_end, notes
      )
      values (
        v_brand_id, 'intro', 'ShopMy Demo (Intro)', 'active', 'monthly',
        39900, 'USD', 290,
        now(), now() + interval '1 year', 'ShopMy 비즈니스 모델 플로우 시연용 구독'
      );
    end if;
  end if;

  -- 3-3) 브랜드 검색(/api/brand-search) 노출용 옷 카테고리 집계 (0003 / 0004)
  if to_regclass('public.brand_clothing_categories') is not null then
    insert into public.brand_clothing_categories (brand_id, category_id, clothing_kind, model_count)
    values
      (v_brand_id, '50000804', 'top', 1),
      (v_brand_id, '50000809', 'bottom', 1),
      (v_brand_id, '50000812', 'bottom', 1),
      (v_brand_id, '50000807', 'etc', 1),
      (v_brand_id, '50000837', 'etc', 1)
    on conflict (brand_id, category_id) do update set
      clothing_kind = excluded.clothing_kind,
      model_count   = greatest(public.brand_clothing_categories.model_count, excluded.model_count);
  end if;

  -- 3-4) 내재화 카탈로그 계층 (0005 — /api/product-search-v2 · LOOX 착장 상품 검색용)
  if to_regclass('public.brand_catalog_kinds') is not null then
    insert into public.brand_catalog_kinds (
      brand_id, clothing_kind, label, naver_brand_id, category_count, model_count, search_names, source
    )
    values
      (v_brand_id, 'top', '상의', 999999901, 1, 1, array['데모', 'DEMO', 'demo'], 'shopmy_demo'),
      (v_brand_id, 'bottom', '하의', 999999901, 2, 2, array['데모', 'DEMO', 'demo'], 'shopmy_demo'),
      (v_brand_id, 'etc', '기타', 999999901, 2, 2, array['데모', 'DEMO', 'demo'], 'shopmy_demo')
    on conflict (brand_id, clothing_kind) do update set
      label          = excluded.label,
      category_count = greatest(public.brand_catalog_kinds.category_count, excluded.category_count),
      model_count    = greatest(public.brand_catalog_kinds.model_count, excluded.model_count),
      search_names   = excluded.search_names,
      synced_at      = now();
  end if;

  if to_regclass('public.brand_catalog_categories') is not null then
    insert into public.brand_catalog_categories (
      brand_id, category_id, clothing_kind, whole_category_name, model_count
    )
    values
      (v_brand_id, '50000804', 'top', '패션의류>여성의류>블라우스/셔츠', 1),
      (v_brand_id, '50000809', 'bottom', '패션의류>여성의류>바지', 1),
      (v_brand_id, '50000812', 'bottom', '패션의류>여성의류>레깅스', 1),
      (v_brand_id, '50000807', 'etc', '패션의류>여성의류>원피스', 1),
      (v_brand_id, '50000837', 'etc', '패션의류>남성의류>아우터>재킷', 1)
    on conflict (brand_id, category_id) do update set
      clothing_kind       = excluded.clothing_kind,
      whole_category_name = excluded.whole_category_name,
      model_count         = greatest(public.brand_catalog_categories.model_count, excluded.model_count),
      synced_at           = now();
  end if;

  if to_regclass('public.brand_catalog_models') is not null then
    insert into public.brand_catalog_models (
      id, brand_id, category_id, clothing_kind, name,
      naver_brand_id, naver_brand_name, whole_category_name, catalog_url
    )
    values
      ('DEMO-001', v_brand_id, '50000804', 'top', '[DEMO] 릴렉스 실크 블라우스 셔츠', 999999901, 'DEMO', '패션의류>여성의류>블라우스/셔츠', 'https://search.shopping.naver.com/catalog/55053066880'),
      ('DEMO-002', v_brand_id, '50000837', 'etc', '[DEMO] 오버사이즈 비데일 워크 자켓', 999999901, 'DEMO', '패션의류>남성의류>아우터>재킷', 'https://search.shopping.naver.com/catalog/57727594942'),
      ('DEMO-003', v_brand_id, '50000807', 'etc', '[DEMO] 하운즈투스 벨트 미디 드레스', 999999901, 'DEMO', '패션의류>여성의류>원피스', 'https://search.shopping.naver.com/catalog/61474082396'),
      ('DEMO-004', v_brand_id, '50000809', 'bottom', '[DEMO] 테일러드 와이드 슬랙스 바지', 999999901, 'DEMO', '패션의류>여성의류>바지', 'https://search.shopping.naver.com/catalog/60542018973'),
      ('DEMO-005', v_brand_id, '50000812', 'bottom', '[DEMO] 크롭 레더 레깅스 팬츠', 999999901, 'DEMO', '패션의류>여성의류>레깅스', 'https://search.shopping.naver.com/catalog/59790496667')
    on conflict (id) do update set
      brand_id            = excluded.brand_id,
      category_id         = excluded.category_id,
      clothing_kind       = excluded.clothing_kind,
      name                = excluded.name,
      naver_brand_id      = excluded.naver_brand_id,
      naver_brand_name    = excluded.naver_brand_name,
      whole_category_name = excluded.whole_category_name,
      catalog_url         = excluded.catalog_url,
      synced_at           = now();
  end if;

  -- 3-5) 상품 마스터(products) 사진·가격 연결 (존재하는 경우)
  if to_regclass('public.products') is not null then
    insert into public.products (
      brand_name, name, sale_price, original_price, image_url, naver_url, naver_product_id
    )
    values
      ('데모', '[DEMO] 릴렉스 실크 블라우스 셔츠', 129000, 159000, 'https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/a4a09620-f79a-46cf-989e-0196ac6cf3f3.jpg?v=1789705953', 'https://search.shopping.naver.com/catalog/55053066880', 'DEMO-001'),
      ('데모', '[DEMO] 오버사이즈 비데일 워크 자켓', 289000, 340000, 'https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/9cef4575-13bb-4031-9693-e66d478bf6e7.jpg?v=1789705029', 'https://search.shopping.naver.com/catalog/57727594942', 'DEMO-002'),
      ('데모', '[DEMO] 하운즈투스 벨트 미디 드레스', 340000, 390000, 'https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/307d637b-7a51-465a-a853-379411d66c7d.jpg?v=1789692378', 'https://search.shopping.naver.com/catalog/61474082396', 'DEMO-003'),
      ('데모', '[DEMO] 테일러드 와이드 슬랙스 바지', 159000, 189000, 'https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/acb86ce9-427b-4562-9b90-012d14c8a3b0.jpg?v=1789709219', 'https://search.shopping.naver.com/catalog/60542018973', 'DEMO-004'),
      ('데모', '[DEMO] 크롭 레더 레깅스 팬츠', 119000, 149000, 'https://ttcbqxmljloxaaqytxsm.supabase.co/storage/v1/object/public/product-images/products/363983ff-c7de-438c-b8a4-557b81cb5bef.jpg?v=1789707266', 'https://search.shopping.naver.com/catalog/59790496667', 'DEMO-005')
    on conflict (naver_product_id) do update set
      brand_name = excluded.brand_name,
      name       = excluded.name,
      image_url  = coalesce(public.products.image_url, excluded.image_url);
  end if;
end $$;
