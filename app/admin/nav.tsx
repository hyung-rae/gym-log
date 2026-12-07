"use client";

import { SideTip } from "./sidebar";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { icon, paths } from "@/app/icons";

export const NAV = [
  { href: "/admin", label: "대시보드", icon: paths.home },
  { href: "/admin/members", label: "회원", icon: paths.members },
  { href: "/admin/classes", label: "수업", icon: paths.classes },
] as const;

// owner만 보는 설정 메뉴 (사이드바 아래 "설정" 묶음). 모바일 하단 탭은 4칸이라 넣지 않고 대시보드 버튼으로 들어간다
export const OWNER_NAV = [
  { href: "/admin/products", label: "이용권 상품", icon: paths.pass },
  { href: "/admin/staff", label: "직원", icon: paths.staff },
  { href: "/admin/kiosks", label: "키오스크", icon: paths.kiosk },
] as const;

// 내 정보: 메뉴가 아니라 사이드바 아래 프로필 칩·폰 상단 바 버튼으로 간다 (app/shell.tsx)
export const ME_NAV = { href: "/admin/me", label: "내 정보", icon: paths.user } as const;

// 화면 탭의 기본 이름·아이콘은 설정 메뉴·내 정보까지 본다
export const ALL_NAV = [...NAV, ...OWNER_NAV, ME_NAV];

export type NavItem = { href: string; label: string; icon: React.ReactNode };

export const isActive = (current: string | null, href: string) =>
  current === href || (href !== "/admin" && !!current?.startsWith(`${href}/`));

// 사이드바 항목 공통 모양 (짙은 회색 사이드바 위). 현재 메뉴는 aria-current="page", 접히면 아이콘만 가운데
export const SIDE_ITEM =
  "flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm text-sidebar-foreground/70 pointer-coarse:min-h-11 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground group-data-[collapsed]:justify-center group-data-[collapsed]:px-0";

type Variant = "side" | "tab";

// usePathname은 동적 경로(/members/[id])에서 Suspense가 필요하다: 레이아웃에서 <Suspense fallback={<NavLinks current={null} />}>로 감싼다
export function Nav({ variant, items = NAV, label = "주 메뉴" }: { variant: Variant; items?: readonly NavItem[]; label?: string }) {
  return <NavLinks current={usePathname()} variant={variant} items={items} label={label} />;
}

export function NavLinks({
  current,
  variant,
  items = NAV,
  label = "주 메뉴",
  exact = false,
}: {
  current: string | null;
  variant: Variant;
  items?: readonly NavItem[];
  label?: string;
  exact?: boolean; // 회원 메뉴처럼 주소가 ?tab=로만 갈리면 하위 경로로 켜지지 않게
}) {
  const side = variant === "side";
  return (
    <nav
      aria-label={label}
      className={
        side
          ? "flex flex-col gap-1"
          : "fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
      }
    >
      {items.map((n) => {
        const active = exact ? current === n.href : isActive(current, n.href);
        return (
          <SideTip key={n.href} label={side ? n.label : null}>
          <Link
            href={n.href}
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
          </SideTip>
        );
      })}
    </nav>
  );
}
