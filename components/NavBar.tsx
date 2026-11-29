"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Sparkles } from "lucide-react";
import { NAVBAR_LINKS as LINKS } from "./nav-links";
import { authFetch, logout } from "@/lib/auth-client";

/**
 * 전역 상단 내비게이션.
 *
 * 루트 레이아웃에 한 번만 붙어 모든 페이지 위에 뜬다. 이전에는 스튜디오 헤더에만
 * 라우트 링크가 있어서 `/tryon` · `/mov` 로 넘어가면 돌아올 길이 없었다.
 *
 * `/login` 에서는 렌더하지 않는다 — 유일한 공개 라우트이고, 세션이 없는 화면에
 * 보호된 라우트 목록과 로그아웃 버튼을 띄울 이유가 없다.
 */

// `/products` 가 `/products-2-link` 까지 켜지지 않도록 경계(`/`)까지 본다. 합친 링크는 match 의 경로 어디서든 켜진다.
const isActive = (pathname: string, match: string[]) =>
  match.some((href) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)));

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  // 브랜드 계정(관리자가 아닌 세션)은 /trend-track 만 쓰므로 라우트 링크를 숨긴다. 그 화면에서만 확인한다.
  const [isBrandAccount, setIsBrandAccount] = useState(false);
  const onTrendTrack = pathname === "/trend-track" || pathname.startsWith("/trend-track/");

  useEffect(() => {
    if (!onTrendTrack) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch("/api/trend-track/me", { redirectOnUnauthorized: false });
        const data = res.ok ? await res.json() : null;
        if (!cancelled) setIsBrandAccount(data?.account?.isAdmin === false);
      } catch {
        if (!cancelled) setIsBrandAccount(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onTrendTrack]);

  // /test-demo 는 로그인 없이 보는 공개 페이지라 띄우지 않는다
  if (pathname === "/login" || pathname.startsWith("/login/") || pathname === "/test-demo") return null;

  // 세션을 끊으면 프록시 가드가 /login 으로 돌려보낸다.
  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <nav
      aria-label="주 메뉴"
      className="flex-none flex items-center gap-2 px-3 py-1.5 border-b border-[var(--color-divider)] bg-[var(--color-panel)] select-none"
    >
      <Link
        href="/"
        className="flex items-center gap-1.5 pr-2 mr-1 no-underline"
        title="Full-Look Style ID"
      >
        <Sparkles className="w-3.5 h-3.5 text-[var(--color-accent)]" />
        <span className="font-[family-name:var(--font-heading)] font-semibold text-[19.8px] tracking-[0.18em] uppercase text-black">
          STMX
        </span>
      </Link>

      <div className="flex items-center gap-1 min-w-0 overflow-x-auto vt-scroll">
        {(onTrendTrack && isBrandAccount ? [] : LINKS).map(({ href, label, icon: Icon, title, match }) => {
          const active = isActive(pathname, match);
          return (
            <Link
              key={href}
              href={href}
              title={title}
              aria-current={active ? "page" : undefined}
              className={`px-2.5 py-1 text-[20.7px] rounded-full flex items-center gap-1 whitespace-nowrap transition-colors ${active
                  ? "bg-[rgba(182,130,53,0.16)] text-black font-semibold"
                  : "text-black hover:bg-[rgba(32,31,29,0.06)] hover:text-black"
                }`}
            >
              <Icon
                className={`w-3 h-3 flex-none ${active ? "text-[var(--color-accent-700)]" : ""
                  }`}
              />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleSignOut}
        disabled={isSigningOut}
        title="로그아웃"
        aria-label="로그아웃"
        className="ml-auto flex-none px-2 py-1 text-[20.7px] rounded-full btn btn-secondary flex items-center gap-1 disabled:opacity-60"
      >
        <LogOut className="w-3 h-3 text-[var(--color-accent-700)]" />
        <span className="hidden md:inline">로그아웃</span>
      </button>
    </nav>
  );
}
