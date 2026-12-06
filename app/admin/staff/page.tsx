import { Suspense } from "react";
import Loading from "@/app/loading";
import { ErrorNote } from "@/app/error-note";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { CopyButton } from "@/app/copy-button";
import { requireGym } from "@/lib/gym";
import { fmt } from "@/lib/time";
import { FormDialog } from "@/app/form-dialog";
import { approveKiosk, createInvite, deleteInvite, removeStaff, renameStaff } from "./actions";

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
  const people = staff.data as { user_id: string; email: string | null; role: Role; name: string | null; last_seen_at: string | null; created_at: string }[];
  const kiosks = people.filter((p) => p.role === "kiosk");
  const accounts = people.filter((p) => p.role !== "kiosk");

  return (
    <div className="space-y-4">
      <PageHeader title="직원·키오스크" description="입구 출석 키오스크 기기를 연결하고, 직원을 초대합니다">
        <FormDialog label="기기 연결" title="키오스크 기기 연결" submitLabel="연결" action={approveKiosk} error={<ErrorNote searchParams={searchParams} />}>
          <p className="text-sm text-neutral-500">
            입구 태블릿에서 <span className="font-mono">/kiosk</span> 주소를 열면 연결 코드가 나옵니다. 코드는 10분 동안 쓸 수 있습니다.
          </p>
          <label className="label">
            연결 코드
            <input className="input font-mono uppercase tracking-widest" name="code" required autoComplete="off" autoCapitalize="characters" maxLength={12} placeholder="ABCD 2345" />
          </label>
          <label className="label">
            기기 이름
            <input className="input" name="name" required maxLength={40} autoComplete="off" placeholder="예: 1층 입구" />
          </label>
        </FormDialog>
        <form action={createInvite.bind(null, "staff")}>
          <SubmitButton className="btn-ghost">직원 초대 코드</SubmitButton>
        </form>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <section className="card space-y-2">
        <h2 className="font-semibold">키오스크 기기 {kiosks.length}대</h2>
        {kiosks.length ? (
          <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {kiosks.map((k) => {
              const label = k.name ?? "이름 없는 기기"; // 이름을 받기 전(초대 코드)에 연결된 기기
              return (
                <li key={k.user_id} className="space-y-1 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate font-medium">{label}</span>
                    <span className="text-xs text-neutral-500">
                      {fmt(k.created_at, { dateStyle: "short" })} 연결 ·{" "}
                      {k.last_seen_at ? `마지막 출석 ${fmt(k.last_seen_at, { dateStyle: "short", timeStyle: "short" })}` : "출석 기록 없음"}
                    </span>
                    <form action={removeStaff.bind(null, k.user_id)} className="ml-auto">
                      <SubmitButton
                        className="btn-quiet hover:text-red-600"
                        confirm={`‘${label}’ 기기를 해제할까요? 이 태블릿은 더 이상 출석을 받을 수 없고, 다시 쓰려면 새로 연결해야 합니다.`}
                      >
                        해제
                      </SubmitButton>
                    </form>
                  </div>
                  <details>
                    <summary className="btn-quiet w-fit cursor-pointer">이름 변경</summary>
                    <form action={renameStaff.bind(null, k.user_id)} className="mt-2 flex gap-2">
                      <input className="input" name="name" defaultValue={k.name ?? ""} required maxLength={40} autoComplete="off" aria-label="기기 이름" />
                      <SubmitButton className="btn shrink-0">저장</SubmitButton>
                    </form>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-neutral-500">
            연결된 기기가 없습니다. 입구 태블릿에서 <span className="font-mono">/kiosk</span>를 열고, 화면의 코드를 ‘기기 연결’에 입력해 주세요.
          </p>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">사용 가능한 초대 코드</h2>
        <p className="text-xs text-neutral-500">직원: 새 계정으로 회원가입한 뒤 첫 화면의 ‘초대 코드’에 입력합니다. 24시간 동안 한 번만 쓸 수 있습니다.</p>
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
        <h2 className="font-semibold">계정 {accounts.length}개</h2>
        <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
          {accounts.map((p) => (
            <li key={p.user_id} className="flex flex-wrap items-center gap-2 py-1">
              <span className="min-w-0 truncate font-medium">{p.email ?? "(이메일 없음)"}</span>
              <span className="badge bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">{ROLE[p.role]}</span>
              <span className="text-xs text-neutral-500">{fmt(p.created_at, { dateStyle: "short" })} 합류</span>
              {p.role !== "owner" && (
                <form action={removeStaff.bind(null, p.user_id)} className="ml-auto">
                  <SubmitButton
                    className="btn-quiet hover:text-red-600"
                    confirm={`${p.email ?? "이 계정"}(${ROLE[p.role]})을 해제할까요? 더 이상 체육관 데이터에 접근할 수 없습니다.`}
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
