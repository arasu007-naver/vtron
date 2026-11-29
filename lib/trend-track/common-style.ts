import { AXES, STYLE_IDS, type AxisKey, type StyleIdInfo } from "../style-ex/style-ids.ts";

/**
 * 공통 스타일 — 상품들의 4글자 style_id 를 축(EI · TC · SR · DM)마다 다수결로 모은다.
 * 동률인 축은 양쪽 글자를 모두 후보로 두고(AXES poles 순서), 후보는 축별 글자의 조합 전부다.
 */

export interface CommonAxis {
  letters: string[];
  counts: Record<string, number>;
}

export interface CommonStyle {
  style_id: string;
  style: StyleIdInfo | null;
  candidates: { style_id: string; style: StyleIdInfo | null }[];
  axes: Record<AxisKey, CommonAxis>;
  agreement: number;
  usedCount: number;
}

export function computeCommonStyle(styleIds: string[]): CommonStyle | null {
  const used = styleIds.filter((id) => typeof id === "string" && id.length === AXES.length);
  if (!used.length) return null;

  const axes = {} as Record<AxisKey, CommonAxis>;
  let combos = [""];
  let ratioSum = 0;

  AXES.forEach(({ key, poles }, index) => {
    const counts: Record<string, number> = {};
    for (const id of used) counts[id[index]] = (counts[id[index]] ?? 0) + 1;
    const max = Math.max(...Object.values(counts));
    const poleOrder = Object.keys(poles);
    const letters = Object.keys(counts)
      .filter((l) => counts[l] === max)
      .sort((a, b) => poleOrder.indexOf(a) - poleOrder.indexOf(b));
    axes[key] = { letters, counts };
    combos = combos.flatMap((prefix) => letters.map((l) => prefix + l));
    ratioSum += max / used.length;
  });

  const candidates = combos.map((id) => ({ style_id: id, style: STYLE_IDS[id] ?? null }));
  return {
    style_id: candidates[0].style_id,
    style: candidates[0].style,
    candidates,
    axes,
    agreement: Math.round((ratioSum / AXES.length) * 100) / 100,
    usedCount: used.length,
  };
}
