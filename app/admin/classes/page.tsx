import { Fragment, Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { FormDialog } from "@/app/form-dialog";
import { SelectAll, SelectCheck, ViewSwitch } from "@/app/view-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireGym } from "@/lib/gym";
import { fmt, kstDay, parseDay, todayStartISO } from "@/lib/time";
import type { Supabase } from "@/lib/supabase/server";
import { createClass, deleteClasses } from "./actions";
import { CanceledBadge, ClassFields, classFormData, RepeatFields } from "./class-fields";
import { InstructorFilter } from "./instructor-filter";
import { PageHeader } from "@/app/page-header";
import { Calendar } from "./calendar";
import { EndingSeries } from "./ending-series";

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
  const n = Math.floor(Number(sp.page));
  const page = Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 1; // Infinity·1e21은 PostgREST range가 거부
  const { supabase, gymId, canWrite, userId } = await requireGym();
  const { instructors, products } = await classFormData(supabase, gymId);
  // 강사 필터 (시간표 · 목록 공통, ?instructor=). 없는 값이면 무시
  const instructor = instructors.find((i) => i.user_id === sp.instructor)?.user_id ?? null;
  // 강사(직원)를 지워 강사가 빈 앞으로 수업 (기획안 #plan-staff: "강사 지정 필요 N개")
  const { count: orphan } = await supabase
    .from("classes")
    .select("id", { count: "exact", head: true })
    .eq("gym_id", gymId)
    .is("instructor_id", null)
    .not("instructor", "is", null)
    .is("canceled_at", null)
    .gte("starts_at", todayStartISO());
  // 오늘(kstDay)은 요청 시점 값이라 requireGym(안에서 connection()) 뒤에 읽는다: 앞에서 읽으면 프리렌더 중 new Date() 오류
  const date = parseDay(sp.date) ?? kstDay();
  // 시간표(월·주·일)는 보던 날짜를 이어서 본다
  const q = (params: Record<string, string | null>) => {
    const u = new URLSearchParams(Object.entries({ ...params, instructor }).filter((e): e is [string, string] => !!e[1]));
    return `/admin/classes${u.size ? `?${u}` : ""}`;
  };
  const link = (key: string) =>
    key === "upcoming" ? q({}) : key === "past" ? q({ view: "past" }) : q({ view: key, date: sp.date ? date : null });
  const nav = (
    <nav aria-label="수업 보기" className="flex flex-wrap items-center gap-1.5">
      {VIEWS.map((v) => (
        <Fragment key={v.key}>
          {v.key === "upcoming" && <span aria-hidden className="mx-1 h-5 w-px bg-border" />}
          <Button asChild variant={v === view ? "outline" : "ghost"}>
            <Link href={link(v.key)} aria-current={v === view ? "page" : undefined}>
              {v.label}
            </Link>
          </Button>
        </Fragment>
      ))}
      {instructors.length > 1 && (
        <InstructorFilter
          value={instructor ?? ""}
          options={[{ value: "", label: "모든 강사" }, ...instructors.map((i) => ({ value: i.user_id, label: i.name }))]}
        />
      )}
    </nav>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="수업" description={view.description}>
        {/* 직원도 자기가 강사인 수업을 등록한다 (강사 = 본인) */}
        <FormDialog label="수업 등록" title="수업 등록" action={createClass} error={<ErrorNote searchParams={searchParams} />}>
          <ClassFields instructors={instructors} products={products} canAssign={canWrite} me={userId} />
          <RepeatFields />
        </FormDialog>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />
      {!!orphan && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          강사 지정 필요 {orphan}개: 강사 직원을 지워 강사가 빈 앞으로 수업이 있습니다. 수업에서 강사를 다시 골라 주세요.
        </p>
      )}

      <EndingSeries supabase={supabase} gymId={gymId} />

      {view.key === "upcoming" || view.key === "past" ? (
        <ListView supabase={supabase} gymId={gymId} past={view.key === "past"} page={page} nav={nav} canWrite={canWrite} instructor={instructor} />
      ) : (
        <Calendar supabase={supabase} gymId={gymId} view={view.key} date={date} nav={nav} instructor={instructor} />
      )}
    </div>
  );
}

// 예정 / 지난 수업 목록 (50개씩): 카드 그리드(기본) ↔ 표
async function ListView({ supabase, gymId, past, page, nav, canWrite, instructor }: { supabase: Supabase; gymId: string; past: boolean; page: number; nav: React.ReactNode; canWrite: boolean; instructor: string | null }) {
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
  if (instructor) query = query.eq("instructor_id", instructor);
  const { data, error } = await query;
  if (error) throw error;
  const classes = data.slice(0, PAGE);
  const hasNext = data.length > PAGE;
  const href = (p: number) => `/admin/classes?${past ? "view=past&" : ""}${instructor ? `instructor=${instructor}&` : ""}page=${p}`;
  // 예약이 있으면 DB가 삭제를 거부한다(CLS04)
  const locked = (c: (typeof classes)[number]) => !!c.class_bookings.length && "예약이 있어 삭제할 수 없습니다";

  return (
    <>
      <ViewSwitch
        id="classes"
        toolbar={nav}
        select={canWrite ? { ids: classes.filter((c) => !locked(c)).map((c) => c.id), action: deleteClasses.bind(null, past), noun: "수업", unit: "개" } : undefined}
        cards={
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {classes.map((c) => {
              const booked = c.class_bookings.length;
              const attended = c.class_bookings.filter((b) => b.attended).length;
              const full = !c.canceled_at && !!c.capacity && booked >= c.capacity;
              const pct = c.capacity ? Math.min(100, ((past ? attended : booked) / c.capacity) * 100) : 0;
              return (
                <li key={c.id} className="relative">
                  <Card size="sm" className="h-full transition-colors hover:bg-muted/50 has-checked:ring-2 has-checked:ring-primary">
                  <CardContent className="flex h-full flex-col gap-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                    <SelectCheck id={c.id} label={c.title} locked={locked(c)} />
                    <span className="mr-auto">{fmt(c.starts_at, { dateStyle: "medium", timeStyle: "short" })}</span>
                    {c.canceled_at ? <CanceledBadge /> : full && <Badge variant="secondary" className="bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</Badge>}
                  </div>
                  <div className="min-w-0">
                    <Link href={`/admin/classes/${c.id}`} className={`row-link block truncate text-base ${c.canceled_at ? "text-muted-foreground line-through" : ""}`}>
                      {c.title}
                    </Link>
                    <div className="truncate text-xs text-muted-foreground">{c.instructor || "강사 미정"}</div>
                  </div>
                  <div className="mt-auto space-y-1.5">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{past ? "참석 / 예약" : "예약"}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        {past ? `${attended} / ${booked}명` : `${booked}${c.capacity ? `/${c.capacity}` : ""}명`}
                      </span>
                    </div>
                    {!!c.capacity && (
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <div className={`h-full rounded-full ${full ? "bg-red-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        }
        table={
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  {canWrite && <TableHead className="w-0"><SelectAll /></TableHead>}
                  <TableHead>일시</TableHead>
                  <TableHead>수업</TableHead>
                  <TableHead className="hidden sm:table-cell">강사</TableHead>
                  <TableHead className="text-right">{past ? "참석 / 예약" : "예약"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classes.map((c) => {
                  const booked = c.class_bookings.length;
                  const attended = c.class_bookings.filter((b) => b.attended).length;
                  const full = !c.canceled_at && !!c.capacity && booked >= c.capacity;
                  return (
                    <TableRow key={c.id} className="relative has-checked:bg-muted">
                      {canWrite && <TableCell><SelectCheck id={c.id} label={c.title} locked={locked(c)} /></TableCell>}
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{fmt(c.starts_at, { dateStyle: "short", timeStyle: "short" })}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <Link href={`/admin/classes/${c.id}`} className={`row-link min-w-0 truncate ${c.canceled_at ? "text-muted-foreground line-through" : ""}`}>
                            {c.title}
                          </Link>
                          {c.canceled_at && <CanceledBadge />}
                        </span>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{c.instructor}</TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {full && <Badge variant="secondary" className="mr-2 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</Badge>}
                        {past ? `${attended} / ${booked}명` : `${booked}${c.capacity ? `/${c.capacity}` : ""}명`}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        }
      />
      {!classes.length && (
        <p className="grid min-h-[50vh] place-items-center px-4 text-center text-sm text-muted-foreground">
          {page > 1
            ? "이 페이지에는 수업이 없습니다."
            : past
              ? "지난 수업이 없습니다."
              : "예정된 수업이 없습니다. 오른쪽 위 ‘수업 등록’으로 추가하세요."}
        </p>
      )}
      {(page > 1 || hasNext) && (
        <nav aria-label="페이지" className="flex items-center justify-end gap-1.5">
          <span className="mr-auto text-xs text-muted-foreground tabular-nums">{page}페이지</span>
          {page > 1 && <Button asChild variant="outline"><Link href={href(page - 1)}>이전</Link></Button>}
          {hasNext && <Button asChild variant="outline"><Link href={href(page + 1)}>다음</Link></Button>}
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
