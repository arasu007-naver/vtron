import "server-only";
import { getAdminSupabase } from "@/lib/supabase/server";
import { PROVIDER_LABEL, type CreditExhaustedError, type CreditProvider } from "./credits-core";

/**
 * 서버 점검 상태 (public.service_halt, 0033) — 외부 API 크레딧이 소진되면 대량 Style ID 큐를 멈춘다.
 *
 *   haltService(err)   크레딧 소진을 감지한 곳(워커)이 부른다 — 오류 로그를 남기고 행을 쓴다(retry_at = 지금 + 재시험 간격)
 *   getServiceHalt()   워커 · 응답 스트림이 본다 — 행이 있으면 "서버 점검 중"
 *   clearServiceHalt() 상품 하나를 끝까지 처리했거나 관리자가 재개하면 지운다
 *
 * 0033 을 실행하지 않았으면 이 프로세스 안에서만 기억한다(다른 프로세스 · 스트림은 모른다) — 경고만 한다.
 * 재시험 간격은 STYLE_ID_HALT_RETRY_MINUTES (기본 30분).
 */

const TABLE = "service_halt";
const SCOPE = "style_id";
const CACHE_MS = 3_000;

export interface ServiceHalt {
  provider: CreditProvider;
  reason: string;
  halted_at: string;
  retry_at: string;
}

const retryMinutes = () => {
  const n = Number(process.env.STYLE_ID_HALT_RETRY_MINUTES);
  return Number.isFinite(n) && n > 0 ? n : 30;
};

let local: ServiceHalt | null = null;
let cache: { at: number; value: ServiceHalt | null } | null = null;
let tableMissingWarned = false;

const warnTable = (message: string) => {
  if (tableMissingWarned) return;
  tableMissingWarned = true;
  console.warn(`[service-halt] service_halt 를 쓰지 못했습니다 (0033 을 실행했는지 확인) — 이 프로세스 안에서만 기억합니다: ${message}`);
};

export async function getServiceHalt({ fresh = false }: { fresh?: boolean } = {}): Promise<ServiceHalt | null> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const { data, error } = await getAdminSupabase()
    .from(TABLE)
    .select("provider, reason, halted_at, retry_at")
    .eq("scope", SCOPE)
    .maybeSingle();
  if (error) {
    warnTable(error.message);
    return local;
  }
  const value = (data as ServiceHalt | null) ?? null;
  cache = { at: Date.now(), value };
  return value;
}

/** 지금 큐를 돌려도 되는지 — 점검 중이 아니거나 재시험 시각이 지났으면 true */
export const mayRunQueue = (halt: ServiceHalt | null) => !halt || Date.parse(halt.retry_at) <= Date.now();

export async function haltService(err: CreditExhaustedError): Promise<ServiceHalt> {
  const now = new Date();
  const halt: ServiceHalt = {
    provider: err.provider,
    reason: err.detail.slice(0, 2000),
    halted_at: local?.halted_at ?? now.toISOString(),
    retry_at: new Date(now.getTime() + retryMinutes() * 60_000).toISOString(),
  };
  console.error(
    `[service-halt] ${PROVIDER_LABEL[err.provider]} 크레딧 소진 — 대량 Style ID 큐를 멈춥니다(서버 점검 중). ` +
      `${retryMinutes()}분 뒤(${halt.retry_at}) 다시 시험합니다. 사유: ${err.detail.slice(0, 500)}`
  );
  local = halt;
  const { data: prev } = await getAdminSupabase().from(TABLE).select("halted_at").eq("scope", SCOPE).maybeSingle();
  const { error } = await getAdminSupabase()
    .from(TABLE)
    .upsert({ scope: SCOPE, ...halt, halted_at: (prev as { halted_at?: string } | null)?.halted_at ?? halt.halted_at });
  if (error) warnTable(error.message);
  cache = { at: Date.now(), value: halt };
  return halt;
}

export async function clearServiceHalt(why: string) {
  const had = local ?? (await getServiceHalt({ fresh: true }));
  local = null;
  cache = { at: Date.now(), value: null };
  const { error } = await getAdminSupabase().from(TABLE).delete().eq("scope", SCOPE);
  if (error) warnTable(error.message);
  if (had) console.info(`[service-halt] 서버 점검 해제 (${why}) — ${PROVIDER_LABEL[had.provider]} 크레딧 소진으로 ${had.halted_at} 부터 멈춰 있었습니다.`);
}
