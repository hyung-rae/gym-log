import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { requireGym } from "@/lib/gym";
import { fmt, todayStartISO } from "@/lib/time";
import { createClass } from "./actions";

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
      <h1 className="text-xl font-bold">수업</h1>
      <ErrorNote searchParams={searchParams} />

      <details className="card">
        <summary className="cursor-pointer font-medium">+ 수업 등록</summary>
        <form action={createClass} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="label">
            수업명
            <input className="input" name="title" required placeholder="예: 스피닝, PT" />
          </label>
          <label className="label">
            강사
            <input className="input" name="instructor" />
          </label>
          <label className="label">
            시작 시간
            <input className="input" name="starts_at" type="datetime-local" required />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">
              시간(분)
              <input className="input" name="duration_min" type="number" min={1} defaultValue={50} required />
            </label>
            <label className="label">
              정원
              <input className="input" name="capacity" type="number" min={1} placeholder="제한 없음" />
            </label>
          </div>
          <SubmitButton className="btn sm:col-span-2">등록</SubmitButton>
        </form>
      </details>

      <ul className="card divide-y divide-neutral-200 p-0 dark:divide-neutral-800">
        {classes.map((c) => (
          <li key={c.id}>
            <Link href={`/classes/${c.id}`} className="flex gap-3 px-4 py-2.5 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-900">
              <span className="w-40 shrink-0 text-neutral-500">{fmt(c.starts_at)}</span>
              <span className="font-medium">{c.title}</span>
              <span className="text-neutral-500">{c.instructor}</span>
              <span className="ml-auto text-neutral-500">
                {c.class_bookings[0]?.count ?? 0}
                {c.capacity ? `/${c.capacity}` : ""}명
              </span>
            </Link>
          </li>
        ))}
        {!classes.length && <li className="px-4 py-6 text-center text-sm text-neutral-500">예정된 수업이 없습니다.</li>}
      </ul>
    </div>
  );
}
