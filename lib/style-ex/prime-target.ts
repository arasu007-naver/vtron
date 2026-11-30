import "server-only";
import type { ProductContext } from "./product-context";
import { detectCreditExhaustion, isCreditExhaustedError, noteCreditExhausted } from "@/lib/style-id-api/credits-core";
import {
  PRIME_TARGET_CATEGORIES,
  PRIME_TARGET_CRITERIA,
  PRIME_TARGET_INSTRUCTIONS,
  isPrimeTargetCategory,
  type PrimeTargetCategory,
} from "./prime-target-criteria";

/**
 * 대표 의복(PRIME TARGET) 확정 — 상품 정보(상품명 · 카테고리)를 JEV(TypeSafe AI 의 결정 모델)에 넘겨
 * 관찰 프롬프트의 의복 카테고리 10개 중 하나로 정한다. 관찰 프롬프트는 대표 의복을 고르지 않고 그 의복만 관찰한다.
 *
 *   POST https://api.typesafe.ai/v1/systemone   (Authorization: Bearer TYPESAFE_API_KEY 또는 TYPESAFE_AI_API_KEY)
 *   질문 하나(choice) — 선택지 = 10 카테고리 + SUIT_SET · NOT_DETERMINABLE. 이 둘이나 confidence 가 낮으면 확정하지 않는다(null)
 *   → 관찰 프롬프트가 지금처럼 이미지에서 대표 의복을 고른다.
 *
 * 카테고리 · 경계 규칙은 관찰 프롬프트(item 활성 버전)의 [CANONICAL CATEGORIES] · 카테고리 라우팅 규칙과 같다.
 * /style-ex 에서만 쓴다 — /full-style-ex 는 착장의 모든 물체를 관찰 · 채점하므로 고를 대표 의복이 없다.
 */

export { PRIME_TARGET_CATEGORIES, isPrimeTargetCategory };
export type { PrimeTargetCategory };

const ENDPOINT = "https://api.typesafe.ai/v1/systemone";
const TIMEOUT_MS = 15_000;
/** 이보다 낮은 confidence 는 확정하지 않는다 — 관찰 프롬프트가 이미지로 고른다 */
const DEFAULT_MIN_CONFIDENCE = 0.6;

/** 키 — TYPESAFE_API_KEY, 없으면 TYPESAFE_AI_API_KEY (typesafe.ai 공식 SDK 가 쓰는 이름) */
export const jevApiKey = () =>
  process.env.TYPESAFE_API_KEY?.trim() || process.env.TYPESAFE_AI_API_KEY?.trim() || null;
const jevModel = () => process.env.JEV_MODEL?.trim() || "jev-latest";
const minConfidence = () => {
  const n = Number(process.env.PRIME_TARGET_MIN_CONFIDENCE);
  return Number.isFinite(n) && n > 0 && n <= 1 ? n : DEFAULT_MIN_CONFIDENCE;
};

/** 확정 결과 — category 가 null 이면 확정하지 않았다(이유는 reason) */
export interface PrimeTarget {
  category: PrimeTargetCategory | null;
  /** JEV 가 고른 선택지 (SUIT_SET · NOT_DETERMINABLE 포함). 호출하지 못했으면 null */
  choice: string | null;
  confidence: number | null;
  probabilities: Record<string, number> | null;
  /** 응답의 모델 버전 (예: jev-1.13.0) */
  model: string | null;
  /** 확정하지 않은 이유 — 확정했으면 null */
  reason: string | null;
  ms: number;
}

interface JevResponse {
  model?: string;
  answers?: Record<string, { type?: string; choice?: string; probabilities?: Record<string, number>; confidence?: number }>;
}

/**
 * 상품 정보 → 대표 의복. 키가 없거나 JEV 가 실패해도 던지지 않는다 (category null + reason).
 * 단 throwOnCreditExhausted 면 JEV 크레딧 소진(CreditExhaustedError)만은 던진다 — 대량 작업 워커가 멈추도록.
 */
export async function resolvePrimeTarget(
  { name, category }: ProductContext,
  { throwOnCreditExhausted = false }: { throwOnCreditExhausted?: boolean } = {}
): Promise<PrimeTarget> {
  const started = performance.now();
  const none = (reason: string, part: Partial<PrimeTarget> = {}): PrimeTarget => ({
    category: null,
    choice: null,
    confidence: null,
    probabilities: null,
    model: null,
    ...part,
    reason,
    ms: Math.round(performance.now() - started),
  });

  const key = jevApiKey();
  if (!key) return none("TYPESAFE_API_KEY(또는 TYPESAFE_AI_API_KEY)가 없어 JEV 를 부르지 않았습니다.");

  let data: JevResponse;
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: jevModel(),
        state: `product name: ${name.slice(0, 200)}\ncategory: ${category?.slice(0, 200) || "(unknown)"}`,
        questions: { prime_target: { type: "choice", instructions: PRIME_TARGET_INSTRUCTIONS, criteria: PRIME_TARGET_CRITERIA } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const credit = detectCreditExhaustion("jev", res.status, body);
      if (credit) {
        noteCreditExhausted(credit);
        if (throwOnCreditExhausted) throw credit;
      }
      return none(`JEV 호출 실패 (HTTP ${res.status}): ${body.slice(0, 300)}`);
    }
    data = (await res.json()) as JevResponse;
  } catch (e) {
    if (isCreditExhaustedError(e)) throw e;
    return none(`JEV 호출 실패: ${e instanceof Error ? e.message : String(e)}`);
  }

  const answer = data.answers?.prime_target;
  const got = {
    choice: answer?.choice ?? null,
    confidence: typeof answer?.confidence === "number" ? answer.confidence : null,
    probabilities: answer?.probabilities ?? null,
    model: data.model ?? null,
  };
  console.info(`[prime-target] JEV ${got.model ?? "?"} — "${name.slice(0, 60)}" → ${got.choice ?? "?"} (confidence ${got.confidence ?? "?"})`);
  if (!isPrimeTargetCategory(got.choice)) {
    return none(got.choice ? `JEV 답이 ${got.choice} 입니다 — 단일 의복이 아닙니다.` : "JEV 응답에 답이 없습니다.", got);
  }
  if (got.confidence !== null && got.confidence < minConfidence()) {
    return none(`JEV confidence ${got.confidence.toFixed(2)} 가 기준 ${minConfidence()} 보다 낮습니다.`, got);
  }
  return { ...got, category: got.choice, reason: null, ms: Math.round(performance.now() - started) };
}
