import { passState, type Pass, type PassState } from "@/lib/membership";
import { dayStartISO, fmt } from "@/lib/time";

// 직원이 정하는 회원 상태. "만료"는 이용권 상태에만 쓴다 (회원 PRD S-1)
export const STATUS = { active: "활성", paused: "정지", inactive: "탈퇴" } as const;

export const GENDER = { male: "남", female: "여" } as const;

export const STATUS_TONE = {
  active: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  paused: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  inactive: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
} as const;

// 이용권 상태 (회원 PRD M-6). 계산은 lib/membership.ts passState
export const PASS_TONE: Record<PassState, string> = {
  valid: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  soon: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  upcoming: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
  expired: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  none: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
};

export const fmtDay = (day: string) => fmt(dayStartISO(day), { dateStyle: "medium" });

export function passLabel({ state, endsOn }: ReturnType<typeof passState>) {
  if (state === "valid") return `이용권 ~${fmtDay(endsOn!)}`;
  if (state === "soon") return `만료 임박 ~${fmtDay(endsOn!)}`;
  return { upcoming: "이용권 시작 전", expired: "이용권 만료", none: "이용권 없음" }[state];
}

// 회원 검색 결과 경고 (회원 PRD M-5: 직원 화면은 허용하고 경고만). 오늘 쓸 수 있으면(유효·임박) null
export function passWarning(passes: Pass[], today: string) {
  const p = passState(passes, today);
  return p.state === "valid" ? null : { text: passLabel(p), tone: PASS_TONE[p.state] };
}
