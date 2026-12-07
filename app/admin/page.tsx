import Link from "next/link";
import { TabLink } from "@/app/admin/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/app/page-header";
import { icon, paths } from "@/app/icons";
import { requireGym } from "@/lib/gym";
import { addDays, fmt, kstDay, todayStartISO } from "@/lib/time";
import { SOON_DAYS } from "@/lib/membership";

export default async function Dashboard() {
  const { supabase, gymId, gymName, role, canWrite } = await requireGym();
  const today = todayStartISO();
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString();

  // 이용 중 = 활성 상태 + 오늘 유효한 이용권 (회원 PRD S-4)
  const using = () => supabase.from("member_overview").select("*", { count: "exact", head: true }).eq("gym_id", gymId).eq("status", "active").eq("has_valid_pass", true);
  const [members, expiring, checkins, classes] = await Promise.all([
    using(),
    using().lte("pass_ends_on", addDays(kstDay(), SOON_DAYS)),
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
    { label: "이용 중 회원", value: members.count ?? 0, unit: "명", href: "/admin/members?filter=using", icon: paths.members },
    { label: `${SOON_DAYS}일 내 만료`, value: expiring.count ?? 0, unit: "명", href: "/admin/members?filter=soon", icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></> },
    { label: "오늘 출석", value: checkins.count ?? 0, unit: "회", href: "/admin/attendance", icon: paths.attendance },
    { label: "오늘 수업", value: classes.data?.length ?? 0, unit: "개", href: "/admin/classes", icon: paths.classes },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={gymName}
        tabTitle="대시보드"
        description={fmt(new Date().toISOString(), { dateStyle: "full" })}
        icon={
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent text-2xl font-bold text-accent-foreground">
            {gymName[0]}
          </span>
        }
      >
        {/* 데스크톱은 사이드바 "설정" 메뉴로 들어간다. 모바일 하단 탭은 4칸이라 여기 버튼으로 */}
        {role === "owner" && <Button asChild variant="outline" className="lg:hidden"><Link href="/admin/staff">직원</Link></Button>}
        {role === "owner" && <Button asChild variant="outline" className="lg:hidden"><Link href="/admin/kiosks">키오스크</Link></Button>}
        {canWrite && <Button asChild variant="outline"><Link href="/admin/members?new">회원 추가</Link></Button>}
        <Button asChild><Link href="/admin/attendance">{canWrite ? "출석 체크" : "출석 기록"}</Link></Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="group">
            <Card size="sm" className="h-full flex-col gap-2 px-(--card-spacing) transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground sm:size-10">{icon(s.icon, "size-4 sm:size-5")}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs text-muted-foreground">{s.label}</div>
              <div className="text-2xl font-semibold tabular-nums">
                {s.value}
                <span className="ml-1 text-sm font-normal text-muted-foreground">{s.unit}</span>
              </div>
            </div>
            <span aria-hidden className="hidden text-muted-foreground group-hover:text-foreground sm:block">
              {icon(<path d="m9 6 6 6-6 6" />, "size-4")}
            </span>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>오늘 수업</CardTitle>
        </CardHeader>
        <CardContent>
        {classes.data?.length ? (
          <ul className="divide-y">
            {classes.data.map((c) => {
              const booked = c.class_bookings[0]?.count ?? 0;
              const full = !!c.capacity && booked >= c.capacity;
              const pct = c.capacity ? Math.min(100, (booked / c.capacity) * 100) : 0;
              return (
                <li key={c.id}>
                  <TabLink
                    href={`/admin/classes/${c.id}`}
                    className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/50"
                  >
                    <time className="w-14 shrink-0 font-semibold tabular-nums">
                      {fmt(c.starts_at, { timeStyle: "short" })}
                    </time>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{c.title}</div>
                      {c.instructor && <div className="truncate text-sm text-muted-foreground">{c.instructor}</div>}
                    </div>
                    <div className="w-20 shrink-0 text-right text-sm">
                      <div className={full ? "font-semibold text-destructive" : "tabular-nums"}>
                        {full ? "마감 " : ""}
                        {booked}
                        {c.capacity ? `/${c.capacity}` : ""}명
                      </div>
                      {c.capacity ? (
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full rounded-full ${full ? "bg-red-500" : "bg-emerald-500"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      ) : null}
                    </div>
                  </TabLink>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-4 text-sm text-muted-foreground">
            오늘 예정된 수업이 없습니다.{" "}
            {canWrite && <Link href="/admin/classes" className="font-medium underline underline-offset-4">수업 추가하기</Link>}
          </p>
        )}
        </CardContent>
      </Card>
    </div>
  );
}
