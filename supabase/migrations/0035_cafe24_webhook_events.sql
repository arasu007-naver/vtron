-- Cafe24 주문 웹훅 수신 기록 — 여러 번 실행해도 된다.
-- POST /api/webhooks/cafe24/orders 가 주문 접수(90023) · 입금상태 변경(90025) 을 한 건씩 쌓는다.
-- 구매자 이름 · 연락처 · 이메일 · 회원 id · 계좌번호는 저장하지 않는다.

create table if not exists public.cafe24_webhook_events (
  id                    uuid primary key default gen_random_uuid(),
  -- X-Trace-ID. Cafe24 개발자센터 웹훅 로그에서 같은 값으로 찾는다
  trace_id              text,
  event_no              integer     not null,
  event_code            text,
  mall_id               text        not null,
  shop_no               text        not null default '1',
  order_id              text        not null,
  paid                  boolean,
  ordered_at            timestamptz,
  paid_at               timestamptz,
  currency              text,
  order_price_amount    numeric,
  actual_payment_amount numeric,
  payment_method        text,
  product_codes         text[]      not null default '{}',
  received_at           timestamptz not null default now(),

  -- 같은 알림이 다시 와도 한 번만 남긴다
  unique (trace_id, event_no, mall_id, shop_no, order_id)
);

comment on table public.cafe24_webhook_events is
  'Cafe24 주문 웹훅 수신 기록(주문 접수 90023, 입금상태 변경 90025). 구매자 개인정보는 담지 않는다';

create index if not exists cafe24_webhook_events_order_idx
  on public.cafe24_webhook_events (mall_id, shop_no, order_id, received_at desc);

-- 서버 라우트는 service role 로 접근하므로 RLS 는 켜두되 정책은 두지 않는다.
alter table public.cafe24_webhook_events enable row level security;
