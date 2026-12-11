/**
 * /manager/style-stats 화면과 PDF 리포트가 함께 쓰는 타입·라벨.
 *
 * 화면(page.tsx)이 집계한 결과를 그대로 PDF(pdf.ts)로 넘기기 때문에
 * 코드 라벨과 축 라벨이 둘 사이에서 어긋나지 않도록 여기 한 곳에 둔다.
 */

export const UNSET = "__unset__";

export const AGES_ORDER = ["25_below", "25_29", "30s", "40s", "50s_above", "10s", "20s", "40s_above"];
export const AGES_LABEL: Record<string, string> = {
  "25_below": "25세 미만",
  "25s_below": "25세 미만",
  "25_29": "25~29",
  "25~29": "25~29",
  "30s": "30대",
  "40s": "40대",
  "50s_above": "50대 이상",
  "10s": "10대 (구)",
  "20s": "20대 (구)",
  "40s_above": "40대 이상 (구)",
  [UNSET]: "미지정",
};

export const GENDER_ORDER = ["female", "male"];
export const GENDER_LABEL: Record<string, string> = {
  female: "여성",
  male: "남성",
  [UNSET]: "미지정",
};

export const agesLabel = (v: string) => AGES_LABEL[v] ?? v;
export const genderLabel = (v: string) => GENDER_LABEL[v] ?? v;

export const pct = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);
export const fmtPct = (v: number) => `${v.toFixed(1)}%`;

/** 코드 한 개의 모든 지표. 화면의 표/막대와 PDF 가 같은 값을 본다. */
export interface CodeStat {
  code: string;
  name: string;
  users: number;
  share: number; // 카드 보유 사용자 대비 비율
  byGender: Record<string, number>;
  byAges: Record<string, number>;
  cross: Record<string, number>; // `${ages}|${gender}` → 사용자 수
  shares: number; // 공유 링크 생성 건수
  cardShares: number; // 그중 카드까지 공유한 건수
  clicks: number; // 공유 링크 클릭 합계
  historyIn: number; // 재진단으로 이 코드가 된 횟수
  historyOut: number; // 재진단으로 이 코드를 떠난 횟수
  anonymous: number; // 로그인 전(비회원) 진단 건수
  anonymousClaimed: number; // 그중 가입·로그인으로 계정에 옮겨진 건수
}

/** 재진단 이동 경로 한 줄. */
export interface Transition {
  from: string;
  to: string;
  count: number;
}

/** PDF 리포트가 그리는 데 필요한 전부. */
export interface StatsSnapshot {
  generatedAt: Date;
  totalUsers: number;
  diagnosedUsers: number;
  undiagnosedUsers: number;
  usedCodes: number;
  totalCodes: number;
  totalShares: number;
  totalCardShares: number;
  totalClicks: number;
  agesKeys: string[];
  genderKeys: string[];
  stats: CodeStat[];
  historyBlocked: boolean;
  historyTotal: number;
  historyUsers: number;
  historyRecent: number;
  transitions: Transition[];
  anonBlocked: boolean;
  anonTotal: number;
  anonClaimed: number;
  anonViaInvite: number;
  anonRecent: number;
  anonByGender: Record<string, number>;
  anonByAges: Record<string, number>;
}
