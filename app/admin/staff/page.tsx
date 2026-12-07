import { Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { FormDialog } from "@/app/form-dialog";
import { SelectAll, SelectCheck, ViewSwitch } from "@/app/view-switch";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireGym, staffId } from "@/lib/gym";
import { fmt } from "@/lib/time";
import { InlineName } from "@/app/admin/inline-name";
import { CARD_ACTIONS, CARD_GRID, type Row } from "@/app/admin/people";
import { addStaff, deleteStaff, deleteStaffs, removeStaff, renameStaff, resetStaffPassword } from "./actions";

// 직원 계정 관리 (owner 전용, 키오스크 기기는 /admin/kiosks). 직원 계정은 대표가 만들고 고치고 지운다(가입·초대 코드 없음)
async function Staff({ searchParams }: PageProps<"/admin/staff">) {
  const { supabase, role } = await requireGym();
  if (role !== "owner")
    return (
      <div className="space-y-4">
        <PageHeader title="직원" />
        <Card><CardContent className="text-sm text-muted-foreground">체육관 대표만 볼 수 있습니다.</CardContent></Card>
      </div>
    );

  const { data, error } = await supabase.rpc("gym_staff_list");
  if (error) throw error;
  const staff = (data as Row[]).filter((p) => p.role === "staff");

  return (
    <div className="space-y-4">
      <PageHeader title="직원" description="직원 계정을 만들고 관리합니다. 직원은 보기만 할 수 있습니다">
        <FormDialog label="직원 추가" title="직원 추가" submitLabel="추가" action={addStaff} error={<ErrorNote searchParams={searchParams} />}>
          <p className="text-sm text-muted-foreground">직원은 이 아이디와 비밀번호로 로그인합니다. 직원 계정은 보기만 할 수 있습니다.</p>
          <label className="label">
            이름
            <Input className="" name="name" required maxLength={40} autoComplete="off" />
          </label>
          <label className="label">
            아이디
            <Input className="" name="login_id" required minLength={4} maxLength={20} pattern="[a-zA-Z0-9_]+" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="id-hint" />
            <span id="id-hint" className="font-normal text-muted-foreground">영문 소문자·숫자·_ 4~20자, Gym Log 전체에서 하나</span>
          </label>
          <label className="label">
            초기 비밀번호
            <Input className="" name="password" type="password" required minLength={6} autoComplete="new-password" aria-describedby="pw-hint" />
            <span id="pw-hint" className="font-normal text-muted-foreground">6자 이상. 직원이 로그인한 뒤 바꾸도록 안내합니다</span>
          </label>
        </FormDialog>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {staff.length ? (
          <ViewSwitch
            id="staff"
            toolbar={<h2 className="font-semibold">직원 {staff.length}명</h2>}
            select={{ ids: staff.filter((p) => staffId(p.email)).map((p) => p.user_id), action: deleteStaffs, noun: "직원 계정", unit: "명" }}
            cards={
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {staff.map((p) => (
                  <li key={p.user_id}>
                    <Card size="sm" className="h-full has-checked:ring-2 has-checked:ring-primary">
                    <CardContent className={CARD_GRID}>
                      <StaffCheck p={p} />
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <StaffName p={p} />
                        </div>
                        <PasswordBadge p={p} />
                      </div>
                      <div className="col-start-2 space-y-0.5 text-xs text-muted-foreground tabular-nums">
                        <p className="truncate">{loginOf(p)}</p>
                        <p>{fmt(p.created_at, { dateStyle: "medium" })} 추가</p>
                      </div>
                      <div className={CARD_ACTIONS}>
                        <StaffActions p={p} />
                      </div>
                    </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            }
            table={
              <div className="rounded-xl border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-0"><SelectAll /></TableHead>
                      <TableHead>이름</TableHead>
                      <TableHead>아이디</TableHead>
                      <TableHead className="hidden sm:table-cell">비밀번호</TableHead>
                      <TableHead className="hidden sm:table-cell">추가일</TableHead>
                      <TableHead><span className="sr-only">관리</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {staff.map((p) => (
                      <TableRow key={p.user_id} className="has-checked:bg-muted">
                        <TableCell><StaffCheck p={p} /></TableCell>
                        <TableCell className="min-w-40"><StaffName p={p} /></TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{loginOf(p)}</TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <PasswordBadge p={p} />
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">{fmt(p.created_at, { dateStyle: "medium" })}</TableCell>
                        <TableCell className="w-0 align-top">
                          <div className="min-w-60">
                            <StaffActions p={p} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            }
          />
        ) : (
          <p className="grid min-h-[50vh] place-items-center px-4 text-center text-sm text-muted-foreground">직원이 없습니다. ‘직원 추가’로 아이디와 초기 비밀번호를 만들어 직원에게 알려 주세요.</p>
        )}
    </div>
  );
}

const staffLabel = (p: Row) => p.name ?? staffId(p.email) ?? p.email ?? "직원";
// 대표가 만든 계정은 아이디, 이메일로 합류한 예전 직원은 이메일
function loginOf(p: Row) {
  const id = staffId(p.email);
  return id ? <span className="font-mono">{id}</span> : p.email;
}

// 일괄 삭제는 아이디 직원만. 이메일로 합류한 예전 직원은 본인 계정이라 하나씩 해제한다
function StaffCheck({ p }: { p: Row }) {
  return <SelectCheck id={p.user_id} label={staffLabel(p)} locked={!staffId(p.email) && "이메일로 합류한 직원은 하나씩 해제합니다"} />;
}

// 아이디 직원은 이름을 그 자리에서 고친다. 이메일로 합류한 예전 직원은 본인 계정이라 이름만 보인다
function StaffName({ p }: { p: Row }) {
  return staffId(p.email) ? (
    <InlineName action={renameStaff.bind(null, p.user_id)} name={p.name ?? ""} label={staffLabel(p)} />
  ) : (
    <div className="truncate py-1.5 font-medium">{staffLabel(p)}</div>
  );
}

function PasswordBadge({ p }: { p: Row }) {
  if (!staffId(p.email)) return null;
  return p.password_changed_at ? (
    <Badge variant="secondary">변경함</Badge>
  ) : (
    <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">초기 비밀번호</Badge>
  );
}

// 카드 아래와 표 마지막 열에 같은 모양으로 둔다: 왼쪽 비밀번호 재설정, 오른쪽 삭제 (이름은 이름 자리에서 바로 고친다)
function StaffActions({ p }: { p: Row }) {
  const id = staffId(p.email);
  const label = staffLabel(p);
  // 이메일로 합류한 예전 직원: 본인 계정이므로 지우지 않고 체육관 소속만 해제한다
  if (!id)
    return (
      <form action={removeStaff.bind(null, p.user_id)} className="mt-auto flex justify-end">
        <SubmitButton variant="ghost" className="hover:text-destructive" confirm={`‘${label}’을 이 체육관에서 해제할까요? 더 이상 체육관 데이터를 볼 수 없습니다.`}>
          해제
        </SubmitButton>
      </form>
    );
  return (
    <div className="mt-auto flex items-start gap-2">
      <details className="min-w-0 flex-1">
        <summary className={`${buttonVariants({ variant: "ghost" })} w-fit cursor-pointer`}>비밀번호 재설정</summary>
        <div className="mt-2">
          <form action={resetStaffPassword.bind(null, p.user_id)} className="flex gap-2">
            <Input className="" name="password" type="password" required minLength={6} autoComplete="new-password" placeholder="새 비밀번호 (6자 이상)" aria-label={`${label} 새 비밀번호`} />
            <SubmitButton variant="outline" className="shrink-0" confirm={`‘${label}’의 비밀번호를 재설정할까요? 지금 비밀번호로는 로그인할 수 없게 됩니다.`}>
              재설정
            </SubmitButton>
          </form>
        </div>
      </details>
      <form action={deleteStaff.bind(null, p.user_id)}>
        <SubmitButton variant="ghost" className="hover:text-destructive" confirm={`‘${label}’ 직원 계정을 삭제할까요? 아이디 ${id}로 더 이상 로그인할 수 없습니다.`}>
          삭제
        </SubmitButton>
      </form>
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
