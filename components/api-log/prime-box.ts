/** 대표 의복 영역 → 사진 위 % 위치 (순수 함수) */

export interface PrimeRegionShape {
  box?: { xmin: number; ymin: number; xmax: number; ymax: number } | null;
  box_2d?: number[] | null;
  box_px?: { x: number; y: number; width: number; height: number } | null;
  image?: { width: number; height: number } | null;
}

const clamp = (n: number) => Math.min(Math.max(n, 0), 1000);
const finite = (xs: unknown[]) => xs.every((n) => typeof n === "number" && Number.isFinite(n));

/** 0–1000 의 [xmin, ymin, xmax, ymax] — box → box_2d → box_px(+image) 순 */
function readBox(region: PrimeRegionShape | null | undefined): number[] | null {
  if (!region) return null;
  const b = region.box;
  if (b && finite([b.xmin, b.ymin, b.xmax, b.ymax])) return [b.xmin, b.ymin, b.xmax, b.ymax];
  const g = region.box_2d;
  if (Array.isArray(g) && g.length === 4 && finite(g)) return [g[1], g[0], g[3], g[2]];
  const p = region.box_px;
  const im = region.image;
  if (p && im && finite([p.x, p.y, p.width, p.height, im.width, im.height]) && im.width > 0 && im.height > 0) {
    return [(p.x / im.width) * 1000, (p.y / im.height) * 1000, ((p.x + p.width) / im.width) * 1000, ((p.y + p.height) / im.height) * 1000];
  }
  return null;
}

/** 비었거나 뒤집힌(크기 1 미만) 박스는 null, 0–1000 밖은 clamp */
export function boxStyle(region: PrimeRegionShape | null | undefined) {
  const r = readBox(region);
  if (!r) return null;
  const [x0, x1] = [clamp(Math.min(r[0], r[2])), clamp(Math.max(r[0], r[2]))];
  const [y0, y1] = [clamp(Math.min(r[1], r[3])), clamp(Math.max(r[1], r[3]))];
  if (x1 - x0 < 1 || y1 - y0 < 1) return null;
  return { left: `${x0 / 10}%`, top: `${y0 / 10}%`, width: `${(x1 - x0) / 10}%`, height: `${(y1 - y0) / 10}%` };
}

/** 사진 크기 — 로드된 <img> 의 크기 → 없으면 region.image. onLoad 를 놓쳐도 mount 시 complete 면 바로 얻는다 */
export function photoSize(
  img: { complete: boolean; naturalWidth: number; naturalHeight: number } | null | undefined,
  region: PrimeRegionShape | null | undefined
): { w: number; h: number } | null {
  if (img && img.complete && img.naturalWidth > 0) return { w: img.naturalWidth, h: img.naturalHeight };
  const im = region?.image;
  return im?.width && im.height ? { w: im.width, h: im.height } : null;
}

/** 프레임을 그릴지 — 박스가 있고 사진 크기를 알 때만 */
export const frameStyle = (region: PrimeRegionShape | null | undefined, size: { w: number; h: number } | null) => (size ? boxStyle(region) : null);
