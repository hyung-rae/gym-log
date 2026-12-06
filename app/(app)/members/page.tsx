import { Suspense } from "react";
import Loading from "@/app/loading";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { FormDrawer } from "@/app/form-drawer";
import { fmtPhone, memberFilter, searchTerm } from "@/lib/form";
import { requireGym } from "@/lib/gym";
import { createMember } from "./actions";
import { PageHeader } from "@/app/page-header";
import { fmt } from "@/lib/time";
import { STATUS, STATUS_TONE } from "./status";

async function MemberList({ searchParams }: PageProps<"/members">) {
  const { supabase, gymId } = await requireGym();
  const { q } = await searchParams;
  const term = searchTerm(q);

  const LIMIT = 200;
  let query = supabase.from("members").select("id, name, phone, status, created_at").eq("gym_id", gymId).order("name").limit(LIMIT);
  if (term) query = query.or(memberFilter(term));
  const { data: members, error } = await query;
  if (error) throw error;

  return (
    <div className="space-y-4">
      <PageHeader title="회원" description={term ? `‘${term}’ 검색 결과 ${members.length}명` : undefined}>
        <FormDrawer label="회원 등록" title="회원 등록" action={createMember} openParam="new" error={<ErrorNote searchParams={searchParams} />}>
          <label className="label">
            이름
            <input className="input" name="name" required />
          </label>
          <label className="label">
            전화번호
            <input className="input" name="phone" type="tel" autoComplete="off" />
          </label>
          <label className="label">
            메모
            <textarea className="input" name="memo" rows={3} />
          </label>
        </FormDrawer>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <form className="flex gap-2">
        <input className="input" name="q" defaultValue={term} placeholder="이름 또는 전화번호 검색" aria-label="회원 검색" />
        <button className="btn-ghost shrink-0">검색</button>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="data-table">
          <thead>
            <tr>
              <th>이름</th>
              <th>전화번호</th>
              <th>상태</th>
              <th className="hidden sm:table-cell">등록일</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>
                  <Link href={`/members/${m.id}`} className="row-link">{m.name}</Link>
                </td>
                <td className="whitespace-nowrap text-neutral-500 tabular-nums">{fmtPhone(m.phone)}</td>
                <td>
                  <span className={`badge ${STATUS_TONE[m.status as keyof typeof STATUS_TONE]}`}>{STATUS[m.status as keyof typeof STATUS]}</span>
                </td>
                <td className="hidden whitespace-nowrap text-neutral-500 tabular-nums sm:table-cell">{fmt(m.created_at, { dateStyle: "medium" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!members.length && (
          <p className="px-4 py-8 text-center text-sm text-neutral-500">{term ? "검색 결과가 없습니다." : "아직 등록된 회원이 없습니다. 오른쪽 위 ‘회원 등록’으로 추가하세요."}</p>
        )}
        {members.length === LIMIT && (
          <p className="border-t border-neutral-100 px-4 py-2 text-center text-xs text-neutral-500 dark:border-neutral-800">{LIMIT}명까지만 표시합니다. 검색으로 좁혀 주세요.</p>
        )}
      </div>
    </div>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function MembersPage(props: PageProps<"/members">) {
  return (
    <Suspense fallback={<Loading />}>
      <MemberList {...props} />
    </Suspense>
  );
}
