import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { FormDrawer } from "@/app/form-drawer";
import { requireGym } from "@/lib/gym";
import { fmt, todayStartISO } from "@/lib/time";
import { createClass } from "./actions";
import { ClassFields } from "./class-fields";
import { PageHeader } from "@/app/page-header";

export default async function ClassesPage({ searchParams }: PageProps<"/classes">) {
  const { supabase, gymId } = await requireGym();
  const { data: classes, error } = await supabase
    .from("classes")
    .select("id, title, instructor, starts_at, duration_min, capacity, class_bookings(count)")
    .eq("gym_id", gymId)
    .gte("starts_at", todayStartISO())
    .order("starts_at")
    .limit(100);
  if (error) throw error;

  return (
    <div className="space-y-4">
      <PageHeader title="수업" description="오늘 이후 예정된 수업">
        <FormDrawer label="수업 등록" title="수업 등록" action={createClass} error={<ErrorNote searchParams={searchParams} />}>
          <ClassFields />
        </FormDrawer>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <div className="card overflow-x-auto p-0">
        <table className="data-table">
          <thead>
            <tr>
              <th>일시</th>
              <th>수업</th>
              <th className="hidden sm:table-cell">강사</th>
              <th className="text-right">예약</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => {
              const booked = c.class_bookings[0]?.count ?? 0;
              const full = !!c.capacity && booked >= c.capacity;
              return (
                <tr key={c.id}>
                  <td className="whitespace-nowrap text-neutral-500 tabular-nums">{fmt(c.starts_at, { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>
                    <Link href={`/classes/${c.id}`} className="row-link">{c.title}</Link>
                  </td>
                  <td className="hidden text-neutral-500 sm:table-cell">{c.instructor}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">
                    {full && <span className="badge mr-2 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</span>}
                    {booked}
                    {c.capacity ? `/${c.capacity}` : ""}명
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!classes.length && <p className="px-4 py-8 text-center text-sm text-neutral-500">예정된 수업이 없습니다. 오른쪽 위 ‘수업 등록’으로 추가하세요.</p>}
      </div>
    </div>
  );
}
