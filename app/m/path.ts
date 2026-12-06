import { parseDay } from "@/lib/time";

export type MemberView = { gym: string; tab: "week" | "mine" | "record"; week: string | null };

// 회원 화면 주소. 서버 액션이 돌아갈 곳도 이걸로 만든다: 받은 값을 검증해 /m 아래로만 (열린 리다이렉트 방지)
export function memberHref({ gym, tab, week }: MemberView) {
  const q = new URLSearchParams();
  if (/^[0-9a-f-]{36}$/i.test(gym)) q.set("gym", gym);
  if (tab === "mine" || tab === "record") q.set("tab", tab);
  const w = parseDay(week);
  if (tab === "week" && w) q.set("week", w);
  const s = q.toString();
  return s ? `/m?${s}` : "/m";
}
