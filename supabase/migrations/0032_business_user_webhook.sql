-- 대량 Style ID 작업 완료 웹훅 (docs/specs/15.md) — 여러 번 실행해도 된다.

alter table public.business_user
  add column if not exists webhook_url text,
  add column if not exists webhook_secret text,
  add column if not exists webhook_updated_at timestamptz;

alter table public.api_call_log
  add column if not exists webhook_url text,
  add column if not exists webhook_status text,
  add column if not exists webhook_attempts int not null default 0,
  add column if not exists webhook_next_at timestamptz,
  add column if not exists webhook_last_error text,
  add column if not exists webhook_sent_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'api_call_log_webhook_status_check') then
    alter table public.api_call_log
      add constraint api_call_log_webhook_status_check
      check (webhook_status is null or webhook_status in ('pending', 'sending', 'sent', 'failed', 'skipped'));
  end if;
end $$;

create index if not exists api_call_log_webhook_due_idx
  on public.api_call_log (webhook_next_at)
  where webhook_status in ('pending', 'sending') and finished_at is not null;

-- 발송할 작업을 꺼낸다 — for update skip locked 로 여러 프로세스가 같은 작업을 두 번 보내지 않는다.
-- sending 은 lease(webhook_next_at) 가 지나면 다시 꺼낸다.
create or replace function public.claim_api_call_webhooks(p_limit int, p_lease_seconds int)
returns setof public.api_call_log
language plpgsql
as $$
begin
  return query
  with picked as (
    select l.id
      from public.api_call_log l
     where l.finished_at is not null
       and l.webhook_url is not null
       and (
         (l.webhook_status = 'pending' and (l.webhook_next_at is null or l.webhook_next_at <= now()))
         or (l.webhook_status = 'sending' and l.webhook_next_at < now())
       )
     order by l.webhook_next_at nulls first, l.finished_at
     limit greatest(p_limit, 1)
     for update skip locked
  )
  update public.api_call_log l
     set webhook_status   = 'sending',
         webhook_next_at  = now() + make_interval(secs => p_lease_seconds),
         webhook_attempts = l.webhook_attempts + 1
    from picked
   where l.id = picked.id
  returning l.*;
end;
$$;

revoke all on function public.claim_api_call_webhooks(int, int) from public, anon, authenticated;
