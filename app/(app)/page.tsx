import Link from "next/link";
import { requireGym } from "@/lib/gym";
import { fmt, todayStartISO } from "@/lib/time";

export default async function Dashboard() {
  const { supabase, gymId, gymName } = await requireGym();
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
      .order("starts_at"),
  ]);

  const stats = [
    { label: "활성 회원", value: members.count ?? 0, href: "/members" },
    { label: "오늘 출석", value: checkins.count ?? 0, href: "/attendance" },
    { label: "오늘 수업", value: classes.data?.length ?? 0, href: "/classes" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">{gymName}</h1>
      <div className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card hover:bg-neutral-50 dark:hover:bg-neutral-900">
            <div className="text-sm text-neutral-500">{s.label}</div>
            <div className="text-2xl font-bold">{s.value}</div>
          </Link>
        ))}
      </div>
      <section className="card">
        <h2 className="mb-2 font-semibold">오늘 수업</h2>
        {classes.data?.length ? (
          <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {classes.data.map((c) => (
              <li key={c.id} className="py-2">
                <Link href={`/classes/${c.id}`} className="hover:underline">
                  {fmt(c.starts_at, { timeStyle: "short" })} · {c.title}
                  {c.instructor && ` (${c.instructor})`} · {c.class_bookings[0]?.count ?? 0}
                  {c.capacity ? `/${c.capacity}` : ""}명
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-500">오늘 예정된 수업이 없습니다.</p>
        )}
      </section>
    </div>
  );
}
