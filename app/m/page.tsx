import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { Toaster } from "@/app/toaster";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireMember } from "@/lib/gym";
import { addDays, dayStartISO, fmt, kstDay, mondayOf, parseDay } from "@/lib/time";
import { STATUS, STATUS_TONE, fmtDay } from "@/app/admin/members/status";
import { CanceledBadge } from "@/app/admin/classes/class-fields";
import { bookClass, cancelClass } from "./actions";
import { memberHref, type MemberView } from "./path";
import { MyRecord } from "./record";

type Row = {
  id: string;
  title: string;
  instructor: string | null;
  starts_at: string;
  duration_min: number;
  capacity: number | null;
  booked: number;
  canceled: boolean;
  mine: boolean;
};

// 남은 자리는 숫자만 (다른 회원 명단은 보이지 않는다)
function Seats({ c }: { c: Row }) {
  if (c.canceled) return <CanceledBadge />;
  if (c.capacity === null) return <span className="text-xs text-muted-foreground">자리 여유</span>;
  const left = c.capacity - c.booked;
  return left > 0 ? (
    <span className="text-xs text-muted-foreground tabular-nums">{left}자리 남음</span>
  ) : (
    <Badge variant="secondary" className="bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">마감</Badge>
  );
}

function ClassItem({ c, view, canBook, nowMs }: { c: Row; view: MemberView; canBook: boolean; nowMs: number }) {
  const started = Date.parse(c.starts_at) <= nowMs;
  const full = c.capacity !== null && c.booked >= c.capacity;
  const time = fmt(c.starts_at, { timeStyle: "short" });
  const label = `${fmt(c.starts_at, { dateStyle: "short", timeStyle: "short" })} ‘${c.title}’`;
  return (
    <li className={`flex items-center gap-3 py-2 ${started ? "opacity-60" : ""}`}>
      <div className="w-14 shrink-0 text-sm font-medium tabular-nums">{time}</div>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-medium ${c.canceled ? "text-muted-foreground line-through" : ""}`}>{c.title}</p>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {c.instructor && <span className="truncate">{c.instructor}</span>}
          <span className="tabular-nums">{c.duration_min}분</span>
          {/* 지난 수업은 남은 자리 대신 표시만 (예약할 수 있는 수업처럼 보이지 않게) */}
          {started && !c.canceled ? <span>지난 수업</span> : <Seats c={c} />}
        </p>
      </div>
      {/* 시작한 수업은 예약·취소하지 않는다 (DB도 CLS09로 거부) */}
      {!started && !c.canceled && c.mine && (
        <form action={cancelClass.bind(null, view, c.id)} className="shrink-0">
          <SubmitButton variant="outline" aria-label={`${label} 예약 취소`} confirm={`${label} 예약을 취소할까요?`}>
            예약 취소
          </SubmitButton>
        </form>
      )}
      {!started && !c.canceled && !c.mine && canBook && !full && (
        <form action={bookClass.bind(null, view, c.id)} className="shrink-0">
          <SubmitButton aria-label={`${label} 예약`}>
            예약
          </SubmitButton>
        </form>
      )}
      {c.mine && (c.canceled || started) && <Badge variant="secondary" className="shrink-0 bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">예약함</Badge>}
    </li>
  );
}

// 회원 홈: 연결된 체육관의 이번 주·다음 주 시간표, 내 예약(M3), 내 기록(M4). PRD: docs/wiki/prd-member-app.md
async function Home({ searchParams }: PageProps<"/m">) {
  const sp = await searchParams;
  const { supabase, memberships } = await requireMember();
  if (!memberships.length) redirect("/m/me");

  const me = memberships.find((m) => m.gym_id === sp.gym) ?? memberships[0];
  const tab = sp.tab === "mine" ? "mine" : sp.tab === "record" ? "record" : "week";
  // 회원 예약은 2주 앞까지라(member_booking_window) 이번 주·다음 주만 보여 준다
  const thisMonday = mondayOf(kstDay());
  const nextMonday = addDays(thisMonday, 7);
  const week = parseDay(sp.week) === nextMonday ? nextMonday : thisMonday;
  const view: MemberView = { gym: me.gym_id, tab, week: tab === "week" ? week : null };

  const now = new Date();
  // 내 예약: 직원이 2주 넘게 앞서 넣은 예약도 보이게 member_classes가 허용하는 31일까지
  const [from, to] =
    tab === "week" ? [dayStartISO(week), dayStartISO(addDays(week, 7))] : [now.toISOString(), new Date(now.getTime() + 31 * 86_400_000).toISOString()];
  // 내 기록 탭은 MyRecord가 따로 읽는다
  const { data, error } = tab === "record" ? { data: [], error: null } : await supabase.rpc("member_classes", { p_gym_id: me.gym_id, p_from: from, p_to: to });
  if (error) throw error;
  const rows = tab === "week" ? (data as Row[]) : (data as Row[]).filter((c) => c.mine);
  const byDay = Map.groupBy(rows, (c) => kstDay(c.starts_at));
  const canBook = me.status === "active";
  // 홀딩하면 상태가 정지(paused)가 된다: 회원에게는 "정지" 대신 홀딩으로 보여 준다 (hold_since는 정지일 때만 온다)
  const holdSince = me.status === "paused" ? me.hold_since : null;
  const tabVariant = (on: boolean) => (on ? "default" : "outline");

  return (
    <main className="mx-auto max-w-sm space-y-3 p-4">
      {/* 맨 위 줄: 체육관(하나면 이름, 여럿이면 전환) + 내 정보 (로그아웃은 내 정보 아래) */}
      <div className="flex items-start justify-between gap-2">
        {memberships.length > 1 ? (
          <nav aria-label="체육관" className="flex flex-wrap gap-1.5">
            {memberships.map((m) => (
              <Button key={m.gym_id} asChild variant={tabVariant(m.gym_id === me.gym_id)}>
                <Link href={memberHref({ gym: m.gym_id, tab, week: null })} aria-current={m.gym_id === me.gym_id ? "true" : undefined}>
                  {m.gym_name}
                </Link>
              </Button>
            ))}
          </nav>
        ) : (
          <h1 className="truncate pt-1.5 text-base font-semibold">{me.gym_name}</h1>
        )}
        <Button asChild variant="outline" className="shrink-0">
          <Link href="/m/me">내 정보</Link>
        </Button>
      </div>

      <Card size="sm">
        <CardContent className="space-y-1">
        <p className="flex items-center gap-2 font-semibold">
          {me.name} 님<Badge variant="secondary" className={STATUS_TONE[holdSince ? "paused" : me.status]}>{holdSince ? "홀딩 중" : STATUS[me.status]}</Badge>
        </p>
        {/* 탈퇴해도 연결은 유지한다 (회원 PRD D-5): 종료 안내만, 예약은 MEM01 */}
        {me.status === "inactive" && <p className="text-sm text-muted-foreground">이용이 종료되었습니다.</p>}
        {holdSince ? (
          <p className="text-sm text-muted-foreground">
            {fmtDay(holdSince)}부터 홀딩 중입니다. 해제하면 홀딩한 기간만큼 이용권 날짜가 뒤로 밀립니다. 해제는 데스크에 문의해 주세요.
          </p>
        ) : (
          me.status === "paused" && <p className="text-sm text-muted-foreground">이용이 정지된 상태입니다. 데스크에 문의해 주세요.</p>
        )}
        </CardContent>
      </Card>

      <ErrorNote searchParams={searchParams} />

      <nav aria-label="보기" className="grid grid-cols-3 gap-1.5">
        <Button asChild variant={tabVariant(tab === "week")}>
          <Link href={memberHref({ gym: me.gym_id, tab: "week", week: null })} aria-current={tab === "week" ? "true" : undefined}>
            시간표
          </Link>
        </Button>
        <Button asChild variant={tabVariant(tab === "mine")}>
          <Link href={memberHref({ gym: me.gym_id, tab: "mine", week: null })} aria-current={tab === "mine" ? "true" : undefined}>
            내 예약
          </Link>
        </Button>
        <Button asChild variant={tabVariant(tab === "record")}>
          <Link href={memberHref({ gym: me.gym_id, tab: "record", week: null })} aria-current={tab === "record" ? "true" : undefined}>
            내 기록
          </Link>
        </Button>
      </nav>

      {tab === "week" && (
        <nav aria-label="주" className="flex items-center gap-1.5">
          <Button asChild variant={week === thisMonday ? "outline" : "ghost"} className={week === thisMonday ? "font-semibold" : undefined}>
            <Link href={memberHref({ ...view, week: thisMonday })} aria-current={week === thisMonday ? "true" : undefined}>
              이번 주
            </Link>
          </Button>
          <Button asChild variant={week === nextMonday ? "outline" : "ghost"} className={week === nextMonday ? "font-semibold" : undefined}>
            <Link href={memberHref({ ...view, week: nextMonday })} aria-current={week === nextMonday ? "true" : undefined}>
              다음 주
            </Link>
          </Button>
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {fmt(dayStartISO(week), { month: "numeric", day: "numeric" })} ~ {fmt(dayStartISO(addDays(week, 6)), { month: "numeric", day: "numeric" })}
          </span>
        </nav>
      )}

      {tab === "record" ? (
        <MyRecord supabase={supabase} gymId={me.gym_id} holdSince={holdSince} />
      ) : rows.length ? (
        [...byDay].map(([day, list]) => (
          <Card key={day} size="sm">
            <CardContent>
              <h2 className="text-xs font-medium text-muted-foreground">
                {fmt(dayStartISO(day), { month: "long", day: "numeric", weekday: "short" })}
                {day === kstDay() && " · 오늘"}
              </h2>
              <ul className="divide-y">
                {list.map((c) => (
                  <ClassItem key={c.id} c={c} view={view} canBook={canBook} nowMs={now.getTime()} />
                ))}
              </ul>
            </CardContent>
          </Card>
        ))
      ) : (
        <Card size="sm">
          <CardContent className="text-sm text-muted-foreground">{tab === "week" ? "이 주에는 수업이 없습니다." : "앞으로 예약한 수업이 없습니다."}</CardContent>
        </Card>
      )}

      {tab !== "record" && <p className="text-xs text-muted-foreground">예약은 2주 앞까지, 취소는 수업 시작 전까지 할 수 있습니다.</p>}
      <Button asChild variant="ghost" className="w-full">
        <Link href="/m/me">다른 체육관 등록 (내 회원 코드)</Link>
      </Button>
    </main>
  );
}

export default function MemberHomePage(props: PageProps<"/m">) {
  return (
    <div className="min-h-dvh">
      <Suspense fallback={<Loading />}>
        <Home {...props} />
      </Suspense>
      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
    </div>
  );
}
