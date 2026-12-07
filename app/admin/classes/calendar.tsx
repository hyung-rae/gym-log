import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tip } from "@/app/tip";
import type { Supabase } from "@/lib/supabase/server";
import { courseTone, layoutLanes } from "@/lib/calendar";
import { addDays, addMonths, dayStartISO, fmt, kstDay, kstMinutes, mondayOf, monthStart } from "@/lib/time";
import { SlotButton } from "./add-session";
import { CanceledBadge } from "./class-fields";

export type CalendarView = "month" | "week" | "day";
type Item = { id: string; title: string; kind: string; instructor: string | null; starts_at: string; duration_min: number; capacity: number | null; canceled_at: string | null; booked: number; full: boolean; unpaid: boolean; tone: { block: string; dot: string } };

const HOUR = 60; // 시간표 1시간 높이(px) = 1분에 1px
const pad = (n: number) => String(n).padStart(2, "0");
const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const href = (view: CalendarView, day: string, inst: string | null = null) => `/admin/classes?view=${view}&date=${day}${inst ? `&instructor=${inst}` : ""}`;
const day2 = (day: string, opts: Intl.DateTimeFormatOptions) => fmt(dayStartISO(day), opts);
const summary = (c: Item) =>
  `${c.title} · 예약 ${c.booked}${c.capacity ? `/${c.capacity}` : ""}명${c.instructor ? ` · ${c.instructor}` : ""}${c.canceled_at ? " · 휴강" : c.full ? " · 마감" : ""}${c.unpaid ? " · 이용권 없음" : ""}`;
// 수업 툴팁: 블록 · 줄에서 잘린 내용까지 다 보인다 (시각 범위 / 이름 / 예약 · 강사 · 상태)
function detail(c: Item) {
  const s = kstMinutes(c.starts_at);
  return (
    <span className="block">
      <span className="block tabular-nums opacity-70">
        {hm(s)}–{hm((s + c.duration_min) % 1440)}
      </span>
      <span className="block font-medium">{c.title}</span>
      <span className="block tabular-nums opacity-70">
        예약 {c.booked}
        {c.capacity ? `/${c.capacity}` : ""}명{c.instructor && ` · ${c.instructor}`}
        {c.canceled_at ? " · 휴강" : c.full ? " · 마감" : ""}
      </span>
      {c.unpaid && <span className="block">이용권 없음 (차감 없이 잡힌 일정)</span>}
    </span>
  );
}

function Full() {
  return <Badge variant="secondary" className="bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</Badge>;
}

// 수업 시간표: 월간(달력) · 주간(시간 단위, 모바일은 날짜별 목록) · 일간(시간 단위)
// canAdd: 일정에 넣을 수업이 있는 사람에게만 빈 칸을 누를 수 있게 한다
export async function Calendar({ supabase, gymId, view, date, nav, instructor, canAdd }: { supabase: Supabase; gymId: string; view: CalendarView; date: string; nav: React.ReactNode; instructor: string | null; canAdd: boolean }) {
  const today = kstDay();
  const [from, to] =
    view === "month"
      ? [mondayOf(monthStart(date)), addDays(mondayOf(addDays(addMonths(date, 1), -1)), 7)]
      : view === "week"
        ? [mondayOf(date), addDays(mondayOf(date), 7)]
        : [date, addDays(date, 1)];

  // 반복 일정을 보고 있는 기간 끝까지 채운다 (끝 없는 반복이라 미리 만들어 두지 않는다. DB가 1년 앞까지로 막는다)
  const { error: ensureError } = await supabase.rpc("ensure_classes", { p_gym_id: gymId, p_through: addDays(to, -1) });
  if (ensureError) throw ensureError;

  // shortcut: PostgREST 기본 최대 1000행. 한 달(6주)에 수업이 1000개를 넘으면 잘린다
  let query = supabase
    .from("classes")
    .select("id, course_id, title, kind, instructor, starts_at, duration_min, capacity, canceled_at, class_bookings(membership_id, waived, members(name))")
    .eq("gym_id", gymId)
    .gte("starts_at", dayStartISO(from))
    .lt("starts_at", dayStartISO(to))
    .order("starts_at")
    .order("id");
  if (instructor) query = query.eq("instructor_id", instructor);
  // 수업마다 고른 색
  const [{ data, error }, { data: courseIds, error: courseError }] = await Promise.all([
    query,
    supabase.from("courses").select("id, color").eq("gym_id", gymId),
  ]);
  if (error) throw error;
  if (courseError) throw courseError;
  const colors = new Map(courseIds.map((c) => [c.id, c.color]));

  const items: Item[] = data.map(({ class_bookings, course_id, ...c }) => {
    const booked = class_bookings.length;
    // 개인 수업(PT)은 회원 이름으로 보인다 (기획안 #plan-pt: 회원 이름 · 강사, 다른 색)
    const member = (class_bookings[0]?.members as unknown as { name: string } | undefined)?.name;
    const title = c.kind === "private" ? `${member ?? "회원 없음"} PT` : c.title;
    // PT인데 이용권 없이 잡힌 예약(차감 없음): 횟수를 다 쓴 반복 PT를 시간표에서 알아보게 한다
    const unpaid = c.kind === "private" && !c.canceled_at && class_bookings.some((b) => !b.membership_id && !b.waived);
    // PT(정원 1)도 예약이 있으면 마감이다: 시간표에서 찬 시간과 빈 시간을 가른다
    const full = !c.canceled_at && !!c.capacity && booked >= c.capacity;
    return { ...c, title, booked, full, unpaid, tone: courseTone(colors.get(course_id)) };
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
      {/* 데스크톱에서는 스크롤해도 보기 탭 · 기간 이동 줄이 위에 붙어 있다 (요일 줄은 그 아래 lg:top-14) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 lg:sticky lg:top-0 lg:z-10 lg:h-14 lg:bg-background">
        {nav}
        <div className="ml-auto flex items-center gap-1.5">
          {/* 보고 있는 기간 양옆의 화살표로 넘긴다 */}
          <Tip label={`이전 ${unit}`}>
            <Button asChild variant="ghost" size="icon">
              <Link href={href(view, step(-1), instructor)} aria-label={`이전 ${unit}`}><ChevronLeft aria-hidden /></Link>
            </Button>
          </Tip>
          <h2 className="text-center text-base font-semibold tabular-nums">{label}</h2>
          <Tip label={`다음 ${unit}`}>
            <Button asChild variant="ghost" size="icon">
              <Link href={href(view, step(1), instructor)} aria-label={`다음 ${unit}`}><ChevronRight aria-hidden /></Link>
            </Button>
          </Tip>
          <Button asChild variant="ghost"><Link href={href(view, today, instructor)}>오늘</Link></Button>
        </div>
      </div>

      {view === "month" ? (
        <MonthGrid days={days} byDay={byDay} today={today} inst={instructor} canAdd={canAdd} month={date.slice(0, 7)} />
      ) : view === "week" ? (
        <>
          <div className="hidden lg:block">
            <TimeGrid days={days} byDay={byDay} today={today} inst={instructor} canAdd={canAdd} />
          </div>
          <WeekList days={days} byDay={byDay} today={today} inst={instructor} canAdd={canAdd} />
        </>
      ) : (
        <TimeGrid days={days} byDay={byDay} today={today} inst={instructor} canAdd={canAdd} />
      )}

      {!items.length && (
        <p className="text-center text-sm text-muted-foreground">이 {unit}에는 일정이 없습니다.{canAdd ? " 빈 칸을 누르거나 오른쪽 위 ‘일정 추가’로 넣어 주세요." : " 먼저 ‘수업 목록’에서 수업을 만들어 주세요."}</p>
      )}
    </>
  );
}

type GridProps = { days: string[]; byDay: Map<string, Item[]>; today: string; inst: string | null; canAdd: boolean };
const PLUS = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

// 월 · 주 · 일 모두 카드 하나 대신 머리(요일 줄) + 본문 두 면으로 그린다: 요일 줄이 데스크톱에서 스크롤에 붙을 때도
// 위 테두리 · 둥근 모서리가 남는다. 바깥 bg-background 면이 모서리 뒤로 지나가는 본문 테두리를 가린다
const HEAD_STICKY = "bg-background lg:sticky lg:top-14 lg:z-10";
const HEAD = "rounded-t-xl border border-foreground/10 bg-card";
const BODY = "overflow-hidden rounded-b-xl border border-t-0 border-foreground/10 bg-card shadow-xs";

// 월간 달력: 칸마다 수업 3개까지, 나머지는 일간으로. 폰·터치에서는 칸을 누르면 그날 일간으로 간다
// 마우스에서는 칸에 올리면 "+"가 보인다(키보드는 포커스로). 터치 · 폰은 일간으로 들어가 넣는다
function MonthGrid({ days, byDay, today, inst, canAdd, month }: GridProps & { month: string }) {
  return (
    <div className="text-sm text-card-foreground">
      <div className={HEAD_STICKY}>
        <div className={`grid grid-cols-7 text-center text-xs text-muted-foreground ${HEAD}`}>
          {days.slice(0, 7).map((d) => (
            <div key={d} className="py-2">{day2(d, { weekday: "short" })}</div>
          ))}
        </div>
      </div>
      <div className={`grid grid-cols-7 ${BODY}`}>
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const other = !d.startsWith(month);
          return (
            <div
              key={d}
              className={`group relative flex min-h-16 min-w-0 flex-col gap-0.5 border-r border-b p-1 nth-[7n]:border-r-0 nth-last-[-n+7]:border-b-0 sm:min-h-28 sm:p-1.5 ${other ? "bg-muted/50" : ""}`}
            >
              <Tip label={`${day2(d, { month: "long", day: "numeric", weekday: "short" })} · 수업 ${list.length}개`}>
              <Link
                href={href("day", d, inst)}
                aria-label={`${day2(d, { month: "long", day: "numeric", weekday: "long" })}, 수업 ${list.length}개`}
                aria-current={d === today ? "date" : undefined}
                className={`inline-flex size-7 items-center justify-center rounded-full text-xs tabular-nums max-sm:after:absolute max-sm:after:inset-0 pointer-coarse:after:absolute pointer-coarse:after:inset-0 ${
                  d === today
                    ? "bg-primary font-medium text-primary-foreground hover:bg-primary/90"
                    : `hover:bg-accent ${other ? "text-muted-foreground" : "text-foreground"}`
                }`}
              >
                {Number(d.slice(8))}
              </Link>
              </Tip>
              {canAdd && (
                <SlotButton
                  day={d}
                  time=""
                  label={`${day2(d, { month: "long", day: "numeric" })}에 일정 추가`}
                  className="absolute top-1 right-1 inline-flex size-7 items-center justify-center rounded-full text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 max-sm:hidden pointer-coarse:hidden"
                >
                  {PLUS}
                </SlotButton>
              )}
              {list.length > 0 && <span className="px-1 text-xs text-muted-foreground tabular-nums sm:hidden">{list.length}개</span>}
              <ul className="hidden min-w-0 space-y-px sm:block">
                {list.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    <Tip label={detail(c)}>
                    <Link
                      href={`/admin/classes/${c.id}`}
                      aria-label={summary(c)}
                      className="flex min-w-0 items-center gap-1 rounded-md px-1 py-0.5 text-xs hover:bg-accent"
                    >
                      <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${c.canceled_at ? "bg-muted-foreground/40" : c.tone.dot}`} />
                      <span className="shrink-0 text-muted-foreground tabular-nums">{hm(kstMinutes(c.starts_at))}</span>
                      <span className={`truncate ${c.canceled_at ? "text-muted-foreground line-through" : ""}`}>{c.title}</span>
                      {c.canceled_at && <span className="sr-only">휴강</span>}
                      {c.full && <span aria-hidden className="ml-auto size-1.5 shrink-0 rounded-full bg-red-500" />}
                      {c.unpaid && <span aria-hidden className={`size-1.5 shrink-0 rounded-full bg-amber-500 ${c.full ? "" : "ml-auto"}`} />}
                    </Link>
                    </Tip>
                  </li>
                ))}
                {list.length > 3 && (
                  <li>
                    {/* 가려진 수업을 툴팁으로 미리 본다 (누르면 그날 일간) */}
                    <Tip
                      side="bottom"
                      label={
                        <span className="block space-y-0.5">
                          {list.slice(3).map((c) => (
                            <span key={c.id} className="flex items-center gap-1.5">
                              <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${c.canceled_at ? "bg-background/40" : c.tone.dot}`} />
                              <span className="shrink-0 tabular-nums opacity-70">{hm(kstMinutes(c.starts_at))}</span>
                              <span className={`truncate ${c.canceled_at ? "line-through opacity-70" : ""}`}>{c.title}</span>
                              {c.canceled_at ? <span className="shrink-0 opacity-70">휴강</span> : c.full && <span className="shrink-0 opacity-70">마감</span>}
                            </span>
                          ))}
                        </span>
                      }
                    >
                      <Link href={href("day", d, inst)} className="block rounded-md px-1 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
                        +{list.length - 3}개 더
                      </Link>
                    </Tip>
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
// 빈 칸(1시간 단위)에 마우스를 올리면 "+"가 보이고, 누르면 그 날짜 · 시각으로 "일정 추가"가 열린다. 수업 블록이 그 위 층이다
function TimeGrid({ days, byDay, today, inst, canAdd }: GridProps) {
  const all = days.flatMap((d) => byDay.get(d) ?? []);
  // 06시부터 자정까지(마지막 줄 23:00), 더 이른 수업이 있으면 위로 넓힌다
  const startH = Math.min(6, ...all.map((c) => Math.floor(kstMinutes(c.starts_at) / 60)));
  const endH = 24;
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const cols = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` };

  return (
    <div className="text-sm text-card-foreground">
      <div className={HEAD_STICKY}>
        <div className={`grid ${HEAD}`} style={cols}>
          <div />
          {days.map((d) => {
            const cls = "flex flex-col items-center gap-0.5 py-2 text-xs text-muted-foreground";
            const cell = (
              <>
                {day2(d, { weekday: "short" })}
                <span
                  className={`inline-flex size-7 items-center justify-center rounded-full text-sm tabular-nums ${d === today ? "bg-primary font-medium text-primary-foreground" : "text-foreground"}`}
                >
                  {Number(d.slice(8))}
                </span>
              </>
            );
            // 주간은 누르면 그날 일간으로. 일간은 이미 그날이라 같은 모양의 글자만
            return days.length > 1 ? (
              <Tip key={d} label={`${day2(d, { month: "long", day: "numeric", weekday: "short" })} 일간으로 보기`}>
                <Link href={href("day", d, inst)} aria-current={d === today ? "date" : undefined} className={`${cls} hover:bg-accent`}>
                  {cell}
                </Link>
              </Tip>
            ) : (
              <div key={d} aria-current={d === today ? "date" : undefined} className={cls}>
                {cell}
              </div>
            );
          })}
        </div>
      </div>
      <div className={`relative grid ${BODY}`} style={{ ...cols, height: hours.length * HOUR }}>
        {hours.map((h, i) => (
          <div key={h} aria-hidden className="absolute inset-x-0 border-t first:border-t-0" style={{ top: i * HOUR }}>
            <span className="absolute top-1 left-2 text-xs text-muted-foreground tabular-nums">{pad(h)}:00</span>
          </div>
        ))}
        <div />
        {days.map((d) => (
          <div key={d} className={`relative border-l ${d === today && days.length > 1 ? "bg-muted/50" : ""}`}>
            {canAdd &&
              hours.map((h, i) => (
                <SlotButton
                  key={h}
                  day={d}
                  time={`${pad(h)}:00`}
                  label={`${day2(d, { month: "long", day: "numeric", weekday: "short" })} ${pad(h)}:00에 일정 추가`}
                  className="group/slot absolute inset-x-0 flex h-[60px] items-center justify-center"
                  style={{ top: i * HOUR }}
                >
                  <span className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground opacity-0 group-hover/slot:bg-accent group-hover/slot:text-foreground group-hover/slot:opacity-100 group-focus-visible/slot:opacity-100">
                    {PLUS}
                  </span>
                </SlotButton>
              ))}
            {layoutLanes(
              (byDay.get(d) ?? []).map((c) => {
                const s = kstMinutes(c.starts_at);
                return { ...c, s, e: Math.min(1440, s + c.duration_min) };
              }),
            ).map((c) => {
              // 블록 사이에 2px 틈을 둔다. 높이에 맞춰 줄 수를 줄인다: 40px 미만 한 줄(시각 + 이름), 58px 미만 두 줄, 그 이상 세 줄
              const h = Math.max(c.e - c.s, 24) - 2;
              const rows = h < 40 ? 1 : h < 58 ? 2 : 3;
              // 겹쳐서 폭이 좁으면 이름이 먼저다: 첫 줄에서 시각을 빼고(위치로 알 수 있다) 두 줄일 때는 둘째 줄 앞에 둔다
              const narrow = c.lanes > 1 && rows < 3;
              const time = <span className="shrink-0 text-muted-foreground tabular-nums">{hm(c.s)}</span>;
              const name = <span className={`truncate font-medium ${c.canceled_at ? "line-through" : ""}`}>{c.title}</span>;
              // 마감은 배지 대신 빨간 테두리 + 빨간 인원수: 블록이 좁아 글자가 잘려도 테두리는 남는다 (뜻은 툴팁 · aria-label에)
              const badge = c.canceled_at && <CanceledBadge />;
              return (
                <Tip key={c.id} label={detail(c)}>
                <Link
                  href={`/admin/classes/${c.id}`}
                  aria-label={`${hm(c.s)}–${hm(c.e % 1440)} ${summary(c)}`}
                  style={{
                    top: c.s - startH * 60 + 1,
                    height: h,
                    left: `calc(${(c.lane / c.lanes) * 100}% + 2px)`,
                    width: `calc(${100 / c.lanes}% - 4px)`,
                  }}
                  className={`absolute flex flex-col overflow-hidden rounded-md px-1.5 text-xs leading-tight ${rows === 1 ? "justify-center" : "py-1"} ${
                    c.canceled_at ? "bg-muted text-muted-foreground hover:bg-accent" : `bg-card text-foreground ${c.tone.block}`
                  } ${c.full ? "ring-1 ring-red-500 ring-inset" : ""} ${c.unpaid ? "pr-3" : ""}`}
                >
                  {/* 이용권 없이 잡힌 PT: 오른쪽 위에 주의색 점 (마감 테두리와 함께 보인다) */}
                  {c.unpaid && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-amber-500" />}
                  {rows === 3 ? (
                    <>
                      <span className="flex items-center gap-1">{time}{badge}</span>
                      {name}
                    </>
                  ) : (
                    <span className="flex min-w-0 items-center gap-1">{!narrow && time}{name}{badge}</span>
                  )}
                  {rows > 1 && (
                    <span className="truncate text-muted-foreground tabular-nums">
                      {narrow && `${hm(c.s)} · `}
                      <span className={c.full ? "font-medium text-red-700 dark:text-red-300" : ""}>
                        {c.booked}
                        {c.capacity ? `/${c.capacity}` : ""}명
                      </span>
                      {c.instructor && ` · ${c.instructor}`}
                    </span>
                  )}
                </Link>
                </Tip>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// 주간 모바일: 7열이 좁아 날짜별로 쌓는다
function WeekList({ days, byDay, today, inst, canAdd }: GridProps) {
  return (
    <div className="grid gap-2 lg:hidden">
      {days.map((d) => {
        const list = byDay.get(d) ?? [];
        return (
          <section key={d} aria-label={day2(d, { dateStyle: "full" })} className="min-w-0">
            <Card size="sm" className="gap-0 p-2">
            <h2 className="mb-1 flex items-center gap-1.5 px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
              <Link href={href("day", d, inst)} className="hover:underline">{day2(d, { month: "numeric", day: "numeric", weekday: "short" })}</Link>
              {d === today && <Badge variant="secondary">오늘</Badge>}
              {canAdd && (
                <SlotButton
                  day={d}
                  time=""
                  label={`${day2(d, { month: "long", day: "numeric" })}에 일정 추가`}
                  className="ml-auto inline-flex h-7 items-center gap-1 rounded-md px-2 font-medium text-foreground hover:bg-accent pointer-coarse:h-11"
                >
                  {PLUS}
                  추가
                </SlotButton>
              )}
            </h2>
            {list.length ? (
              <ul className="space-y-0.5">
                {list.map((c) => (
                  <li key={c.id}>
                    <Link href={`/admin/classes/${c.id}`} className="block rounded-md px-1.5 py-1 hover:bg-accent pointer-coarse:min-h-11">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                        <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${c.canceled_at ? "bg-muted-foreground/40" : c.tone.dot}`} />
                        {hm(kstMinutes(c.starts_at))}
                        {c.canceled_at ? <CanceledBadge /> : c.full && <Full />}
                      </span>
                      <span className={`block truncate text-sm font-medium ${c.canceled_at ? "text-muted-foreground line-through" : ""}`}>{c.title}</span>
                      <span className="block truncate text-xs text-muted-foreground tabular-nums">
                        {c.booked}
                        {c.capacity ? `/${c.capacity}` : ""}명{c.instructor && ` · ${c.instructor}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-1.5 py-1 text-xs text-muted-foreground">일정 없음</p>
            )}
        </Card>
          </section>
        );
      })}
    </div>
  );
}
