import { Suspense } from "react";
import Loading, { ListSkeleton } from "@/app/loading";
import { notFound } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { requireGym } from "@/lib/gym";
import { fmt, kstDay } from "@/lib/time";
import { passState } from "@/lib/membership";
import { fmtPhone } from "@/lib/form";
import { checkIn } from "../../attendance/actions";
import { deleteMember, updateMember } from "../actions";
import { PageHeader } from "@/app/page-header";
import { PASS_TONE, passLabel, STATUS, STATUS_TONE } from "../status";
import { ClassHistory } from "./class-history";
import { MemberLink } from "./member-link";
import { PassSection } from "./pass-section";

async function MemberDetail({ params, searchParams }: PageProps<"/members/[id]">) {
  const { id } = await params;
  const { supabase, gymId } = await requireGym();
  const [{ data: m }, { data: visits, count: visitCount }, { data: passes, error: passError }] = await Promise.all([
    supabase.from("members").select("*").eq("id", id).maybeSingle(),
    supabase.from("attendances").select("id, checked_in_at", { count: "exact" }).eq("member_id", id).order("checked_in_at", { ascending: false }).limit(30),
    supabase.from("memberships").select("id, name, starts_on, ends_on, memo").eq("member_id", id).order("starts_on", { ascending: false }),
  ]);
  if (!m) notFound();
  if (passError) throw passError;
  const today = kstDay();
  const pass = passState(passes, today);

  return (
    <div className="space-y-4">
      <PageHeader
        tabTitle={m.name}
        title={
          <>
            {m.name}
            <span className={`badge ${STATUS_TONE[m.status as keyof typeof STATUS_TONE]}`}>{STATUS[m.status as keyof typeof STATUS]}</span>
            <span className={`badge ${PASS_TONE[pass.state]}`}>{passLabel(pass)}</span>
          </>
        }
      >
        {m.status === "active" ? (
          <form action={checkIn.bind(null, id)}>
            <SubmitButton className="btn">출석 체크</SubmitButton>
          </form>
        ) : (
          <span className="text-sm text-neutral-500">{STATUS[m.status as keyof typeof STATUS]} 회원은 출석할 수 없습니다</span>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <form action={updateMember.bind(null, id)} className="card grid gap-3 sm:grid-cols-2">
        <label className="label">
          이름
          <input className="input" name="name" defaultValue={m.name} required />
        </label>
        <label className="label">
          전화번호
          <input className="input" name="phone" type="tel" defaultValue={fmtPhone(m.phone)} />
        </label>
        <label className="label">
          상태
          <select className="input" name="status" defaultValue={m.status}>
            {Object.entries(STATUS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </label>
        <div className="label">
          등록일
          <span className="py-1.5 text-neutral-900 dark:text-neutral-100">{fmt(m.created_at, { dateStyle: "medium" })}</span>
        </div>
        <label className="label sm:col-span-2">
          메모
          <textarea className="input" name="memo" rows={3} defaultValue={m.memo ?? ""} />
        </label>
        <div className="flex gap-2 sm:col-span-2">
          <SubmitButton className="btn">저장</SubmitButton>
          <SubmitButton
            className="btn-danger ml-auto"
            formAction={deleteMember.bind(null, id)}
            formNoValidate
            confirm="회원과 출석·수업 예약·이용권 기록이 모두 삭제됩니다. 계속할까요?"
          >
            회원 삭제
          </SubmitButton>
        </div>
      </form>

      <PassSection memberId={id} passes={passes} today={today} error={<ErrorNote searchParams={searchParams} />} />

      <section className="card">
        <h2 className="mb-2 font-semibold">출석 총 {visitCount ?? 0}회 <span className="text-sm font-normal text-neutral-500">(최근 30건 표시)</span></h2>
        <ul className="space-y-1 text-sm text-neutral-600 dark:text-neutral-400">
          {visits?.map((v) => <li key={v.id}>{fmt(v.checked_in_at)}</li>)}
          {!visits?.length && <li>출석 기록이 없습니다.</li>}
        </ul>
      </section>

      <Suspense fallback={<ListSkeleton rows={2} />}>
        <MemberLink supabase={supabase} memberId={id} linked={!!m.user_id} />
      </Suspense>

      <Suspense fallback={<ListSkeleton rows={3} />}>
        <ClassHistory supabase={supabase} gymId={gymId} memberId={id} />
      </Suspense>
    </div>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function MemberPage(props: PageProps<"/members/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <MemberDetail {...props} />
    </Suspense>
  );
}
