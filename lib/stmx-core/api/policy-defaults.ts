/**
 * DB 에 행이 없거나 읽지 못할 때 보여 줄 약관 원문 — `marketing` · `thirdParty` 두 종류.
 *
 * DB 의 첫 판(supabase/migrations/20261207000000_marketing_third_party_policies.sql)과 같은 글이다.
 * 이후 개정은 관리자 화면(`/manager/policy-manager`)에서 DB 에 새 판으로 올린다 — 여기를 고치지 않는다.
 * 웹 `/policy` · 관리자 화면 · 앱 `/policy` 가 함께 쓴다.
 */
import type { PolicyType } from "./policy";

export interface DefaultPolicyDocument {
  title: string;
  content: string;
  /** `YYYY-MM-DD` */
  effective_date: string;
}

export const DEFAULT_EXTRA_POLICIES = {
  marketing: {
    title: "마케팅 정보 활용 동의",
    content: `RSK Company(이하 "회사")는 STMX 서비스의 이벤트·혜택 안내와 맞춤형 추천을 위하여 아래와 같이 개인정보를 이용하고 광고성 정보를 보내고자 합니다. 이 동의는 선택 사항이며, 동의하지 않아도 STMX 서비스를 이용할 수 있습니다.

1. 이용 목적
- 신규 서비스, 이벤트, 프로모션, 할인·쿠폰 등 혜택 정보 안내
- 스타일 진단 결과에 기반한 맞춤형 상품·콘텐츠 추천 및 광고
- 제휴사 프로모션(네이버 등) 참여 안내 및 경품·리워드 지급

2. 이용 항목
- 이름(닉네임), 이메일 주소, 휴대전화번호, 성별, 연령대
- 스타일 진단 결과(Style ID 및 스타일 값), 서비스 이용 기록

3. 전송 방법
- 이메일, 문자 메시지(SMS·LMS), 앱 푸시 알림, 네이버 톡톡 등 메신저

4. 보유 및 이용 기간
- 동의 철회 또는 회원 탈퇴 시까지 (철회 시 지체 없이 파기)

5. 동의 철회
- 언제든지 설정 화면, 수신한 메시지의 수신거부 안내 또는 고객센터를 통해 동의를 철회할 수 있습니다. 철회하더라도 서비스 이용에는 제한이 없습니다.

회사는 정보통신망법에 따라 2년마다 수신 동의 여부를 다시 확인합니다.`,
    effective_date: "2026-12-07",
  },
  thirdParty: {
    title: "개인정보 제3자 제공 동의",
    content: `RSK Company(이하 "회사")는 네이버와 함께 진행하는 스타일 진단 프로모션을 위하여 아래와 같이 개인정보를 제3자에게 제공합니다. 내용을 자세히 읽으신 후 동의 여부를 결정해 주시기 바랍니다.

1. 제공받는 자
- 네이버 주식회사

2. 제공 목적
- 네이버 프로모션 페이지에서 스타일 진단 결과에 맞는 상품 추천 및 혜택(쿠폰·포인트 등) 제공
- 네이버 회원과 스타일 진단 결과의 연결 및 프로모션 참여 확인

3. 제공 항목
- 네이버 회원 식별값, 스타일 진단 결과(Style ID 및 스타일 값), 진단 일시

4. 보유 및 이용 기간
- 제공 목적 달성 시 또는 프로모션 종료 시까지 (관계 법령에 보존 의무가 있으면 그 기간까지)

5. 동의 거부 권리 및 거부 시 불이익
- 동의를 거부할 권리가 있습니다. 다만 이 동의는 네이버 로그인을 통한 스타일 진단 프로모션 참여에 필요한 필수 항목이므로, 거부하시면 네이버 로그인 및 프로모션 참여(스타일 진단 결과 전달, 혜택 지급)가 제한됩니다.`,
    effective_date: "2026-12-07",
  },
} as const satisfies Record<Extract<PolicyType, "marketing" | "thirdParty">, DefaultPolicyDocument>;
