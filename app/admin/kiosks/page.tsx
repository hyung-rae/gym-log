import { Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { FormDialog } from "@/app/form-dialog";
import { SelectAll, SelectCheck, ViewSwitch } from "@/app/view-switch";
import { InlineName } from "@/app/admin/inline-name";
import { CARD_ACTIONS, CARD_GRID, type Row } from "@/app/admin/people";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireGym } from "@/lib/gym";
import { fmt } from "@/lib/time";
import { approveKiosk, removeKiosk, removeKiosks, renameKiosk } from "./actions";

// 입구 출석 키오스크 기기 관리 (owner 전용). 태블릿이 띄운 연결 코드를 '기기 연결'로 승인한다
async function Kiosks({ searchParams }: PageProps<"/admin/kiosks">) {
  const { supabase, role } = await requireGym();
  if (role !== "owner")
    return (
      <div className="space-y-4">
        <PageHeader title="키오스크" />
        <Card><CardContent className="text-sm text-muted-foreground">체육관 대표만 볼 수 있습니다.</CardContent></Card>
      </div>
    );

  const { data, error } = await supabase.rpc("gym_staff_list");
  if (error) throw error;
  const kiosks = (data as Row[]).filter((p) => p.role === "kiosk");

  return (
    <div className="space-y-4">
      <PageHeader title="키오스크" description="입구 출석 태블릿을 연결하고 관리합니다">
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
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {kiosks.length ? (
        <ViewSwitch
          id="kiosks"
          toolbar={<h2 className="font-semibold">기기 {kiosks.length}대</h2>}
          select={{ ids: kiosks.map((k) => k.user_id), action: removeKiosks, noun: "키오스크 기기", unit: "대", verb: "해제" }}
          cards={
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {kiosks.map((k) => (
                <li key={k.user_id}>
                  <Card size="sm" className="h-full has-checked:ring-2 has-checked:ring-primary">
                    <CardContent className={CARD_GRID}>
                      <SelectCheck id={k.user_id} label={label(k)} />
                      <InlineName action={renameKiosk.bind(null, k.user_id)} name={k.name ?? ""} label={label(k)} />
                      <div className="col-start-2 space-y-0.5 text-xs text-muted-foreground tabular-nums">
                        <p>{fmt(k.created_at, { dateStyle: "medium" })} 연결</p>
                        <p>{lastSeen(k)}</p>
                      </div>
                      <div className={CARD_ACTIONS}>
                        <KioskActions k={k} />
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
                    <TableHead>기기 이름</TableHead>
                    <TableHead className="hidden sm:table-cell">연결일</TableHead>
                    <TableHead>마지막 출석</TableHead>
                    <TableHead><span className="sr-only">관리</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {kiosks.map((k) => (
                    <TableRow key={k.user_id} className="has-checked:bg-muted">
                      <TableCell><SelectCheck id={k.user_id} label={label(k)} /></TableCell>
                      <TableCell className="min-w-40"><InlineName action={renameKiosk.bind(null, k.user_id)} name={k.name ?? ""} label={label(k)} /></TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">{fmt(k.created_at, { dateStyle: "medium" })}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                        {k.last_seen_at ? fmt(k.last_seen_at, { dateStyle: "short", timeStyle: "short" }) : "아직 없음"}
                      </TableCell>
                      <TableCell className="w-0 align-top">
                        <KioskActions k={k} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          }
        />
      ) : (
        <p className="grid min-h-[50vh] place-items-center px-4 text-center text-sm text-muted-foreground">
          {/* grid가 글자와 <span>을 따로 쌓지 않도록 한 덩어리로 감싼다 */}
          <span>연결된 기기가 없습니다. 입구 태블릿에서 <span className="font-mono">/kiosk</span>를 열고, 화면의 코드를 ‘기기 연결’에 입력해 주세요.</span>
        </p>
      )}
    </div>
  );
}

const label = (k: Row) => k.name ?? "이름 없는 기기"; // 이름을 받기 전(예전 초대 코드)에 연결된 기기
// 이 기기에서 회원이 마지막으로 출석 체크한 시각 (기기가 실제로 쓰이는지 보는 용도)
const lastSeen = (k: Row) => (k.last_seen_at ? `마지막 출석 ${fmt(k.last_seen_at, { dateStyle: "short", timeStyle: "short" })}` : "아직 이 기기로 받은 출석이 없습니다");

// 카드 아래와 표 마지막 열에 같은 모양으로 둔다: 오른쪽 해제 (이름은 이름 자리에서 바로 고친다)
function KioskActions({ k }: { k: Row }) {
  return (
    <div className="mt-auto flex justify-end">
      <form action={removeKiosk.bind(null, k.user_id)}>
        <SubmitButton
          variant="ghost" className="hover:text-destructive"
          confirm={`‘${label(k)}’ 기기를 해제할까요? 이 태블릿은 더 이상 출석을 받을 수 없고, 다시 쓰려면 새로 연결해야 합니다.`}
        >
          해제
        </SubmitButton>
      </form>
    </div>
  );
}

export default function KiosksPage(props: PageProps<"/admin/kiosks">) {
  return (
    <Suspense fallback={<Loading />}>
      <Kiosks {...props} />
    </Suspense>
  );
}
