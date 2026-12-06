import { Suspense } from "react";
import Loading from "@/app/loading";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { MemberSearch } from "@/app/member-search";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { fmtPhone, memberFilter, searchTerm } from "@/lib/form";
import { requireGym } from "@/lib/gym";
import { fmt } from "@/lib/time";
import { addBooking, deleteClass, removeBooking, setAttended, updateClass } from "../actions";
import { ClassFields } from "../class-fields";

async function ClassDetail({ params, searchParams }: PageProps<"/classes/[id]">) {
  const { id } = await params;
  const term = searchTerm((await searchParams).q);
  const { supabase, gymId } = await requireGym();
  const [{ data: c }, { data: found }] = await Promise.all([
    supabase
      .from("classes")
      .select("*, class_bookings(member_id, attended, members(name, phone))")
      .eq("id", id)
      .maybeSingle(),
    term
      ? supabase
          .from("members")
          .select("id, name, phone")
          .eq("gym_id", gymId)
          .eq("status", "active")
          .or(memberFilter(term))
          .order("name")
          .limit(20)
      : Promise.resolve({ data: null }),
  ]);
  if (!c) notFound();

  const bookings = c.class_bookings as { member_id: string; attended: boolean; members: { name: string; phone: string | null } }[];
  const booked = new Set(bookings.map((b) => b.member_id));

  return (
    <div className="space-y-4">
      <PageHeader
        title={c.title}
        description={
          <>
            {fmt(c.starts_at)} · {c.duration_min}분{c.instructor && ` · ${c.instructor}`} · 예약 {bookings.length}
            {c.capacity ? `/${c.capacity}` : ""}명
          </>
        }
      >
        <form action={deleteClass.bind(null, id)}>
          <SubmitButton className="btn-danger" confirm="수업과 예약 기록이 삭제됩니다. 계속할까요?">
            수업 삭제
          </SubmitButton>
        </form>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <details className="card">
        <summary className="cursor-pointer font-medium">수업 수정</summary>
        <form action={updateClass.bind(null, id)} className="mt-3 grid gap-3 sm:grid-cols-2">
          <ClassFields c={c} />
          <SubmitButton className="btn sm:col-span-2">저장</SubmitButton>
        </form>
      </details>

      <MemberSearch
        term={term}
        members={found?.filter((m) => !booked.has(m.id)) ?? null}
        action={addBooking.bind(null, id)}
        label="예약"
      />

      <ul className="card divide-y divide-neutral-200 p-0 text-sm dark:divide-neutral-800">
        {bookings.map((b) => (
          <li key={b.member_id} className="flex items-center gap-3 px-4 py-1.5">
            <Link href={`/members/${b.member_id}`} className="min-w-0 truncate font-medium hover:underline">{b.members.name}</Link>
            <span className="shrink-0 text-neutral-500">{fmtPhone(b.members.phone)}</span>
            <form action={setAttended.bind(null, id, b.member_id, !b.attended)} className="ml-auto shrink-0">
              <SubmitButton className={b.attended ? "btn" : "btn-ghost"}>{b.attended ? "참석 ✓" : "참석 체크"}</SubmitButton>
            </form>
            <form action={removeBooking.bind(null, id, b.member_id)} className="shrink-0">
              <SubmitButton className="btn-quiet hover:text-red-600" confirm="이 회원의 예약을 취소할까요?">
                예약 취소
              </SubmitButton>
            </form>
          </li>
        ))}
        {!bookings.length && <li className="px-4 py-6 text-center text-neutral-500">예약한 회원이 없습니다.</li>}
      </ul>
    </div>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function ClassPage(props: PageProps<"/classes/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ClassDetail {...props} />
    </Suspense>
  );
}
