import "server-only";
import { randomUUID } from "node:crypto";
import { getAdminSupabase } from "@/lib/supabase/server";
import { API_CALL_LOG_TABLE } from "@/lib/business-user/api-call";
import { ITEMS_TABLE } from "./jobs";
import { WEBHOOK_EVENT, backoffMs, jobSummary, signWebhook } from "./webhook-core";

/**
 * 작업 완료 웹훅 발송 (0032, docs/specs/15.md).
 * claim_api_call_webhooks 로 끝난 작업을 꺼내(skip locked) 업체 웹훅 URL 로 POST 한다. 던지지 않는다.
 */

const TIMEOUT_MS = 10_000;
const LEASE_SECONDS = 60;
const CLAIM_LIMIT = 20;
const MAX_BODY_READ = 1024;
const PAGE = 1000;

const maxAttempts = () => Math.max(1, Math.trunc(Number(process.env.STYLE_ID_WEBHOOK_MAX_ATTEMPTS)) || 6);

interface LogRow {
  id: string;
  business_user_id: string | null;
  job_status: string;
  item_total: number;
  created_at: string;
  finished_at: string | null;
  webhook_url: string | null;
  webhook_attempts: number;
}

export interface WebhookDeliverResult {
  sent: number;
  retried: number;
  failed: number;
  skipped: number;
}

async function itemsOf(callId: string) {
  const db = getAdminSupabase();
  const out: { status: string; style_id: string[] | null }[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db
      .from(ITEMS_TABLE)
      .select("status, style_id")
      .eq("call_id", callId)
      .order("seq")
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(`상품 조회 실패: ${error.message}`);
    out.push(...((data ?? []) as typeof out));
    if ((data ?? []).length < PAGE) break;
  }
  return out;
}

async function readCapped(res: Response): Promise<string> {
  try {
    const reader = res.body?.getReader();
    if (!reader) return "";
    let got = 0;
    const chunks: Uint8Array[] = [];
    while (got < MAX_BODY_READ) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      got += value.length;
    }
    await reader.cancel().catch(() => {});
    return Buffer.concat(chunks).subarray(0, MAX_BODY_READ).toString("utf8");
  } catch {
    return "";
  }
}

async function deliverOne(job: LogRow): Promise<keyof WebhookDeliverResult> {
  const db = getAdminSupabase();
  const update = async (fields: Record<string, unknown>) => {
    const { error } = await db.from(API_CALL_LOG_TABLE).update(fields).eq("id", job.id);
    if (error) console.error(`[style-id-webhook] ${job.id} 상태 저장 실패:`, error.message);
  };

  const { data: biz } = job.business_user_id
    ? await db
        .from("business_user")
        .select("status, deleted_at, webhook_secret")
        .eq("id", job.business_user_id)
        .maybeSingle()
    : { data: null };
  if (!biz || biz.deleted_at || biz.status !== "active" || !biz.webhook_secret || !job.webhook_url) {
    await update({ webhook_status: "skipped", webhook_next_at: null, webhook_last_error: "업체가 없거나 활성이 아니거나 secret 이 없습니다." });
    return "skipped";
  }

  const summary = jobSummary(job.item_total, await itemsOf(job.id));
  const rawBody = JSON.stringify({
    event: WEBHOOK_EVENT,
    job_id: job.id,
    status: job.job_status,
    ...summary,
    created_at: job.created_at,
    finished_at: job.finished_at,
    result_url: `/api/v1/style-id/jobs/${job.id}`,
    stream_url: `/api/v1/job-stream/${job.id}`,
  });
  const timestamp = Math.floor(Date.now() / 1000);

  let failure: string | null = null;
  try {
    const res = await fetch(job.webhook_url, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "STMX-Webhook/1",
        "X-STMX-Event": WEBHOOK_EVENT,
        "X-STMX-Delivery": randomUUID(),
        "X-STMX-Timestamp": String(timestamp),
        "X-STMX-Signature": signWebhook(biz.webhook_secret, timestamp, rawBody),
      },
      body: rawBody,
    });
    const text = await readCapped(res);
    if (res.status < 200 || res.status >= 300) failure = `HTTP ${res.status} ${text}`.trim();
  } catch (e) {
    failure = e instanceof Error ? (e.name === "TimeoutError" ? "타임아웃(10초)" : e.message) : String(e);
  }

  if (!failure) {
    await update({ webhook_status: "sent", webhook_sent_at: new Date().toISOString(), webhook_last_error: null, webhook_next_at: null });
    return "sent";
  }
  const lastError = failure.slice(0, 500);
  if (job.webhook_attempts < maxAttempts()) {
    await update({
      webhook_status: "pending",
      webhook_next_at: new Date(Date.now() + backoffMs(job.webhook_attempts)).toISOString(),
      webhook_last_error: lastError,
    });
    return "retried";
  }
  await update({ webhook_status: "failed", webhook_next_at: null, webhook_last_error: lastError });
  return "failed";
}

/** 발송 대상을 꺼내 보낸다 — budgetMs 가 다 되면 멈춘다. 던지지 않는다 */
export async function deliverJobWebhooks({ budgetMs }: { budgetMs: number }): Promise<WebhookDeliverResult> {
  const result: WebhookDeliverResult = { sent: 0, retried: 0, failed: 0, skipped: 0 };
  const deadline = Date.now() + budgetMs;
  try {
    while (deadline - Date.now() > TIMEOUT_MS + 2_000) {
      const { data, error } = await getAdminSupabase().rpc("claim_api_call_webhooks", {
        p_limit: CLAIM_LIMIT,
        p_lease_seconds: LEASE_SECONDS,
      });
      if (error) {
        console.error("[style-id-webhook] claim 실패:", error.message);
        break;
      }
      const jobs = (data ?? []) as LogRow[];
      if (!jobs.length) break;
      await Promise.all(
        jobs.map((j) =>
          deliverOne(j)
            .then((k) => void result[k]++)
            .catch((e) => console.error(`[style-id-webhook] ${j.id} 발송 오류:`, e instanceof Error ? e.message : String(e)))
        )
      );
    }
  } catch (e) {
    console.error("[style-id-webhook] 오류:", e instanceof Error ? e.message : String(e));
  }
  return result;
}
