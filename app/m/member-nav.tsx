"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronsUpDown } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { NavLinks } from "@/app/admin/nav";
import { confirmDialog } from "@/app/confirm";
import { GymChip } from "@/app/gym-chip";
import { paths } from "@/app/icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
  const router = useRouter();
  const { gym, tab } = useView(gyms);
  const href = (t: MemberView["tab"]) => memberHref({ gym: gym?.id ?? "", tab: t, week: null });
  const items = [
    { href: href("week"), label: "시간표", icon: paths.classes },
    { href: href("mine"), label: "내 예약", icon: paths.booked },
    { href: href("record"), label: "내 기록", icon: paths.record },
    ...(variant === "tab" ? [{ href: "/m/me", label: "내 정보", icon: paths.user }] : []),
  ];
  const nav = <NavLinks current={pathname === "/m" ? href(tab) : pathname} variant={variant} items={items} label="회원 메뉴" exact />;
  if (gyms.length) return nav;
  // 등록된 체육관이 없으면 시간표·예약·기록 대신 안내하고, 원하면 내 정보에서 회원 코드를 바로 연다 (내 정보 탭은 그대로)
  const guard = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    if (!a || a.getAttribute("href") === "/m/me") return;
    e.preventDefault();
    e.stopPropagation(); // Link의 이동보다 먼저 막는다
    confirmDialog({
      title: "아직 등록된 체육관이 없습니다",
      message: "체육관 데스크에 내 회원 코드를 보여 주면 등록되고, 그 뒤에 시간표·예약·기록을 볼 수 있습니다.",
      confirmLabel: "회원 코드 열기",
    }).then((ok) => ok && router.push("/m/me?code"));
  };
  return (
    <div className="contents" onClickCapture={guard}>
      {nav}
    </div>
  );
}


// 사이드바 체육관: 한 곳이면 이름, 여러 곳이면 이름을 눌러 드롭다운에서 골라 전환 (지금 탭 유지)
export function MemberGyms({ gyms }: { gyms: MemberGym[] }) {
  const pathname = usePathname();
  const { gym, tab } = useView(gyms);
  const [open, setOpen] = useState(false);
  if (gyms.length < 2) return <GymChip name={gym?.name ?? "등록된 체육관 없음"} />;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`체육관 바꾸기 (지금 ${gym.name})`}
        className="flex w-full items-center rounded-lg pointer-coarse:min-h-11 hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-accent"
      >
        <span className="min-w-0 flex-1 text-left">
          <GymChip name={gym.name} />
        </span>
        <ChevronsUpDown aria-hidden className="mr-2 size-4 shrink-0 text-sidebar-foreground/60 group-data-[collapsed]:hidden" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 gap-0 p-1">
        <nav aria-label="체육관">
          {gyms.map((g) => (
            <Link
              key={g.id}
              href={memberHref({ gym: g.id, tab: pathname === "/m" ? tab : "week", week: null })}
              onClick={() => setOpen(false)}
              aria-current={g.id === gym.id ? "true" : undefined}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 pointer-coarse:min-h-11 hover:bg-accent hover:text-accent-foreground aria-[current=true]:font-medium"
            >
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              {g.id === gym.id && <Check aria-hidden className="size-4 shrink-0" />}
            </Link>
          ))}
        </nav>
      </PopoverContent>
    </Popover>
  );
}

// 폰 상단 바: 지금 체육관 이름만
export function MemberGymName({ gyms }: { gyms: MemberGym[] }) {
  const { gym } = useView(gyms);
  return <span className="min-w-0 truncate text-sm font-medium">{gym?.name ?? "내 정보"}</span>;
}
