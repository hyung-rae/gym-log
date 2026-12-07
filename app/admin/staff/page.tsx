import { Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { Hint } from "@/app/hint";
import { PageHeader } from "@/app/page-header";
import { FormDialog } from "@/app/form-dialog";
import { SelectAll, SelectCheck, ViewSwitch } from "@/app/view-switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireGym, staffId } from "@/lib/gym";
import { fmt } from "@/lib/time";
import { InlineName } from "@/app/admin/inline-name";
import { CARD_LIST, ItemCard } from "@/app/admin/item-card";
import { type Row } from "@/app/admin/people";
import { MoreMenu } from "@/app/more-menu";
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
          <div className="label">
            <span className="flex items-center gap-1">
              아이디 <Hint label="아이디">영문 소문자·숫자·_ 4~20자, Gym Log 전체에서 하나</Hint>
            </span>
            <Input className="" name="login_id" aria-label="아이디" required minLength={4} maxLength={20} pattern="[a-zA-Z0-9_]+" autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </div>
          <div className="label">
            <span className="flex items-center gap-1">
              초기 비밀번호 <Hint label="초기 비밀번호">6자 이상. 직원이 로그인한 뒤 바꾸도록 안내합니다</Hint>
            </span>
            <Input className="" name="password" aria-label="초기 비밀번호" type="password" required minLength={6} autoComplete="new-password" />
          </div>
        </FormDialog>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {staff.length ? (
          <ViewSwitch
            id="staff"
            toolbar={<h2 className="font-semibold">직원 {staff.length}명</h2>}
            select={{ ids: staff.filter((p) => staffId(p.email)).map((p) => p.user_id), action: deleteStaffs, noun: "직원 계정", unit: "명" }}
            cards={
              <ul className={CARD_LIST}>
                {staff.map((p) => (
                  <li key={p.user_id}>
                    <ItemCard
                      check={<StaffCheck p={p} />}
                      avatar={staffLabel(p)[0]}
                      title={<StaffName p={p} />}
                      subtitle={loginOf(p)}
                      menu={<StaffMenu p={p} searchParams={searchParams} />}
                    >
                      {/* 이메일로 합류한 직원은 배지가 없다: 날짜가 오른쪽에 그대로 있도록 빈 칸 */}
                      <span><PasswordBadge p={p} /></span>
                      <span className="truncate">{fmt(p.created_at, { dateStyle: "medium" })} 추가</span>
                    </ItemCard>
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
                        <TableCell className="w-0">
                          <StaffMenu p={p} searchParams={searchParams} />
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

// 카드와 표 마지막 열의 "⋯": 비밀번호 재설정(팝업) · 삭제 (이름은 이름 자리에서 바로 고친다)
function StaffMenu({ p, searchParams }: { p: Row; searchParams: PageProps<"/admin/staff">["searchParams"] }) {
  const id = staffId(p.email);
  const label = staffLabel(p);
  // 이메일로 합류한 예전 직원: 본인 계정이므로 지우지 않고 체육관 소속만 해제한다
  if (!id)
    return (
      <MoreMenu
        label={label}
        items={[{ label: "해제", action: removeStaff.bind(null, p.user_id), confirm: `‘${label}’을 이 체육관에서 해제할까요? 더 이상 체육관 데이터를 볼 수 없습니다.`, danger: true }]}
      />
    );
  return (
    <>
      <MoreMenu
        label={label}
        items={[
          { label: "비밀번호 재설정", event: `staff-password:${p.user_id}` },
          { label: "삭제", action: deleteStaff.bind(null, p.user_id), confirm: `‘${label}’ 직원 계정을 삭제할까요? 아이디 ${id}로 더 이상 로그인할 수 없습니다.`, danger: true },
        ]}
      />
      <FormDialog
        label="비밀번호 재설정"
        openEvent={`staff-password:${p.user_id}`}
        title={`‘${label}’ 비밀번호 재설정`}
        submitLabel="재설정"
        action={resetStaffPassword.bind(null, p.user_id)}
        error={<ErrorNote searchParams={searchParams} />}
      >
        <p className="text-sm text-muted-foreground">재설정하면 지금 비밀번호로는 로그인할 수 없습니다. 새 비밀번호를 직원에게 알려 주세요.</p>
        <div className="label">
          <span className="flex items-center gap-1">
            새 비밀번호 <Hint label="새 비밀번호">6자 이상</Hint>
          </span>
          <Input className="" name="password" aria-label="새 비밀번호" type="password" required minLength={6} autoComplete="new-password" />
        </div>
      </FormDialog>
    </>
  );
}

export default function StaffPage(props: PageProps<"/admin/staff">) {
  return (
    <Suspense fallback={<Loading />}>
      <Staff {...props} />
    </Suspense>
  );
}
