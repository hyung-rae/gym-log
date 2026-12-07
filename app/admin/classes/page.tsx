import { Fragment, Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { FormDialog } from "@/app/form-dialog";
import { Button } from "@/components/ui/button";
import { requireGym } from "@/lib/gym";
import { kstDay, parseDay, todayStartISO } from "@/lib/time";
import { addSession, createCourse } from "./actions";
import { AddSessionButton, AddSessionFields, ADD_SESSION } from "./add-session";
import { classFormData, CourseFields } from "./class-fields";
import { CourseList } from "./courses";
import { PageHeader } from "@/app/page-header";
import { Calendar } from "./calendar";

const VIEWS = [
  { key: "month", label: "월", description: "월간 시간표" },
  { key: "week", label: "주", description: "주간 시간표" },
  { key: "day", label: "일", description: "일간 시간표" },
  { key: "courses", label: "수업 목록", description: "수업을 만들어 두고 시간표에서 일정에 넣습니다" },
] as const;
type CalView = "month" | "week" | "day";

async function ClassList({ searchParams }: PageProps<"/admin/classes">) {
  const sp = await searchParams;
  const view = VIEWS.find((v) => v.key === sp.view) ?? VIEWS[1]; // 기본은 주 시간표
  const { supabase, gymId, canWrite, userId } = await requireGym();
  // 오늘(kstDay)은 요청 시점 값이라 requireGym(안에서 connection()) 뒤에 읽는다: 앞에서 읽으면 프리렌더 중 new Date() 오류
  const today = kstDay();
  const date = parseDay(sp.date) ?? today;
  const [{ instructors, products }, { data: courseRows, error: courseError }] = await Promise.all([
    classFormData(supabase, gymId),
    // 일정에 넣을 수 있는 수업: 숨기지 않은 것 중 대표는 전부, 직원은 자기가 강사인 것 (DB RLS와 같은 규칙)
    supabase.from("courses").select("id, title, kind, instructor_id, duration_min, capacity, archived_at").eq("gym_id", gymId).order("created_at"),
  ]);
  if (courseError) throw courseError;
  const courses = courseRows
    .filter((c) => !c.archived_at && (canWrite || c.instructor_id === userId))
    .map((c) => ({
      id: c.id,
      title: c.title,
      kind: c.kind,
      summary: `${c.duration_min}분 · ${c.kind === "private" ? "1명" : c.capacity ? `정원 ${c.capacity}명` : "정원 제한 없음"} · ${instructors.find((i) => i.user_id === c.instructor_id)?.name ?? "강사 미정"}`,
    }));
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
  // 시간표(월·주·일)는 보던 날짜를 이어서 본다
  const q = (params: Record<string, string | null>) => {
    const u = new URLSearchParams(Object.entries({ ...params, instructor }).filter((e): e is [string, string] => !!e[1]));
    return `/admin/classes${u.size ? `?${u}` : ""}`;
  };
  const link = (key: string) =>
    key === "week" ? q({ date: sp.date ? date : null }) : key === "month" || key === "day" ? q({ view: key, date: sp.date ? date : null }) : q({ view: key });
  const nav = (
    <nav aria-label="수업 보기" className="flex flex-wrap items-center gap-1.5">
      {VIEWS.map((v) => (
        <Fragment key={v.key}>
          {v.key === "courses" && <span aria-hidden className="mx-1 h-5 w-px bg-border" />}
          <Button asChild variant={v === view ? "outline" : "ghost"}>
            <Link href={link(v.key)} aria-current={v === view ? "page" : undefined}>
              {v.label}
            </Link>
          </Button>
        </Fragment>
      ))}
      {/* 강사 필터 선택 상자는 잠시 뺐다 (2026-12-08). 다시 넣을 때: ./instructor-filter의 InstructorFilter. ?instructor= 주소는 그대로 동작한다 */}
    </nav>
  );

  const cal: CalView | null = view.key === "month" || view.key === "week" || view.key === "day" ? view.key : null;

  return (
    <div className="space-y-4">
      <PageHeader title="수업" description={view.description}>
        {/* 직원도 자기가 강사인 수업을 만들고 일정에 넣는다 (강사 = 본인) */}
        {view.key === "courses" ? (
          <FormDialog label="수업 만들기" title="수업 만들기" submitLabel="만들기" action={createCourse} error={<ErrorNote searchParams={searchParams} />}>
            <CourseFields instructors={instructors} products={products} canAssign={canWrite} me={userId} nextColor={(courseRows.length % 8) + 1} />
          </FormDialog>
        ) : (
          <>
            <AddSessionButton day={cal ? date : today} />
            {/* 시간표의 빈 칸 · 위 버튼이 보내는 이벤트로 열린다 */}
            <FormDialog label="일정 추가" openEvent={ADD_SESSION} title="일정 추가" submitLabel="추가" action={addSession} error={<ErrorNote searchParams={searchParams} />}>
              <AddSessionFields courses={courses} today={today} view={cal ?? "week"} />
            </FormDialog>
          </>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />
      {!!orphan && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          강사 지정 필요 {orphan}개: 강사 직원을 지워 강사가 빈 앞으로 일정이 있습니다. 수업 목록에서 그 수업의 강사를 다시 골라 주세요.
        </p>
      )}

      {view.key === "courses" ? (
        <CourseList supabase={supabase} gymId={gymId} canWrite={canWrite} userId={userId} instructors={instructors} products={products} nav={nav} error={<ErrorNote searchParams={searchParams} />} />
      ) : (
        <Calendar supabase={supabase} gymId={gymId} view={view.key} date={date} nav={nav} instructor={instructor} canAdd={courses.length > 0} />
      )}
    </div>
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
