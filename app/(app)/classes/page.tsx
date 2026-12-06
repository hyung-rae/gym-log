import { Suspense } from "react";
import Loading from "@/app/loading";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { FormDrawer } from "@/app/form-drawer";
import { requireGym } from "@/lib/gym";
import { fmt, todayStartISO } from "@/lib/time";
import type { Supabase } from "@/lib/supabase/server";
import { createClass } from "./actions";
import { CanceledBadge, ClassFields, RepeatFields } from "./class-fields";
import { PageHeader } from "@/app/page-header";
import { WeekView } from "./week-view";

const PAGE = 50;

const VIEWS = [
  { key: "week", label: "주간", href: "/classes?view=week", description: "주간 시간표" },
  { key: "upcoming", label: "예정", href: "/classes", description: "오늘 이후 예정된 수업" },
  { key: "past", label: "지난 수업", href: "/classes?view=past", description: "지난 수업 (최근 순)" },
] as const;

async function ClassList({ searchParams }: PageProps<"/classes">) {
  const sp = await searchParams;
  const view = VIEWS.find((v) => v.key === sp.view) ?? VIEWS[1];
  const n = Math.floor(Number(sp.page));
  const page = Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 1; // Infinity·1e21은 PostgREST range가 거부
  const { supabase, gymId } = await requireGym();

  return (
    <div className="space-y-4">
      <PageHeader title="수업" description={view.description}>
        <FormDrawer label="수업 등록" title="수업 등록" action={createClass} error={<ErrorNote searchParams={searchParams} />}>
          <ClassFields />
          <RepeatFields />
        </FormDrawer>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <nav aria-label="수업 보기" className="flex gap-1.5">
        {VIEWS.map((v) => (
          <Link key={v.key} href={v.href} aria-current={v === view ? "page" : undefined} className={v === view ? "btn-ghost" : "btn-quiet"}>
            {v.label}
          </Link>
        ))}
      </nav>

      {view.key === "week" ? (
        <WeekView supabase={supabase} gymId={gymId} week={sp.week} />
      ) : (
        <ListView supabase={supabase} gymId={gymId} past={view.key === "past"} page={page} />
      )}
    </div>
  );
}

// 예정 / 지난 수업 표 (50개씩)
async function ListView({ supabase, gymId, past, page }: { supabase: Supabase; gymId: string; past: boolean; page: number }) {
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
  const href = (p: number) => `/classes?${past ? "view=past&" : ""}page=${p}`;

  return (
    <>
      <div className="card overflow-x-auto p-0">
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
                      <Link href={`/classes/${c.id}`} className={`row-link min-w-0 truncate ${c.canceled_at ? "text-neutral-500 line-through" : ""}`}>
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
        {!classes.length && (
          <p className="px-4 py-8 text-center text-sm text-neutral-500">
            {page > 1
              ? "이 페이지에는 수업이 없습니다."
              : past
                ? "지난 수업이 없습니다."
                : "예정된 수업이 없습니다. 오른쪽 위 ‘수업 등록’으로 추가하세요."}
          </p>
        )}
      </div>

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
export default function ClassesPage(props: PageProps<"/classes">) {
  return (
    <Suspense fallback={<Loading />}>
      <ClassList {...props} />
    </Suspense>
  );
}
