import { Suspense } from "react";
import Loading from "@/app/loading";
import { ErrorNote } from "@/app/error-note";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { FormDialog } from "@/app/form-dialog";
import { requireGym, staffId } from "@/lib/gym";
import { fmt } from "@/lib/time";
import { addStaff, approveKiosk, deleteStaff, removeStaff, renameStaff, resetStaffPassword } from "./actions";

type Row = { user_id: string; email: string | null; role: "owner" | "staff" | "kiosk"; name: string | null; last_seen_at: string | null; password_changed_at: string | null; created_at: string };

// 직원·키오스크 기기 관리 (owner 전용). 직원 계정은 대표가 만들고 고치고 지운다(가입·초대 코드 없음)
async function Staff({ searchParams }: PageProps<"/admin/staff">) {
  const { supabase, role } = await requireGym();
  if (role !== "owner")
    return (
      <div className="space-y-4">
        <PageHeader title="직원·키오스크" />
        <p className="card text-sm text-neutral-500">체육관 대표만 볼 수 있습니다.</p>
      </div>
    );

  const { data, error } = await supabase.rpc("gym_staff_list");
  if (error) throw error;
  const people = data as Row[];
  const kiosks = people.filter((p) => p.role === "kiosk");
  const staff = people.filter((p) => p.role === "staff");

  return (
    <div className="space-y-4">
      <PageHeader title="직원·키오스크" description="입구 출석 키오스크 기기를 연결하고, 직원 계정을 만듭니다">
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
        <FormDialog label="직원 추가" title="직원 추가" submitLabel="추가" action={addStaff} error={<ErrorNote searchParams={searchParams} />}>
          <p className="text-sm text-neutral-500">직원은 이 아이디와 비밀번호로 로그인합니다. 직원 계정은 보기만 할 수 있습니다.</p>
          <label className="label">
            이름
            <input className="input" name="name" required maxLength={40} autoComplete="off" />
          </label>
          <label className="label">
            아이디
            <input className="input" name="login_id" required minLength={4} maxLength={20} pattern="[a-zA-Z0-9_]+" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="id-hint" />
            <span id="id-hint" className="font-normal text-neutral-500">영문 소문자·숫자·_ 4~20자, Gym Log 전체에서 하나</span>
          </label>
          <label className="label">
            초기 비밀번호
            <input className="input" name="password" type="password" required minLength={6} autoComplete="new-password" aria-describedby="pw-hint" />
            <span id="pw-hint" className="font-normal text-neutral-500">6자 이상. 직원이 로그인한 뒤 바꾸도록 안내합니다</span>
          </label>
        </FormDialog>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <section className="card space-y-2">
        <h2 className="font-semibold">키오스크 기기 {kiosks.length}대</h2>
        {kiosks.length ? (
          <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {kiosks.map((k) => {
              const label = k.name ?? "이름 없는 기기"; // 이름을 받기 전(예전 초대 코드)에 연결된 기기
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
        <h2 className="font-semibold">직원 {staff.length}명</h2>
        {staff.length ? (
          <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {staff.map((p) => {
              const id = staffId(p.email);
              const label = p.name ?? id ?? p.email ?? "직원";
              return (
                <li key={p.user_id} className="space-y-1 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate font-medium">{label}</span>
                    <span className="text-xs text-neutral-500">
                      {id ? <>아이디 <span className="font-mono">{id}</span></> : p.email} · {fmt(p.created_at, { dateStyle: "short" })} 추가
                    </span>
                    {id && !p.password_changed_at && (
                      <span className="badge bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">초기 비밀번호</span>
                    )}
                    {id ? (
                      <form action={deleteStaff.bind(null, p.user_id)} className="ml-auto">
                        <SubmitButton
                          className="btn-quiet hover:text-red-600"
                          confirm={`‘${label}’ 직원 계정을 삭제할까요? 아이디 ${id}로 더 이상 로그인할 수 없습니다.`}
                        >
                          삭제
                        </SubmitButton>
                      </form>
                    ) : (
                      // 이메일로 합류한 예전 직원: 본인 계정이므로 지우지 않고 체육관 소속만 해제한다
                      <form action={removeStaff.bind(null, p.user_id)} className="ml-auto">
                        <SubmitButton className="btn-quiet hover:text-red-600" confirm={`‘${label}’을 이 체육관에서 해제할까요? 더 이상 체육관 데이터를 볼 수 없습니다.`}>
                          해제
                        </SubmitButton>
                      </form>
                    )}
                  </div>
                  {id && (
                    <details>
                      <summary className="btn-quiet w-fit cursor-pointer">수정</summary>
                      <div className="mt-2 space-y-2">
                        <form action={renameStaff.bind(null, p.user_id)} className="flex gap-2">
                          <input className="input" name="name" defaultValue={p.name ?? ""} required maxLength={40} autoComplete="off" aria-label="직원 이름" />
                          <SubmitButton className="btn shrink-0">이름 저장</SubmitButton>
                        </form>
                        <form action={resetStaffPassword.bind(null, p.user_id)} className="flex gap-2">
                          <input className="input" name="password" type="password" required minLength={6} autoComplete="new-password" placeholder="새 비밀번호 (6자 이상)" aria-label="새 비밀번호" />
                          <SubmitButton className="btn-ghost shrink-0" confirm={`‘${label}’의 비밀번호를 재설정할까요? 지금 비밀번호로는 로그인할 수 없게 됩니다.`}>
                            비밀번호 재설정
                          </SubmitButton>
                        </form>
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-neutral-500">직원이 없습니다. ‘직원 추가’로 아이디와 초기 비밀번호를 만들어 직원에게 알려 주세요.</p>
        )}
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
