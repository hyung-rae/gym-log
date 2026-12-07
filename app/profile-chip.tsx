"use client";

import { SideTip } from "@/app/admin/sidebar";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/app/avatar";

export type Profile = { href: string; name: string; avatar?: string };

// 사이드바 맨 아래 프로필 칩(누르면 내 정보): 사진 + 이름 한 줄, 높이는 옆 로그아웃 버튼과 같게. 내 정보 화면이면 켜진다. 접히면 사진만
export function ProfileChip({ me }: { me: Profile }) {
  const current = usePathname() === me.href;
  return (
    <SideTip label={`${me.name} · 내 정보`}>
    <Link
      href={me.href}
      aria-label={`${me.name} · 내 정보`}
      aria-current={current ? "page" : undefined}
      className="flex min-w-0 flex-1 items-center gap-2 h-9 rounded-lg px-2 text-sm text-sidebar-foreground/80 pointer-coarse:h-11 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground group-data-[collapsed]:justify-center group-data-[collapsed]:px-0"
    >
      <Avatar src={me.avatar} name={me.name} className="size-6 bg-sidebar-primary text-xs text-sidebar-primary-foreground" />
      <span className="min-w-0 truncate font-medium group-data-[collapsed]:hidden">{me.name}</span>
    </Link>
    </SideTip>
  );
}
