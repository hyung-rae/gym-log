// 반복 규칙 요약: "매주 월·수·금 10:00" (요일은 ISO 1=월 … 7=일, 시각은 DB time "HH:mm:ss")
export const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];
export const repeatLabel = (weekdays: number[], startTime: string) =>
  `매주 ${[...weekdays].sort().map((d) => WEEKDAYS[d - 1]).join("·")} ${startTime.slice(0, 5)}`;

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

// 수업 색 (ui-guidelines 4절): 시간표에서 수업끼리 구분한다. 수업마다 고른 색(courses.color 1~8)이 여기 순서와 같다.
// block: 시간표 블록의 옅은 바탕. 뒤 시간선이 비치지 않게 bg-card 위에 같은 색 그라디언트로 덮는다(왼쪽 강조선은 없앴다). dot: 점 · 색 고르기 칩. Tailwind가 찾도록 클래스를 통째로 적는다
export const COURSE_TONES = [
  { name: "파랑", block: "bg-linear-to-b from-course-1/15 to-course-1/15 hover:from-course-1/25 hover:to-course-1/25", dot: "bg-course-1" },
  { name: "초록", block: "bg-linear-to-b from-course-2/15 to-course-2/15 hover:from-course-2/25 hover:to-course-2/25", dot: "bg-course-2" },
  { name: "보라", block: "bg-linear-to-b from-course-3/15 to-course-3/15 hover:from-course-3/25 hover:to-course-3/25", dot: "bg-course-3" },
  { name: "주황", block: "bg-linear-to-b from-course-4/15 to-course-4/15 hover:from-course-4/25 hover:to-course-4/25", dot: "bg-course-4" },
  { name: "분홍", block: "bg-linear-to-b from-course-5/15 to-course-5/15 hover:from-course-5/25 hover:to-course-5/25", dot: "bg-course-5" },
  { name: "청록", block: "bg-linear-to-b from-course-6/15 to-course-6/15 hover:from-course-6/25 hover:to-course-6/25", dot: "bg-course-6" },
  { name: "연두", block: "bg-linear-to-b from-course-7/15 to-course-7/15 hover:from-course-7/25 hover:to-course-7/25", dot: "bg-course-7" },
  { name: "빨강", block: "bg-linear-to-b from-course-8/15 to-course-8/15 hover:from-course-8/25 hover:to-course-8/25", dot: "bg-course-8" },
];
export const courseTone = (color: number | null | undefined) => COURSE_TONES[((color ?? 1) - 1) % COURSE_TONES.length] ?? COURSE_TONES[0];
