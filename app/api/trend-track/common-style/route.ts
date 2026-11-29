import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/server";
import { computeCommonStyle } from "@/lib/trend-track/common-style";
import { latestStyleIds, resolveTarget } from "@/lib/trend-track/target";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/trend-track/common-style — { modelIds(2~50), brandId? } 의 축별 다수결 공통 스타일. */
export async function POST(req: NextRequest) {
  let body: { modelIds?: unknown; brandId?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // 본문이 없으면 아래에서 400
  }

  const target = await resolveTarget(req, body?.brandId);
  if (target instanceof NextResponse) return target;

  if (!Array.isArray(body?.modelIds)) {
    return NextResponse.json({ error: "modelIds 는 배열이어야 합니다." }, { status: 400 });
  }
  const modelIds = [...new Set(body.modelIds.filter((v): v is string => typeof v === "string" && v !== ""))];
  if (modelIds.length < 2 || modelIds.length > 50) {
    return NextResponse.json({ error: "modelIds 는 중복 제거 후 2~50개여야 합니다." }, { status: 400 });
  }

  try {
    const { data, error } = await getAdminSupabase()
      .from("brand_catalog_models")
      .select("id, brand_id")
      .in("id", modelIds);
    if (error) throw new Error(error.message);
    const own = new Set((data ?? []).filter((r) => r.brand_id === target.brandId).map((r) => String(r.id)));
    const otherBrand = modelIds.filter((id) => !own.has(id));
    const ownIds = modelIds.filter((id) => own.has(id));

    const styles = await latestStyleIds(ownIds);
    const items = ownIds.map((modelId) => ({ modelId, style_id: styles.get(modelId)?.style_id ?? null }));
    const noStyleId = items.filter((i) => !i.style_id).map((i) => i.modelId);
    const common = computeCommonStyle(items.flatMap((i) => (i.style_id ? [i.style_id] : [])));

    return NextResponse.json({ items, excluded: { noStyleId, otherBrand }, common });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
