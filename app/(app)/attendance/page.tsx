import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { requireGym } from "@/lib/gym";
import { fmt, todayStartISO } from "@/lib/time";
import { cancelCheckIn, checkIn } from "./actions";

export default async function AttendancePage({ searchParams }: PageProps<"/attendance">) {
  const { supabase, gymId } = await requireGym();
  const [{ data: today }, { data: members }] = await Promise.all([
    supabase
      .from("attendances")
      .select("id, checked_in_at, members(id, name, phone)")
      .eq("gym_id", gymId)
      .gte("checked_in_at", todayStartISO())
      .order("checked_in_at", { ascending: false }),
    // shortcut: 활성 회원 전체를 드롭다운에 (Supabase 기본 max-rows 1000). 회원이 많아지면 전화번호 뒷자리 검색으로 교체.
    supabase.from("members").select("id, name, phone").eq("gym_id", gymId).eq("status", "active").order("name"),
  ]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">출석</h1>
      <ErrorNote searchParams={searchParams} />

      <form action={checkIn.bind(null, null)} className="card flex gap-2">
        <select className="input" name="member_id" required aria-label="출석할 회원" defaultValue="">
          <option value="" disabled>회원 선택 (활성 회원)</option>
          {members?.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} {m.phone && `· ${m.phone}`}
            </option>
          ))}
        </select>
        <SubmitButton className="btn shrink-0">출석 체크</SubmitButton>
      </form>

      <section className="card">
        <h2 className="mb-2 font-semibold">오늘 출석 {today?.length ?? 0}명</h2>
        <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
          {today?.map((a) => {
            const m = a.members as unknown as { id: string; name: string } | null;
            return (
              <li key={a.id} className="flex items-center gap-3 py-2">
                <span className="text-neutral-500">{fmt(a.checked_in_at, { timeStyle: "short" })}</span>
                {m && <Link href={`/members/${m.id}`} className="font-medium hover:underline">{m.name}</Link>}
                <form action={cancelCheckIn.bind(null, a.id)} className="ml-auto">
                  <SubmitButton className="text-xs text-neutral-500 hover:text-red-600" confirm="이 출석 기록을 취소할까요?">
                    취소
                  </SubmitButton>
                </form>
              </li>
            );
          })}
          {!today?.length && <li className="py-2 text-neutral-500">아직 출석한 회원이 없습니다.</li>}
        </ul>
      </section>
    </div>
  );
}
