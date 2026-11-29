import "server-only";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/supabase/admin-gate";
import { NOT_BRAND_MESSAGE, resolveBrandAccount } from "@/lib/supabase/brand-gate";
import { authenticate, unauthorized, type AuthContext } from "@/lib/supabase/route";
import { SUPABASE_PUBLIC_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { createClient } from "@supabase/supabase-js";
import { getAdminSupabase } from "@/lib/supabase/server";
import { STYLE_IDS, styleIdCandidates } from "@/lib/style-ex/style-ids";
import { DEMO_BRAND_ID, isTrendDemo } from "./demo";

/** /api/trend-track/* 공통 — 인증 + 대상 브랜드 결정. */

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TrendTarget {
  auth: AuthContext;
  isAdmin: boolean;
  brandId: string;
  /** 데모 — 브랜드 "쿨라" 고정, 상품은 api-log 추출 상품 (lib/trend-track/demo.ts) */
  demo: boolean;
}

/** 대상 브랜드를 정한다. 실패하면 응답(NextResponse)을 돌려준다. `requestedBrandId` 는 관리자만 쓴다. */
export async function resolveTarget(
  req: Request,
  requestedBrandId: unknown
): Promise<TrendTarget | NextResponse> {
  const auth = await authenticate(req, { allowNonAdmin: true });
  if (!auth || auth.user.id === "public-client" || auth.user.id === "service-role-admin") return unauthorized();

  const userClient = createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${auth.token}` } },
  });

  const admin = await isAdmin(userClient, auth.user.id);
  if (isTrendDemo()) {
    if (!admin && !(await resolveBrandAccount(auth.user.email))) {
      return NextResponse.json({ error: NOT_BRAND_MESSAGE }, { status: 403 });
    }
    return { auth, isAdmin: admin, brandId: DEMO_BRAND_ID, demo: true };
  }

  if (admin) {
    if (typeof requestedBrandId !== "string" || !UUID.test(requestedBrandId.trim())) {
      return NextResponse.json({ error: "brandId(uuid)가 필요합니다." }, { status: 400 });
    }
    return { auth, isAdmin: true, brandId: requestedBrandId.trim(), demo: false };
  }

  const brand = await resolveBrandAccount(auth.user.email);
  if (!brand) return NextResponse.json({ error: NOT_BRAND_MESSAGE }, { status: 403 });
  return { auth, isAdmin: false, brandId: brand.brandId, demo: false };
}

export interface StoredStyleId {
  style_id: string;
  style: (typeof STYLE_IDS)[string] | null;
  candidates: ReturnType<typeof styleIdCandidates>;
  created_at: string;
}

/** 상품마다 product_style 의 최신 ok 행 하나. 없는 상품은 맵에 없다. */
export async function latestStyleIds(modelIds: string[]): Promise<Map<string, StoredStyleId>> {
  const out = new Map<string, StoredStyleId>();
  if (!modelIds.length) return out;
  const { data, error } = await getAdminSupabase()
    .from("product_style")
    .select("model_id, style_id, axes, created_at")
    .in("model_id", modelIds)
    .eq("ok", true)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const id = String(row.model_id);
    if (out.has(id) || !row.style_id) continue;
    out.set(id, {
      style_id: row.style_id,
      style: STYLE_IDS[row.style_id] ?? null,
      candidates: styleIdCandidates(row.axes),
      created_at: row.created_at,
    });
  }
  return out;
}
