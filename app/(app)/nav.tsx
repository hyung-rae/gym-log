"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { icon, paths } from "@/app/icons";

export const NAV = [
  { href: "/", label: "대시보드", icon: paths.home },
  { href: "/members", label: "회원", icon: paths.members },
  { href: "/attendance", label: "출석", icon: paths.attendance },
  { href: "/classes", label: "수업", icon: paths.classes },
] as const;

export const isActive = (current: string | null, href: string) =>
  current === href || (href !== "/" && !!current?.startsWith(`${href}/`));

type Variant = "side" | "tab";

// usePathname은 동적 경로(/members/[id])에서 Suspense가 필요하다: 레이아웃에서 <Suspense fallback={<NavLinks current={null} />}>로 감싼다
export function Nav({ variant }: { variant: Variant }) {
  return <NavLinks current={usePathname()} variant={variant} />;
}

export function NavLinks({ current, variant }: { current: string | null; variant: Variant }) {
  const side = variant === "side";
  return (
    <nav
      aria-label="주 메뉴"
      className={
        side
          ? "flex flex-col gap-px"
          : "fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden dark:border-neutral-800 dark:bg-neutral-900"
      }
    >
      {NAV.map((n) => {
        const active = isActive(current, n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            title={n.label}
            aria-current={active ? "page" : undefined}
            className={
              side
                ? `side-item ${active ? "bg-brand/10 font-medium text-brand hover:bg-brand/15 hover:text-brand dark:bg-brand/20 dark:text-brand-light dark:hover:text-brand-light" : ""}`
                : `flex h-14 flex-col items-center justify-center gap-1 text-xs ${
                    active ? "font-semibold text-brand dark:text-brand-light" : "text-neutral-500"
                  }`
            }
          >
            {icon(n.icon, side ? "size-4" : "size-5")}
            <span className={side ? "truncate group-data-[collapsed]:hidden" : undefined}>{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
