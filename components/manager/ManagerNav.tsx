"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * /manager/* 페이지의 하위 내비게이션. stmx-web `components/NavBar.tsx` 와 같은 링크 묶음이고
 * 링크는 vtron 경로다. 관리자만 들어오는 앱이라(proxy.ts) NavBar 의 is_admin 검사와 로그인 · 로그아웃
 * 버튼은 두지 않는다.
 */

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
];

export default function ManagerNav() {
  const pathname = usePathname() || "";

  return (
    <nav className="sticky top-0 z-40 flex w-full flex-wrap items-center gap-x-6 gap-y-3 border-b border-zinc-800/60 bg-zinc-950/80 px-4 py-3 backdrop-blur-md sm:px-6 lg:h-16 lg:flex-nowrap lg:py-0">
      <Link
        href="/manager"
        className="shrink-0 mr-4 text-lg font-bold tracking-tight text-white transition-colors hover:text-[#FAEA4C]"
      >
        STMX Admin
      </Link>
      <div className="no-scrollbar flex w-full items-center gap-1 overflow-x-auto py-1 text-xs sm:gap-2 sm:text-sm lg:w-auto">
        {MANAGER_NAV_ITEMS.map((item) => {
          const active = item.isActive(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs transition-all sm:text-sm ${
                active
                  ? "border-zinc-800/90 bg-zinc-900 font-bold text-[#FAEA4C] shadow-sm"
                  : "border-transparent font-medium text-zinc-400 hover:bg-zinc-900/40 hover:text-white"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
