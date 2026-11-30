-- service_halt — 외부 API(Gemini · Anthropic · JEV) 크레딧이 소진돼 대량 Style ID 큐를 멈춘 상태 (lib/style-id-api/service-halt.ts)
--
-- 행이 있으면 "서버 점검 중"이다.
--   · 워커(lib/style-id-api/worker.ts)는 retry_at 전에는 큐를 돌리지 않는다. retry_at 이 지나면 한 번 시험해 보고,
--     상품 하나를 끝까지 처리하면 이 행을 지운다(해제). 또 소진이면 retry_at 을 다시 미룬다.
--   · 응답 스트림(/api/v1/job-stream/:id · 관리자 …/jobs/:jobId/stream)은 이 행이 있으면 event: maintenance 를 보낸다.
--   · 관리자 [재개](POST …/jobs/:jobId/resume)는 이 행을 지우고 큐를 바로 다시 돌린다.
-- 서버(service role)만 읽고 쓴다 — RLS 를 켜고 정책은 두지 않는다.

create table if not exists public.service_halt (
  scope      text        primary key default 'style_id',
  provider   text        not null,              -- gemini · anthropic · jev
  reason     text        not null,              -- 서버 쪽 사유 (응답 본문 일부)
  halted_at  timestamptz not null default now(),
  retry_at   timestamptz not null
);

alter table public.service_halt enable row level security;

comment on table public.service_halt is
  '외부 API 크레딧 소진으로 대량 Style ID 큐를 멈춘 상태. 행이 있으면 서버 점검 중 (lib/style-id-api/service-halt.ts)';
