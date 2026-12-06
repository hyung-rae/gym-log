import Link from "next/link";
import { PageHeader } from "@/app/page-header";
import { requireGym } from "@/lib/gym";
import { fmt, todayStartISO } from "@/lib/time";

export default async function Dashboard() {
  const { supabase, gymId, gymName, role } = await requireGym();
  const today = todayStartISO();
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString();

  const [members, checkins, classes] = await Promise.all([
    supabase.from("members").select("*", { count: "exact", head: true }).eq("gym_id", gymId).eq("status", "active"),
    supabase.from("attendances").select("*", { count: "exact", head: true }).eq("gym_id", gymId).gte("checked_in_at", today),
    supabase
      .from("classes")
      .select("id, title, instructor, starts_at, capacity, class_bookings(count)")
      .eq("gym_id", gymId)
      .gte("starts_at", today)
      .lt("starts_at", tomorrow)
      .is("canceled_at", null) // 휴강 수업은 오늘 수업에서 뺀다
      .order("starts_at"),
  ]);

  const stats = [
    { label: "활성 회원", value: members.count ?? 0, unit: "명", href: "/members" },
    { label: "오늘 출석", value: checkins.count ?? 0, unit: "회", href: "/attendance", accent: true },
    { label: "오늘 수업", value: classes.data?.length ?? 0, unit: "개", href: "/classes" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={gymName} tabTitle="대시보드" description={fmt(new Date().toISOString(), { dateStyle: "full" })}>
        {/* shortcut: 메뉴(nav)는 디자인 작업과 겹쳐 여기서 들어간다. 설정 메뉴가 생기면 옮긴다 */}
        {role === "owner" && <Link href="/staff" className="btn-ghost">직원·키오스크</Link>}
        <Link href="/members?new" className="btn-ghost">회원 등록</Link>
        <Link href="/attendance" className="btn">출석 체크</Link>
      </PageHeader>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className={`card flex items-baseline justify-between gap-2 border-l-4 transition-colors hover:bg-neutral-50 sm:block dark:hover:bg-neutral-800/50 ${
              s.accent ? "border-l-emerald-500" : "border-l-neutral-300 dark:border-l-neutral-700"
            }`}
          >
            <div className="text-sm text-neutral-500">{s.label}</div>
            <div className="text-2xl font-semibold tabular-nums sm:mt-0.5">
              {s.value}
              <span className="ml-1 text-sm font-normal text-neutral-500">{s.unit}</span>
            </div>
          </Link>
        ))}
      </div>

      <section className="card">
        <h2 className="mb-1 font-semibold">오늘 수업</h2>
        {classes.data?.length ? (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {classes.data.map((c) => {
              const booked = c.class_bookings[0]?.count ?? 0;
              const full = !!c.capacity && booked >= c.capacity;
              const pct = c.capacity ? Math.min(100, (booked / c.capacity) * 100) : 0;
              return (
                <li key={c.id}>
                  <Link
                    href={`/classes/${c.id}`}
                    className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
                  >
                    <time className="w-14 shrink-0 font-semibold tabular-nums">
                      {fmt(c.starts_at, { timeStyle: "short" })}
                    </time>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{c.title}</div>
                      {c.instructor && <div className="truncate text-sm text-neutral-500">{c.instructor}</div>}
                    </div>
                    <div className="w-20 shrink-0 text-right text-sm">
                      <div className={full ? "font-semibold text-red-600 dark:text-red-400" : "tabular-nums"}>
                        {full ? "마감 " : ""}
                        {booked}
                        {c.capacity ? `/${c.capacity}` : ""}명
                      </div>
                      {c.capacity ? (
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                          <div
                            className={`h-full rounded-full ${full ? "bg-red-500" : "bg-emerald-500"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-4 text-sm text-neutral-500">
            오늘 예정된 수업이 없습니다.{" "}
            <Link href="/classes" className="underline">수업 추가하기</Link>
          </p>
        )}
      </section>
    </div>
  );
}
