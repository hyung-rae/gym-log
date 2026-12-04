import { Suspense } from "react";
import Loading from "@/app/loading";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { requireGym } from "@/lib/gym";
import { fmt } from "@/lib/time";
import { addBooking, deleteClass, removeBooking, setAttended } from "../actions";

async function ClassDetail({ params, searchParams }: PageProps<"/classes/[id]">) {
  const { id } = await params;
  const { supabase, gymId } = await requireGym();
  const [{ data: c }, { data: members }] = await Promise.all([
    supabase
      .from("classes")
      .select("*, class_bookings(member_id, attended, members(name, phone))")
      .eq("id", id)
      .maybeSingle(),
    // shortcut: 출석 화면과 같은 드롭다운 한계 (max-rows 1000)
    supabase.from("members").select("id, name, phone").eq("gym_id", gymId).eq("status", "active").order("name"),
  ]);
  if (!c) notFound();

  const bookings = c.class_bookings as { member_id: string; attended: boolean; members: { name: string; phone: string | null } }[];
  const booked = new Set(bookings.map((b) => b.member_id));

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <div>
          <h1 className="text-xl font-bold">{c.title}</h1>
          <p className="text-sm text-neutral-500">
            {fmt(c.starts_at)} · {c.duration_min}분{c.instructor && ` · ${c.instructor}`} · 예약 {bookings.length}
            {c.capacity ? `/${c.capacity}` : ""}명
          </p>
        </div>
        <form action={deleteClass.bind(null, id)} className="ml-auto">
          <SubmitButton className="btn-danger" confirm="수업과 예약 기록이 삭제됩니다. 계속할까요?">
            수업 삭제
          </SubmitButton>
        </form>
      </div>
      <ErrorNote searchParams={searchParams} />

      <form action={addBooking.bind(null, id)} className="card flex gap-2">
        <select className="input" name="member_id" required aria-label="예약할 회원" defaultValue="">
          <option value="" disabled>회원 선택</option>
          {members
            ?.filter((m) => !booked.has(m.id))
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.phone && `· ${m.phone}`}
              </option>
            ))}
        </select>
        <SubmitButton className="btn shrink-0">예약 추가</SubmitButton>
      </form>

      <ul className="card divide-y divide-neutral-200 p-0 text-sm dark:divide-neutral-800">
        {bookings.map((b) => (
          <li key={b.member_id} className="flex items-center gap-3 px-4 py-2">
            <Link href={`/members/${b.member_id}`} className="font-medium hover:underline">{b.members.name}</Link>
            <span className="text-neutral-500">{b.members.phone}</span>
            <form action={setAttended.bind(null, id, b.member_id, !b.attended)} className="ml-auto">
              <SubmitButton className={b.attended ? "btn" : "btn-ghost"}>{b.attended ? "참석 ✓" : "참석 체크"}</SubmitButton>
            </form>
            <form action={removeBooking.bind(null, id, b.member_id)}>
              <button className="text-xs text-neutral-500 hover:text-red-600">예약 취소</button>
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
