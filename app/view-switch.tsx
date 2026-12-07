"use client";

import { Tip } from "@/app/tip";
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { icon } from "@/app/icons";
import { SubmitButton } from "@/app/submit-button";
import { Button } from "@/components/ui/button";

// 목록 보기: 카드 그리드(기본) ↔ 표. 고른 보기는 목록별로 이 브라우저에 기억한다 (localStorage, 막혀 있으면 메모리)
// shortcut: 서버는 고른 보기를 몰라 새로고침 직후 한 번 카드로 그려진다. 깜빡임이 거슬리면 쿠키로 옮겨 서버에서 읽는다.
type View = "grid" | "table";
const EVENT = "gym-log:view";
const memory: Record<string, View> = {};
const keyOf = (id: string) => `gym-log:view:${id}`;

const read = (id: string): View => {
  try {
    return localStorage.getItem(keyOf(id)) === "table" ? "table" : "grid";
  } catch {
    return memory[id] ?? "grid";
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
    view: "grid",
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

// 골라서 일괄 삭제: ids는 고를 수 있는(지울 수 있는) 행, action은 고른 id들을 FormData "id"로 받는 서버 액션. verb 기본 "삭제"(키오스크는 "해제")
type Select = { ids: string[]; action: (fd: FormData) => Promise<void>; noun: string; unit: string; verb?: string };
// 받침이 있으면 "을", 없으면 "를" (회원을 / 키오스크 기기를)
const eul = (w: string) => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? "을" : "를");
const Selection = createContext<{ chosen: Set<string>; ids: string[]; set: (s: Set<string>) => void } | null>(null);

// toolbar(필터 탭 등)는 왼쪽, 보기 전환은 오른쪽 같은 줄. cards·table은 서버에서 그린 두 모양.
// select를 주면 카드·행의 SelectCheck로 고르고, 고르는 동안 toolbar 자리가 선택 바(개수·해제·삭제)로 바뀐다
export function ViewSwitch({
  id,
  toolbar,
  cards,
  table,
  select,
}: {
  id: string;
  toolbar?: React.ReactNode;
  cards: React.ReactNode;
  table: React.ReactNode;
  select?: Select;
}) {
  const view = useSyncExternalStore(subscribe, () => read(id), () => "grid" as View);
  const [picked, set] = useState<Set<string>>(new Set());
  // 지금 목록에 있는 것만: 삭제·필터 변경 뒤 사라진 id는 저절로 빠진다
  const chosen = new Set(select?.ids.filter((i) => picked.has(i)));
  const n = chosen.size;

  return (
    <Selection.Provider value={select ? { chosen, ids: select.ids, set } : null}>
      <div className="flex items-center gap-2">
        {select && view === "grid" && <SelectAll />}
        <div className="min-w-0 flex-1">
          {select && n ? (
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium tabular-nums">
                {n}
                {select.unit} 선택
              </span>
              <Button variant="ghost" onClick={() => set(new Set())}>
                선택 해제
              </Button>
              <form action={select.action} className="ml-auto">
                {[...chosen].map((i) => (
                  <input key={i} type="hidden" name="id" value={i} />
                ))}
                <SubmitButton variant="destructive" confirm={`${n}${select.unit}의 ${select.noun}${eul(select.noun)} ${select.verb ?? "삭제"}합니다. 되돌릴 수 없습니다. 계속할까요?`}>
                  {select.verb ?? "삭제"}
                </SubmitButton>
              </form>
            </div>
          ) : (
            toolbar
          )}
        </div>
        <div role="group" aria-label="목록 보기" className="flex shrink-0 rounded-md bg-muted p-0.5">
          {OPTIONS.map((o) => (
            <Tip key={o.view} label={o.label}>
            <button
              type="button"
              onClick={() => save(id, o.view)}
              aria-pressed={view === o.view}
              aria-label={o.label}
              className={`grid size-8 place-items-center rounded-sm pointer-coarse:size-11 ${
                view === o.view
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {icon(o.d)}
            </button>
            </Tip>
          ))}
        </div>
      </div>
      {view === "grid" ? cards : table}
    </Selection.Provider>
  );
}

const BOX = "relative z-10 -m-2 grid size-8 shrink-0 self-center cursor-pointer place-items-center has-disabled:cursor-not-allowed pointer-coarse:size-11";

// 카드·행 하나 고르기. row-link(카드 전체 클릭) 위에 올라온다. locked면 고를 수 없고 이유를 title·aria-label로
export function SelectCheck({ id, label, locked }: { id: string; label: string; locked?: string | false }) {
  const s = useContext(Selection);
  if (!s) return null;
  return (
    <Tip label={locked || null}>
    <label className={BOX}>
      <input
        type="checkbox"
        className="size-4 accent-primary"
        aria-label={locked ? `${label}: ${locked}` : `${label} 선택`}
        disabled={!!locked}
        checked={s.chosen.has(id)}
        onChange={() => {
          const next = new Set(s.chosen);
          if (!next.delete(id)) next.add(id);
          s.set(next);
        }}
      />
    </label>
    </Tip>
  );
}

// 전체 선택: 카드 보기는 toolbar 왼쪽, 표 보기는 머리 행 첫 칸
export function SelectAll() {
  const s = useContext(Selection);
  if (!s) return null;
  const all = s.ids.length > 0 && s.chosen.size === s.ids.length;
  return (
    <label className={BOX}>
      <input
        type="checkbox"
        className="size-4 accent-primary"
        aria-label="전체 선택"
        disabled={!s.ids.length}
        checked={all}
        ref={(el) => {
          if (el) el.indeterminate = !all && s.chosen.size > 0;
        }}
        onChange={() => s.set(new Set(all ? [] : s.ids))}
      />
    </label>
  );
}
