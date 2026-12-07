"use client";

import { Tip } from "@/app/tip";
import { useSyncExternalStore } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

// 접힘 상태는 이 브라우저에만 기억한다 (localStorage, 막혀 있으면 메모리)
// shortcut: 서버는 접힘 상태를 몰라 새로고침 직후 한 번 펼친 상태로 그려진다. 깜빡임이 거슬리면 쿠키로 옮겨 서버에서 읽는다.
const KEY = "gym-log:sidebar-collapsed";
const EVENT = "gym-log:sidebar";
let memory = false;

const read = () => {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? memory : v === "1";
  } catch {
    return memory;
  }
};
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

// 사이드바 안 항목의 툴팁: 접혀서 글자가 안 보일 때만 오른쪽에 뜬다 (펼쳤을 때는 글자가 이미 있다)
export function SideTip({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribe, read, () => false);
  return (
    <Tip label={label} side="right" disabled={!collapsed}>
      {children}
    </Tip>
  );
}

export function Sidebar({
  brand,
  gym,
  footer,
  children,
}: {
  brand: React.ReactNode;
  gym: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const collapsed = useSyncExternalStore(subscribe, read, () => false);
  const toggle = () => {
    memory = !collapsed;
    try {
      localStorage.setItem(KEY, memory ? "1" : "0");
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  };

  return (
    // 자식(서버 컴포넌트 포함)은 group-data-[collapsed]:hidden으로 라벨을 숨긴다
    <aside
      data-collapsed={collapsed ? "" : undefined}
      className="group my-2 ml-2 hidden w-60 shrink-0 flex-col gap-3 overflow-y-auto rounded-2xl bg-sidebar p-3 text-sidebar-foreground shadow-lg ring-1 ring-sidebar-border transition-[width] duration-150 data-[collapsed]:w-16 lg:flex"
    >
      <div className="flex h-9 items-center gap-1 group-data-[collapsed]:justify-center">
        <div className="min-w-0 flex-1 truncate group-data-[collapsed]:hidden">{brand}</div>
        {/* shadcn ghost 버튼은 aria-expanded일 때 밝은 바탕이 되어 일반 버튼으로 */}
        <Tip label={collapsed ? "사이드바 펼치기" : "사이드바 접기"} side="right">
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
          aria-expanded={!collapsed}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring pointer-coarse:size-11"
        >
          {collapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
        </button>
        </Tip>
      </div>
      {gym}
      {children}
      <div className="mt-auto">{footer}</div>
    </aside>
  );
}
