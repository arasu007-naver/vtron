/**
 * 외부 API 크레딧 소진 판별 — 서버 의존이 없는 순수 모듈 (테스트 · style-ex 쪽에서도 쓴다).
 *
 * 크레딧(선불 잔액 · 월 지출 한도)이 다 되면 다시 시도해도 성공하지 않는다. 이때 대량 Style ID 큐는
 * 다음 단계(다른 모델로 폴백 · 실패 처리)로 넘어가지 않고 멈춘다 — lib/style-id-api/service-halt.ts.
 * 일시적인 분당 한도(rate limit 429)는 여기에 넣지 않는다 — 그것은 기존대로 잠시 뒤 다시 시도한다.
 */

export type CreditProvider = "gemini" | "anthropic" | "jev";

export const PROVIDER_LABEL: Record<CreditProvider, string> = {
  gemini: "Gemini API",
  anthropic: "Anthropic(Claude) API",
  jev: "JEV(TypeSafe AI) API",
};

/** 업체 · 화면에 보이는 문구 */
export const MAINTENANCE_MESSAGE = "서버 점검 중";

export class CreditExhaustedError extends Error {
  readonly provider: CreditProvider;
  readonly detail: string;
  constructor(provider: CreditProvider, detail: string) {
    super(`${PROVIDER_LABEL[provider]} 크레딧 소진: ${detail.slice(0, 300)}`);
    this.name = "CreditExhaustedError";
    this.provider = provider;
    this.detail = detail;
  }
}

export const isCreditExhaustedError = (e: unknown): e is CreditExhaustedError =>
  e instanceof CreditExhaustedError || (e as { name?: unknown } | null)?.name === "CreditExhaustedError";

const PATTERNS: Record<CreditProvider, RegExp> = {
  // 월 지출 한도 · 선불 크레딧 소진 · 무료 할당량 소진("You exceeded your current quota, please check your plan and billing")
  gemini: /spending cap|spend cap|prepa(id|yment)|credits? (are |is )?(depleted|exhausted)|billing|current quota/i,
  // "Your credit balance is too low to access the Anthropic API"
  anthropic: /credit balance|billing|purchase credits|payment required/i,
  jev: /credit|balance|insufficient|payment|billing|spend|quota exceeded|usage limit/i,
};

/** HTTP 상태 · 응답 본문으로 크레딧 소진인지 — 맞으면 CreditExhaustedError, 아니면 null */
export function detectCreditExhaustion(provider: CreditProvider, status: number | null | undefined, body: string): CreditExhaustedError | null {
  if (status === 402) return new CreditExhaustedError(provider, `HTTP 402 ${body}`);
  // 2xx · 5xx 는 크레딧 문제가 아니다 (5xx 는 서버 쪽 일시 오류)
  if (typeof status === "number" && (status < 400 || status >= 500)) return null;
  if (!PATTERNS[provider].test(body)) return null;
  return new CreditExhaustedError(provider, `${status ? `HTTP ${status} ` : ""}${body}`);
}

/** SDK 오류(Anthropic APIError 등) — status · message 로 판별 */
export function creditErrorFrom(provider: CreditProvider, e: unknown): CreditExhaustedError | null {
  if (isCreditExhaustedError(e)) return e;
  const status = (e as { status?: unknown } | null)?.status;
  const message = e instanceof Error ? e.message : String(e);
  return detectCreditExhaustion(provider, typeof status === "number" ? status : null, message);
}

/**
 * 이 프로세스에서 마지막으로 본 크레딧 소진 — 관찰 엔진처럼 오류를 삼켜 결과 객체로 바꾸는 호출부에서도
 * 워커가 원인을 알 수 있게 남겨 둔다. at 은 Date.now().
 */
let last: { error: CreditExhaustedError; at: number } | null = null;

export function noteCreditExhausted(error: CreditExhaustedError) {
  last = { error, at: Date.now() };
}

/** since(Date.now()) 이후에 남은 크레딧 소진 */
export function creditExhaustedSince(since: number): CreditExhaustedError | null {
  return last && last.at >= since ? last.error : null;
}
