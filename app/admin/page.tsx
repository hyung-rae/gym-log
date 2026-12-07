import { Suspense } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/app/page-header";
import { ErrorNote } from "@/app/error-note";
import { MemberSearch } from "@/app/member-search";
import { PageSkeleton } from "@/app/skeletons";
import { SubmitButton } from "@/app/submit-button";
import { icon, paths } from "@/app/icons";
import { memberFilter, searchTerm } from "@/lib/form";
import { requireGym } from "@/lib/gym";
import { addDays, fmt, kstDay, todayStartISO } from "@/lib/time";
import { SOON_DAYS } from "@/lib/membership";
import { passWarning } from "./members/status";
import { cancelCheckIn, checkIn } from "./actions";
import { PtEndingCard } from "./classes/pt-ending";

// 출석 메뉴를 없애고(2026-12-07 기획안) 오늘 출석 목록 · 출석 처리를 대시보드에 둔다
async function Dashboard({ searchParams }: PageProps<"/admin">) {
  const { supabase, gymId, gymName, role, canWrite } = await requireGym();
  const term = searchTerm((await searchParams).q);
  const today = todayStartISO();
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString();

  // 반복 일정을 채운다 (끝 없는 반복이라 화면을 열 때 4주 앞까지 만든다. 수업 PRD §11)
  const ensured = await supabase.rpc("ensure_classes", { p_gym_id: gymId, p_through: addDays(kstDay(), 28) });
  if (ensured.error) throw ensured.error;

  // 이용 중 = 활성 상태 + 오늘 유효한 이용권 (회원 PRD S-4)
  const using = () => supabase.from("member_overview").select("*", { count: "exact", head: true }).eq("gym_id", gymId).eq("status", "active").eq("has_valid_pass", true);
  const [members, expiring, checkins, classes, found] = await Promise.all([
    using(),
    using().lte("pass_ends_on", addDays(kstDay(), SOON_DAYS)),
    supabase
      .from("attendances")
      .select("id, checked_in_at, members(id, name)")
      .eq("gym_id", gymId)
      .gte("checked_in_at", today)
      .order("checked_in_at", { ascending: false }),
    supabase
      .from("classes")
      .select("id, title, instructor, starts_at, capacity, class_bookings(member_id, attended)")
      .eq("gym_id", gymId)
      .gte("starts_at", today)
      .lt("starts_at", tomorrow)
      .is("canceled_at", null) // 휴강 수업은 오늘 수업에서 뺀다
      .order("starts_at"),
    term && canWrite
      ? supabase
          .from("members")
          .select("id, name, phone, memberships(starts_on, ends_on)")
          .eq("gym_id", gymId)
          .eq("status", "active")
          .or(memberFilter(term))
          .order("name")
          .limit(20)
      : Promise.resolve({ data: null }),
  ]);
  if (checkins.error) throw checkins.error;
  if (classes.error) throw classes.error;

  // 오늘 출석 목록에 "참석한 수업"을 붙인다 (오늘 수업 예약에서 참석인 것)
  const attendedTitles = new Map<string, string[]>();
  for (const c of classes.data)
    for (const b of c.class_bookings) if (b.attended) attendedTitles.set(b.member_id, [...(attendedTitles.get(b.member_id) ?? []), c.title]);

  const stats = [
    { label: "이용 중 회원", value: members.count ?? 0, unit: "명", href: "/admin/members?filter=using", icon: paths.members },
    { label: `${SOON_DAYS}일 내 만료`, value: expiring.count ?? 0, unit: "명", href: "/admin/members?filter=soon", icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></> },
    { label: "오늘 출석", value: checkins.data.length, unit: "회", href: "#checkins", icon: paths.attendance },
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
        {role === "owner" && <Button asChild variant="outline" className="lg:hidden"><Link href="/admin/products">이용권 상품</Link></Button>}
        {role === "owner" && <Button asChild variant="outline" className="lg:hidden"><Link href="/admin/staff">직원</Link></Button>}
        {role === "owner" && <Button asChild variant="outline" className="lg:hidden"><Link href="/admin/kiosks">키오스크</Link></Button>}
        {canWrite && <Button asChild><Link href="/admin/members?new">회원 추가</Link></Button>}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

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

      <PtEndingCard supabase={supabase} gymId={gymId} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>오늘 수업</CardTitle>
        </CardHeader>
        <CardContent>
        {classes.data?.length ? (
          <ul className="divide-y">
            {classes.data.map((c) => {
              const booked = c.class_bookings.length;
              const full = !!c.capacity && booked >= c.capacity;
              const pct = c.capacity ? Math.min(100, (booked / c.capacity) * 100) : 0;
              return (
                <li key={c.id}>
                  <Link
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
                  </Link>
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

      <Card id="checkins" className="scroll-mt-4">
        <CardHeader>
          <CardTitle>오늘 출석 {checkins.data.length}명</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
        {canWrite && (
          <MemberSearch
            className="space-y-2"
            term={term}
            members={found.data?.map((m) => ({ ...m, warning: passWarning(m.memberships, kstDay()) })) ?? null}
            action={checkIn.bind(null, null)}
            label="출석"
          />
        )}
        <ul className="divide-y text-sm">
          {checkins.data.map((a) => {
            const m = a.members as unknown as { id: string; name: string } | null;
            const titles = m ? attendedTitles.get(m.id) : undefined;
            return (
              <li key={a.id} className="flex items-center gap-3 py-1">
                <span className="text-muted-foreground tabular-nums">{fmt(a.checked_in_at, { timeStyle: "short" })}</span>
                <span className="min-w-0 flex-1 truncate">
                  {m && <Link href={`/admin/members/${m.id}`} className="font-medium hover:underline">{m.name}</Link>}
                  {titles && <span className="ml-2 text-xs text-muted-foreground">참석 · {titles.join(", ")}</span>}
                </span>
                {canWrite && (
                <form action={cancelCheckIn.bind(null, a.id)} className="shrink-0">
                  <SubmitButton variant="ghost" className="hover:text-destructive" confirm="이 출석 기록을 취소할까요?">
                    취소
                  </SubmitButton>
                </form>
                )}
              </li>
            );
          })}
          {!checkins.data.length && <li className="py-2 text-muted-foreground">아직 출석한 회원이 없습니다. 키오스크에서 출석하면 여기에 나타납니다.</li>}
        </ul>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

// URL 데이터(searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function DashboardPage(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard {...props} />
    </Suspense>
  );
}
