import { SideTip } from "@/app/admin/sidebar";
import { Skeleton } from "@/components/ui/skeleton";

// 사이드바 체육관 줄: 이름 첫 글자 칩 + 이름. name=null이면 불러오는 중
export function GymChip({ name }: { name: string | null }) {
  if (name === null)
    return (
      <div className="flex h-8 min-w-0 items-center gap-2 px-2.5 group-data-[collapsed]:justify-center group-data-[collapsed]:px-0" aria-hidden>
        <Skeleton className="size-5 shrink-0 bg-sidebar-accent" />
        <Skeleton className="h-3 w-24 bg-sidebar-accent group-data-[collapsed]:hidden" />
      </div>
    );
  return (
    <SideTip label={name}>
    <div className="flex h-8 min-w-0 items-center gap-2 px-2.5 text-sm font-medium group-data-[collapsed]:justify-center group-data-[collapsed]:px-0">
      <span className="grid size-5 shrink-0 place-items-center rounded bg-sidebar-primary text-[11px] font-bold text-sidebar-primary-foreground">
        {name[0]}
      </span>
      <span className="truncate group-data-[collapsed]:hidden">{name}</span>
    </div>
    </SideTip>
  );
}
