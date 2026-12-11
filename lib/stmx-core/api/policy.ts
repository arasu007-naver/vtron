/**
 * 약관 원문 API 의 응답 모양. 앱의 `/policy` 화면(가입 약관 시트에서 연다)이 쓴다.
 *
 * 라우트(로그인 불필요 — 웹 `/policy` 도 방문자 권한으로 읽는다)
 *  - `GET /api/policies` → [[PoliciesResponse]]
 */

/**
 * 약관 종류. 종류마다 DB 테이블이 하나씩 있다([[POLICY_TABLES]]).
 *  - `marketing` · `thirdParty` 는 네이버 로그인 플러스의 '서비스 약관 정보'에 등록하는 문서다
 *    (웹 `/policy?tab=marketing|thirdParty`). 가입 약관 시트에는 아직 없다.
 */
export const POLICY_TYPES = ["terms", "privacy", "consent", "marketing", "thirdParty"] as const;

export type PolicyType = (typeof POLICY_TYPES)[number];

export function isPolicyType(value: unknown): value is PolicyType {
  return typeof value === "string" && (POLICY_TYPES as readonly string[]).includes(value);
}

/** 종류별 테이블. 다섯 테이블은 모양이 같다([[PolicyRow]]). */
export const POLICY_TABLES = {
  terms: "terms_policies",
  privacy: "privacy_policies",
  consent: "consent_policies",
  marketing: "marketing_policies",
  thirdParty: "third_party_policies",
} as const satisfies Record<PolicyType, string>;

/** 약관 테이블 한 행. 웹 `lib/policies.ts` 의 PolicyRow 와 같다. */
export interface PolicyRow {
  id: number;
  title: string;
  /** 본문. HTML 이 아니라 줄바꿈으로 나눈 평문이다(빈 줄 = 문단, `제 N 조` 로 시작하면 조항). */
  content: string;
  /** `YYYY-MM-DD` */
  effective_date: string;
  updated_at?: string;
  written_by?: string | null;
}

/** 종류별 약관. 각 목록은 시행일 최신순이다. */
export type PoliciesResponse = Record<PolicyType, PolicyRow[]>;
