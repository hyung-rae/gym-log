"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ComponentProps } from "react";
import { ALL_NAV, isActive } from "./nav";
import { buttonVariants } from "@/components/ui/button";
import { icon } from "@/app/icons";
import { EMPTY, closeTab, openTab, parseTabs, syncTab, type Tab, type TabState } from "./tab-state";

// 노션식 화면 탭. 탭 = 경로 하나. 사이드바·본문 링크는 현재 탭 안에서 이동하고, 목록→상세 링크(TabLink)는 새 탭으로. 탭 전환은 router.push.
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
      className="hidden h-11 shrink-0 items-center gap-1 overflow-x-auto bg-background px-2 lg:flex"
    >
      {/* 노션처럼 탭 앞에 뒤로·앞으로 */}
      <button type="button" onClick={() => router.back()} aria-label="뒤로" title="뒤로" className={buttonVariants({ variant: "ghost", size: "icon-xs" }) + " shrink-0 pointer-coarse:size-11"}>
        {icon(<path d="m15 6-6 6 6 6" />)}
      </button>
      <button type="button" onClick={() => router.forward()} aria-label="앞으로" title="앞으로" className={buttonVariants({ variant: "ghost", size: "icon-xs" }) + " mr-1 shrink-0 pointer-coarse:size-11"}>
        {icon(<path d="m9 6 6 6-6 6" />)}
      </button>
      {tabs.map((t) => {
        const selected = t.id === active;
        const label = titles[t.href] ?? fallbackTitle(t.href);
        return (
          <div
            key={t.id}
            onAuxClick={(e) => e.button === 1 && close(t.id)}
            className={`group/tab flex h-8 max-w-48 min-w-24 shrink-0 items-center rounded-md text-sm ${
              selected
                ? "border bg-background font-medium text-foreground shadow-xs"
                : "border border-transparent bg-muted text-muted-foreground hover:text-foreground"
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
              className={`mr-1 grid size-5 shrink-0 place-items-center rounded hover:bg-accent focus-visible:opacity-100 ${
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
        className="ml-0.5 grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}

// 목록→상세 링크: 데스크톱(탭 줄이 보일 때)은 새 탭으로 연다 (같은 경로 탭이 있으면 그 탭으로).
// 모바일(탭 줄 없음)·Cmd/Ctrl/Shift·가운데 클릭은 보통 링크
export function TabLink({ href, onClick, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (!window.matchMedia("(min-width: 64rem)").matches) return; // TabBar는 lg(64rem)부터 보인다
        e.preventDefault();
        save(openTab(load(), href.split("?")[0], newId()));
        router.push(href);
      }}
    />
  );
}
