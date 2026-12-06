"use client";

import { useSyncExternalStore } from "react";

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
      className="group hidden h-full w-60 shrink-0 flex-col gap-2 overflow-y-auto border-r border-neutral-200 bg-neutral-100 p-2 transition-[width] duration-150 data-[collapsed]:w-12 lg:flex dark:border-neutral-800 dark:bg-neutral-800/40"
    >
      <div className="flex h-8 items-center gap-1">
        <div className="min-w-0 flex-1 truncate group-data-[collapsed]:hidden">{brand}</div>
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
          aria-expanded={!collapsed}
          title={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
          className="side-item size-8 shrink-0 justify-center px-0"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" className="size-4" aria-hidden>
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M9 4v16" />
          </svg>
        </button>
      </div>
      {gym}
      {children}
      <div className="mt-auto">{footer}</div>
    </aside>
  );
}
