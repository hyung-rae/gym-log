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
import { fmt, kstDay } from "@/lib/time";
import { CopyButton } from "@/app/copy-button";
import { passWarning, STATUS, STATUS_TONE } from "@/app/admin/members/status";
import { addBooking, deleteClass, removeBooking, setAllAttended, setAttended, setCanceled, setSeriesCanceled, updateClass } from "../actions";
import { CanceledBadge, ClassFields } from "../class-fields";

async function ClassDetail({ params, searchParams }: PageProps<"/admin/classes/[id]">) {
  const { id } = await params;
  const term = searchTerm((await searchParams).q);
  const { supabase, gymId, canWrite } = await requireGym();
  const [{ data: c }, { data: found }] = await Promise.all([
    supabase
      .from("classes")
      .select("*, class_bookings(member_id, attended, members(name, phone, status))")
      .eq("id", id)
      .maybeSingle(),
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
  if (!c) notFound();

  type Booking = { member_id: string; attended: boolean; members: { name: string; phone: string | null; status: keyof typeof STATUS } };
  const bookings = (c.class_bookings as Booking[]).sort((a, b) => a.members.name.localeCompare(b.members.name, "ko"));
  const attendedCount = bookings.filter((b) => b.attended).length;
  const booked = new Set(bookings.map((b) => b.member_id));

  const canceled = !!c.canceled_at;

  // 반복 수업이면 이 회차 포함 이후 회차 (이후 모두 수정·휴강 범위)
  const { data: following } = c.series_id
    ? await supabase.from("classes").select("canceled_at").eq("series_id", c.series_id).gte("starts_at", c.starts_at)
    : { data: null };
  const followingCanceled = following?.filter((f) => f.canceled_at).length ?? 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          <>
            {c.title}
            {canceled && <CanceledBadge />}
          </>
        }
        tabTitle={c.title}
        description={
          <>
            {fmt(c.starts_at)} · {c.duration_min}분{c.instructor && ` · ${c.instructor}`} · 예약 {bookings.length}
            {c.capacity ? `/${c.capacity}` : ""}명
          </>
        }
      >
        {!canWrite ? null : canceled ? (
          <form action={setCanceled.bind(null, id, false)}>
            <SubmitButton className="btn-ghost">휴강 취소</SubmitButton>
          </form>
        ) : (
          <form action={setCanceled.bind(null, id, true)}>
            <SubmitButton className="btn-ghost" confirm="휴강할까요? 예약 기록은 남고, 예약 추가·취소와 참석 체크는 막힙니다.">
              휴강
            </SubmitButton>
          </form>
        )}
        {/* 예약이 있으면 DB도 삭제를 거부한다(CLS04). 잘못 만든 수업 정리용 */}
        {canWrite && !bookings.length && (
          <form action={deleteClass.bind(null, id)}>
            <SubmitButton className="btn-danger" confirm="수업이 삭제되고 되돌릴 수 없습니다. 삭제할까요?">
              수업 삭제
            </SubmitButton>
          </form>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {following && (
        <div className="card flex flex-wrap items-center gap-2 text-sm">
          <p className="mr-auto text-neutral-600 dark:text-neutral-400">
            반복 수업입니다. 이 회차를 포함해 이후 {following.length}회가 남아 있습니다
            {followingCanceled > 0 && ` (휴강 ${followingCanceled}회)`}.
          </p>
          {canWrite && followingCanceled < following.length && (
            <form action={setSeriesCanceled.bind(null, id, true)}>
              <SubmitButton
                className="btn-quiet"
                confirm={`이 회차부터 이후 ${following.length}회를 모두 휴강할까요? 예약 기록은 남고, 예약 추가·취소와 참석 체크는 막힙니다.`}
              >
                이후 모두 휴강
              </SubmitButton>
            </form>
          )}
          {canWrite && followingCanceled > 0 && (
            <form action={setSeriesCanceled.bind(null, id, false)}>
              <SubmitButton className="btn-quiet">이후 휴강 모두 취소</SubmitButton>
            </form>
          )}
        </div>
      )}

      {canceled && (
        <div className="card flex flex-wrap items-center gap-2 text-sm">
          <p className="mr-auto text-amber-700 dark:text-amber-300">
            휴강한 수업입니다. 예약 추가·취소와 참석 체크는 할 수 없습니다.
            {bookings.length > 0 && ` 예약한 ${bookings.length}명에게 연락해 주세요.`}
          </p>
          {bookings.length > 0 && (
            <CopyButton
              label="연락처 복사"
              text={bookings.map((b) => `${b.members.name} ${fmtPhone(b.members.phone)}`.trim()).join("\n")}
            />
          )}
        </div>
      )}

      {canWrite && (
      <details className="card">
        <summary className="cursor-pointer font-medium">수업 수정</summary>
        <form action={updateClass.bind(null, id)} className="mt-3 grid gap-3 sm:grid-cols-2">
          <ClassFields c={c} />
          {following && (
            <fieldset className="space-y-1 sm:col-span-2">
              <legend className="text-sm text-neutral-600 dark:text-neutral-400">적용 범위</legend>
              <div className="flex flex-wrap gap-x-4">
                <label className="inline-flex items-center gap-1.5 text-sm pointer-coarse:min-h-11">
                  <input type="radio" name="scope" value="one" defaultChecked />이 수업만
                </label>
                <label className="inline-flex items-center gap-1.5 text-sm pointer-coarse:min-h-11">
                  <input type="radio" name="scope" value="following" />이후 수업 모두 ({following.length}회)
                </label>
              </div>
              <p className="text-xs text-neutral-500">이후 수업 모두: 날짜는 회차마다 그대로 두고 시각과 나머지 내용을 바꿉니다. 따로 고친 회차도 덮어씁니다.</p>
            </fieldset>
          )}
          <SubmitButton className="btn sm:col-span-2">저장</SubmitButton>
        </form>
      </details>
      )}

      {canWrite && !canceled && (
        <MemberSearch
          term={term}
          members={found?.filter((m) => !booked.has(m.id)).map((m) => ({ ...m, warning: passWarning(m.memberships, kstDay()) })) ?? null}
          action={addBooking.bind(null, id)}
          label="예약"
        />
      )}

      {bookings.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-neutral-500 tabular-nums">
            예약 {bookings.length}명 · 참석 {attendedCount}명
          </p>
          {canWrite && !canceled && attendedCount < bookings.length && (
            <form action={setAllAttended.bind(null, id)}>
              <SubmitButton className="btn-ghost">전원 참석</SubmitButton>
            </form>
          )}
        </div>
      )}
      <ul className="card divide-y divide-neutral-200 p-0 text-sm dark:divide-neutral-800">
        {bookings.map((b) => (
          <li key={b.member_id} className="flex items-center gap-3 px-4 py-1.5">
            <Link href={`/admin/members/${b.member_id}`} className="min-w-0 truncate font-medium hover:underline">{b.members.name}</Link>
            {/* 정지·만료 회원의 예약은 남기고 표시만 (PRD §8 결정 3). 참석 체크 시 출석은 기록되지 않는다 */}
            {b.members.status !== "active" && (
              <span className={`badge shrink-0 ${STATUS_TONE[b.members.status]}`} title="참석 체크해도 출석은 기록되지 않습니다">
                {STATUS[b.members.status]}
              </span>
            )}
            <span className="shrink-0 text-neutral-500">{fmtPhone(b.members.phone)}</span>
            {!canWrite ? (
              b.attended && <span className="badge ml-auto shrink-0 bg-brand/10 text-brand dark:bg-brand/20 dark:text-brand-light">참석 ✓</span>
            ) : canceled ? (
              // 휴강 수업은 참석 체크 불가(CLS03), 잘못 체크된 참석 해제만 허용
              b.attended && (
                <form action={setAttended.bind(null, id, b.member_id, false)} className="ml-auto shrink-0">
                  <SubmitButton className="btn-quiet">참석 해제</SubmitButton>
                </form>
              )
            ) : (
              <form action={setAttended.bind(null, id, b.member_id, !b.attended)} className="ml-auto shrink-0">
                <SubmitButton className={b.attended ? "btn" : "btn-ghost"}>{b.attended ? "참석 ✓" : "참석 체크"}</SubmitButton>
              </form>
            )}
            {/* 휴강 수업은 예약 취소도 DB가 거부(CLS03): 예약 기록 보존 */}
            {canWrite && !canceled && (
              <form action={removeBooking.bind(null, id, b.member_id)} className="shrink-0">
                <SubmitButton className="btn-quiet hover:text-red-600" confirm="이 회원의 예약을 취소할까요?">
                  예약 취소
                </SubmitButton>
              </form>
            )}
          </li>
        ))}
        {!bookings.length && <li className="px-4 py-6 text-center text-neutral-500">예약한 회원이 없습니다.</li>}
      </ul>
    </div>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function ClassPage(props: PageProps<"/admin/classes/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ClassDetail {...props} />
    </Suspense>
  );
}
