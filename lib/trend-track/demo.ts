import "server-only";
import { hangulMatchIndex, normalizeSearch } from "@/lib/hangul";
import { STYLE_IDS } from "@/lib/style-ex/style-ids";
import { getAdminSupabase } from "@/lib/supabase/server";
import type { StoredStyleId } from "./target";

/**
 * Trend Tracking 데모 — 지금은 데모용이라 브랜드를 "쿨라"로 고정하고, 상품은 브랜드 카탈로그가 아니라
 * `/admin/api-log` 에서 데모 계정이 Style ID 를 추출한 상품으로 한다.
 *
 *   상품 = 업체(business_user) "쿨라 주식회사" 의 대량 작업 중 데모 계정(arasu007@hanmail.net)이
 *          api-log 의 "CSV 입력" 으로 넣은 작업(admin_audit_log · business_user.style_id_job)의 완료 상품.
 *          같은 상품(ref)이 여러 작업에 있으면 가장 최근에 끝난 결과를 쓴다.
 *   Style ID = 그 작업 결과(api_call_items.style_id — 후보 배열, 첫 번째가 대표).
 *
 * 끄려면 TREND_TRACK_DEMO=off — 그러면 브랜드 카탈로그(brand_catalog_models) + product_style 로 돌아간다.
 */

export const TREND_DEMO = {
  brandName: "쿨라",
  businessName: "쿨라 주식회사",
  uploaderEmail: "arasu007@hanmail.net",
} as const;

export const DEMO_BRAND_ID = "demo";

export const isTrendDemo = () => (process.env.TREND_TRACK_DEMO ?? "").trim().toLowerCase() !== "off";

export interface DemoProduct {
  id: string;
  name: string;
  brandName: string | null;
  imageUrl: string | null;
  catalogUrl: string | null;
  styleId: StoredStyleId;
}

const CACHE_MS = 60_000;
let cache: { at: number; products: DemoProduct[] } | null = null;

type Obj = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

async function uploaderId(): Promise<string | null> {
  const auth = getAdminSupabase().auth.admin;
  const target = TREND_DEMO.uploaderEmail.toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await auth.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === target);
    if (hit) return hit.id;
    if (data.users.length < 1000) return null;
  }
  return null;
}

async function loadDemoProducts(): Promise<DemoProduct[]> {
  const sb = getAdminSupabase();
  const { data: biz, error: bizError } = await sb
    .from("business_user")
    .select("id")
    .eq("business_name", TREND_DEMO.businessName)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (bizError) throw new Error(bizError.message);
  const actor = await uploaderId();
  if (!biz || !actor) return [];

  const { data: audits, error: auditError } = await sb
    .from("admin_audit_log")
    .select("diff")
    .eq("action", "business_user.style_id_job")
    .eq("target_id", biz.id)
    .eq("actor", actor);
  if (auditError) throw new Error(auditError.message);
  const jobIds = [...new Set((audits ?? []).map((a) => str((a.diff as Obj | null)?.job_id)).filter((v): v is string => !!v))];
  if (!jobIds.length) return [];

  const { data: items, error: itemError } = await sb
    .from("api_call_items")
    .select("ref, product, image_url, style_id, finished_at")
    .in("call_id", jobIds)
    .eq("business_user_id", biz.id)
    .eq("status", "done")
    .not("style_id", "is", null)
    .order("finished_at", { ascending: false })
    .limit(5000);
  if (itemError) throw new Error(itemError.message);

  const out = new Map<string, DemoProduct>();
  for (const row of items ?? []) {
    const product = (row.product ?? {}) as Obj;
    const ids = (Array.isArray(row.style_id) ? row.style_id : [row.style_id]).filter(
      (v): v is string => typeof v === "string" && v.length === 4
    );
    const id = str(row.ref) ?? str(product.model_id) ?? str(product.id);
    if (!id || !ids.length || out.has(id)) continue;
    out.set(id, {
      id,
      name: str(product.name) ?? str(product.product_name) ?? id,
      brandName: str(product.brand),
      imageUrl: str(row.image_url) ?? str(product.image_url),
      catalogUrl: str(product.catalog_url),
      styleId: {
        style_id: ids[0],
        style: STYLE_IDS[ids[0]] ?? null,
        candidates: ids.map((s) => ({ style_id: s, style: STYLE_IDS[s] ?? null })),
        created_at: row.finished_at,
      },
    });
  }
  return [...out.values()];
}

/** 데모 상품 전체(최근에 끝난 순). 1분 캐시. */
export async function demoProducts(): Promise<DemoProduct[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.products;
  const products = await loadDemoProducts();
  cache = { at: Date.now(), products };
  return products;
}

/** 상품명(초성 포함) · 상품 ID 로 찾는다. */
export function searchDemoProducts(products: DemoProduct[], q: string): DemoProduct[] {
  const nq = normalizeSearch(q);
  if (!nq) return [];
  return products.filter((p) => hangulMatchIndex(p.name, q) >= 0 || normalizeSearch(p.id).includes(nq));
}
