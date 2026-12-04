// shortcut: 모든 체육관을 한국 시간(KST, 서머타임 없음)으로 가정. 해외 지점이 생기면 gyms.timezone 컬럼으로 이동.
export const TZ = "Asia/Seoul";
const OFFSET = "+09:00";

export function todayStartISO() {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
  return new Date(`${day}T00:00:00${OFFSET}`).toISOString();
}

// <input type="datetime-local"> 값(시간대 없음, 초가 붙을 수 있음)을 KST로 해석. 형식이 틀리면 null.
export function localInputToISO(v: string | null) {
  if (!v || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return null;
  const d = new Date(`${v.slice(0, 16)}:00${OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const fmt = (iso: string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: TZ, ...opts });
