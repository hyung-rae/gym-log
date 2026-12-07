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
import { fmt, kstDay } from "@/lib/time";
import { passState } from "@/lib/membership";
import { fmtPhone } from "@/lib/form";
import { checkIn } from "../../attendance/actions";
import { deleteMember, updateMember } from "../actions";
import { PageHeader } from "@/app/page-header";
import { fmtDay, GENDER, PASS_TONE, passLabel, STATUS, STATUS_TONE } from "../status";
import { ClassHistory } from "./class-history";
import { MemberLink } from "./member-link";
import { PassSection, type Hold } from "./pass-section";

async function MemberDetail({ params, searchParams }: PageProps<"/admin/members/[id]">) {
  const { id } = await params;
  const { supabase, gymId, canWrite } = await requireGym();
  const [{ data: m }, { data: visits, count: visitCount }, { data: passes, error: passError }, { count: bookingCount }] = await Promise.all([
    supabase.from("members").select("*").eq("id", id).maybeSingle(),
    supabase.from("attendances").select("id, checked_in_at", { count: "exact" }).eq("member_id", id).order("checked_in_at", { ascending: false }).limit(30),
    supabase.from("memberships").select("id, name, starts_on, ends_on, memo, membership_holds(id, starts_on, ends_on)").eq("member_id", id).order("starts_on", { ascending: false }),
    supabase.from("class_bookings").select("member_id", { count: "exact", head: true }).eq("member_id", id),
  ]);
  if (!m) notFound();
  if (passError) throw passError;
  const today = kstDay();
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
  const summary = [
    {
      label: "이용 종료일",
      value: pass.endsOn ? fmtDay(pass.endsOn) : "—",
      sub: hold ? "홀딩 중 · 해제 때 연장" : { upcoming: "시작 전", expired: "만료", none: "이용권 없음" }[pass.state as string] ?? (daysLeft === 0 ? "오늘 종료" : `D-${daysLeft}`),
    },
    { label: "마지막 방문", value: lastVisit ? fmt(lastVisit, { dateStyle: "medium" }) : "—", sub: visitAgo === null ? "방문 없음" : visitAgo === 0 ? "오늘" : `${visitAgo}일 전` },
    { label: "총 출석", value: `${visitCount ?? 0}회`, sub: null },
    { label: "등록일", value: fmt(m.created_at, { dateStyle: "medium" }), sub: null },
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
      >
        {!canWrite ? null : m.status === "active" ? (
          <form action={checkIn.bind(null, id)}>
            <SubmitButton>출석 체크</SubmitButton>
          </form>
        ) : (
          <span className="text-sm text-muted-foreground">{hold ? "홀딩 중인" : STATUS[m.status as keyof typeof STATUS]} 회원은 출석할 수 없습니다</span>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {/* 상단 요약 (회원 PRD P-1). 상태·이용권 배지는 제목 옆 */}
      <Card>
        <CardContent>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {summary.map((s) => (
              <div key={s.label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="truncate font-medium tabular-nums">{s.value}</dd>
                {s.sub && <dd className="text-xs text-muted-foreground tabular-nums">{s.sub}</dd>}
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
      <form action={updateMember.bind(null, id)} className="grid gap-3 sm:grid-cols-2">
        {/* 직원은 같은 칸을 보기만 한다 (fieldset disabled가 안의 입력·선택 버튼을 모두 막는다) */}
        <fieldset disabled={!canWrite} className="contents">
        <label className="label">
          이름
          <Input name="name" defaultValue={m.name} required />
        </label>
        <label className="label">
          전화번호
          <Input name="phone" type="tel" defaultValue={fmtPhone(m.phone)} />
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
        <div className="grid grid-cols-2 gap-3">
          <label className="label">
            생년월일
            <DatePicker name="birth_date" min="1900-01-01" max={today} defaultValue={m.birth_date ?? ""} placeholder="선택 안 함" />
          </label>
          <label className="label">
            성별
            <Select name="gender" defaultValue={m.gender ?? ""} options={[{ value: "", label: "선택 안 함" }, ...Object.entries(GENDER).map(([value, label]) => ({ value, label }))]} />
          </label>
        </div>
        <label className="label sm:col-span-2">
          메모
          <Textarea name="memo" rows={3} defaultValue={m.memo ?? ""} />
        </label>
        </fieldset>
        {canWrite && (
        <div className="flex gap-2 sm:col-span-2">
          <SubmitButton>저장</SubmitButton>
          {deletable ? (
            <SubmitButton
              variant="destructive"
              className="ml-auto"
              formAction={deleteMember.bind(null, id)}
              formNoValidate
              confirm={`'${m.name}' 회원을 삭제합니다. 되돌릴 수 없습니다. 계속할까요?`}
            >
              회원 삭제
            </SubmitButton>
          ) : (
            <p className="ml-auto self-center text-xs text-muted-foreground">기록이 있는 회원은 삭제할 수 없습니다. 그만둔 회원은 상태를 &lsquo;탈퇴&rsquo;로 바꿔 주세요.</p>
          )}
        </div>
        )}
      </form>
        </CardContent>
      </Card>

      <PassSection
        memberId={id}
        passes={passes}
        today={today}
        hold={hold}
        canHold={m.status === "active" && (pass.state === "valid" || pass.state === "soon")}
        canWrite={canWrite}
        error={<ErrorNote searchParams={searchParams} />} />

      <Card>
        <CardHeader>
          <CardTitle>최근 출석</CardTitle>
          <CardDescription>(최근 30건)</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {visits?.map((v) => <li key={v.id}>{fmt(v.checked_in_at)}</li>)}
            {!visits?.length && <li>출석 기록이 없습니다.</li>}
          </ul>
        </CardContent>
      </Card>

      <Suspense fallback={<ListSkeleton rows={2} />}>
        <MemberLink supabase={supabase} memberId={id} linked={!!m.user_id} canWrite={canWrite} />
      </Suspense>

      <Suspense fallback={<ListSkeleton rows={3} />}>
        <ClassHistory supabase={supabase} gymId={gymId} memberId={id} canWrite={canWrite} />
      </Suspense>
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
