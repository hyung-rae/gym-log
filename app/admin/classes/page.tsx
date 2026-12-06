import { Fragment, Suspense } from "react";
import Loading from "@/app/loading";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { FormDialog } from "@/app/form-dialog";
import { ViewSwitch } from "@/app/view-switch";
import { requireGym } from "@/lib/gym";
import { fmt, kstDay, parseDay, todayStartISO } from "@/lib/time";
import type { Supabase } from "@/lib/supabase/server";
import { createClass } from "./actions";
import { CanceledBadge, ClassFields, RepeatFields } from "./class-fields";
import { PageHeader } from "@/app/page-header";
import { Calendar } from "./calendar";

const PAGE = 50;

const VIEWS = [
  { key: "month", label: "월", description: "월간 시간표" },
  { key: "week", label: "주", description: "주간 시간표" },
  { key: "day", label: "일", description: "일간 시간표" },
  { key: "upcoming", label: "예정", description: "오늘 이후 예정된 수업" },
  { key: "past", label: "지난 수업", description: "지난 수업 (최근 순)" },
] as const;

async function ClassList({ searchParams }: PageProps<"/admin/classes">) {
  const sp = await searchParams;
  const view = VIEWS.find((v) => v.key === sp.view) ?? VIEWS[3];
  const date = parseDay(sp.date) ?? kstDay();
  const n = Math.floor(Number(sp.page));
  const page = Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 1; // Infinity·1e21은 PostgREST range가 거부
  const { supabase, gymId, canWrite } = await requireGym();
  // 시간표(월·주·일)는 보던 날짜를 이어서 본다
  const link = (key: string) =>
    key === "upcoming" ? "/admin/classes" : key === "past" ? "/admin/classes?view=past" : `/admin/classes?view=${key}${sp.date ? `&date=${date}` : ""}`;
  const nav = (
    <nav aria-label="수업 보기" className="flex flex-wrap items-center gap-1.5">
      {VIEWS.map((v) => (
        <Fragment key={v.key}>
          {v.key === "upcoming" && <span aria-hidden className="mx-1 h-5 w-px bg-neutral-300 dark:bg-neutral-700" />}
          <Link href={link(v.key)} aria-current={v === view ? "page" : undefined} className={v === view ? "btn-ghost" : "btn-quiet"}>
            {v.label}
          </Link>
        </Fragment>
      ))}
    </nav>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="수업" description={view.description}>
        {canWrite && (
        <FormDialog label="수업 등록" title="수업 등록" action={createClass} error={<ErrorNote searchParams={searchParams} />}>
          <ClassFields />
          <RepeatFields />
        </FormDialog>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {view.key === "upcoming" || view.key === "past" ? (
        <ListView supabase={supabase} gymId={gymId} past={view.key === "past"} page={page} nav={nav} />
      ) : (
        <Calendar supabase={supabase} gymId={gymId} view={view.key} date={date} nav={nav} />
      )}
    </div>
  );
}

// 예정 / 지난 수업 목록 (50개씩): 카드 그리드(기본) ↔ 표
async function ListView({ supabase, gymId, past, page, nav }: { supabase: Supabase; gymId: string; past: boolean; page: number; nav: React.ReactNode }) {
  // 기준은 오늘 0시(KST): 오늘 이미 끝난 수업도 "예정"에 남는다
  const from = (page - 1) * PAGE;
  let query = supabase
    .from("classes")
    .select("id, title, instructor, starts_at, capacity, canceled_at, class_bookings(attended)")
    .eq("gym_id", gymId)
    .order("starts_at", { ascending: !past })
    .order("id", { ascending: !past }) // 같은 시각 수업이 페이지 경계에서 중복·누락되지 않게
    .range(from, from + PAGE); // 하나 더 받아 다음 페이지가 있는지 본다
  query = past ? query.lt("starts_at", todayStartISO()) : query.gte("starts_at", todayStartISO());
  const { data, error } = await query;
  if (error) throw error;
  const classes = data.slice(0, PAGE);
  const hasNext = data.length > PAGE;
  const href = (p: number) => `/admin/classes?${past ? "view=past&" : ""}page=${p}`;

  return (
    <>
      <ViewSwitch
        id="classes"
        toolbar={nav}
        cards={
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {classes.map((c) => {
              const booked = c.class_bookings.length;
              const attended = c.class_bookings.filter((b) => b.attended).length;
              const full = !c.canceled_at && !!c.capacity && booked >= c.capacity;
              const pct = c.capacity ? Math.min(100, ((past ? attended : booked) / c.capacity) * 100) : 0;
              return (
                <li key={c.id} className="card relative flex flex-col gap-3 transition-shadow hover:shadow-card">
                  <div className="flex items-center justify-between gap-2 text-xs text-neutral-500 tabular-nums">
                    {fmt(c.starts_at, { dateStyle: "medium", timeStyle: "short" })}
                    {c.canceled_at ? <CanceledBadge /> : full && <span className="badge bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</span>}
                  </div>
                  <div className="min-w-0">
                    <Link href={`/admin/classes/${c.id}`} className={`row-link block truncate text-base ${c.canceled_at ? "text-neutral-500 line-through" : ""}`}>
                      {c.title}
                    </Link>
                    <div className="truncate text-xs text-neutral-500">{c.instructor || "강사 미정"}</div>
                  </div>
                  <div className="mt-auto space-y-1.5">
                    <div className="flex justify-between text-xs text-neutral-500">
                      <span>{past ? "참석 / 예약" : "예약"}</span>
                      <span className="font-medium text-neutral-900 tabular-nums dark:text-neutral-100">
                        {past ? `${attended} / ${booked}명` : `${booked}${c.capacity ? `/${c.capacity}` : ""}명`}
                      </span>
                    </div>
                    {!!c.capacity && (
                      <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" aria-hidden>
                        <div className={`h-full rounded-full ${full ? "bg-red-500" : "bg-brand"}`} style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        }
        table={
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>일시</th>
                  <th>수업</th>
                  <th className="hidden sm:table-cell">강사</th>
                  <th className="text-right">{past ? "참석 / 예약" : "예약"}</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => {
                  const booked = c.class_bookings.length;
                  const attended = c.class_bookings.filter((b) => b.attended).length;
                  const full = !c.canceled_at && !!c.capacity && booked >= c.capacity;
                  return (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap text-neutral-500 tabular-nums">{fmt(c.starts_at, { dateStyle: "short", timeStyle: "short" })}</td>
                      <td>
                        <span className="flex items-center gap-2">
                          <Link href={`/admin/classes/${c.id}`} className={`row-link min-w-0 truncate ${c.canceled_at ? "text-neutral-500 line-through" : ""}`}>
                            {c.title}
                          </Link>
                          {c.canceled_at && <CanceledBadge />}
                        </span>
                      </td>
                      <td className="hidden text-neutral-500 sm:table-cell">{c.instructor}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        {full && <span className="badge mr-2 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</span>}
                        {past ? `${attended} / ${booked}명` : `${booked}${c.capacity ? `/${c.capacity}` : ""}명`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        }
      />
      {!classes.length && (
        <p className="px-4 py-8 text-center text-sm text-neutral-500">
          {page > 1
            ? "이 페이지에는 수업이 없습니다."
            : past
              ? "지난 수업이 없습니다."
              : "예정된 수업이 없습니다. 오른쪽 위 ‘수업 등록’으로 추가하세요."}
        </p>
      )}
      {(page > 1 || hasNext) && (
        <nav aria-label="페이지" className="flex items-center justify-end gap-1.5">
          <span className="mr-auto text-xs text-neutral-500 tabular-nums">{page}페이지</span>
          {page > 1 && <Link href={href(page - 1)} className="btn-ghost">이전</Link>}
          {hasNext && <Link href={href(page + 1)} className="btn-ghost">다음</Link>}
        </nav>
      )}
    </>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function ClassesPage(props: PageProps<"/admin/classes">) {
  return (
    <Suspense fallback={<Loading />}>
      <ClassList {...props} />
    </Suspense>
  );
}
