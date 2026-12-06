"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { ALL_NAV, isActive } from "./nav";
import { icon } from "@/app/icons";
import { EMPTY, closeTab, parseTabs, syncTab, type Tab, type TabState } from "./tab-state";

// 노션식 화면 탭. 탭 = 경로 하나. 사이드바·본문 링크는 현재 탭 안에서 이동하고, 탭 전환은 router.push.
// 탭 목록은 이 브라우저의 localStorage에 기억한다.
// shortcut: 경로만 기억해 ?q= 검색어는 탭 전환 시 사라진다. 필요해지면 useSearchParams까지 저장.
const KEY = "gym-log:admin-tabs"; // /admin 이동 전 탭(/, /members…)은 버린다
let state: TabState | null = null;
const listeners = new Set<() => void>();

function load(): TabState {
  if (state) return state;
  try {
    state = parseTabs(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    state = EMPTY;
  }
  return state;
}

function save(next: TabState) {
  if (next === state) return;
  const keys = Object.keys(next.titles);
  if (keys.length > 100) next = { ...next, titles: Object.fromEntries(keys.slice(-100).map((k) => [k, next.titles[k]])) };
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const newId = () => Math.random().toString(36).slice(2, 10);
const fallbackTitle = (href: string) => ALL_NAV.find((n) => isActive(href, n.href))?.label ?? "새 탭";

// 페이지가 자기 탭 제목을 알린다 (PageHeader가 렌더)
export function TabTitle({ title }: { title: string }) {
  const pathname = usePathname();
  useEffect(() => {
    const s = load();
    if (s.titles[pathname] !== title) save({ ...s, titles: { ...s.titles, [pathname]: title } });
  }, [pathname, title]);
  return null;
}

export function TabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { tabs, active, titles } = useSyncExternalStore(subscribe, load, () => EMPTY);

  // URL이 기준: 현재 탭이 지금 경로를 가리키게 맞춘다
  useEffect(() => {
    save(syncTab(load(), pathname, newId()));
  }, [pathname]);

  const open = (t: Tab) => {
    save({ ...load(), active: t.id });
    router.push(t.href);
  };
  const add = () => {
    const s = load();
    const t = { id: newId(), href: "/admin" };
    save({ ...s, tabs: [...s.tabs, t] });
    open(t);
  };
  const close = (id: string) => {
    const { state: next, go } = closeTab(load(), id, newId());
    save(next);
    if (go) router.push(go);
  };

  return (
    <div
      role="tablist"
      aria-label="열린 화면"
      className="hidden h-11 shrink-0 items-center gap-1 overflow-x-auto bg-neutral-100 px-2 lg:flex dark:bg-neutral-950"
    >
      {/* 노션처럼 탭 앞에 뒤로·앞으로 */}
      <button type="button" onClick={() => router.back()} aria-label="뒤로" title="뒤로" className="btn-quiet size-7 min-h-7 shrink-0 px-0">
        {icon(<path d="m15 6-6 6 6 6" />)}
      </button>
      <button type="button" onClick={() => router.forward()} aria-label="앞으로" title="앞으로" className="btn-quiet mr-1 size-7 min-h-7 shrink-0 px-0">
        {icon(<path d="m9 6 6 6-6 6" />)}
      </button>
      {tabs.map((t) => {
        const selected = t.id === active;
        const label = titles[t.href] ?? fallbackTitle(t.href);
        return (
          <div
            key={t.id}
            onAuxClick={(e) => e.button === 1 && close(t.id)}
            className={`group/tab flex h-8 max-w-48 min-w-24 shrink-0 items-center rounded-lg text-sm ${
              selected
                ? "bg-white font-medium text-neutral-900 shadow-card dark:bg-neutral-900 dark:text-neutral-100 dark:shadow-none"
                : "bg-neutral-200/70 text-neutral-600 hover:bg-neutral-200 hover:text-neutral-900 dark:bg-neutral-800/60 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => open(t)}
              title={label}
              className="h-full min-w-0 flex-1 truncate pl-3 text-left"
            >
              {label}
            </button>
            <button
              type="button"
              onClick={() => close(t.id)}
              aria-label={`${label} 탭 닫기`}
              className={`mr-1 grid size-5 shrink-0 place-items-center rounded hover:bg-neutral-300/70 focus-visible:opacity-100 dark:hover:bg-neutral-700 ${
                selected ? "" : "opacity-0 group-hover/tab:opacity-100"
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={add}
        aria-label="새 탭"
        title="새 탭"
        className="ml-0.5 grid size-7 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-neutral-200/60 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}

// 본문 위 경로 줄 (노션의 페이지 상단 바): 메뉴 › 상세 제목. 상세 제목은 페이지가 TabTitle로 알린 값
export function Breadcrumbs() {
  const pathname = usePathname();
  const { titles } = useSyncExternalStore(subscribe, load, () => EMPTY);
  const section = ALL_NAV.find((n) => isActive(pathname, n.href));
  const detail = section && pathname !== section.href ? titles[pathname] : undefined;
  return (
    <nav aria-label="현재 위치" className="hidden h-11 shrink-0 items-center gap-0.5 px-3 text-sm text-neutral-600 lg:flex dark:text-neutral-400">
      {section && (
        <Link href={section.href} className="btn-quiet min-h-7 gap-1.5 px-1.5" aria-current={detail ? undefined : "page"}>
          {icon(section.icon)}
          {section.label}
        </Link>
      )}
      {detail && (
        <>
          <span className="text-neutral-300 dark:text-neutral-600" aria-hidden>/</span>
          <span className="truncate px-1.5 text-neutral-900 dark:text-neutral-100" aria-current="page">{detail}</span>
        </>
      )}
    </nav>
  );
}
