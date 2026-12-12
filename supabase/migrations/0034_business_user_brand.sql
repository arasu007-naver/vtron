-- 업체 API 키 ↔ 브랜드 연결 (docs/specs/47.md) — 여러 번 실행해도 된다.

alter table public.business_user
  add column if not exists brand_id uuid references public.brands (id) on delete set null;

create index if not exists business_user_brand_idx
  on public.business_user (brand_id);

comment on column public.business_user.brand_id is
  '이 업체 API 키가 전환을 보고할 수 있는 브랜드';
