"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { NavLinks } from "@/app/admin/nav";
import { GymChip } from "@/app/gym-chip";
import { paths } from "@/app/icons";
import { memberHref, type MemberView } from "./path";

export type MemberGym = { id: string; name: string };

// 지금 보는 체육관·탭 (/m?gym=&tab=). 체육관이 없거나 모르는 값이면 첫 체육관
function useView(gyms: MemberGym[]) {
  const sp = useSearchParams();
  const gym = gyms.find((g) => g.id === sp.get("gym")) ?? gyms[0];
  const t = sp.get("tab");
  const tab: MemberView["tab"] = t === "mine" || t === "record" ? t : "week";
  return { gym, tab };
}

// 회원 메뉴: 사이드바는 시간표 · 내 예약 · 내 기록 (내 정보는 프로필 칩), 폰 하단 탭은 내 정보까지 4칸
export function MemberNav({ variant, gyms }: { variant: "side" | "tab"; gyms: MemberGym[] }) {
  const pathname = usePathname();
  const { gym, tab } = useView(gyms);
  const href = (t: MemberView["tab"]) => memberHref({ gym: gym?.id ?? "", tab: t, week: null });
  const items = [
    { href: href("week"), label: "시간표", icon: paths.classes },
    { href: href("mine"), label: "내 예약", icon: paths.booked },
    { href: href("record"), label: "내 기록", icon: paths.record },
    ...(variant === "tab" ? [{ href: "/m/me", label: "내 정보", icon: paths.user }] : []),
  ];
  return <NavLinks current={pathname === "/m" ? href(tab) : pathname} variant={variant} items={items} label="회원 메뉴" exact />;
}

// 사이드바 체육관: 한 곳이면 이름, 여러 곳이면 목록에서 골라 전환 (지금 탭 유지)
export function MemberGyms({ gyms }: { gyms: MemberGym[] }) {
  const pathname = usePathname();
  const { gym, tab } = useView(gyms);
  if (gyms.length < 2) return <GymChip name={gym?.name ?? "등록된 체육관 없음"} />;
  return (
    <nav aria-label="체육관" className="space-y-0.5">
      {gyms.map((g) => (
        <Link
          key={g.id}
          href={memberHref({ gym: g.id, tab: pathname === "/m" ? tab : "week", week: null })}
          aria-current={pathname === "/m" && g.id === gym.id ? "true" : undefined}
          className="block rounded-lg hover:bg-sidebar-accent aria-[current=true]:bg-sidebar-accent"
        >
          <GymChip name={g.name} />
        </Link>
      ))}
    </nav>
  );
}

// 폰 상단 바: 지금 체육관 이름만
export function MemberGymName({ gyms }: { gyms: MemberGym[] }) {
  const { gym } = useView(gyms);
  return <span className="min-w-0 truncate text-sm font-medium">{gym?.name ?? "내 정보"}</span>;
}
