import { Suspense } from "react";
import Loading from "@/app/loading";
import { ErrorNote } from "@/app/error-note";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { CopyButton } from "@/app/copy-button";
import { requireGym } from "@/lib/gym";
import { fmt } from "@/lib/time";
import { createInvite, deleteInvite, removeStaff } from "./actions";

const ROLE = { owner: "대표", staff: "직원", kiosk: "키오스크" } as const;
type Role = keyof typeof ROLE;

// 직원·키오스크 계정 관리 (owner 전용). PRD: docs/wiki/prd-member-app.md M1
async function Staff({ searchParams }: PageProps<"/admin/staff">) {
  const { supabase, role } = await requireGym();
  if (role !== "owner")
    return (
      <div className="space-y-4">
        <PageHeader title="직원·키오스크" />
        <p className="card text-sm text-neutral-500">체육관 대표만 볼 수 있습니다.</p>
      </div>
    );

  const [staff, invites] = await Promise.all([
    supabase.rpc("gym_staff_list"),
    supabase.from("gym_invites").select("code, role, expires_at").is("used_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
  ]);
  if (staff.error) throw staff.error;
  if (invites.error) throw invites.error;
  const people = staff.data as { user_id: string; email: string | null; role: Role; created_at: string }[];

  return (
    <div className="space-y-4">
      <PageHeader title="직원·키오스크" description="입구 출석 키오스크 기기를 연결하고, 직원을 초대합니다">
        <form action={createInvite.bind(null, "kiosk")}>
          <SubmitButton className="btn">키오스크 코드 만들기</SubmitButton>
        </form>
        <form action={createInvite.bind(null, "staff")}>
          <SubmitButton className="btn-ghost">직원 초대 코드</SubmitButton>
        </form>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <section className="card space-y-2">
        <h2 className="font-semibold">사용 가능한 초대 코드</h2>
        <p className="text-xs text-neutral-500">
          키오스크: 입구 태블릿에서 <span className="font-mono">/kiosk</span> 주소를 열고 코드를 입력합니다(가입 없음). 직원: 새 계정으로 회원가입한 뒤 첫 화면의 ‘초대 코드’에 입력합니다. 24시간 동안 한 번만 쓸 수 있습니다.
        </p>
        {invites.data.length ? (
          <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {invites.data.map((i) => (
              <li key={i.code} className="flex flex-wrap items-center gap-2 py-1">
                <span className="font-mono font-medium tracking-widest">{i.code}</span>
                <span className="badge bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">{ROLE[i.role as Role]}</span>
                <span className="text-xs text-neutral-500">{fmt(i.expires_at, { dateStyle: "short", timeStyle: "short" })}까지</span>
                <span className="ml-auto flex items-center gap-1">
                  <CopyButton text={i.code} label="복사" className="btn-quiet" />
                  <form action={deleteInvite.bind(null, i.code)}>
                    <SubmitButton className="btn-quiet hover:text-red-600" confirm="이 초대 코드를 삭제할까요?">
                      삭제
                    </SubmitButton>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-500">사용 가능한 코드가 없습니다.</p>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">계정 {people.length}개</h2>
        <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
          {people.map((p) => (
            <li key={p.user_id} className="flex flex-wrap items-center gap-2 py-1">
              {/* 기기 연결 코드로 붙은 키오스크는 익명 계정이라 이메일이 없다 */}
              <span className="min-w-0 truncate font-medium">{p.email ?? (p.role === "kiosk" ? "키오스크 기기" : "(이메일 없음)")}</span>
              <span className="badge bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">{ROLE[p.role]}</span>
              <span className="text-xs text-neutral-500">{fmt(p.created_at, { dateStyle: "short" })} 합류</span>
              {p.role !== "owner" && (
                <form action={removeStaff.bind(null, p.user_id)} className="ml-auto">
                  <SubmitButton
                    className="btn-quiet hover:text-red-600"
                    confirm={`${p.email ?? (p.role === "kiosk" ? "이 키오스크 기기" : "이 계정")}(${ROLE[p.role]})을 해제할까요? 더 이상 체육관 데이터에 접근할 수 없습니다.`}
                  >
                    해제
                  </SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function StaffPage(props: PageProps<"/admin/staff">) {
  return (
    <Suspense fallback={<Loading />}>
      <Staff {...props} />
    </Suspense>
  );
}
