import { DatePicker } from "@/app/date-picker";
import { Select } from "@/app/select";
import { Suspense } from "react";
import Loading from "@/app/loading";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { FormDialog } from "@/app/form-dialog";
import { ViewSwitch } from "@/app/view-switch";
import { fmtPhone, memberFilter, searchTerm } from "@/lib/form";
import { requireGym } from "@/lib/gym";
import { createMember } from "./actions";
import { PageHeader } from "@/app/page-header";
import { addDays, fmt, kstDay } from "@/lib/time";
import { passState, SOON_DAYS, type Pass } from "@/lib/membership";
import { GENDER, PASS_TONE, passLabel, STATUS, STATUS_TONE } from "./status";

// 목록 필터·정렬 (회원 PRD L-2·L-3). URL 값은 이 목록에 있을 때만 쓴다
const FILTERS = {
  all: "전체",
  using: "이용 중",
  soon: `${SOON_DAYS}일 내 만료`,
  nopass: "이용권 없음·만료",
  idle: "30일 미방문",
  paused: "정지",
  left: "탈퇴",
} as const;
const SORTS = { name: "이름순", ends: "이용 종료일 빠른 순", visit: "오래 안 온 순" } as const;
type Filter = keyof typeof FILTERS;
type Sort = keyof typeof SORTS;
const pick = <T extends string>(v: unknown, keys: Record<T, string>, fallback: T) =>
  typeof v === "string" && v in keys ? (v as T) : fallback;

async function MemberList({ searchParams }: PageProps<"/admin/members">) {
  const { supabase, gymId, canWrite } = await requireGym();
  const sp = await searchParams;
  const term = searchTerm(sp.q);
  const filter = pick<Filter>(sp.filter, FILTERS, "all");
  const sort = pick<Sort>(sp.sort, SORTS, "name");
  const today = kstDay();

  const LIMIT = 200;
  let query = supabase
    .from("member_overview")
    .select("id, name, phone, status, last_visit_at, passes")
    .eq("gym_id", gymId)
    .limit(LIMIT);
  if (term) query = query.or(memberFilter(term));
  // 탈퇴 회원은 "탈퇴" 탭에서만 본다
  if (filter === "left") query = query.eq("status", "inactive");
  else if (filter === "paused") query = query.eq("status", "paused");
  else query = query.neq("status", "inactive");
  if (filter === "using") query = query.eq("has_valid_pass", true);
  if (filter === "soon") query = query.eq("has_valid_pass", true).lte("pass_ends_on", addDays(today, SOON_DAYS));
  if (filter === "nopass") query = query.eq("has_valid_pass", false);
  if (filter === "idle") query = query.eq("status", "active").eq("no_visit_30d", true);
  if (sort === "ends") query = query.order("pass_ends_on", { ascending: true, nullsFirst: false });
  if (sort === "visit") query = query.order("last_visit_at", { ascending: true, nullsFirst: true });
  const { data: members, error } = await query.order("name");
  if (error) throw error;

  // 필터 탭·정렬을 바꿔도 다른 조건은 유지
  const href = (next: { filter?: Filter; sort?: Sort }) => {
    const p = new URLSearchParams();
    if (term) p.set("q", term);
    const f = next.filter ?? filter;
    const so = next.sort ?? sort;
    if (f !== "all") p.set("filter", f);
    if (so !== "name") p.set("sort", so);
    return p.size ? `/admin/members?${p}` : "/admin/members";
  };

  return (
    <div className="space-y-4">
      <PageHeader title="회원" description={term || filter !== "all" ? `${term ? `‘${term}’ ` : ""}${FILTERS[filter]} ${members.length}명` : undefined}>
        {canWrite && (
        <FormDialog label="회원 등록" title="회원 등록" action={createMember} openParam="new" error={<ErrorNote searchParams={searchParams} />}>
          <label className="label">
            이름
            <input className="input" name="name" required />
          </label>
          <label className="label">
            전화번호
            <input className="input" name="phone" type="tel" autoComplete="off" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">
              생년월일
              <DatePicker name="birth_date" min="1900-01-01" max={today} placeholder="선택 안 함" />
            </label>
            <label className="label">
              성별
              <Select name="gender" options={[{ value: "", label: "선택 안 함" }, ...Object.entries(GENDER).map(([value, label]) => ({ value, label }))]} />
            </label>
          </div>
          <label className="label">
            메모
            <textarea className="input" name="memo" rows={3} />
          </label>
        </FormDialog>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <form className="flex flex-wrap gap-2">
        {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
        <input className="input min-w-0 flex-1" name="q" defaultValue={term} placeholder="이름 또는 전화번호 검색" aria-label="회원 검색" />
        <Select name="sort" defaultValue={sort} aria-label="정렬" className="w-auto" options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))} />
        <button className="btn-ghost shrink-0">검색</button>
      </form>

      <ViewSwitch
        id="members"
        toolbar={
          <nav aria-label="회원 필터" className="flex gap-1.5 overflow-x-auto">
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <Link key={f} href={href({ filter: f })} aria-current={f === filter ? "page" : undefined} className={`shrink-0 ${f === filter ? "btn-ghost" : "btn-quiet"}`}>
                {FILTERS[f]}
              </Link>
            ))}
          </nav>
        }
        cards={
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((m) => {
              const pass = passState(m.passes as Pass[], today);
              return (
                <li key={m.id} className="card relative flex flex-col gap-4 transition-shadow hover:shadow-card">
                  <div className="flex items-start gap-3">
                    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand/10 text-sm font-bold text-brand dark:bg-brand/20 dark:text-brand-light">
                      {m.name[0]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/members/${m.id}`} className="row-link block truncate">{m.name}</Link>
                      <div className="truncate text-xs text-neutral-500 tabular-nums">{fmtPhone(m.phone) || "전화번호 없음"}</div>
                    </div>
                    <span className={`badge ${STATUS_TONE[m.status as keyof typeof STATUS_TONE]}`}>{STATUS[m.status as keyof typeof STATUS]}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-neutral-500">
                    <span className={`badge whitespace-nowrap ${PASS_TONE[pass.state]}`}>{passLabel(pass)}</span>
                    <span className="truncate tabular-nums">{m.last_visit_at ? `${fmt(m.last_visit_at, { dateStyle: "medium" })} 방문` : "방문 없음"}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        }
        table={
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>이름</th>
                  <th className="hidden sm:table-cell">전화번호</th>
                  <th>상태</th>
                  <th>이용권</th>
                  <th className="hidden sm:table-cell">마지막 방문</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const pass = passState(m.passes as Pass[], today);
                  return (
                    <tr key={m.id}>
                      <td>
                        <Link href={`/admin/members/${m.id}`} className="row-link">{m.name}</Link>
                      </td>
                      <td className="hidden whitespace-nowrap text-neutral-500 tabular-nums sm:table-cell">{fmtPhone(m.phone)}</td>
                      <td>
                        <span className={`badge ${STATUS_TONE[m.status as keyof typeof STATUS_TONE]}`}>{STATUS[m.status as keyof typeof STATUS]}</span>
                      </td>
                      <td>
                        <span className={`badge whitespace-nowrap ${PASS_TONE[pass.state]}`}>{passLabel(pass)}</span>
                      </td>
                      <td className="hidden whitespace-nowrap text-neutral-500 tabular-nums sm:table-cell">
                        {m.last_visit_at ? fmt(m.last_visit_at, { dateStyle: "medium" }) : "방문 없음"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        }
      />
      {!members.length && (
        <p className="px-4 py-8 text-center text-sm text-neutral-500">
          {term || filter !== "all" ? (
            <>
              조건에 맞는 회원이 없습니다.{" "}
              <Link href="/admin/members" className="font-medium text-brand underline dark:text-brand-light">전체 보기</Link>
            </>
          ) : (
            "아직 등록된 회원이 없습니다. 오른쪽 위 ‘회원 등록’으로 추가하세요."
          )}
        </p>
      )}
      {members.length === LIMIT && (
        <p className="text-center text-xs text-neutral-500">{LIMIT}명까지만 표시합니다. 검색으로 좁혀 주세요.</p>
      )}
    </div>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function MembersPage(props: PageProps<"/admin/members">) {
  return (
    <Suspense fallback={<Loading />}>
      <MemberList {...props} />
    </Suspense>
  );
}
