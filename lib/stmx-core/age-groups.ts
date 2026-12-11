type DictKey = string;

/**
 * 연령대 코드 — `profiles.ages` 에 저장되는 값. 배열 순서가 곧 슬라이더 눈금 순서다.
 *
 * DB CHECK 제약(`sqls/update-profiles-ages-25-buckets.sql`)과 반드시 같은 목록이어야
 * 한다. 같은 코드가 초대 설문 제출(`external_questionnaire_submissions.ages`),
 * Style ID 카드 이미지 매핑(`style_templates.ages`), 피드 광고 타깃
 * (`feed_ads.target_ages`)에도 쓰인다.
 *
 * 예전 `10s` · `20s` 는 `25_below` · `25_29` 로 옮겼다(위 SQL 이 기존 행을 이관한다).
 */
export const AGE_GROUPS = ["25_below", "25_29", "30s", "40s", "50s_above"] as const;

export type AgeGroup = (typeof AGE_GROUPS)[number];

/** 연령대 코드 → 사전 키. */
export const AGE_GROUP_KEYS = {
  "25_below": "nickname.ageUnder25",
  "25_29": "nickname.age25to29",
  "30s": "nickname.age30s",
  "40s": "nickname.age40s",
  "50s_above": "nickname.age50sAbove",
} as const satisfies Record<AgeGroup, DictKey>;

/**
 * 연령대 슬라이더의 첫·끝 눈금을 바 양 끝에서 들이는 거리(px).
 * 눈금마다 값을 적으므로, 가장 긴 가장자리 문구('25세 미만')가 카드 밖으로
 * 나가지 않을 만큼 들인다.
 */
export const AGE_SLIDER_TICK_INSET = 24;

export function isAgeGroup(value: unknown): value is AgeGroup {
  return typeof value === "string" && (AGE_GROUPS as readonly string[]).includes(value);
}

/**
 * 10대 카드 아트가 들어 있는 `style_templates.ages` 값. 앞의 것을 먼저 쓴다.
 * 마이그레이션(`sqls/update-profiles-ages-25-buckets.sql`)이 `10s` 행을 `25_below` 로
 * 옮기지만, 실행 전후 어느 쪽 DB 에서도 같은 카드가 나오도록 둘 다 본다.
 */
const TEEN_CARD_AGES = ["25_below", "10s"] as const;

/** 나머지 연령대가 모두 쓰는 30대 카드. */
const ADULT_CARD_AGES = ["30s"] as const;

/**
 * Style ID 카드 이미지(`style_templates.ages`)를 고를 때 볼 연령대 값들, 우선순위 순.
 *
 * 카드 아트는 두 벌뿐이다 — 연령대가 `10s`(옛 코드)나 `25_below` 이면 10대 카드를,
 * 그 밖(25~29·30대·40대·50대 이상, 옛 `20s`, 연령대 없음)은 모두 30대 카드를 쓴다.
 */
export function styleCardAgesFor(ages: string | null | undefined): readonly string[] {
  return ages === "25_below" || ages === "10s" ? TEEN_CARD_AGES : ADULT_CARD_AGES;
}
