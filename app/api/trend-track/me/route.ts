import { NextRequest, NextResponse } from "next/server";
import { BRAND_COLUMNS, resolveBrandAccount, toBrandAccount, type BrandRow } from "@/lib/supabase/brand-gate";
import { getAdminSupabase } from "@/lib/supabase/server";
import { DEMO_BRAND_ID, TREND_DEMO } from "@/lib/trend-track/demo";
import { resolveTarget } from "@/lib/trend-track/target";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/trend-track/me[?brandId=] — 로그인 계정과 대상 브랜드 정보. */
export async function GET(req: NextRequest) {
  const target = await resolveTarget(req, req.nextUrl.searchParams.get("brandId"));
  if (target instanceof NextResponse) return target;

  if (target.demo) {
    return NextResponse.json({
      account: { email: target.auth.user.email ?? null, isAdmin: target.isAdmin },
      brand: {
        id: DEMO_BRAND_ID,
        displayName: TREND_DEMO.brandName,
        naverBrandName: null,
        slug: null,
        websiteUrl: null,
        contactName: null,
        contactEmail: null,
      },
      demo: true,
    });
  }

  let brand;
  if (!target.isAdmin) {
    brand = await resolveBrandAccount(target.auth.user.email);
  } else {
    const { data, error } = await getAdminSupabase()
      .from("brands")
      .select(BRAND_COLUMNS)
      .eq("id", target.brandId)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    brand = data ? toBrandAccount(data as unknown as BrandRow) : null;
  }
  if (!brand) return NextResponse.json({ error: "브랜드를 찾을 수 없습니다." }, { status: 404 });

  const { brandId, ...rest } = brand;
  return NextResponse.json({
    account: { email: target.auth.user.email ?? null, isAdmin: target.isAdmin },
    brand: { id: brandId, ...rest },
  });
}
