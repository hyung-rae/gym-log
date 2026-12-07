"use client";

import { Tip } from "@/app/tip";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ComponentProps } from "react";
import { ALL_NAV, isActive } from "./nav";
import { buttonVariants } from "@/components/ui/button";
import { icon } from "@/app/icons";
import { Spinner } from "@/app/submit-button";
import { EMPTY, addTab, closeTab, crossDetail, openTab, parseTabs, syncTab, type Tab, type TabState } from "./tab-state";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, horizontalListSortingStrategy, useSortable } from "@dnd-kit/sortable";

// 노션식 화면 탭. 탭 = 경로 하나. 여는 규칙은 docs/wiki/ui-guidelines.md "화면 탭 열기 규칙": TabBar가 /admin 링크 클릭을 보고 정한다. 탭 전환은 router.push.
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
const menuOf = (href: string) => ALL_NAV.find((n) => isActive(href, n.href));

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
    save(addTab(load(), "/admin", newId()));
    router.push("/admin");
  };

  // 링크 클릭 → 탭 규칙. 캡처 단계라 Link가 이동하기 전에 탭을 정한다. 평소 클릭은 Link에 맡긴다(현재 탭)
  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (e.defaultPrevented || e.altKey || e.button > 1 || !(e.target instanceof Element)) return;
      if (!window.matchMedia("(min-width: 64rem)").matches) return; // 탭 줄은 lg(64rem)부터 보인다
      const a = e.target.closest("a");
      if (!a || a.target || a.hasAttribute("download")) return;
      const url = new URL(a.href);
      if (url.origin !== location.origin || !url.pathname.startsWith("/admin")) return;
      const cmd = e.button === 1 || e.metaKey || e.ctrlKey;
      if (cmd) {
        e.preventDefault(); // 브라우저 새 탭 대신 화면 탭. Shift까지 누르면 그 탭으로 간다
        save(openTab(load(), url.pathname, newId(), !e.shiftKey));
        if (e.shiftKey) router.push(url.pathname + url.search);
      } else if (!e.shiftKey && crossDetail(location.pathname, url.pathname)) {
        save(openTab(load(), url.pathname, newId()));
      }
    };
    document.addEventListener("click", handle, true);
    document.addEventListener("auxclick", handle, true);
    return () => {
      document.removeEventListener("click", handle, true);
      document.removeEventListener("auxclick", handle, true);
    };
  }, [router]);
  const close = (id: string) => {
    const { state: next, go } = closeTab(load(), id, newId());
    save(next);
    if (go) router.push(go);
  };
  // 탭 끌어서 순서 바꾸기. 5px 넘게 움직여야 드래그라 클릭·닫기·가운데 클릭은 그대로
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const move = ({ active: from, over }: DragEndEvent) => {
    const s = load();
    const a = s.tabs.findIndex((t) => t.id === from.id);
    const b = s.tabs.findIndex((t) => t.id === over?.id);
    if (a >= 0 && b >= 0 && a !== b) save({ ...s, tabs: arrayMove(s.tabs, a, b) });
  };

  return (
    <div
      role="tablist"
      aria-label="열린 화면"
      className="hidden h-11 shrink-0 items-center gap-1 overflow-x-auto bg-background px-2 lg:flex"
    >
      {/* 노션처럼 탭 앞에 뒤로·앞으로 */}
      <Tip label="뒤로" side="bottom">
        <button type="button" onClick={() => router.back()} aria-label="뒤로" className={buttonVariants({ variant: "ghost", size: "icon-xs" }) + " shrink-0 pointer-coarse:size-11"}>
          {icon(<path d="m15 6-6 6 6 6" />)}
        </button>
      </Tip>
      <Tip label="앞으로" side="bottom">
        <button type="button" onClick={() => router.forward()} aria-label="앞으로" className={buttonVariants({ variant: "ghost", size: "icon-xs" }) + " mr-1 shrink-0 pointer-coarse:size-11"}>
          {icon(<path d="m9 6 6 6-6 6" />)}
        </button>
      </Tip>
      <DndContext id="tab-bar" sensors={sensors} collisionDetection={closestCenter} onDragEnd={move}>
        <SortableContext items={tabs} strategy={horizontalListSortingStrategy}>
          {tabs.map((t) => {
            const selected = t.id === active;
            const menu = menuOf(t.href);
            const label = titles[t.href] ?? menu?.label ?? "새 탭";
            // 탭을 눌렀거나 링크로 막 연 탭: 주소가 아직 따라오지 않았으면 불러오는 중
            const loading = selected && t.href !== pathname;
            return (
              <SortableTab
                key={t.id}
                id={t.id}
                onAuxClick={(e) => e.button === 1 && tabs.length > 1 && close(t.id)}
                className={`group/tab @container flex h-8 w-48 items-center rounded-md text-sm ${
                  selected
                    ? "min-w-20 border bg-background font-medium text-foreground shadow-xs"
                    : "min-w-9 border border-transparent bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-busy={loading || undefined}
                  onClick={() => open(t)}
                  title={label}
                  aria-label={label}
                  className="flex h-full min-w-0 flex-1 cursor-[inherit] items-center justify-center gap-1.5 text-left @[4.5rem]:justify-start @[4.5rem]:pl-2.5"
                >
                  {loading ? <Spinner className="size-4 shrink-0" /> : menu && icon(menu.icon)}
                  <span className="hidden truncate @[4.5rem]:inline">{label}</span>
                </button>
                {/* 좁아진 탭(4.5rem 미만)은 아이콘만 남기고 닫기 버튼도 숨긴다 (가운데 클릭이나 선택 후 닫기). 탭이 하나뿐이면 닫지 않는다 */}
                {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={() => close(t.id)}
                  aria-label={`${label} 탭 닫기`}
                  className={`mr-1 hidden size-5 shrink-0 place-items-center rounded hover:bg-accent focus-visible:opacity-100 @[4.5rem]:grid ${
                    selected ? "" : "opacity-0 group-hover/tab:opacity-100"
                  }`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3" aria-hidden>
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
                )}
              </SortableTab>
            );
          })}
        </SortableContext>
      </DndContext>
      <Tip label="새 탭" side="bottom">
      <button
        type="button"
        onClick={add}
        aria-label="새 탭"
        className="ml-0.5 grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      </Tip>
    </div>
  );
}

// 끌 수 있는 탭 껍데기. 손 모양 커서로 끌 수 있음을 보이고, 세로로는 안 움직이게 x만 쓴다
// shortcut: 키보드로는 순서를 못 바꾼다 (KeyboardSensor가 Enter·Space를 가로채 탭 버튼과 겹침). 필요해지면 단축키를 따로 둔다
function SortableTab({ id, className, ...props }: ComponentProps<"div"> & { id: string }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      {...props}
      {...listeners}
      style={{ transform: transform ? `translate3d(${transform.x}px, 0, 0)` : undefined, transition }}
      className={`${className} ${isDragging ? "relative z-10 cursor-grabbing" : "cursor-grab"}`}
    />
  );
}
