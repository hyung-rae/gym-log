import { Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { TabLink } from "@/app/admin/tabs";
import { ErrorNote } from "@/app/error-note";
import { MemberSearch } from "@/app/member-search";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { memberFilter, searchTerm } from "@/lib/form";
import { requireGym } from "@/lib/gym";
import { fmt, kstDay, todayStartISO } from "@/lib/time";
import { passWarning } from "../members/status";
import { cancelCheckIn, checkIn } from "./actions";

async function Attendance({ searchParams }: PageProps<"/admin/attendance">) {
  const { supabase, gymId, canWrite } = await requireGym();
  const term = searchTerm((await searchParams).q);
  const [{ data: today }, { data: found }] = await Promise.all([
    supabase
      .from("attendances")
      .select("id, checked_in_at, members(id, name, phone)")
      .eq("gym_id", gymId)
      .gte("checked_in_at", todayStartISO())
      .order("checked_in_at", { ascending: false }),
    term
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

  return (
    <div className="space-y-4">
      <PageHeader title="출석" description={canWrite ? "이름이나 전화번호 뒷자리로 찾아 출석 처리합니다" : "오늘 출석한 회원입니다"} />
      <ErrorNote searchParams={searchParams} />

      {canWrite && (
      <MemberSearch
        term={term}
        members={found?.map((m) => ({ ...m, warning: passWarning(m.memberships, kstDay()) })) ?? null}
        action={checkIn.bind(null, null)}
        label="출석"
        autoFocus
      />
      )}

      <Card>
        <CardHeader>
          <CardTitle>오늘 출석 {today?.length ?? 0}명</CardTitle>
        </CardHeader>
        <CardContent>
        <ul className="divide-y text-sm">
          {today?.map((a) => {
            const m = a.members as unknown as { id: string; name: string } | null;
            return (
              <li key={a.id} className="flex items-center gap-3 py-1">
                <span className="text-muted-foreground tabular-nums">{fmt(a.checked_in_at, { timeStyle: "short" })}</span>
                {m && <TabLink href={`/admin/members/${m.id}`} className="font-medium hover:underline">{m.name}</TabLink>}
                {canWrite && (
                <form action={cancelCheckIn.bind(null, a.id)} className="ml-auto">
                  <SubmitButton variant="ghost" className="hover:text-destructive" confirm="이 출석 기록을 취소할까요?">
                    취소
                  </SubmitButton>
                </form>
                )}
              </li>
            );
          })}
          {!today?.length && <li className="py-2 text-muted-foreground">아직 출석한 회원이 없습니다.</li>}
        </ul>
        </CardContent>
      </Card>
    </div>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function AttendancePage(props: PageProps<"/admin/attendance">) {
  return (
    <Suspense fallback={<Loading />}>
      <Attendance {...props} />
    </Suspense>
  );
}
