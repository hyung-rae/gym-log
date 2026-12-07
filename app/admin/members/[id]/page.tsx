import { DatePicker } from "@/app/date-picker";
import { Select } from "@/app/select";
import { Suspense } from "react";
import { PageSkeleton as Loading, ListSkeleton } from "@/app/skeletons";
import { notFound } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { requireGym } from "@/lib/gym";
import { addDays, dayStartISO, fmt, kstDay, mondayOf } from "@/lib/time";
import { passState } from "@/lib/membership";
import { fmtPhone } from "@/lib/form";
import { checkIn } from "../../actions";
import { deleteMember, updateMember } from "../actions";
import { PageHeader } from "@/app/page-header";
import { fmtDay, GENDER, PASS_TONE, passLabel, STATUS, STATUS_TONE } from "../status";
import { ClassHistory } from "./class-history";
import { PassSection, type Hold, type Use } from "./pass-section";

async function MemberDetail({ params, searchParams }: PageProps<"/admin/members/[id]">) {
  const { id } = await params;
  const { supabase, gymId, canWrite } = await requireGym();
  const [{ data: m }, { data: visits, count: visitCount }, { data: passes, error: passError }, { count: bookingCount }, { data: products }, { data: used }] = await Promise.all([
    supabase.from("members").select("*").eq("id", id).maybeSingle(),
    supabase.from("attendances").select("id, checked_in_at", { count: "exact" }).eq("member_id", id).order("checked_in_at", { ascending: false }).limit(30),
    supabase.from("memberships").select("id, name, starts_on, ends_on, memo, total_count, weekly_limit, allows_entry, membership_holds(id, starts_on, ends_on)").eq("member_id", id).order("starts_on", { ascending: false }),
    supabase.from("class_bookings").select("member_id", { count: "exact", head: true }).eq("member_id", id),
    supabase.from("pass_products").select("id, name, duration_months, duration_days, total_count, weekly_limit, allows_entry").eq("gym_id", gymId).is("archived_at", null).order("created_at"),
    // 이용권별 사용 내역: 이 회원이 이용권으로 잡은 예약 (횟수는 DB pass_use_count와 같은 규칙: 돌려주지 않았고 휴강 아님)
    supabase.from("class_bookings").select("class_id, membership_id, waived, classes(title, starts_at, canceled_at)").eq("member_id", id).not("membership_id", "is", null),
  ]);
  if (!m) notFound();
  if (passError) throw passError;
  const today = kstDay();
  const uses = new Map<string, Use[]>();
  for (const b of used ?? []) {
    const c = b.classes as unknown as { title: string; starts_at: string; canceled_at: string | null };
    const u = { class_id: b.class_id, title: c.title, starts_at: c.starts_at, waived: b.waived, canceled: !!c.canceled_at, counted: !b.waived && !c.canceled_at };
    uses.set(b.membership_id!, [...(uses.get(b.membership_id!) ?? []), u]);
  }
  for (const l of uses.values()) l.sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const week: [string, string] = [dayStartISO(mondayOf(today)), dayStartISO(addDays(mondayOf(today), 7))];
  // 삭제 보호 (회원 PRD X-1): 기록이 있으면 삭제 버튼 대신 탈퇴 안내. 실제 차단은 DB 트리거(MEM02)
  const deletable = !visitCount && !passes.length && !bookingCount;
  const pass = passState(passes, today);
  for (const p of passes) p.membership_holds.sort((a: Hold, b: Hold) => a.starts_on.localeCompare(b.starts_on));
  // 열린 홀딩은 회원당 하나 (start_hold가 회원 행을 잠그고 검사)
  const hold: Hold | null = passes.flatMap((p) => p.membership_holds).find((h: Hold) => !h.ends_on) ?? null;
  // 날짜(KST) 차이 일수: 마지막 방문 "N일 전", 이용권 "D-N"
  const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  const lastVisit = visits?.[0]?.checked_in_at;
  const visitAgo = lastVisit ? daysBetween(kstDay(lastVisit), today) : null;
  const daysLeft = pass.endsOn ? daysBetween(today, pass.endsOn) : null;
  // 수업 상세와 같은 숫자 카드 줄 (회원 PRD P-1). 상태·이용권 배지는 제목 옆, 번호·등록일은 설명 줄
  const stats = [
    {
      label: "이용 종료일",
      // 숫자 카드는 좁아 올해면 월·일만 (해가 넘어가면 연도까지)
      value: !pass.endsOn ? "—" : pass.endsOn.slice(0, 4) === today.slice(0, 4) ? fmt(dayStartISO(pass.endsOn), { month: "numeric", day: "numeric" }) : fmtDay(pass.endsOn),
      sub: hold ? "홀딩 중 · 해제 때 연장" : { upcoming: "시작 전", expired: "만료", none: "이용권 없음" }[pass.state as string] ?? (daysLeft === 0 ? "오늘 종료" : `D-${daysLeft}`),
    },
    { label: "마지막 방문", value: lastVisit ? fmt(lastVisit, { month: "numeric", day: "numeric" }) : "—", sub: visitAgo === null ? "방문 없음" : visitAgo === 0 ? "오늘" : `${visitAgo}일 전` },
    { label: "총 출석", value: visitCount ?? 0, sub: "회" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        tabTitle={m.name}
        title={
          <>
            {m.name}
            <Badge variant="secondary" className={STATUS_TONE[m.status as keyof typeof STATUS_TONE]}>{STATUS[m.status as keyof typeof STATUS]}</Badge>
            <Badge variant="secondary" className={PASS_TONE[pass.state]}>{passLabel(pass)}</Badge>
          </>
        }
        description={
          <span className="tabular-nums">
            {fmtPhone(m.phone) || "번호 없음"} · {fmt(m.created_at, { dateStyle: "medium" })} 등록
          </span>
        }
      >
        {!canWrite ? null : m.status === "active" ? (
          <form action={checkIn.bind(null, id)}>
            <SubmitButton>출석 체크</SubmitButton>
          </form>
        ) : (
          <span className="text-sm text-muted-foreground">{hold ? "홀딩 중인" : STATUS[m.status as keyof typeof STATUS]} 회원은 출석할 수 없습니다</span>
        )}
        {/* 기록이 있으면 DB도 삭제를 거부한다(MEM02). 잘못 등록한 회원 정리용 (수업 삭제와 같은 자리) */}
        {canWrite && deletable && (
          <form action={deleteMember.bind(null, id)}>
            <SubmitButton variant="destructive" confirm={`'${m.name}' 회원을 삭제합니다. 되돌릴 수 없습니다. 계속할까요?`}>
              회원 삭제
            </SubmitButton>
          </form>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {/* 폰에서도 한 줄 (수업 상세와 같은 숫자 카드) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {stats.map((s) => (
          <Card key={s.label} size="sm" className="min-w-0">
            <CardContent className="space-y-1 max-sm:px-3 sm:space-y-2">
              <div className="truncate text-xs text-muted-foreground">{s.label}</div>
              <div className="truncate text-base font-semibold tabular-nums sm:text-2xl">
                {s.value}
                {s.label === "총 출석" && <span className="ml-1 text-xs font-normal text-muted-foreground sm:text-sm">{s.sub}</span>}
              </div>
              {s.label !== "총 출석" && <div className="truncate text-xs text-muted-foreground tabular-nums">{s.sub}</div>}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 데스크톱: 숫자 카드 3칸에 열을 맞춰 왼쪽 2칸 이용권·기록(현장 업무), 오른쪽 1칸 회원 정보 수정. 모바일은 이용권이 먼저 */}
      <div className="grid gap-4 lg:grid-cols-3 lg:items-start lg:gap-x-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <PassSection
            memberId={id}
            passes={passes}
            uses={uses}
            week={week}
            products={products ?? []}
            today={today}
            hold={hold}
            canHold={m.status === "active" && (pass.state === "valid" || pass.state === "soon")}
            canWrite={canWrite}
            error={<ErrorNote searchParams={searchParams} />}
          />

          <Suspense fallback={<ListSkeleton rows={3} />}>
            <ClassHistory supabase={supabase} gymId={gymId} memberId={id} canWrite={canWrite} />
          </Suspense>

          <Card>
            <CardHeader>
              <CardTitle>출석 기록</CardTitle>
              <CardDescription>최근 30건</CardDescription>
            </CardHeader>
            <CardContent>
              {visits?.length ? (
                <ul className="divide-y text-sm">
                  {visits.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 py-2 tabular-nums">
                      <span>{fmt(v.checked_in_at, { dateStyle: "medium" })}</span>
                      <span className="text-muted-foreground">{fmt(v.checked_in_at, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">출석 기록이 없습니다.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <aside>
          <Card>
            <CardContent>
              <h2 className="text-base font-semibold">{canWrite ? "회원 정보 수정" : "회원 정보"}</h2>
              <form action={updateMember.bind(null, id)} className="mt-4 grid gap-5">
                {/* 직원은 같은 칸을 보기만 한다 (fieldset disabled가 안의 입력·선택 버튼을 모두 막는다) */}
                <fieldset disabled={!canWrite} className="contents">
                  {/* 이름 · 상태는 한 줄, 생년월일 · 성별 · 메모는 한 칸씩 */}
                  <div className="grid grid-cols-2 gap-3">
                  <label className="label">
                    이름
                    <Input name="name" defaultValue={m.name} required />
                  </label>
                  <label className="label">
                    상태
                    {/* 홀딩 중에는 상태를 이용권의 '홀딩 해제'로만 바꾼다: 여기서 활성으로 바꾸면 홀딩 기록이 열린 채 남는다 */}
                    {hold ? (
                      <>
                        <input type="hidden" name="status" value={m.status} />
                        <span className="flex h-9 items-center rounded-md border border-input px-2.5 text-sm text-muted-foreground pointer-coarse:h-11">{STATUS[m.status as keyof typeof STATUS]} (홀딩 중 · 이용권에서 해제)</span>
                      </>
                    ) : (
                      <Select name="status" defaultValue={m.status} options={Object.entries(STATUS).map(([value, label]) => ({ value, label }))} />
                    )}
                  </label>
                  </div>
                  <label className="label">
                    생년월일
                    <DatePicker name="birth_date" min="1900-01-01" max={today} defaultValue={m.birth_date ?? ""} placeholder="선택 안 함" />
                  </label>
                  <label className="label">
                    성별
                    <Select name="gender" defaultValue={m.gender ?? ""} options={[{ value: "", label: "선택 안 함" }, ...Object.entries(GENDER).map(([value, label]) => ({ value, label }))]} />
                  </label>
                  <label className="label">
                    메모
                    <Textarea name="memo" rows={3} defaultValue={m.memo ?? ""} />
                  </label>
                </fieldset>
                {canWrite && <SubmitButton>저장</SubmitButton>}
                {/* 번호는 회원이 앱에 입력한 것이라 여기서 바꾸지 않는다 (제목 아래 설명 줄에 보인다) */}
                {canWrite && !deletable && (
                  <p className="text-xs text-muted-foreground">기록이 있는 회원은 삭제할 수 없습니다. 그만둔 회원은 상태를 &lsquo;탈퇴&rsquo;로 바꿔 주세요.</p>
                )}
              </form>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function MemberPage(props: PageProps<"/admin/members/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <MemberDetail {...props} />
    </Suspense>
  );
}
