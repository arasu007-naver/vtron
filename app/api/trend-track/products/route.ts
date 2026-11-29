import { NextRequest, NextResponse } from "next/server";
import { normalizeSearch } from "@/lib/hangul";
import { SEARCH_PAGE_MAX } from "@/lib/catalog-search/plan";
import { ProductSearchError, searchCatalogProducts } from "@/lib/catalog-search/search-server";
import { demoProducts, searchDemoProducts } from "@/lib/trend-track/demo";
import { latestStyleIds, resolveTarget } from "@/lib/trend-track/target";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const toCount = (raw: string | null, fallback: number, max: number, min = 1) => {
  const n = Number(raw);
  return raw !== null && Number.isInteger(n) && n >= min ? Math.min(n, max) : fallback;
};

/** GET /api/trend-track/products?q=&limit=&offset=[&brandId=] — 대상 브랜드 상품 + 최신 Style ID. 데모면 api-log 추출 상품. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const target = await resolveTarget(req, params.get("brandId"));
  if (target instanceof NextResponse) return target;

  const q = params.get("q")?.trim() ?? "";
  if (!normalizeSearch(q)) return NextResponse.json({ total: 0, products: [] });

  const limit = toCount(params.get("limit"), 30, Math.min(100, SEARCH_PAGE_MAX));
  const offset = toCount(params.get("offset"), 0, Number.MAX_SAFE_INTEGER, 0);

  if (target.demo) {
    try {
      const hits = searchDemoProducts(await demoProducts(), q);
      return NextResponse.json({ total: hits.length, products: hits.slice(offset, offset + limit) });
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
    }
  }

  try {
    const result = await searchCatalogProducts({
      q,
      brandId: target.brandId,
      limit,
      offset,
      mode: "auto",
    });
    const styles = await latestStyleIds(result.products.map((p) => p.id));
    return NextResponse.json({
      total: result.total,
      products: result.products.map((p) => ({
        id: p.id,
        name: p.name,
        brandName: p.brandName,
        imageUrl: p.imageUrl,
        catalogUrl: p.catalogUrl,
        styleId: styles.get(p.id) ?? null,
      })),
    });
  } catch (error) {
    const status = error instanceof ProductSearchError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status });
  }
}
