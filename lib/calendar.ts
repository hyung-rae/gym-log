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
