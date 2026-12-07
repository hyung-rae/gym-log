"use client";

import { Tip } from "@/app/tip";
import { useRef, useState } from "react";
import { Ellipsis } from "lucide-react";
import { confirmDialog, splitMessage } from "@/app/confirm";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

// 카드 · 행의 덜 쓰는 행동을 "⋯" 메뉴에 모은다 (예: 이용권 상품의 수정 · 삭제).
// event: 그 이름의 window 이벤트를 보낸다 → 같은 openEvent를 가진 FormDialog가 열린다.
// action: 서버 액션을 부른다. confirm이 있으면 전용 확인 창으로 먼저 묻는다 (확인 버튼 글자 = 메뉴 글자).
// 폼은 메뉴 밖에 둔다: 메뉴가 닫히면 안의 내용이 사라져, 확인 창에서 돌아왔을 때 제출할 폼이 없어지기 때문
export type MenuItem = { label: string; event?: string; action?: () => Promise<void>; confirm?: string; danger?: boolean };

export function MoreMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const forms = useRef<(HTMLFormElement | null)[]>([]);
  const run = async (item: MenuItem, i: number) => {
    setOpen(false);
    if (item.event) return void window.dispatchEvent(new Event(item.event));
    if (item.confirm && !(await confirmDialog({ ...splitMessage(item.confirm), confirmLabel: item.label, danger: item.danger }))) return;
    forms.current[i]?.requestSubmit();
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tip label="더보기">
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={`${label} 더보기`} className="text-muted-foreground hover:text-foreground">
            <Ellipsis className="size-4" aria-hidden />
          </Button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="end" className="w-auto min-w-28 gap-0 p-1">
        {items.map((item, i) => (
          <button
            key={item.label}
            type="button"
            onClick={() => run(item, i)}
            className={`rounded-sm px-2.5 py-1.5 text-left text-sm hover:bg-accent focus-visible:bg-accent pointer-coarse:min-h-11 ${item.danger ? "text-destructive" : ""}`}
          >
            {item.label}
          </button>
        ))}
      </PopoverContent>
      {items.map((item, i) => item.action && <form key={item.label} ref={(el) => void (forms.current[i] = el)} action={item.action} hidden />)}
    </Popover>
  );
}
