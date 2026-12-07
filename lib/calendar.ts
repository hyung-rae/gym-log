// 반복 수업: 종료일 · 횟수를 비우면 만드는 기간(주), 마지막 수업이 이 날수 안이면 "곧 끝나는 반복 수업"으로 알린다 (회원 예약이 2주 앞까지라 같은 14일)
export const REPEAT_WEEKS = 12;
export const SERIES_SOON_DAYS = 14;

// 시간표에서 겹치는 수업을 옆으로 나눈다: 겹치는 묶음마다 칸 수(lanes)와 몇 번째 칸(lane)인지.
// items는 시작(s) 오름차순, s·e는 분 단위
export function layoutLanes<T extends { s: number; e: number }>(items: T[]) {
  const out: (T & { lane: number; lanes: number })[] = [];
  let group: typeof out = [];
  let ends: number[] = [];
  let groupEnd = -Infinity;
  const flush = () => {
    for (const g of group) g.lanes = ends.length;
    group = [];
    ends = [];
  };
  for (const it of items) {
    if (it.s >= groupEnd) flush();
    let lane = ends.findIndex((e) => e <= it.s);
    if (lane < 0) lane = ends.length;
    ends[lane] = it.e;
    groupEnd = Math.max(groupEnd, it.e);
    const x = { ...it, lane, lanes: 0 };
    group.push(x);
    out.push(x);
  }
  flush();
  return out;
}
