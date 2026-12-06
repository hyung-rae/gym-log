"use client";

import { useSyncExternalStore } from "react";
import { icon } from "@/app/icons";

// 목록 보기: 카드 그리드(기본) ↔ 표. 고른 보기는 목록별로 이 브라우저에 기억한다 (localStorage, 막혀 있으면 메모리)
// shortcut: 서버는 고른 보기를 몰라 새로고침 직후 한 번 카드로 그려진다. 깜빡임이 거슬리면 쿠키로 옮겨 서버에서 읽는다.
type View = "card" | "table";
const EVENT = "gym-log:view";
const memory: Record<string, View> = {};
const keyOf = (id: string) => `gym-log:view:${id}`;

const read = (id: string): View => {
  try {
    return localStorage.getItem(keyOf(id)) === "table" ? "table" : "card";
  } catch {
    return memory[id] ?? "card";
  }
};
const save = (id: string, v: View) => {
  memory[id] = v;
  try {
    localStorage.setItem(keyOf(id), v);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
};
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

const OPTIONS = [
  {
    view: "card",
    label: "카드로 보기",
    d: (
      <>
        <rect x="4" y="4" width="7" height="7" rx="1.5" />
        <rect x="13" y="4" width="7" height="7" rx="1.5" />
        <rect x="4" y="13" width="7" height="7" rx="1.5" />
        <rect x="13" y="13" width="7" height="7" rx="1.5" />
      </>
    ),
  },
  { view: "table", label: "표로 보기", d: <path d="M4 6h16M4 12h16M4 18h16" /> },
] as const;

// toolbar(필터 탭 등)는 왼쪽, 보기 전환은 오른쪽 같은 줄. cards·table은 서버에서 그린 두 모양
export function ViewSwitch({
  id,
  toolbar,
  cards,
  table,
}: {
  id: string;
  toolbar?: React.ReactNode;
  cards: React.ReactNode;
  table: React.ReactNode;
}) {
  const view = useSyncExternalStore(subscribe, () => read(id), () => "card" as View);

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{toolbar}</div>
        <div role="group" aria-label="목록 보기" className="flex shrink-0 rounded-full bg-neutral-200/70 p-0.5 dark:bg-neutral-800">
          {OPTIONS.map((o) => (
            <button
              key={o.view}
              type="button"
              onClick={() => save(id, o.view)}
              aria-pressed={view === o.view}
              aria-label={o.label}
              title={o.label}
              className={`grid size-8 place-items-center rounded-full pointer-coarse:size-11 ${
                view === o.view
                  ? "bg-white text-neutral-900 shadow-card dark:bg-neutral-900 dark:text-neutral-100"
                  : "text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
              }`}
            >
              {icon(o.d)}
            </button>
          ))}
        </div>
      </div>
      {view === "card" ? cards : table}
    </>
  );
}
