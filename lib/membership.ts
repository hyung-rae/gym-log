// 이용권 날짜 계산 (PRD docs/wiki/prd-members.md M-1·M-3·M-6). 날짜는 모두 KST 기준 'YYYY-MM-DD' 문자열이라 문자열 비교로 대소를 판단한다.
// 의존성 없는 순수 함수: lib/membership.test.mjs가 Node로 바로 실행한다.

export type Pass = { starts_on: string; ends_on: string };
export type PassState = "valid" | "soon" | "upcoming" | "expired" | "none";

export const SOON_DAYS = 7;

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);

// 시작일 + n개월 - 1일 (1/1 + 1개월 → 1/31). 목표 달에 같은 날이 없으면(1/31 + 1개월) 그 달 말일.
export function passEnd(start: string, months: number) {
  const [y, m, d] = start.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return ymd(Date.UTC(y, m - 1 + months, d > last ? last : d - 1));
}

// endsOn: 오늘 이후로 끝나는 이용권 중 가장 늦은 종료일(M-3). 재등록으로 이어지는 이용권까지 포함한다.
export function passState(passes: Pass[], today: string): { state: PassState; endsOn: string | null } {
  const endsOn = passes.filter((p) => p.ends_on >= today).map((p) => p.ends_on).sort().at(-1) ?? null;
  if (passes.some((p) => p.starts_on <= today && today <= p.ends_on)) {
    const daysLeft = (Date.parse(endsOn!) - Date.parse(today)) / 86_400_000;
    return { state: daysLeft <= SOON_DAYS ? "soon" : "valid", endsOn };
  }
  if (endsOn) return { state: "upcoming", endsOn };
  return { state: passes.length ? "expired" : "none", endsOn: null };
}

// 이용권 상품 · 발급된 이용권의 조건 한 줄: "3개월 · 10회 · 주 2회 · 입장"
export type PassTerms = { duration_months?: number | null; duration_days?: number | null; total_count: number | null; weekly_limit: number | null; allows_entry: boolean };
export const passTerms = (p: PassTerms) =>
  [
    p.duration_months ? `${p.duration_months}개월` : p.duration_days ? `${p.duration_days}일` : null,
    p.total_count && `${p.total_count}회`,
    p.weekly_limit && `주 ${p.weekly_limit}회`,
    p.allows_entry && "입장",
  ]
    .filter(Boolean)
    .join(" · ");

// 횟수 한 줄 (회원 상세 · 회원 내 기록 · 회원 시간표): "10회 중 3회 사용 · 남은 7회 · 이번 주 1/2회"
export type PassUsage = { total_count: number | null; used: number; weekly_limit: number | null; week_used: number };
export const usageLine = (u: PassUsage) =>
  [
    u.total_count ? `${u.total_count}회 중 ${u.used}회 사용 · 남은 ${Math.max(0, u.total_count - u.used)}회` : u.used ? `${u.used}회 사용` : null,
    u.weekly_limit && `이번 주 ${u.week_used}/${u.weekly_limit}회`,
  ]
    .filter(Boolean)
    .join(" · ");
