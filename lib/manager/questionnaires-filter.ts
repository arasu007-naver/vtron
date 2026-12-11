export type AgeFilter = "all" | "25_below" | "30s" | "none";

export function filterByAges<T extends { ages?: string | null }>(items: T[], ageFilter: AgeFilter): T[] {
  return items.filter((item) => {
    if (ageFilter === "all") return true;
    if (ageFilter === "none") return !item.ages;
    return item.ages === ageFilter;
  });
}

/** 관리자 설문 화면의 사이트 칩. 하나만 고른다. */
export type QuestionnaireSite = "stmx" | "knockit";
export const QUESTIONNAIRE_SITES: readonly { value: QuestionnaireSite; label: string }[] = [
  { value: "stmx", label: "STMX" },
  { value: "knockit", label: "노크잇" },
];

/** 연령대 칩(라디오). 노크잇 문항 묶음과 같은 두 벌. */
export type QuestionnaireAgeChip = "25_below" | "30s";
export const QUESTIONNAIRE_AGE_CHIPS: readonly { value: QuestionnaireAgeChip; label: string }[] = [
  { value: "25_below", label: "25세 미만" },
  { value: "30s", label: "25세 이상" },
];

/**
 * 목록에 실제로 걸 연령 필터. STMX 문항은 연령 구분이 없어(ages 가 비어 있다) 연령 칩을 걸면 모두 사라지므로
 * STMX 에서는 연령으로 거르지 않는다. 노크잇에서만 고른 연령대로 거른다.
 */
export function effectiveAgeFilter(site: QuestionnaireSite, age: QuestionnaireAgeChip): AgeFilter {
  return site === "knockit" ? age : "all";
}
