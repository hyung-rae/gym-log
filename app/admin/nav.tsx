"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { icon, paths } from "@/app/icons";

export const NAV = [
  { href: "/admin", label: "대시보드", icon: paths.home },
  { href: "/admin/members", label: "회원", icon: paths.members },
  { href: "/admin/attendance", label: "출석", icon: paths.attendance },
  { href: "/admin/classes", label: "수업", icon: paths.classes },
] as const;

// owner만 보는 설정 메뉴 (사이드바 아래 "설정" 묶음). 모바일 하단 탭은 4칸이라 넣지 않고 대시보드 버튼으로 들어간다
export const OWNER_NAV = [{ href: "/admin/staff", label: "직원·키오스크", icon: paths.staff }] as const;

// 탭 기본 이름·경로 줄은 설정 메뉴까지 본다
export const ALL_NAV = [...NAV, ...OWNER_NAV];

type Item = { href: string; label: string; icon: React.ReactNode };

export const isActive = (current: string | null, href: string) =>
  current === href || (href !== "/admin" && !!current?.startsWith(`${href}/`));

// 사이드바 항목 공통 모양 (짙은 회색 사이드바 위). 현재 메뉴는 aria-current="page", 접히면 아이콘만 가운데
export const SIDE_ITEM =
  "flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm text-sidebar-foreground/70 pointer-coarse:min-h-11 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground group-data-[collapsed]:justify-center group-data-[collapsed]:px-0";

type Variant = "side" | "tab";

// usePathname은 동적 경로(/members/[id])에서 Suspense가 필요하다: 레이아웃에서 <Suspense fallback={<NavLinks current={null} />}>로 감싼다
export function Nav({ variant, items = NAV, label = "주 메뉴" }: { variant: Variant; items?: readonly Item[]; label?: string }) {
  return <NavLinks current={usePathname()} variant={variant} items={items} label={label} />;
}

export function NavLinks({
  current,
  variant,
  items = NAV,
  label = "주 메뉴",
}: {
  current: string | null;
  variant: Variant;
  items?: readonly Item[];
  label?: string;
}) {
  const side = variant === "side";
  return (
    <nav
      aria-label={label}
      className={
        side
          ? "flex flex-col gap-1"
          : "fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
      }
    >
      {items.map((n) => {
        const active = isActive(current, n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            title={n.label}
            aria-current={active ? "page" : undefined}
            className={
              side
                ? SIDE_ITEM
                : `flex h-14 flex-col items-center justify-center gap-1 text-xs ${
                    active ? "font-semibold text-primary" : "text-muted-foreground"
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
