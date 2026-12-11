import { promoImageFile, type PromoGender, type PromoSide } from "@/lib/stmx-core/promo-knockit";

/**
 * 노크잇 2단계 사진 문항은 DB 선택지에 이미지 주소가 없다. 사진은 Storage 의
 * style-images/promo/knockit/ 에 문항 키·성별·선택지(A/B)로 정해진 파일명으로 있고(연령 묶음끼리 공유),
 * 설문 화면도 같은 규칙으로 주소를 만든다.
 */
export function knockitImageBaseUrl(supabaseUrl: string | undefined): string {
  return `${(supabaseUrl ?? "").replace(/\/+$/, "")}/storage/v1/object/public/style-images/promo/knockit/`;
}

/** 선택지 하나(A/B)의 여성·남성 사진 주소. 선택지 값이 A/B 가 아니거나 문항 키가 없으면 null. */
export function knockitOptionImages(
  supabaseUrl: string | undefined,
  itemKey: string | null | undefined,
  side: unknown,
): Record<PromoGender, string> | null {
  if (!itemKey || (side !== "A" && side !== "B")) return null;
  const base = knockitImageBaseUrl(supabaseUrl);
  const url = (g: PromoGender) => base + promoImageFile(itemKey, g, side as PromoSide);
  return { F: url("F"), M: url("M") };
}
