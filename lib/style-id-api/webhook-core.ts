import { createHmac, randomBytes } from "node:crypto";

/** 웹훅 순수 로직 — 서명 · 백오프 · URL 검증 · secret 생성 (DB · 네트워크 없음) */

export const WEBHOOK_EVENT = "style_id.job.finished";
export const MAX_WEBHOOK_URL_LENGTH = 2048;
/** 1분, 5분, 15분, 1시간, 3시간 — 이후 시도는 마지막 값 */
export const BACKOFF_MS = [60_000, 300_000, 900_000, 3_600_000, 10_800_000];

export const newWebhookSecret = () => `whsec_${randomBytes(32).toString("hex")}`;

/** X-STMX-Signature 값 — sha256=<hex HMAC-SHA256(secret, "<timestamp>.<rawBody>")> */
export const signWebhook = (secret: string, timestamp: string | number, rawBody: string) =>
  `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")}`;

/** attempts = 방금 실패한 시도 횟수(1부터). 다음 시도까지 기다릴 ms (±10% 지터, random 0..1) */
export function backoffMs(attempts: number, random: number = Math.random()): number {
  const base = BACKOFF_MS[Math.min(Math.max(attempts, 1), BACKOFF_MS.length) - 1];
  return Math.round(base * (0.9 + 0.2 * random));
}

function privateIPv4(h: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/** 웹훅 URL 검증 — 문제가 있으면 사유, 없으면 null */
export function webhookUrlProblem(raw: string): string | null {
  if (raw.length > MAX_WEBHOOK_URL_LENGTH) return `웹훅 URL 은 ${MAX_WEBHOOK_URL_LENGTH}자 이하여야 합니다.`;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "웹훅 URL 형식이 올바르지 않습니다.";
  }
  if (u.protocol !== "https:") return "웹훅 URL 은 https:// 로 시작해야 합니다.";
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    privateIPv4(host) ||
    host === "::1" ||
    host === "::" ||
    /^f[cd][0-9a-f]{2}:/.test(host) ||
    /^fe80:/.test(host) ||
    /^::ffff:/.test(host)
  ) {
    return "웹훅 URL 의 호스트가 올바르지 않습니다 (localhost · 사설 IP 불가).";
  }
  return null;
}

export interface WebhookSummary {
  total: number;
  style_id_count: number;
  error_count: number;
}

/** 웹훅 body · done 이벤트에 쓰는 요약 */
export const jobSummary = (
  total: number,
  items: { status: string; style_id: string[] | null }[]
): WebhookSummary => ({
  total,
  style_id_count: items.filter((i) => i.status === "done" && i.style_id?.some((s) => s && s.trim())).length,
  error_count: items.filter((i) => i.status === "failed").length,
});
