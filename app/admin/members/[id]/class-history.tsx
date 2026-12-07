import Link from "next/link";
import { TabLink } from "@/app/admin/tabs";
import { SubmitButton } from "@/app/submit-button";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import type { Supabase } from "@/lib/supabase/server";
import { addDays, dayStartISO, fmt, kstDay } from "@/lib/time";
import { CanceledBadge } from "../../classes/class-fields";
import { cancelBookingFromMember } from "../../classes/actions";

// 회원 상세의 수업 이력 (수업 PRD F5 = 회원 PRD P-3). 회원 상세 구조와 떨어뜨려 한 줄로 끼울 수 있게 둔다.
// 기준은 오늘 0시(KST): 수업 목록의 "예정 / 지난"과 같다.
export async function ClassHistory({ supabase, gymId, memberId, canWrite }: { supabase: Supabase; gymId: string; memberId: string; canWrite: boolean }) {
  const day = kstDay(); // 한 번만 구해 자정 경계에서 두 기준이 어긋나지 않게
  const today = dayStartISO(day);
  const monthAgo = dayStartISO(addDays(day, -30));
  // 예약 테이블을 inner로 걸어 이 회원이 예약한 수업만, 정렬은 수업(부모) 기준
  const mine = () =>
    supabase
      .from("classes")
      .select("id, title, starts_at, canceled_at, class_bookings!inner(attended)")
      .eq("gym_id", gymId)
      .eq("class_bookings.member_id", memberId);

  const [upcoming, recent, month] = await Promise.all([
    mine().gte("starts_at", today).order("starts_at").limit(20),
    mine().lt("starts_at", today).order("starts_at", { ascending: false }).limit(20),
    mine().gte("starts_at", monthAgo).lt("starts_at", today).is("canceled_at", null),
  ]);
  for (const r of [upcoming, recent, month]) if (r.error) throw r.error;

  const when = (iso: string) => fmt(iso, { dateStyle: "short", timeStyle: "short" });
  const attendedOf = (c: { class_bookings: { attended: boolean }[] }) => c.class_bookings[0]?.attended ?? false;
  const monthTotal = month.data!.length;
  const monthAttended = month.data!.filter(attendedOf).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>수업</CardTitle>
        <CardAction>
        <p className="text-xs text-muted-foreground tabular-nums">
          {monthTotal
            ? `최근 30일 참석 ${monthAttended}/${monthTotal}회 (${Math.round((monthAttended / monthTotal) * 100)}%)`
            : "최근 30일 수업이 없습니다."}
        </p>
        </CardAction>
      </CardHeader>
      <CardContent className="gap-4">

      <div>
        <h3 className="mb-1 text-xs font-medium text-muted-foreground">오늘 이후 예약</h3>
        {upcoming.data!.length ? (
          <ul className="divide-y text-sm">
            {upcoming.data!.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-1">
                <span className="w-32 shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">{when(c.starts_at)}</span>
                <TabLink href={`/admin/classes/${c.id}`} className={`min-w-0 truncate font-medium hover:underline ${c.canceled_at ? "text-muted-foreground line-through" : ""}`}>
                  {c.title}
                </TabLink>
                {c.canceled_at && <CanceledBadge />}
                {/* 오늘 이미 참석한 예약은 지우면 참석 기록이 사라지므로 취소 대신 표시만. 휴강 수업은 DB가 거부(CLS03) */}
                {attendedOf(c) ? (
                  <span className="ml-auto shrink-0 text-xs text-emerald-700 dark:text-emerald-400">참석 ✓</span>
                ) : canWrite && !c.canceled_at ? (
                  <form action={cancelBookingFromMember.bind(null, memberId, c.id)} className="ml-auto shrink-0">
                    <SubmitButton variant="ghost" className="hover:text-destructive" confirm={`${when(c.starts_at)} ‘${c.title}’ 예약을 취소할까요?`}>
                      예약 취소
                    </SubmitButton>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            예정된 예약이 없습니다.{" "}
            <Link href="/admin/classes" className="font-medium underline underline-offset-4">
              수업 화면
            </Link>
            에서 예약할 수 있습니다.
          </p>
        )}
        {upcoming.data!.length === 20 && <p className="mt-1 text-xs text-muted-foreground">가까운 20개까지만 표시합니다.</p>}
      </div>

      <div>
        <h3 className="mb-1 text-xs font-medium text-muted-foreground">최근 수업 (최대 20개)</h3>
        {recent.data!.length ? (
          <ul className="divide-y text-sm">
            {recent.data!.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-1">
                <span className="w-32 shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">{when(c.starts_at)}</span>
                <TabLink href={`/admin/classes/${c.id}`} className={`min-w-0 truncate hover:underline ${c.canceled_at ? "text-muted-foreground line-through" : ""}`}>
                  {c.title}
                </TabLink>
                <span className="ml-auto shrink-0 text-xs">
                  {c.canceled_at ? <CanceledBadge /> : attendedOf(c) ? <span className="text-emerald-700 dark:text-emerald-400">참석 ✓</span> : <span className="text-muted-foreground">불참</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">지난 수업 기록이 없습니다.</p>
        )}
      </div>
      </CardContent>
    </Card>
  );
}
