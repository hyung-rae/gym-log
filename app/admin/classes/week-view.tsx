import Link from "next/link";
import type { Supabase } from "@/lib/supabase/server";
import { addDays, dayStartISO, fmt, kstDay, mondayOf, parseDay } from "@/lib/time";
import { CanceledBadge } from "./class-fields";

// 주간 시간표 (PRD F4). 데스크톱은 월~일 7열, 모바일은 날짜별로 쌓인다.
export async function WeekView({ supabase, gymId, week }: { supabase: Supabase; gymId: string; week: unknown }) {
  const today = kstDay();
  const monday = mondayOf(parseDay(week) ?? today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  const { data: classes, error } = await supabase
    .from("classes")
    .select("id, title, instructor, starts_at, capacity, canceled_at, class_bookings(count)")
    .eq("gym_id", gymId)
    .gte("starts_at", dayStartISO(monday))
    .lt("starts_at", dayStartISO(addDays(monday, 7)))
    .order("starts_at")
    .order("id");
  if (error) throw error;

  const byDay = Map.groupBy(classes, (c) => kstDay(c.starts_at));
  const weekHref = (day: string) => `/admin/classes?view=week&week=${day}`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <Link href={weekHref(addDays(monday, -7))} className="btn-ghost">이전 주</Link>
        <Link href="/admin/classes?view=week" className="btn-quiet">이번 주</Link>
        <Link href={weekHref(addDays(monday, 7))} className="btn-ghost">다음 주</Link>
        <span className="ml-auto text-xs text-neutral-500 tabular-nums">
          {fmt(dayStartISO(monday), { month: "long", day: "numeric" })} ~ {fmt(dayStartISO(days[6]), { month: "long", day: "numeric" })}
        </span>
      </div>

      <div className="grid gap-2 lg:grid-cols-7">
        {days.map((day) => {
          const list = byDay.get(day) ?? [];
          const isToday = day === today;
          return (
            <section
              key={day}
              aria-label={fmt(dayStartISO(day), { dateStyle: "full" })}
              className={`card min-w-0 p-2 ${isToday ? "border-neutral-900 dark:border-neutral-100" : ""}`}
            >
              <h2 className="mb-1 flex items-center gap-1.5 px-1.5 text-xs font-medium text-neutral-500 tabular-nums">
                {fmt(dayStartISO(day), { month: "numeric", day: "numeric", weekday: "short" })}
                {isToday && <span className="badge bg-neutral-900 text-white dark:bg-white dark:text-black">오늘</span>}
              </h2>
              {list.length ? (
                <ul className="space-y-0.5">
                  {list.map((c) => {
                    const booked = c.class_bookings[0]?.count ?? 0;
                    const full = !c.canceled_at && !!c.capacity && booked >= c.capacity;
                    return (
                      <li key={c.id}>
                        <Link
                          href={`/admin/classes/${c.id}`}
                          className="block rounded-md px-1.5 py-1 hover:bg-neutral-50 pointer-coarse:min-h-11 dark:hover:bg-neutral-800/50"
                        >
                          <span className="flex items-center gap-1 text-xs text-neutral-500 tabular-nums">
                            {fmt(c.starts_at, { timeStyle: "short" })}
                            {c.canceled_at && <CanceledBadge />}
                            {full && <span className="badge bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</span>}
                          </span>
                          <span className={`block truncate text-sm font-medium ${c.canceled_at ? "text-neutral-500 line-through" : ""}`}>{c.title}</span>
                          <span className="block truncate text-xs text-neutral-500 tabular-nums">
                            {booked}
                            {c.capacity ? `/${c.capacity}` : ""}명{c.instructor && ` · ${c.instructor}`}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-1.5 py-1 text-xs text-neutral-500">수업 없음</p>
              )}
            </section>
          );
        })}
      </div>
      {!classes.length && <p className="text-center text-sm text-neutral-500">이 주에는 수업이 없습니다. 오른쪽 위 ‘수업 등록’으로 추가하세요.</p>}
    </>
  );
}
