import "server-only";
import { getAdminSupabase } from "@/lib/supabase/server";
import { anthropicApiKey } from "@/lib/style-ex/api-key";
import { resolvePrimeTarget, type PrimeTarget } from "@/lib/style-ex/prime-target";
import { saveApiJobProductStyle } from "@/lib/style-ex/product-style";
import { MAX_IMAGE_BYTES, runApiStyleId, sniffImage, type ApiStyleIdRun } from "./extract";
import { IMAGE_BUCKET, ITEMS_TABLE, removeImages, type PrimeGroup } from "./jobs";
import { deliverJobWebhooks } from "./webhook";
import { locatePrimeRegion, primeGarmentOf, primeRegionEnabled } from "./prime-region";
import { primeLocateInput, primeSaveNotes } from "./prime-region-core";
import { creditExhaustedSince, isCreditExhaustedError, MAINTENANCE_MESSAGE, type CreditExhaustedError } from "./credits-core";
import { clearServiceHalt, getServiceHalt, haltService, mayRunQueue } from "./service-halt";

/**
 * 대량 Style ID 큐 워커 — 작업마다 두 단계로 돈다 (0025).
 *
 *   ① 대표 의복 단계  작업의 모든 상품(status prime)을 PRIME_BATCH 개씩 꺼내(claim_api_call_prime_items) JEV 로 대표 의복을 정하고
 *                    그룹(found · not_found · no_product)과 함께 한꺼번에 남긴다(finish_api_call_primes) → queued
 *   ② 관찰 단계      작업 전체가 ①을 마친 뒤, 그룹마다 모아서(found → not_found → no_product) 하나씩 꺼내(claim_api_call_items)
 *                    정해 둔 대표 의복으로 관찰 · 판정하고 결과를 남긴다(finish_api_call_item). 여기서는 JEV 를 다시 부르지 않는다.
 *
 * 레인은 늘 ①을 먼저 한다 — 새 작업이 들어오면 관찰 중이던 레인도 그 작업의 대표 의복부터 정한다.
 *
 *   drainStyleIdQueue({ budgetMs })   STYLE_ID_JOB_CONCURRENCY 개 레인이 큐가 빌 때까지(또는 시간 예산까지) 돈다
 *
 * 부르는 곳 — 어디서 불러도 같은 행을 두 번 꺼내지 않는다(DB 의 for update skip locked):
 *   POST /api/v1/style-id/jobs 응답 뒤(after)         작업을 넣은 서버가 바로 돌기 시작한다
 *   POST · GET /api/internal/style-id-queue            크론 · 워커 스크립트(scripts/style-id-worker.mjs)가 부른다
 *
 * 한 프로세스에는 drain 이 하나만 돈다 — 돌고 있으면 새로 넣은 상품도 그 drain 이 꺼낸다.
 * 일시적 오류(사진 주소 응답 없음 · 5xx, Anthropic 429 · 5xx · 529)는 큐로 되돌려 다시 시도하고,
 * STYLE_ID_JOB_MAX_ATTEMPTS 번째도 실패하면 failed 로 닫는다.
 * 상품마다 근거(관찰 envelope · 판정 기록 · JEV 결정)도 그 행(observation · scoring · prime_target, 0024)에 남긴다.
 * 추출 결과(성공 · 판정 실패)는 product_style 에도 남긴다 (0029 — 작업 상품 하나에 한 행, target item).
 * 판정에 쓴 대표 의복의 사진 속 영역(prime_region, 0031)도 Vision 모델로 찾아 남긴다 — 화면이 사진 위에 박스로 그린다.
 *
 * 외부 API(Gemini · Anthropic · JEV) 크레딧이 소진되면(credits-core.ts) 다른 모델로 넘어가거나 실패로 닫지 않고 멈춘다:
 * 들고 있던 상품은 큐로 되돌리고(시도 횟수는 세지 않는다) 모든 레인을 세운 뒤 서버 점검 상태를 남긴다(service-halt.ts, 0033).
 * 점검 중에는 큐를 돌리지 않고, 재시험 시각이 지나면 레인 하나로 시험해 상품 하나를 끝내면 점검을 해제한다.
 * 응답 스트림은 그동안 "서버 점검 중"을 보낸다(job-stream.ts).
 */

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};
const CONCURRENCY = () => num(process.env.STYLE_ID_JOB_CONCURRENCY, 3);
const MAX_ATTEMPTS = () => num(process.env.STYLE_ID_JOB_MAX_ATTEMPTS, 3);
/** 상품 하나를 들고 있는 시간 — 이 안에 끝내지 못하면(워커가 죽음) 다른 워커가 다시 꺼낸다 */
const LEASE_SECONDS = 900;
/** 상품 하나에 드는 최대 시간 — 남은 예산이 이보다 적으면 새로 꺼내지 않는다 */
const ITEM_BUDGET_MS = 300_000;
const FETCH_TIMEOUT_MS = 20_000;
/** 대표 의복 단계 — 한 번에 꺼내는 상품 수 · 그 안에서 동시에 부르는 JEV 수 */
const PRIME_BATCH = () => num(process.env.STYLE_ID_PRIME_BATCH, 50);
const PRIME_CONCURRENCY = () => num(process.env.STYLE_ID_PRIME_CONCURRENCY, 8);
const PRIME_LEASE_SECONDS = 300;

type Obj = Record<string, unknown>;

interface ClaimedItem {
  id: string;
  call_id: string;
  business_user_id: string | null;
  seq: number;
  ref: string | null;
  product: Obj;
  image_url: string | null;
  image_path: string | null;
  attempts: number;
  prime_target: PrimeTarget | null;
  prime_group: PrimeGroup | null;
}

/** 다시 시도할 오류 */
class RetryableError extends Error {}
/** 상품 탓 — 다시 시도하지 않는다 */
class ItemError extends Error {
  constructor(
    readonly publicMessage: string,
    detail?: string
  ) {
    super(detail ?? publicMessage);
  }
}

async function loadImage(it: ClaimedItem): Promise<Buffer> {
  if (it.image_path) {
    const { data, error } = await getAdminSupabase().storage.from(IMAGE_BUCKET).download(it.image_path);
    if (error || !data) throw new RetryableError(`사진을 버킷에서 읽지 못했습니다: ${error?.message ?? "없음"}`);
    return Buffer.from(await data.arrayBuffer());
  }
  let res: Response;
  try {
    res = await fetch(it.image_url!, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: "follow" });
  } catch (e) {
    throw new RetryableError(`사진을 받지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (res.status >= 500 || res.status === 429) throw new RetryableError(`사진 주소가 HTTP ${res.status} 를 줬습니다.`);
  if (!res.ok) throw new ItemError(`image_url 이 HTTP ${res.status} 를 줬습니다.`);
  const length = Number(res.headers.get("content-length"));
  if (length > MAX_IMAGE_BYTES) throw new ItemError("이미지는 5MB 이하만 지원합니다.");
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new ItemError("이미지는 5MB 이하만 지원합니다.");
  return bytes;
}

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, 200) : "");

/** Anthropic SDK 의 APIError — status 로 일시적 오류를 가린다 */
const isTransient = (e: unknown) => {
  const status = (e as { status?: unknown })?.status;
  return typeof status === "number" ? status === 408 || status === 429 || status >= 500 : /ECONNRESET|ETIMEDOUT|fetch failed|overloaded/i.test(String(e));
};

/**
 * 근거(관찰 · 판정 기록 · JEV 결정)를 그 행에 남긴다 (0024). 결과(finish)보다 먼저 — 그 행을 아직 이 워커가 들고 있을 때.
 * 0024 전이면 열이 없어 남기지 못한다 — 경고만 하고 결과는 그대로 남긴다.
 */
async function saveEvidence(it: ClaimedItem, evidence: ApiStyleIdRun["evidence"]) {
  const { error } = await getAdminSupabase()
    .from(ITEMS_TABLE)
    .update({ observation: evidence.observation, scoring: evidence.scoring, prime_target: evidence.primeTarget })
    .eq("id", it.id)
    .eq("status", "running");
  if (error) console.warn(`[style-id-jobs] ${it.call_id}#${it.seq} 근거 저장 실패 (0024 를 실행했는지 확인):`, error.message);
}

/**
 * 대표 의복 영역을 찾아 그 행(prime_region)에 남긴다 (0031). 실패해도 결과는 그대로 남긴다 — 경고만 한다.
 * 관찰한 의복이 없으면(관찰 실패) 찾지 않는다.
 */
async function savePrimeRegion(it: ClaimedItem, run: ApiStyleIdRun, image: Buffer) {
  if (!primeRegionEnabled()) return;
  const garment = primeGarmentOf(run.evidence.observation, run.evidence.styleId?.target_id);
  const input = primeLocateInput(garment, it.prime_target?.category, text(it.product.name) || null);
  if (!input) return;
  const tag = `[style-id-jobs] ${it.call_id}#${it.seq} 대표 의복 영역`;
  try {
    let why = "";
    const region = await locatePrimeRegion({ image, ...input, onNoBox: (w) => (why = w) });
    const { data, error } = await getAdminSupabase()
      .from(ITEMS_TABLE)
      .update({ prime_region: region })
      .eq("id", it.id)
      .eq("status", "running")
      .select("id");
    if (error) throw new Error(`${error.message} (0031 을 실행했는지 확인)`);
    for (const note of primeSaveNotes(region, data?.length)) console.warn(`${tag} ${note}${!region && why ? ` — ${why}` : ""}`);
  } catch (e) {
    // 크레딧 소진은 삼키지 않는다 — processItem 이 상품을 큐로 되돌리고 큐를 멈춘다
    if (isCreditExhaustedError(e)) throw e;
    console.warn(`${tag} 실패:`, e instanceof Error ? e.message : String(e));
  }
}

/** 크레딧 소진으로 멈출 때 들고 있던 상품을 큐로 되돌린다 — 꺼낼 때 늘린 시도 횟수도 되돌린다 */
async function requeueForHalt(it: ClaimedItem, err: CreditExhaustedError) {
  const { error } = await getAdminSupabase()
    .from(ITEMS_TABLE)
    .update({ status: "queued", attempts: Math.max(0, it.attempts - 1), locked_until: null, error_detail: `${MAINTENANCE_MESSAGE} — ${err.message}`.slice(0, 2000) })
    .eq("id", it.id)
    .eq("status", "running");
  if (error) console.error(`[style-id-jobs] ${it.call_id}#${it.seq} 점검으로 큐에 되돌리지 못했습니다:`, error.message);
}

/**
 * 추출 결과를 product_style 에도 남긴다 (0029). 실패해도 작업 결과(api_call_items)는 그대로 남긴다 — 경고만 한다.
 * 사진 · 관찰 단계까지 가지 못한 실패(이미지 받기 실패 등)는 추출 결과가 없으므로 남기지 않는다.
 */
async function saveProductStyle(it: ClaimedItem, run: ApiStyleIdRun) {
  const observation = run.evidence.observation as Record<string, unknown> | null;
  if (!observation) return;
  try {
    await saveApiJobProductStyle({
      apiCallItemId: it.id,
      businessUserId: it.business_user_id,
      ref: it.ref,
      product: it.product,
      imageUrl: it.image_url,
      version: run.observePrompt.label,
      result: {
        customPrompt: false,
        promptVersions: { prompt: run.observePrompt.id ? { id: run.observePrompt.id } : null, judgePrompt: null },
        styleId: run.evidence.styleId,
        scoring: run.evidence.scoring,
        judgement: null,
        observation,
      },
      visionModel: run.visionModel,
      elapsedMs: run.elapsedMs,
    });
  } catch (e) {
    console.warn(`[style-id-jobs] ${it.call_id}#${it.seq} product_style 저장 실패:`, e instanceof Error ? e.message : String(e));
  }
}

async function finish(it: ClaimedItem, fields: { status: "done" | "failed" | "queued"; style_id?: string[] | null; result?: Obj | null; error?: string | null; detail?: string | null; ms?: number }) {
  const { error } = await getAdminSupabase().rpc("finish_api_call_item", {
    p_id: it.id,
    p_status: fields.status,
    p_style_id: fields.style_id ?? null,
    p_result: fields.result ?? null,
    p_error: fields.error ?? null,
    p_error_detail: fields.detail?.slice(0, 2000) ?? null,
    p_elapsed_ms: fields.ms ?? null,
  });
  if (error) console.error(`[style-id-jobs] ${it.call_id}#${it.seq} 결과 저장 실패:`, error.message);
  if (fields.status !== "queued" && it.image_path) await removeImages([it.image_path]);
  // 작업이 이 상품으로 끝났다면 웹훅을 바로 보낸다 — 처리 루프를 막지 않는다 (던지지 않는다)
  if (fields.status !== "queued" && !error) void deliverJobWebhooks({ budgetMs: 30_000 });
}

async function processItem(it: ClaimedItem) {
  const started = performance.now();
  const startedAt = Date.now();
  const ms = () => Math.round(performance.now() - started);
  try {
    const image = await loadImage(it);
    const mime = sniffImage(image);
    if (!mime) throw new ItemError("JPG · PNG · WEBP · GIF 이미지만 지원합니다.");
    const name = text(it.product.name);
    const category = text(it.product.whole_category_name) || text(it.product.category);
    const run = await runApiStyleId({
      image,
      fileName: `${it.ref || `${it.call_id}-${it.seq}`}.${mime.split("/")[1]}`,
      product: name ? { name, category: category || null } : null,
      // 대표 의복 단계에서 정한 것 — 그 단계를 거치지 않은 행(0025 전에 들어온 것)만 여기서 JEV 를 부른다
      ...(it.prime_group ? { primeTarget: it.prime_target } : {}),
    });
    const meta = {
      prime_target: run.primeTarget?.category ?? null,
      observe_prompt_version: run.observePromptVersion,
      vision_model: run.visionModel,
    };
    // 관찰 엔진은 호출 오류를 결과 객체로 바꾸므로, 그 사이 크레딧 소진이 있었는지 따로 본다
    const credit = !run.result.ok ? creditExhaustedSince(startedAt) : null;
    if (credit) throw credit;
    await saveEvidence(it, run.evidence);
    await Promise.all([saveProductStyle(it, run), savePrimeRegion(it, run, image)]);
    if (run.result.ok) {
      const { ok: _ok, ...result } = run.result;
      void _ok;
      // 중립 축의 양쪽 글자를 조합한 후보 전부(첫 번째 = 대표 style_id) — api_call_items.style_id 는 배열이다 (0028)
      const ids = run.result.candidates.map((c) => c.style_id);
      await finish(it, { status: "done", style_id: ids.length ? ids : [run.result.style_id], result: { ...result, ...meta }, ms: ms() });
    } else {
      await finish(it, { status: "failed", result: meta, error: run.result.error, detail: run.result.detail, ms: ms() });
    }
  } catch (e) {
    if (isCreditExhaustedError(e)) {
      await requeueForHalt(it, e);
      throw e; // 레인을 멈춘다 (drainStyleIdQueue)
    }
    const detail = e instanceof Error ? e.message : String(e);
    const retry = (e instanceof RetryableError || (!(e instanceof ItemError) && isTransient(e))) && it.attempts < MAX_ATTEMPTS();
    if (retry) {
      console.warn(`[style-id-jobs] ${it.call_id}#${it.seq} 다시 시도 (${it.attempts}/${MAX_ATTEMPTS()}):`, detail);
      await finish(it, { status: "queued", detail, ms: ms() });
    } else {
      const publicMessage = e instanceof ItemError ? e.publicMessage : "이미지를 처리하지 못했습니다.";
      await finish(it, { status: "failed", error: publicMessage, detail, ms: ms() });
    }
  }
}

async function claim(): Promise<ClaimedItem | null> {
  const { data, error } = await getAdminSupabase().rpc("claim_api_call_items", {
    p_limit: 1,
    p_lease_seconds: LEASE_SECONDS,
    p_max_attempts: MAX_ATTEMPTS(),
  });
  if (error) throw new Error(`큐에서 꺼내지 못했습니다: ${error.message}`);
  return ((data as ClaimedItem[] | null) ?? [])[0] ?? null;
}

async function mapLimit<T, R>(list: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i]);
      }
    })
  );
  return out;
}

/** JEV 한 번 — 호출 자체가 실패했으면(네트워크 · HTTP 오류) 한 번 더 부른다. 답이 확정이 아닌 것은 다시 묻지 않는다 */
async function primeOf(it: ClaimedItem): Promise<{ prime_target: PrimeTarget | null; prime_group: PrimeGroup }> {
  const name = text(it.product.name);
  if (!name) return { prime_target: null, prime_group: "no_product" };
  const product = { name, category: text(it.product.whole_category_name) || text(it.product.category) || null };
  // JEV 크레딧 소진은 던진다 — 확정 못 함(not_found)으로 넘어가지 않고 큐를 멈춘다
  let prime = await resolvePrimeTarget(product, { throwOnCreditExhausted: true });
  if (!prime.choice && prime.reason?.startsWith("JEV 호출 실패")) {
    await new Promise((r) => setTimeout(r, 1000));
    prime = await resolvePrimeTarget(product, { throwOnCreditExhausted: true });
  }
  return { prime_target: prime, prime_group: prime.category ? "found" : "not_found" };
}

/** 이 프로세스에서 대표 의복을 정하고 있는 배치 수 — 그동안은 관찰할 것이 없어도 레인이 끝나지 않고 기다린다 */
let primingInFlight = 0;

/** ① 대표 의복 단계 한 배치. 정한 상품 수를 돌려준다(꺼낼 것이 없으면 0) */
async function primeBatch(): Promise<number> {
  const { data, error } = await getAdminSupabase().rpc("claim_api_call_prime_items", {
    p_limit: PRIME_BATCH(),
    p_lease_seconds: PRIME_LEASE_SECONDS,
  });
  if (error) throw new Error(`대표 의복 단계 큐에서 꺼내지 못했습니다: ${error.message}`);
  const items = (data as ClaimedItem[] | null) ?? [];
  if (!items.length) return 0;
  primingInFlight++;
  try {
    const started = performance.now();
    let primes: Awaited<ReturnType<typeof primeOf>>[];
    try {
      primes = await mapLimit(items, PRIME_CONCURRENCY(), primeOf);
    } catch (e) {
      // 크레딧 소진 — 대표 의복 단계에 그대로 두고 잠금만 푼다 (재개하면 다시 꺼낸다)
      await getAdminSupabase().from(ITEMS_TABLE).update({ locked_until: null }).in("id", items.map((it) => it.id)).eq("status", "prime");
      throw e;
    }
    const { error: saveError } = await getAdminSupabase().rpc("finish_api_call_primes", {
      p_items: items.map((it, i) => ({ id: it.id, ...primes[i] })),
    });
    if (saveError) throw new Error(`대표 의복 결과 저장 실패: ${saveError.message}`);
    const count = (g: PrimeGroup) => primes.filter((p) => p.prime_group === g).length;
    console.info(
      `[style-id-jobs] 대표 의복 ${items.length}개 — found ${count("found")} · not_found ${count("not_found")} · no_product ${count("no_product")} (${Math.round(performance.now() - started)}ms)`
    );
    return items.length;
  } finally {
    primingInFlight--;
  }
}

let active: Promise<DrainResult> | null = null;

export interface DrainResult {
  /** 대표 의복을 정한 상품 수 (①) */
  primed: number;
  /** 관찰 · 판정을 마친 상품 수 (②) */
  processed: number;
  /** 이 프로세스에서 이미 drain 이 돌고 있어 그것을 기다렸다 */
  joined: boolean;
  /** 예산이 다 되어 멈췄다 (큐에 남은 것이 있을 수 있다) */
  outOfBudget: boolean;
  /** 외부 API 크레딧 소진으로 서버 점검 중 — 큐를 돌리지 않았거나 도중에 멈췄다 */
  halted: boolean;
  error: string | null;
}

/** 큐가 빌 때까지(또는 budgetMs 까지) 꺼내 처리한다. 던지지 않는다 */
export function drainStyleIdQueue({ budgetMs }: { budgetMs: number }): Promise<DrainResult> {
  if (active) return active.then((r) => ({ ...r, joined: true }));
  const deadline = Date.now() + budgetMs;
  let processed = 0;
  let primed = 0;
  let outOfBudget = false;
  let error: string | null = null;
  let halted = false;
  /** 재시험 중(점검 상태에서 시각이 지나 돌리는 중) — 상품 하나를 끝내면 해제한다 */
  let probing = false;
  const passed = async () => {
    if (!probing) return;
    probing = false;
    await clearServiceHalt("재시험 성공");
  };

  const lane = async () => {
    while (!error && !halted) {
      if (deadline - Date.now() < ITEM_BUDGET_MS) {
        outOfBudget = true;
        return;
      }
      // ① 대표 의복 단계가 늘 먼저 — 작업 전체의 대표 의복을 정해야 그 작업의 관찰이 시작된다
      const n = await primeBatch();
      if (n) {
        primed += n;
        await passed();
        continue;
      }
      const it = await claim();
      if (!it) {
        // 다른 레인이 대표 의복을 정하는 중이면 끝나기를 기다렸다가 관찰을 이어 받는다
        if (primingInFlight > 0) {
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }
        return;
      }
      await processItem(it);
      processed++;
      await passed();
    }
  };

  active = (async () => {
    if (!anthropicApiKey()) {
      await deliverJobWebhooks({ budgetMs: Math.min(budgetMs, 60_000) });
      return { primed: 0, processed: 0, joined: false, outOfBudget: false, halted: false, error: "Anthropic API 키가 없어 큐를 돌리지 않았습니다." };
    }
    const halt = await getServiceHalt({ fresh: true });
    if (!mayRunQueue(halt)) {
      console.warn(`[style-id-jobs] ${MAINTENANCE_MESSAGE} — ${halt!.provider} 크레딧 소진으로 큐를 돌리지 않습니다 (재시험 ${halt!.retry_at}).`);
      return { primed: 0, processed: 0, joined: false, outOfBudget: false, halted: true, error: null };
    }
    probing = !!halt;
    if (probing) console.info(`[style-id-jobs] 서버 점검 재시험 — ${halt!.provider} 크레딧이 돌아왔는지 레인 하나로 시험합니다.`);
    await Promise.all(
      Array.from({ length: probing ? 1 : CONCURRENCY() }, () =>
        lane().catch(async (e) => {
          if (isCreditExhaustedError(e)) {
            if (!halted) {
              halted = true;
              await haltService(e);
            }
            return;
          }
          error = e instanceof Error ? e.message : String(e);
        })
      )
    );
    if (primed || processed || error) {
      console.info(`[style-id-jobs] drain: 대표 의복 ${primed}개 · 관찰 ${processed}개${error ? ` · 오류 ${error}` : ""}${outOfBudget ? " · 예산 소진" : ""}${halted ? ` · ${MAINTENANCE_MESSAGE}(멈춤)` : ""}`);
    }
    await deliverJobWebhooks({ budgetMs: Math.min(60_000, Math.max(0, deadline - Date.now()) + 15_000) });
    return { primed, processed, joined: false, outOfBudget, halted, error };
  })().finally(() => {
    active = null;
  });
  return active;
}
