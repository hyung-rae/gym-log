// 화면 탭 상태 규칙 (순수 함수: tab-state.test.mjs로 검증). 저장·라우팅은 tabs.tsx가 한다.
export type Tab = { id: string; href: string };
export type TabState = { tabs: Tab[]; active: string; titles: Record<string, string> };

export const EMPTY: TabState = { tabs: [], active: "", titles: {} };

const isPath = (h: unknown): h is string => typeof h === "string" && h.startsWith("/") && !h.startsWith("//");

// localStorage 값은 조작될 수 있다: 내부 경로(/...)만 남긴다
export function parseTabs(raw: unknown): TabState {
  const r = raw as Partial<TabState> | null;
  const tabs = Array.isArray(r?.tabs) ? r.tabs.filter((t) => typeof t?.id === "string" && isPath(t?.href)) : [];
  const titles = r?.titles && typeof r.titles === "object" && !Array.isArray(r.titles) ? r.titles : {};
  return { tabs, active: typeof r?.active === "string" ? r.active : "", titles };
}

// 현재 탭이 지금 경로를 가리키게 맞춘다 (링크 이동은 현재 탭 안에서). 현재 탭이 없으면 새로 연다.
// 상세 탭이 자기 목록으로 돌아왔는데(삭제 후, 사이드바) 그 목록 탭이 이미 있으면 상세 탭을 닫고 목록 탭으로 합친다
export function syncTab(s: TabState, path: string, newId: string): TabState {
  const cur = s.tabs.find((t) => t.id === s.active);
  if (!cur) return { ...s, tabs: [...s.tabs, { id: newId, href: path }], active: newId };
  if (cur.href === path) return s;
  const list = s.tabs.find((t) => t.id !== cur.id && t.href === path);
  if (list && cur.href.startsWith(`${path}/`)) return { ...s, tabs: s.tabs.filter((t) => t.id !== cur.id), active: list.id };
  return { ...s, tabs: s.tabs.map((t) => (t.id === cur.id ? { ...t, href: path } : t)) };
}

// 목록→상세 링크: 새 탭을 현재 탭 바로 오른쪽에 연다. 같은 경로 탭이 이미 있으면 그 탭으로 (탭이 쌓이지 않게)
export function openTab(s: TabState, path: string, newId: string): TabState {
  const open = s.tabs.find((t) => t.href === path);
  if (open) return { ...s, active: open.id };
  const i = s.tabs.findIndex((t) => t.id === s.active);
  const tabs = [...s.tabs];
  tabs.splice(i < 0 ? tabs.length : i + 1, 0, { id: newId, href: path });
  return { ...s, tabs, active: newId };
}

// 탭 닫기. 현재 탭이면 오른쪽(없으면 왼쪽) 탭으로, 마지막 탭이면 대시보드 새 탭으로. go = 이동할 경로
export function closeTab(s: TabState, id: string, newId: string): { state: TabState; go?: string } {
  const i = s.tabs.findIndex((t) => t.id === id);
  if (i < 0) return { state: s };
  const rest = s.tabs.filter((t) => t.id !== id);
  if (id !== s.active) return { state: { ...s, tabs: rest } };
  const next = rest[i] ?? rest[i - 1] ?? { id: newId, href: "/admin" };
  return { state: { ...s, tabs: rest.length ? rest : [next], active: next.id }, go: next.href };
}
