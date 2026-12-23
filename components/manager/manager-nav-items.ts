/** /manager/* 하위 내비게이션 링크 — stmx-web NavBar 의 링크 묶음(경로는 vtron 기준). */

interface NavItem {
  label: string;
  href: string;
  isActive: (pathname: string) => boolean;
}

export const MANAGER_NAV_ITEMS: NavItem[] = [
  { label: "사용자 관리", href: "/manager/users", isActive: (p) => p === "/manager/users" || p === "/manager" },
  { label: "스타일 아이디 관리", href: "/manager/style-code", isActive: (p) => p.startsWith("/manager/style-code") },
  { label: "가입자 통계", href: "/manager/signup-stats", isActive: (p) => p.startsWith("/manager/signup-stats") },
  { label: "카드 통계", href: "/manager/style-stats", isActive: (p) => p.startsWith("/manager/style-stats") },
  { label: "계산 통계", href: "/manager/questionaires-stat", isActive: (p) => p.startsWith("/manager/questionaires-stat") },
  { label: "카드 에셋 관리", href: "/manager/assets/style-cards", isActive: (p) => p.startsWith("/manager/assets") },
  { label: "카드 변경 로그", href: "/manager/style-card-logs", isActive: (p) => p.startsWith("/manager/style-card-logs") },
  { label: "문서 로그", href: "/manager/docs-log", isActive: (p) => p.startsWith("/manager/docs-log") },
  { label: "설문 문항 관리", href: "/manager/questionnaires", isActive: (p) => p.startsWith("/manager/questionnaires") },
  { label: "설문 이미지 관리", href: "/manager/style-id-decision-images", isActive: (p) => p.startsWith("/manager/style-id-decision-images") },
  { label: "스타일 계산", href: "/manager/style-calculator", isActive: (p) => p.startsWith("/manager/style-calculator") },
  { label: "약관 관리", href: "/manager/policy-manager", isActive: (p) => p.startsWith("/manager/policy-manager") },
  { label: "리소스 관리", href: "/manager/resources", isActive: (p) => p.startsWith("/manager/resources") },
  { label: "고객지원 관리", href: "/manager/support-management", isActive: (p) => p.startsWith("/manager/support-management") },
  { label: "환경변수", href: "/manager/env", isActive: (p) => p.startsWith("/manager/env") },
  { label: "TestFlight 테스터", href: "/manager/testflight-tester", isActive: (p) => p.startsWith("/manager/testflight-tester") },
  { label: "앱 버전", href: "/manager/app-releases", isActive: (p) => p.startsWith("/manager/app-releases") },
  { label: "Instagram Imports", href: "/manager/instagram-imports", isActive: (p) => p.startsWith("/manager/instagram-imports") },
];
