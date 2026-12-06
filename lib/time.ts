// shortcut: 모든 체육관을 한국 시간(KST, 서머타임 없음)으로 가정. 해외 지점이 생기면 gyms.timezone 컬럼으로 이동.
export const TZ = "Asia/Seoul";
const OFFSET = "+09:00";

// 날짜 문자열은 KST 기준 YYYY-MM-DD
export const kstDay = (iso: string | Date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
export const dayStartISO = (day: string) => new Date(`${day}T00:00:00${OFFSET}`).toISOString();
export const todayStartISO = () => dayStartISO(kstDay());
// KST 하루 중 몇 분째인지 (0–1439)
export const kstMinutes = (iso: string) => Math.floor(Date.parse(iso) / 60_000 + 540) % 1440;

// 날짜 산술은 UTC 자정으로 해서 시간대 영향을 받지 않게 한다
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// 그 달 1일 / n달 뒤 1일. 1일 + 31일은 항상 다음 달 안이다
export const monthStart = (day: string) => `${day.slice(0, 8)}01`;
export const addMonths = (day: string, n: number): string =>
  n === 0 ? monthStart(day) : addMonths(addDays(monthStart(day), n > 0 ? 31 : -1), n - Math.sign(n));
export const mondayOf = (day: string) => addDays(day, -((utc(day).getUTCDay() + 6) % 7));
// URL 등 외부 값 검증: 실제로 있는 날짜면 그대로, 아니면 null (2026-02-30 → null).
// 연도는 2000–2099만: 0001년 등은 DB가 범위 밖이라 거부하고, 9999년 말은 다음 날이 5자리 연도가 된다
export const parseDay = (v: unknown) =>
  typeof v === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(utc(v).getTime()) && utc(v).toISOString().slice(0, 10) === v ? v : null;

// <input type="datetime-local"> 값(시간대 없음, 초가 붙을 수 있음)을 KST로 해석. 형식이 틀리면 null.
export function localInputToISO(v: string | null) {
  if (!v || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return null;
  const d = new Date(`${v.slice(0, 16)}:00${OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// localInputToISO의 역: 수정 폼 datetime-local 기본값 (KST 고정 오프셋 가정은 위와 같음)
export const isoToLocalInput = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 16);

export const fmt =(iso: string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: TZ, ...opts });
