import { Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { MemberSearch } from "@/app/member-search";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fmtPhone, memberFilter, searchTerm } from "@/lib/form";
import { requireGym } from "@/lib/gym";
import { fmt, kstDay } from "@/lib/time";
import { CopyButton } from "@/app/copy-button";
import { icon } from "@/app/icons";
import { STATUS, STATUS_TONE } from "@/app/admin/members/status";
import { addBooking, deleteClass, removeBooking, setAllAttended, setAttended, setCanceled, setSeriesCanceled, setWaived, updateClass } from "../actions";
import { CanceledBadge, ClassFields, classFormData } from "../class-fields";

async function ClassDetail({ params, searchParams }: PageProps<"/admin/classes/[id]">) {
  const { id } = await params;
  const term = searchTerm((await searchParams).q);
  const { supabase, gymId, canWrite, userId } = await requireGym();
  const [{ data: c }, { data: found }, { instructors, products }] = await Promise.all([
    supabase
      .from("classes")
      .select("*, class_pass_products(product_id), class_bookings(member_id, attended, membership_id, waived, memberships(name), members(name, phone, status))")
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
    classFormData(supabase, gymId),
  ]);
  if (!c) notFound();
  // 대표, 또는 이 수업의 강사(직원)가 쓴다 (DB RLS와 같은 규칙, 기획안 #plan-staff)
  const canEdit = canWrite || c.instructor_id === userId;
  const isPrivate = c.kind === "private";
  const started = Date.parse(c.starts_at) <= new Date().getTime();
  // 검색한 회원마다 이 수업에 쓸 이용권 (없거나 넘쳐도 예약은 된다: 차감 없음)
  const reasons = new Map(
    await Promise.all(
      (found ?? []).map(async (m) => [m.id, (await supabase.rpc("pick_pass", { p_class_id: id, p_member_id: m.id }).single<{ reason: string }>()).data?.reason] as const),
    ),
  );
  const PICK_WARNING: Record<string, string> = { none: "쓸 이용권 없음", week_full: "이번 주 다 씀", used_up: "횟수 다 씀" };

  type Booking = {
    member_id: string;
    attended: boolean;
    membership_id: string | null;
    waived: boolean;
    memberships: { name: string } | null;
    members: { name: string; phone: string | null; status: keyof typeof STATUS };
  };
  const bookings = (c.class_bookings as Booking[]).sort((a, b) => a.members.name.localeCompare(b.members.name, "ko"));
  const attendedCount = bookings.filter((b) => b.attended).length;
  const booked = new Set(bookings.map((b) => b.member_id));

  const canceled = !!c.canceled_at;
  const remaining = c.capacity ? Math.max(0, c.capacity - bookings.length) : null;

  // 반복 수업이면 이 회차 포함 이후 회차(이후 모두 수정·휴강 범위)와 바로 앞 회차
  const [{ data: following }, { data: prev }] = c.series_id
    ? await Promise.all([
        supabase.from("classes").select("id, canceled_at").eq("series_id", c.series_id).gte("starts_at", c.starts_at).order("starts_at").order("id"),
        supabase
          .from("classes")
          .select("id")
          .eq("series_id", c.series_id)
          .lt("starts_at", c.starts_at)
          .order("starts_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
    : [{ data: null }, { data: null }];
  const followingCanceled = following?.filter((f) => f.canceled_at).length ?? 0;
  const next = following?.[following.findIndex((f) => f.id === id) + 1];

  const hm = (iso: string) => fmt(iso, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const ends = new Date(Date.parse(c.starts_at) + c.duration_min * 60_000).toISOString();
  const stats = [
    { label: "예약", value: bookings.length, unit: c.capacity ? `/ ${c.capacity}명` : "명" },
    { label: "참석", value: attendedCount, unit: `/ ${bookings.length}명` }, // 출석하면 자동으로 켜진다 (20261207120000)
    { label: "남은 자리", value: remaining ?? "제한 없음", unit: remaining === null ? "" : "자리" },
  ];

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
            <Link
              href={`/admin/classes?view=day&date=${kstDay(c.starts_at)}`}
              title="그날 시간표 보기"
              className="underline decoration-border underline-offset-4 hover:decoration-current"
            >
              {fmt(c.starts_at, { dateStyle: "full" })}
            </Link>{" "}
            <span className="tabular-nums">
              {hm(c.starts_at)}–{hm(ends)}
            </span>{" "}
            ({c.duration_min}분){c.instructor && ` · ${c.instructor}`}
          </>
        }
      >
        {!canEdit ? null : canceled ? (
          <form action={setCanceled.bind(null, id, false)}>
            <SubmitButton variant="outline">휴강 취소</SubmitButton>
          </form>
        ) : (
          <form action={setCanceled.bind(null, id, true)}>
            <SubmitButton variant="outline" confirm="휴강할까요? 예약 기록은 남고, 예약 추가·취소와 참석 체크는 막힙니다.">
              휴강
            </SubmitButton>
          </form>
        )}
        {/* 예약이 있으면 DB도 삭제를 거부한다(CLS04). 잘못 만든 수업 정리용 */}
        {canEdit && !bookings.length && (
          <form action={deleteClass.bind(null, id)}>
            <SubmitButton variant="destructive" confirm="수업이 삭제되고 되돌릴 수 없습니다. 삭제할까요?">
              수업 삭제
            </SubmitButton>
          </form>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {canceled && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-2 text-sm">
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
          </CardContent>
        </Card>
      )}

      {/* 폰에서도 한 줄: 예약자 목록(현장 업무)이 첫 화면에 보이게 */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {stats.map((s) => (
          <Card key={s.label} size="sm" className="min-w-0">
            <CardContent className="space-y-1 max-sm:px-3 sm:space-y-2">
            <div className="truncate text-xs text-muted-foreground">{s.label}</div>
            <div className="text-base font-semibold tabular-nums sm:text-2xl">
              {s.value}
              <span className="ml-1 text-xs font-normal text-muted-foreground sm:text-sm">{s.unit}</span>
            </div>
            {s.label === "예약" && !!c.capacity && (
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                  className={`h-full rounded-full ${remaining === 0 ? "bg-red-500" : "bg-primary"}`}
                  style={{ width: `${Math.min(100, (bookings.length / c.capacity) * 100)}%` }}
                />
              </div>
            )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 데스크톱: 위 숫자 카드 3칸에 열을 맞춰 왼쪽 2칸 예약자(현장 업무), 오른쪽 1칸 반복·수정. 모바일은 예약자가 먼저 */}
      <div className={`grid gap-4 lg:items-start lg:gap-x-3 ${canEdit || following ? "lg:grid-cols-3" : ""}`}>
        <Card className={canEdit || following ? "min-w-0 lg:col-span-2" : undefined}>
          <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">예약자</h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {bookings.length}명 · 참석 {attendedCount}명
            </span>
            {canEdit && !canceled && attendedCount < bookings.length && (
              <form action={setAllAttended.bind(null, id)} className="ml-auto">
                <SubmitButton variant="outline">전원 참석</SubmitButton>
              </form>
            )}
          </div>

          {canEdit &&
            !canceled &&
            (remaining === 0 ? (
              <p className="text-sm text-muted-foreground">정원이 찼습니다. 예약을 취소하거나 정원을 늘리면 더 받을 수 있습니다.</p>
            ) : (
              <MemberSearch
                className="space-y-2"
                term={term}
                members={
                  found
                    ?.filter((m) => !booked.has(m.id))
                    .map((m) => {
                      const r = reasons.get(m.id);
                      return { ...m, warning: r && r !== "ok" ? { text: `${PICK_WARNING[r]} · 차감 없이 예약`, tone: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300" } : null };
                    }) ?? null
                }
                action={addBooking.bind(null, id)}
                label="예약"
              />
            ))}

          <ul className={`divide-y text-sm ${bookings.length ? "border-t" : ""}`}>
            {bookings.map((b) => (
              <li key={b.member_id} className="flex items-center gap-3 py-2.5">
                <span
                  aria-hidden
                  className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-medium ${
                    b.attended
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-accent text-accent-foreground"
                  }`}
                >
                  {b.attended ? icon(<path d="m5 12 5 5 9-10" />) : b.members.name[0]}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Link href={`/admin/members/${b.member_id}`} className="min-w-0 truncate font-medium hover:underline">
                      {b.members.name}
                    </Link>
                    {/* 정지·만료 회원의 예약은 남기고 표시만 (PRD §8 결정 3). 참석 체크 시 출석은 기록되지 않는다 */}
                    {b.members.status !== "active" && (
                      <Badge variant="secondary" className={`shrink-0 ${STATUS_TONE[b.members.status]}`} title="참석 체크해도 출석은 기록되지 않습니다">
                        {STATUS[b.members.status]}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {fmtPhone(b.members.phone)}
                    {" · "}
                    {/* 쓴 이용권: 노쇼도 1회 사용, 돌려주면 빠진다 (기획안 #plan-use) */}
                    {!b.membership_id ? "이용권 없이 (차감 없음)" : b.waived ? `${b.memberships?.name} · 돌려줌` : canceled ? `${b.memberships?.name} · 휴강이라 차감 없음` : b.memberships?.name}
                  </div>
                </div>
                {!canEdit ? (
                  b.attended && <Badge variant="secondary" className="ml-auto shrink-0">참석 ✓</Badge>
                ) : canceled ? (
                  // 휴강 수업은 참석 체크 불가(CLS03), 잘못 체크된 참석 해제만 허용
                  b.attended && (
                    <form action={setAttended.bind(null, id, b.member_id, false)} className="ml-auto shrink-0">
                      <SubmitButton variant="ghost">참석 해제</SubmitButton>
                    </form>
                  )
                ) : (
                  <form action={setAttended.bind(null, id, b.member_id, !b.attended)} className="ml-auto shrink-0">
                    <SubmitButton variant={b.attended ? "default" : "outline"}>{b.attended ? "참석 ✓" : "참석 체크"}</SubmitButton>
                  </form>
                )}
                {/* 시작한 수업의 노쇼 · PT 당일 취소는 횟수를 돌려줄 수 있다 */}
                {canEdit && !canceled && started && !b.attended && b.membership_id && (
                  <form action={setWaived.bind(null, id, b.member_id, !b.waived)} className="shrink-0">
                    <SubmitButton variant="ghost">{b.waived ? "다시 차감" : "횟수 돌려주기"}</SubmitButton>
                  </form>
                )}
                {/* 휴강 수업은 예약 취소도 DB가 거부(CLS03): 예약 기록 보존. 취소하면 횟수도 돌아온다 */}
                {canEdit && !canceled && (
                  <form action={removeBooking.bind(null, id, b.member_id)} className="shrink-0">
                    <SubmitButton
                      variant="ghost"
                      className="hover:text-destructive"
                      confirm={
                        isPrivate
                          ? "PT를 취소하고 횟수를 돌려줄까요? 당일 취소로 차감하려면 취소하지 말고 그대로 두세요. 참석하지 않은 예약은 1회 사용으로 남습니다."
                          : "이 회원의 예약을 취소할까요? 쓴 이용권 횟수도 돌아옵니다."
                      }
                    >
                      {isPrivate ? "PT 취소" : "예약 취소"}
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
            {!bookings.length && (
              <li className="py-6 text-center text-muted-foreground">
                예약한 회원이 없습니다.{canEdit && !canceled && " 위에서 회원을 검색해 예약하세요."}
              </li>
            )}
          </ul>
          </CardContent>
        </Card>

        <aside className="space-y-4">
          {following && (
            <Card>
              <CardContent className="space-y-3 text-sm">
              <h2 className="text-base font-semibold">반복 수업</h2>
              <p className="text-muted-foreground">
                이 회차를 포함해 이후 {following.length}회가 남아 있습니다
                {followingCanceled > 0 && ` (휴강 ${followingCanceled}회)`}.
              </p>
              {(prev || next) && (
                <nav aria-label="회차 이동" className="flex gap-1.5">
                  {prev && <Button asChild variant="outline"><Link href={`/admin/classes/${prev.id}`}>이전 회차</Link></Button>}
                  {next && <Button asChild variant="outline"><Link href={`/admin/classes/${next.id}`}>다음 회차</Link></Button>}
                </nav>
              )}
              <div className="flex flex-wrap gap-1.5">
                {canEdit && followingCanceled < following.length && (
                  <form action={setSeriesCanceled.bind(null, id, true)}>
                    <SubmitButton
                      variant="outline"
                      confirm={`이 회차부터 이후 ${following.length}회를 모두 휴강할까요? 예약 기록은 남고, 예약 추가·취소와 참석 체크는 막힙니다.`}
                    >
                      이후 모두 휴강
                    </SubmitButton>
                  </form>
                )}
                {canEdit && followingCanceled > 0 && (
                  <form action={setSeriesCanceled.bind(null, id, false)}>
                    <SubmitButton variant="ghost">이후 휴강 모두 취소</SubmitButton>
                  </form>
                )}
              </div>
              </CardContent>
            </Card>
          )}

          {canEdit && (
          <Card>
          <CardContent>
            <h2 className="text-base font-semibold">수업 수정</h2>
            <form action={updateClass.bind(null, id)} className="mt-4 grid gap-x-3 gap-y-5 sm:grid-cols-2 lg:grid-cols-1">
              <ClassFields
                c={c}
                instructors={instructors}
                products={products}
                linked={(c.class_pass_products as { product_id: string }[]).map((l) => l.product_id)}
                canAssign={canWrite}
                me={userId}
              />
              {following && (
                <fieldset className="space-y-1 sm:col-span-2 lg:col-span-1">
                  <legend className="text-sm text-muted-foreground">적용 범위</legend>
                  <div className="flex flex-wrap gap-x-4">
                    <label className="inline-flex items-center gap-1.5 text-sm pointer-coarse:min-h-11">
                      <input type="radio" name="scope" value="one" defaultChecked />이 수업만
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-sm pointer-coarse:min-h-11">
                      <input type="radio" name="scope" value="following" />이후 수업 모두 ({following.length}회)
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground">이후 수업 모두: 날짜는 회차마다 그대로 두고 시각과 나머지 내용을 바꿉니다. 따로 고친 회차도 덮어씁니다.</p>
                </fieldset>
              )}
              <SubmitButton className="sm:col-span-2 lg:col-span-1">저장</SubmitButton>
            </form>
          </CardContent>
          </Card>
          )}
        </aside>
      </div>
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
