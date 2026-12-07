"use client";

import { useState } from "react";
import { Popover } from "radix-ui";
import { icon, paths } from "@/app/icons";

// 라벨 옆 (?) 도움말 툴팁: 마우스는 올리면, 터치·키보드는 누르면 열린다.
// FormDialog(<dialog> 최상위 층) 안에서도 보이도록 Portal 없이 그 자리에 그린다
export function Hint({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const hover = (v: boolean) => (e: React.PointerEvent) => e.pointerType === "mouse" && setOpen(v);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        type="button"
        aria-label={`${label} 도움말`}
        onPointerEnter={hover(true)}
        onPointerLeave={hover(false)}
        className="-m-1 rounded-full p-1 text-muted-foreground hover:text-foreground pointer-coarse:-m-2.5 pointer-coarse:p-2.5"
      >
        {icon(paths.help, "size-3.5")}
      </Popover.Trigger>
      <Popover.Content
        side="top"
        sideOffset={6}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="z-50 max-w-60 rounded-md bg-foreground px-2.5 py-1.5 text-xs leading-normal font-normal text-background shadow-md"
      >
        {children}
      </Popover.Content>
    </Popover.Root>
  );
}
