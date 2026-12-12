/** 전환 귀속 판정 · 커미션 계산 — 순수 함수 (docs/specs/47.md). */

export const ATTRIBUTION_WINDOW_MS = 7 * 86_400_000;
export const PENDING_MS = 30 * 86_400_000;

export type UnattributedReason =
  | "no_click_id"
  | "click_not_found"
  | "not_attributable"
  | "brand_mismatch"
  | "click_expired";

export interface ClickLike {
  brand_id: string | null;
  is_bot: boolean;
  attributable: boolean;
  created_at: string;
}

export type AttributionVerdict = { attributed: true } | { attributed: false; reason: UnattributedReason };

export function judgeAttribution(input: {
  hasClickId: boolean;
  click: ClickLike | null;
  brandId: string;
  purchasedAt: string;
}): AttributionVerdict {
  const { click } = input;
  if (!input.hasClickId) return { attributed: false, reason: "no_click_id" };
  if (!click) return { attributed: false, reason: "click_not_found" };
  if (click.is_bot || !click.attributable) return { attributed: false, reason: "not_attributable" };
  if (click.brand_id !== input.brandId) return { attributed: false, reason: "brand_mismatch" };
  const diff = Date.parse(input.purchasedAt) - Date.parse(click.created_at);
  if (!(diff >= 0) || diff > ATTRIBUTION_WINDOW_MS) return { attributed: false, reason: "click_expired" };
  return { attributed: true };
}

export function computeCommission(input: {
  gmvCents: number;
  rateBps: number;
  platformCutBps: number;
  purchasedAt: string;
}) {
  const gross_cents = Math.floor((input.gmvCents * input.rateBps) / 10000);
  const platform_cut_cents = Math.floor((gross_cents * input.platformCutBps) / 10000);
  return {
    rate_bps: input.rateBps,
    platform_cut_bps: input.platformCutBps,
    gross_cents,
    platform_cut_cents,
    creator_net_cents: gross_cents - platform_cut_cents,
    pending_until: new Date(Date.parse(input.purchasedAt) + PENDING_MS).toISOString(),
  };
}
