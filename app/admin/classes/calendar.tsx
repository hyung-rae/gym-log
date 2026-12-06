import Link from "next/link";
import type { Supabase } from "@/lib/supabase/server";
import { layoutLanes } from "@/lib/calendar";
import { addDays, addMonths, dayStartISO, fmt, kstDay, kstMinutes, mondayOf, monthStart } from "@/lib/time";
import { CanceledBadge } from "./class-fields";

export type CalendarView = "month" | "week" | "day";
type Item = { id: string; title: string; instructor: string | null; starts_at: string; duration_min: number; capacity: number | null; canceled_at: string | null; booked: number; full: boolean };

const HOUR = 60; // 시간표 1시간 높이(px) = 1분에 1px
const pad = (n: number) => String(n).padStart(2, "0");
const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const href = (view: CalendarView, day: string) => `/admin/classes?view=${view}&date=${day}`;
const day2 = (day: string, opts: Intl.DateTimeFormatOptions) => fmt(dayStartISO(day), opts);
const summary = (c: Item) =>
  `${c.title} · 예약 ${c.booked}${c.capacity ? `/${c.capacity}` : ""}명${c.instructor ? ` · ${c.instructor}` : ""}${c.canceled_at ? " · 휴강" : c.full ? " · 마감" : ""}`;

function Full() {
  return <span className="badge bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</span>;
}

// 수업 시간표: 월간(달력) · 주간(시간 단위, 모바일은 날짜별 목록) · 일간(시간 단위)
export async function Calendar({ supabase, gymId, view, date, nav }: { supabase: Supabase; gymId: string; view: CalendarView; date: string; nav: React.ReactNode }) {
  const today = kstDay();
  const [from, to] =
    view === "month"
      ? [mondayOf(monthStart(date)), addDays(mondayOf(addDays(addMonths(date, 1), -1)), 7)]
      : view === "week"
        ? [mondayOf(date), addDays(mondayOf(date), 7)]
        : [date, addDays(date, 1)];

  // shortcut: PostgREST 기본 최대 1000행. 한 달(6주)에 수업이 1000개를 넘으면 잘린다
  const { data, error } = await supabase
    .from("classes")
    .select("id, title, instructor, starts_at, duration_min, capacity, canceled_at, class_bookings(count)")
    .eq("gym_id", gymId)
    .gte("starts_at", dayStartISO(from))
    .lt("starts_at", dayStartISO(to))
    .order("starts_at")
    .order("id");
  if (error) throw error;

  const items: Item[] = data.map(({ class_bookings, ...c }) => {
    const booked = class_bookings[0]?.count ?? 0;
    return { ...c, booked, full: !c.canceled_at && !!c.capacity && booked >= c.capacity };
  });
  const byDay = Map.groupBy(items, (c) => kstDay(c.starts_at));
  const days: string[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) days.push(d);

  const step = (n: number) => (view === "month" ? addMonths(date, n) : addDays(date, n * (view === "week" ? 7 : 1)));
  const label =
    view === "month"
      ? day2(date, { year: "numeric", month: "long" })
      : view === "week"
        ? `${day2(from, { month: "long", day: "numeric" })} ~ ${day2(addDays(from, 6), { month: "long", day: "numeric" })}`
        : day2(date, { month: "long", day: "numeric", weekday: "short" });
  const unit = { month: "달", week: "주", day: "날" }[view];

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {nav}
        <div className="ml-auto flex items-center gap-1.5">
          <h2 className="mr-1.5 text-base font-semibold tabular-nums">{label}</h2>
          <Link href={href(view, step(-1))} className="btn-ghost">이전 {unit}</Link>
          <Link href={href(view, today)} className="btn-quiet">오늘</Link>
          <Link href={href(view, step(1))} className="btn-ghost">다음 {unit}</Link>
        </div>
      </div>

      {view === "month" ? (
        <MonthGrid days={days} byDay={byDay} today={today} month={date.slice(0, 7)} />
      ) : view === "week" ? (
        <>
          <div className="hidden lg:block">
            <TimeGrid days={days} byDay={byDay} today={today} />
          </div>
          <WeekList days={days} byDay={byDay} today={today} />
        </>
      ) : (
        <TimeGrid days={days} byDay={byDay} today={today} />
      )}

      {!items.length && (
        <p className="text-center text-sm text-neutral-500">이 {unit}에는 수업이 없습니다. 오른쪽 위 ‘수업 등록’으로 추가하세요.</p>
      )}
    </>
  );
}

type GridProps = { days: string[]; byDay: Map<string, Item[]>; today: string };

// 월간 달력: 칸마다 수업 3개까지, 나머지는 일간으로. 폰·터치에서는 칸을 누르면 그날 일간으로 간다
function MonthGrid({ days, byDay, today, month }: GridProps & { month: string }) {
  return (
    <div className="card overflow-hidden p-0">
      <div className="grid grid-cols-7 border-b border-neutral-200 text-center text-xs text-neutral-500 dark:border-neutral-800">
        {days.slice(0, 7).map((d) => (
          <div key={d} className="py-2">{day2(d, { weekday: "short" })}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const other = !d.startsWith(month);
          return (
            <div
              key={d}
              className={`relative flex min-h-16 min-w-0 flex-col gap-0.5 border-r border-b border-neutral-100 p-1 nth-[7n]:border-r-0 nth-last-[-n+7]:border-b-0 sm:min-h-28 sm:p-1.5 dark:border-neutral-800 ${other ? "bg-neutral-50 dark:bg-neutral-950/40" : ""}`}
            >
              <Link
                href={href("day", d)}
                aria-label={`${day2(d, { month: "long", day: "numeric", weekday: "long" })}, 수업 ${list.length}개`}
                aria-current={d === today ? "date" : undefined}
                className={`inline-flex size-7 items-center justify-center rounded-full text-xs tabular-nums max-sm:after:absolute max-sm:after:inset-0 pointer-coarse:after:absolute pointer-coarse:after:inset-0 ${
                  d === today
                    ? "bg-brand font-medium text-white hover:bg-brand/90"
                    : `hover:bg-neutral-200/60 dark:hover:bg-neutral-800 ${other ? "text-neutral-500" : "text-neutral-900 dark:text-neutral-100"}`
                }`}
              >
                {Number(d.slice(8))}
              </Link>
              {list.length > 0 && <span className="px-1 text-xs text-neutral-500 tabular-nums sm:hidden">{list.length}개</span>}
              <ul className="hidden min-w-0 space-y-px sm:block">
                {list.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/admin/classes/${c.id}`}
                      title={summary(c)}
                      className="flex min-w-0 items-center gap-1 rounded-md px-1 py-0.5 text-xs hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
                    >
                      <span className="shrink-0 text-neutral-500 tabular-nums">{hm(kstMinutes(c.starts_at))}</span>
                      <span className={`truncate ${c.canceled_at ? "text-neutral-500 line-through" : ""}`}>{c.title}</span>
                      {c.canceled_at && <span className="sr-only">휴강</span>}
                      {c.full && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-red-500" title="마감" />}
                    </Link>
                  </li>
                ))}
                {list.length > 3 && (
                  <li>
                    <Link href={href("day", d)} className="block px-1 text-xs text-neutral-500 hover:underline">
                      +{list.length - 3}개 더
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 시간 단위 시간표 (주간 7열 / 일간 1열). 겹치는 수업은 옆으로 나눈다
function TimeGrid({ days, byDay, today }: GridProps) {
  const all = days.flatMap((d) => byDay.get(d) ?? []);
  // 기본 06–22시, 그 밖의 수업이 있으면 넓힌다
  const startH = Math.min(6, ...all.map((c) => Math.floor(kstMinutes(c.starts_at) / 60)));
  const endH = Math.max(22, ...all.map((c) => Math.min(24, Math.ceil((kstMinutes(c.starts_at) + c.duration_min) / 60))));
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const cols = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` };

  return (
    <div className="card overflow-hidden p-0">
      {days.length > 1 && (
        <div className="grid border-b border-neutral-200 dark:border-neutral-800" style={cols}>
          <div />
          {days.map((d) => (
            <Link
              key={d}
              href={href("day", d)}
              aria-current={d === today ? "date" : undefined}
              className="flex flex-col items-center gap-0.5 py-2 text-xs text-neutral-500 hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
            >
              {day2(d, { weekday: "short" })}
              <span
                className={`inline-flex size-7 items-center justify-center rounded-full text-sm tabular-nums ${d === today ? "bg-brand font-medium text-white" : "text-neutral-900 dark:text-neutral-100"}`}
              >
                {Number(d.slice(8))}
              </span>
            </Link>
          ))}
        </div>
      )}
      <div className="relative grid" style={{ ...cols, height: hours.length * HOUR }}>
        {hours.map((h, i) => (
          <div key={h} aria-hidden className="absolute inset-x-0 border-t border-neutral-100 first:border-t-0 dark:border-neutral-800" style={{ top: i * HOUR }}>
            <span className="absolute top-1 left-2 text-xs text-neutral-500 tabular-nums">{pad(h)}:00</span>
          </div>
        ))}
        <div />
        {days.map((d) => (
          <div key={d} className={`relative border-l border-neutral-100 dark:border-neutral-800 ${d === today && days.length > 1 ? "bg-brand/5" : ""}`}>
            {layoutLanes(
              (byDay.get(d) ?? []).map((c) => {
                const s = kstMinutes(c.starts_at);
                return { ...c, s, e: Math.min(1440, s + c.duration_min) };
              }),
            ).map((c) => (
              <Link
                key={c.id}
                href={`/admin/classes/${c.id}`}
                title={`${hm(c.s)}–${hm(c.e % 1440)} ${summary(c)}`}
                style={{
                  top: c.s - startH * 60,
                  height: Math.max(c.e - c.s, 24),
                  left: `calc(${(c.lane / c.lanes) * 100}% + 2px)`,
                  width: `calc(${100 / c.lanes}% - 4px)`,
                }}
                className={`absolute overflow-hidden rounded-lg px-1.5 py-1 text-xs leading-tight ${
                  c.canceled_at
                    ? "bg-neutral-100 text-neutral-500 hover:bg-neutral-200/60 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-700"
                    : "bg-brand/10 text-neutral-900 hover:bg-brand/15 dark:bg-brand/20 dark:text-neutral-100 dark:hover:bg-brand/30"
                }`}
              >
                <span className="flex items-center gap-1 text-neutral-600 tabular-nums dark:text-neutral-400">
                  {hm(c.s)}
                  {c.canceled_at ? <CanceledBadge /> : c.full && <Full />}
                </span>
                <span className={`block truncate font-medium ${c.canceled_at ? "line-through" : ""}`}>{c.title}</span>
                <span className="block truncate text-neutral-600 tabular-nums dark:text-neutral-400">
                  {c.booked}
                  {c.capacity ? `/${c.capacity}` : ""}명{c.instructor && ` · ${c.instructor}`}
                </span>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// 주간 모바일: 7열이 좁아 날짜별로 쌓는다
function WeekList({ days, byDay, today }: GridProps) {
  return (
    <div className="grid gap-2 lg:hidden">
      {days.map((d) => {
        const list = byDay.get(d) ?? [];
        return (
          <section key={d} aria-label={day2(d, { dateStyle: "full" })} className="card min-w-0 p-2">
            <h2 className="mb-1 flex items-center gap-1.5 px-1.5 text-xs font-medium text-neutral-500 tabular-nums">
              <Link href={href("day", d)} className="hover:underline">{day2(d, { month: "numeric", day: "numeric", weekday: "short" })}</Link>
              {d === today && <span className="badge bg-brand/10 text-brand dark:bg-brand/20 dark:text-brand-light">오늘</span>}
            </h2>
            {list.length ? (
              <ul className="space-y-0.5">
                {list.map((c) => (
                  <li key={c.id}>
                    <Link href={`/admin/classes/${c.id}`} className="block rounded-md px-1.5 py-1 hover:bg-neutral-200/60 pointer-coarse:min-h-11 dark:hover:bg-neutral-800">
                      <span className="flex items-center gap-1 text-xs text-neutral-500 tabular-nums">
                        {hm(kstMinutes(c.starts_at))}
                        {c.canceled_at ? <CanceledBadge /> : c.full && <Full />}
                      </span>
                      <span className={`block truncate text-sm font-medium ${c.canceled_at ? "text-neutral-500 line-through" : ""}`}>{c.title}</span>
                      <span className="block truncate text-xs text-neutral-500 tabular-nums">
                        {c.booked}
                        {c.capacity ? `/${c.capacity}` : ""}명{c.instructor && ` · ${c.instructor}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-1.5 py-1 text-xs text-neutral-500">수업 없음</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
