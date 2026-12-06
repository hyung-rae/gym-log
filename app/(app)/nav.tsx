"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const icon = (d: React.ReactNode, size = "size-4") => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={`${size} shrink-0`} aria-hidden>
    {d}
  </svg>
);

const paths = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  members: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21v-1a6 6 0 0 1 12 0v1M16 4a4 4 0 0 1 0 8M22 21v-1a6 6 0 0 0-4-5.7" />
    </>
  ),
  attendance: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  classes: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
};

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
                ? `flex h-8 items-center gap-2.5 rounded-md px-2 text-sm ${
                    active
                      ? "bg-neutral-200/70 font-medium text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
                      : "text-neutral-600 hover:bg-neutral-200/50 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/60 dark:hover:text-neutral-100"
                  }`
                : `flex h-14 flex-col items-center justify-center gap-1 text-xs ${
                    active ? "font-semibold text-neutral-900 dark:text-neutral-100" : "text-neutral-500"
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
