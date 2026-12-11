import { KNOCKIT_CATALOG, type KnockitCatalog } from "@/lib/stmx-core/promo-knockit-catalog";
import { categoriesFor, knockitPairKey, type PromoGender } from "@/lib/stmx-core/promo-knockit";

type Mapping = Pick<KnockitCatalog, "categoriesByCode">;

/**
 * 노크잇 문항을 받는 성별. 1·2단계는 모두가 받는다(사진은 성별마다 따로 있다).
 * 3단계는 카탈로그에서 그 문항의 카테고리 쌍(category 칸)에 매핑된 스타일 코드가 있는 성별만 받는다.
 * 어느 성별에도 걸리지 않으면 [] (출제되지 않음).
 */
export function knockitItemGenders(
  item: { stage?: number | null; category?: string | null },
  catalog: Mapping = KNOCKIT_CATALOG,
): PromoGender[] {
  if (item.stage !== 3) return ["F", "M"];
  if (!item.category) return [];
  return (["F", "M"] as const).filter((g) =>
    Object.keys(catalog.categoriesByCode[g] ?? {}).some((code) => {
      const ids = categoriesFor(catalog, g, code);
      return ids.length === 2 && knockitPairKey(ids[0], ids[1]) === item.category;
    }),
  );
}

/** 관리 화면 표시 글자. */
export function knockitGenderLabel(genders: readonly PromoGender[]): string {
  if (genders.length === 2) return "남녀 공통";
  if (genders.length === 0) return "출제 안 됨";
  return genders[0] === "F" ? "여성" : "남성";
}
