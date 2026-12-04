import { Suspense } from "react";
import Loading from "@/app/loading";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { requireGym } from "@/lib/gym";
import { createMember } from "./actions";
import { STATUS } from "./status";

async function MemberList({ searchParams }: PageProps<"/members">) {
  const { supabase, gymId } = await requireGym();
  const { q } = await searchParams;
  // PostgREST 필터 문법 문자를 제거해 검색어가 필터를 깨지 않게 한다
  const term = String(q ?? "").replace(/[,()*%\\]/g, "").trim();

  const LIMIT = 200;
  let query = supabase.from("members").select("id, name, phone, status").eq("gym_id", gymId).order("name").limit(LIMIT);
  if (term) query = query.or(`name.ilike.%${term}%,phone.ilike.%${term}%`);
  const { data: members, error } = await query;
  if (error) throw error;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">회원</h1>
      <ErrorNote searchParams={searchParams} />

      <form className="flex gap-2">
        <input className="input" name="q" defaultValue={term} placeholder="이름 또는 전화번호 검색" aria-label="회원 검색" />
        <button className="btn-ghost shrink-0">검색</button>
      </form>

      <details className="card">
        <summary className="cursor-pointer font-medium">+ 회원 등록</summary>
        <form action={createMember} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="label">
            이름
            <input className="input" name="name" required />
          </label>
          <label className="label">
            전화번호
            <input className="input" name="phone" type="tel" />
          </label>
          <label className="label sm:col-span-2">
            메모
            <textarea className="input" name="memo" rows={2} />
          </label>
          <SubmitButton className="btn sm:col-span-2">등록</SubmitButton>
        </form>
      </details>

      <ul className="card divide-y divide-neutral-200 p-0 dark:divide-neutral-800">
        {members.map((m) => (
          <li key={m.id}>
            <Link href={`/members/${m.id}`} className="flex gap-3 px-4 py-2.5 text-sm hover:bg-neutral-50 dark:hover:bg-neutral-900">
              <span className="font-medium">{m.name}</span>
              <span className="text-neutral-500">{m.phone}</span>
              <span className="ml-auto text-neutral-500">{STATUS[m.status as keyof typeof STATUS]}</span>
            </Link>
          </li>
        ))}
        {!members.length && <li className="px-4 py-6 text-center text-sm text-neutral-500">회원이 없습니다.</li>}
        {members.length === LIMIT && (
          <li className="px-4 py-2 text-center text-xs text-neutral-500">{LIMIT}명까지만 표시합니다. 검색으로 좁혀 주세요.</li>
        )}
      </ul>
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
