import "server-only";
import { getAdminSupabase } from "@/lib/supabase/server";
import { MAX_IMAGE_BYTES } from "./extract";
import { IMAGE_BUCKET, ITEMS_TABLE } from "./jobs";
import { locatePrimeRegion, primeGarmentOf } from "./prime-region";
import { primeLocateInput } from "./prime-region-core";
import { isCreditExhaustedError, type CreditExhaustedError } from "./credits-core";
import { haltService } from "./service-halt";

/**
 * 이미 끝난 작업에서 대표 의복 영역(prime_region)이 비어 있는 상품을 다시 찾아 채운다.
 *
 * 작업 처리 중(worker.ts savePrimeRegion)에 박스를 못 찾은 행 — 예: Gemini 키가 한도 초과(HTTP 429)이고
 * Claude 폴백이 없던 때 처리된 작업 — 은 그대로 null 로 남아 사진 위에 프레임이 그려지지 않는다.
 * 사진은 image_url 을 다시 받거나, 아직 버킷에 남은 업로드 사진(image_path)을 쓴다. 둘 다 없으면 건너뛴다.
 * 관찰 · 판정 결과는 건드리지 않고 prime_region 만 채운다(.is("prime_region", null) — 동시에 채운 것은 덮어쓰지 않는다).
 */

const CONCURRENCY = 3;
const FETCH_TIMEOUT_MS = 20_000;

interface Row {
  id: string;
  seq: number;
  product: Record<string, unknown> | null;
  image_url: string | null;
  image_path: string | null;
  observation: unknown;
  prime_target: { category?: string | null } | null;
}

export interface FillResult {
  /** 비어 있던 완료 상품 수 */
  missing: number;
  filled: number;
  /** 모델이 박스를 찾지 못함 */
  notFound: number;
  /** 사진이 없어 찾을 수 없음 */
  noImage: number;
  failed: number;
  errors: string[];
  /** 크레딧 소진으로 도중에 멈췄다 (서버 점검 중) */
  halted: boolean;
}

async function loadImage(r: Row): Promise<Buffer | null> {
  if (r.image_path) {
    const { data } = await getAdminSupabase().storage.from(IMAGE_BUCKET).download(r.image_path);
    if (data) return Buffer.from(await data.arrayBuffer());
  }
  if (!r.image_url) return null;
  const res = await fetch(r.image_url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: "follow" });
  if (!res.ok) throw new Error(`사진 주소가 HTTP ${res.status} 를 줬습니다.`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error("이미지가 5MB 를 넘습니다.");
  return bytes;
}

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, 200) : "");

export async function fillMissingPrimeRegions(callId: string): Promise<FillResult> {
  const supabase = getAdminSupabase();
  const { data, error } = await supabase
    .from(ITEMS_TABLE)
    .select("id, seq, product, image_url, image_path, observation, prime_target")
    .eq("call_id", callId)
    .eq("status", "done")
    .is("prime_region", null)
    .order("seq");
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Row[];
  const out: FillResult = { missing: rows.length, filled: 0, notFound: 0, noImage: 0, failed: 0, errors: [], halted: false };
  let credit: CreditExhaustedError | null = null;

  const one = async (r: Row) => {
    const tag = `[style-id-jobs] ${callId}#${r.seq} 대표 의복 영역(다시 찾기)`;
    try {
      const input = primeLocateInput(primeGarmentOf(r.observation, null), r.prime_target?.category, text(r.product?.name) || null);
      const image = input ? await loadImage(r) : null;
      if (!input || !image) {
        out.noImage++;
        return;
      }
      let why = "";
      const region = await locatePrimeRegion({ image, ...input, onNoBox: (w) => (why = w) });
      if (!region) {
        out.notFound++;
        if (out.errors.length < 5) out.errors.push(`#${r.seq + 1} 못 찾음 — ${why.slice(0, 200)}`);
        console.warn(`${tag} 저장 안 함: 모델이 박스를 찾지 못함 — ${why}`);
        return;
      }
      const { error: upErr } = await supabase.from(ITEMS_TABLE).update({ prime_region: region }).eq("id", r.id).is("prime_region", null);
      if (upErr) throw new Error(upErr.message);
      out.filled++;
    } catch (e) {
      // 크레딧 소진 — 나머지 상품은 부르지 않고 멈춘다
      if (isCreditExhaustedError(e)) {
        credit ??= e;
        return;
      }
      out.failed++;
      const msg = e instanceof Error ? e.message : String(e);
      if (out.errors.length < 5) out.errors.push(`#${r.seq + 1}: ${msg.slice(0, 200)}`);
      console.warn(`${tag} 실패:`, msg);
    }
  };

  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, rows.length) }, async () => {
      while (next < rows.length && !credit) await one(rows[next++]);
    })
  );
  if (credit) {
    out.halted = true;
    await haltService(credit);
  }
  return out;
}
