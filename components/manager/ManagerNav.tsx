"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { MANAGER_NAV_ITEMS } from "./manager-nav-items";

/**
 * /manager/* 페이지의 하위 내비게이션. stmx-web `components/NavBar.tsx` 와 같은 링크 묶음이고
 * 링크는 vtron 경로다. 관리자만 들어오는 앱이라(proxy.ts) NavBar 의 is_admin 검사와 로그인 · 로그아웃
 * 버튼은 두지 않는다.
 */

export default function ManagerNav() {
  const pathname = usePathname() || "";

  return (
    <nav className="sticky top-0 z-40 flex w-full flex-wrap items-center gap-x-6 gap-y-3 border-b border-zinc-800/60 bg-zinc-950/80 px-4 py-3 backdrop-blur-md sm:px-6 lg:h-16 lg:flex-nowrap lg:py-0">
      <Link
        href="/manager"
        className="shrink-0 mr-4 flex items-center gap-2 text-lg font-bold tracking-tight text-white transition-colors hover:text-[#FAEA4C]"
      >
        <img src="/assets/logo/stmx-logo-white.svg" alt="STMX" className="h-[17px] w-[75px] object-contain" />
        Admin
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
