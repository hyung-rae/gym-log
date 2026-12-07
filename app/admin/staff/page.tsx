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
import { addStaff, approveKiosk, deleteStaff, removeKiosks, removeStaff, renameStaff, resetStaffPassword } from "./actions";

type Row = { user_id: string; email: string | null; role: "owner" | "staff" | "kiosk"; name: string | null; last_seen_at: string | null; password_changed_at: string | null; created_at: string };

// 직원·키오스크 기기 관리 (owner 전용). 직원 계정은 대표가 만들고 고치고 지운다(가입·초대 코드 없음)
async function Staff({ searchParams }: PageProps<"/admin/staff">) {
  const { supabase, role } = await requireGym();
  if (role !== "owner")
    return (
      <div className="space-y-4">
        <PageHeader title="직원·키오스크" />
        <Card><CardContent className="text-sm text-muted-foreground">체육관 대표만 볼 수 있습니다.</CardContent></Card>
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
          <p className="text-sm text-muted-foreground">
            입구 태블릿에서 <span className="font-mono">/kiosk</span> 주소를 열면 연결 코드가 나옵니다. 코드는 10분 동안 쓸 수 있습니다.
          </p>
          <label className="label">
            연결 코드
            <Input className=" font-mono uppercase tracking-widest" name="code" required autoComplete="off" autoCapitalize="characters" maxLength={12} placeholder="ABCD 2345" />
          </label>
          <label className="label">
            기기 이름
            <Input className="" name="name" required maxLength={40} autoComplete="off" placeholder="예: 1층 입구" />
          </label>
        </FormDialog>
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

      <section className="space-y-3">
        {kiosks.length ? (
          <ViewSwitch
            id="staff" // 두 목록이 같은 보기를 쓴다 (한쪽을 바꾸면 함께 바뀐다)
            toolbar={<h2 className="font-semibold">키오스크 기기 {kiosks.length}대</h2>}
            select={{ ids: kiosks.map((k) => k.user_id), action: removeKiosks, noun: "키오스크 기기", unit: "대", verb: "해제" }}
            cards={
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {kiosks.map((k) => (
                  <li key={k.user_id}>
                    <Card size="sm" className="h-full has-checked:ring-2 has-checked:ring-primary">
                    <CardContent className="flex h-full flex-col gap-3">
                    <div className="flex items-start gap-3">
                      <SelectCheck id={k.user_id} label={kioskLabel(k)} />
                      <Avatar label={kioskLabel(k)} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{kioskLabel(k)}</div>
                        <div className="truncate text-xs text-muted-foreground tabular-nums">{fmt(k.created_at, { dateStyle: "medium" })} 연결</div>
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">{lastSeen(k)}</div>
                    <KioskActions k={k} />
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
                      <TableHead>기기 이름</TableHead>
                      <TableHead className="hidden sm:table-cell">연결일</TableHead>
                      <TableHead>마지막 출석</TableHead>
                      <TableHead><span className="sr-only">관리</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {kiosks.map((k) => (
                      <TableRow key={k.user_id} className="has-checked:bg-muted">
                        <TableCell><SelectCheck id={k.user_id} label={kioskLabel(k)} /></TableCell>
                        <TableCell className="whitespace-nowrap font-medium">{kioskLabel(k)}</TableCell>
                        <TableCell className="hidden whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">{fmt(k.created_at, { dateStyle: "medium" })}</TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                          {k.last_seen_at ? fmt(k.last_seen_at, { dateStyle: "short", timeStyle: "short" }) : "기록 없음"}
                        </TableCell>
                        <TableCell className="w-0 align-top">
                          <div className="min-w-60">
                            <KioskActions k={k} />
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
          <>
            <h2 className="font-semibold">키오스크 기기 0대</h2>
            <Card><CardContent className="text-sm text-muted-foreground">
              연결된 기기가 없습니다. 입구 태블릿에서 <span className="font-mono">/kiosk</span>를 열고, 화면의 코드를 ‘기기 연결’에 입력해 주세요.
            </CardContent></Card>
          </>
        )}
      </section>

      <section className="space-y-3">
        {staff.length ? (
          <ViewSwitch
            id="staff"
            toolbar={<h2 className="font-semibold">직원 {staff.length}명</h2>}
            cards={
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {staff.map((p) => (
                  <li key={p.user_id}>
                    <Card size="sm" className="h-full">
                    <CardContent className="flex h-full flex-col gap-3">
                    <div className="flex items-start gap-3">
                      <Avatar label={staffLabel(p)} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{staffLabel(p)}</div>
                        <div className="truncate text-xs text-muted-foreground">{loginOf(p)}</div>
                      </div>
                      <PasswordBadge p={p} />
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">{fmt(p.created_at, { dateStyle: "medium" })} 추가</div>
                    <StaffActions p={p} />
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
                      <TableHead>이름</TableHead>
                      <TableHead>아이디</TableHead>
                      <TableHead className="hidden sm:table-cell">비밀번호</TableHead>
                      <TableHead className="hidden sm:table-cell">추가일</TableHead>
                      <TableHead><span className="sr-only">관리</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {staff.map((p) => (
                      <TableRow key={p.user_id}>
                        <TableCell className="whitespace-nowrap font-medium">{staffLabel(p)}</TableCell>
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
          <>
            <h2 className="font-semibold">직원 0명</h2>
            <Card><CardContent className="text-sm text-muted-foreground">직원이 없습니다. ‘직원 추가’로 아이디와 초기 비밀번호를 만들어 직원에게 알려 주세요.</CardContent></Card>
          </>
        )}
      </section>
    </div>
  );
}

const kioskLabel = (k: Row) => k.name ?? "이름 없는 기기"; // 이름을 받기 전(예전 초대 코드)에 연결된 기기
const staffLabel = (p: Row) => p.name ?? staffId(p.email) ?? p.email ?? "직원";
const lastSeen = (k: Row) => (k.last_seen_at ? `마지막 출석 ${fmt(k.last_seen_at, { dateStyle: "short", timeStyle: "short" })}` : "출석 기록 없음");

// 대표가 만든 계정은 아이디, 이메일로 합류한 예전 직원은 이메일
function loginOf(p: Row) {
  const id = staffId(p.email);
  return id ? <span className="font-mono">{id}</span> : p.email;
}

function Avatar({ label }: { label: string }) {
  return (
    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
      {label[0]}
    </span>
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

// 카드 아래와 표 마지막 열에 같은 모양으로 둔다: 왼쪽 접힌 수정, 오른쪽 해제·삭제
function KioskActions({ k }: { k: Row }) {
  const label = kioskLabel(k);
  return (
    <div className="mt-auto flex items-start gap-2">
      <details className="min-w-0 flex-1">
        <summary className={`${buttonVariants({ variant: "ghost" })} w-fit cursor-pointer`}>이름 변경</summary>
        <form action={renameStaff.bind(null, k.user_id)} className="mt-2 flex gap-2">
          <Input className="" name="name" defaultValue={k.name ?? ""} required maxLength={40} autoComplete="off" aria-label={`${label} 새 이름`} />
          <SubmitButton className="shrink-0">저장</SubmitButton>
        </form>
      </details>
      <form action={removeStaff.bind(null, k.user_id)}>
        <SubmitButton
          variant="ghost" className="hover:text-destructive"
          confirm={`‘${label}’ 기기를 해제할까요? 이 태블릿은 더 이상 출석을 받을 수 없고, 다시 쓰려면 새로 연결해야 합니다.`}
        >
          해제
        </SubmitButton>
      </form>
    </div>
  );
}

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
        <summary className={`${buttonVariants({ variant: "ghost" })} w-fit cursor-pointer`}>수정</summary>
        <div className="mt-2 space-y-2">
          <form action={renameStaff.bind(null, p.user_id)} className="flex gap-2">
            <Input className="" name="name" defaultValue={p.name ?? ""} required maxLength={40} autoComplete="off" aria-label={`${label} 새 이름`} />
            <SubmitButton className="shrink-0">이름 저장</SubmitButton>
          </form>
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
