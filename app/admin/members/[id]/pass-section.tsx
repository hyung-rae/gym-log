import { DatePicker } from "@/app/date-picker";
import { Hint } from "@/app/hint";
import { MoreSummary } from "@/app/more-summary";
import { FormCheck } from "@/app/form-check";
import { Select } from "@/app/select";
import { FormDialog } from "@/app/form-dialog";
import { SubmitButton } from "@/app/submit-button";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { passState, passTerms, usageLine, type Pass } from "@/lib/membership";
import { fmt } from "@/lib/time";
import { createMembership, deleteMembership, endHold, startHold, updateMembership } from "../actions";
import { fmtDay, PASS_TONE } from "../status";
import { PassDates } from "./pass-dates";

export type Hold = { id: string; starts_on: string; ends_on: string | null }; // ends_on: 해제일, null = 홀딩 중
export type PassRow = Pass & {
  id: string;
  name: string;
  memo: string | null;
  total_count: number | null;
  membership_holds: Hold[];
};
// 이 이용권으로 잡은 예약 (최근 순). counted: 1회 사용 (돌려주지 않았고 휴강 아님)
export type Use = { class_id: string; title: string; starts_at: string; counted: boolean; waived: boolean; canceled: boolean };
export type Product = { id: string; name: string; duration_months: number | null; duration_days: number | null; total_count: number | null };

// "10회 중 3회 사용 · 남은 7회"
const usage = (p: PassRow, uses: Use[]) => usageLine({ ...p, used: uses.filter((u) => u.counted).length });

const holdDays = (h: Hold) => Math.round((Date.parse(h.ends_on!) - Date.parse(h.starts_on)) / 86_400_000);

// 이용권 하나의 상태 (회원 전체 상태는 페이지 제목의 배지)
const ROW_LABEL = { valid: "사용 중", soon: "만료 임박", upcoming: "시작 전", expired: "만료", none: "" } as const;

// 이용권 이력과 추가·수정·삭제, 홀딩. PRD: docs/wiki/prd-members.md M-1·M-2·M-4, P-2, H-1~H-3
// hold: 열린 홀딩(없으면 null). canHold: 활성 회원이고 오늘 쓸 수 있는 이용권이 있을 때만 시작 폼을 보인다
const rowSummary = (p: PassRow, state: keyof typeof ROW_LABEL) => (
  <>
    <span className="min-w-0 truncate font-medium">{p.name}</span>
    <span className="whitespace-nowrap text-muted-foreground tabular-nums">
      {fmtDay(p.starts_on)} ~ {fmtDay(p.ends_on)}
    </span>
    <Badge variant="secondary" className={`ml-auto ${PASS_TONE[state]}`}>{ROW_LABEL[state]}</Badge>
  </>
);

export function PassSection({
  memberId,
  passes,
  uses,
  products,
  today,
  hold,
  canHold,
  canWrite,
  error,
}: {
  memberId: string;
  passes: PassRow[];
  uses: Map<string, Use[]>; // 이용권 id → 예약
  products: Product[]; // 판매 중인 상품
  today: string;
  hold: Hold | null;
  canHold: boolean;
  canWrite: boolean; // 직원(읽기 전용)은 추가·수정·홀딩 버튼 없이 목록만
  error: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>이용권</CardTitle>
        <CardAction>
        {canWrite && !products.length && (
          <Button asChild variant="outline"><Link href="/admin/products">이용권 상품 만들기</Link></Button>
        )}
        {canWrite && !!products.length && (
        <FormDialog label="이용권 추가" title="이용권 추가" action={createMembership.bind(null, memberId)} submitLabel="추가" error={error}>
          <label className="label">
            상품
            <Select name="product_id" defaultValue={products[0].id} options={products.map((p) => ({ value: p.id, label: `${p.name} (${passTerms(p)})` }))} />
          </label>
          <div className="label" role="group" aria-label="시작일">
            <span className="flex items-center gap-1">
              시작일 <Hint label="시작일">종료일 · 횟수는 상품대로 정해집니다</Hint>
            </span>
            <DatePicker name="starts_on" defaultValue={today} required />
          </div>
          <label className="label">
            메모
            <Textarea name="memo" rows={2} />
          </label>
        </FormDialog>
        )}
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
      {hold && !canWrite ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{fmtDay(hold.starts_on)}부터 홀딩 중입니다.</p>
      ) : hold ? (
        <form action={endHold.bind(null, memberId)} className="flex flex-wrap items-end gap-2 rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950">
          <p className="mr-auto self-center text-amber-800 dark:text-amber-200">
            {fmtDay(hold.starts_on)}부터 홀딩 중입니다. 해제하면 멈춘 일수만큼 쓰던 이용권 모두의 종료일이 미뤄집니다.
          </p>
          {/* 도움말 버튼이 label 안에 있으면 버튼이 라벨 대상이 되므로 div + 그룹 이름 */}
          <div className="label" role="group" aria-label="해제일">
            <span className="flex items-center gap-1">
              해제일 <Hint label="해제일">이날부터 다시 이용</Hint>
            </span>
            <DatePicker name="on" min={hold.starts_on} max={today} defaultValue={today} required />
          </div>
          <SubmitButton>홀딩 해제</SubmitButton>
        </form>
      ) : (
        canWrite && canHold && (
          <details className="text-sm">
            <MoreSummary className="text-muted-foreground">홀딩 시작</MoreSummary>
            <form action={startHold.bind(null, memberId)} className="flex flex-wrap items-end gap-2 pt-2">
              <div className="label" role="group" aria-label="시작일">
                <span className="flex items-center gap-1">
                  시작일 <Hint label="시작일">이날부터 이용 안 함</Hint>
                </span>
                <DatePicker name="on" max={today} defaultValue={today} required />
              </div>
              <SubmitButton variant="outline" confirm="홀딩하는 동안 회원 상태가 정지로 바뀌어 출석할 수 없습니다. 계속할까요?">
                홀딩 시작
              </SubmitButton>
            </form>
          </details>
        )
      )}

      <ul className="divide-y text-sm">
        {passes.map((p) => {
          const { state } = passState([p], today);
          const list = uses.get(p.id) ?? [];
          const line = usage(p, list);
          return (
            <li key={p.id} className="py-3 first:pt-0 last:pb-0">
              <details>
                <MoreSummary className="gap-3">{rowSummary(p, state)}</MoreSummary>
                {/* 사용 내역: 어느 수업에 썼나 (기획안 #plan-use 6) */}
                <ul className="space-y-0.5 py-2 text-xs text-muted-foreground tabular-nums">
                  {list.map((u) => (
                    <li key={u.class_id} className={u.counted ? undefined : "line-through"}>
                      {fmt(u.starts_at, { dateStyle: "short", timeStyle: "short" })} {u.title}
                      {u.canceled ? " · 휴강" : u.waived ? " · 돌려줌" : ""}
                    </li>
                  ))}
                  {!list.length && <li>이 이용권으로 잡은 예약이 없습니다.</li>}
                </ul>
                {canWrite && (
                <form action={updateMembership.bind(null, memberId, p.id)} className="grid gap-3 pb-2 pt-1 sm:grid-cols-3">
                  <FormCheck rule="pass" />
                  <label className="label">
                    이름
                    <Input name="name" defaultValue={p.name} required />
                  </label>
                  <PassDates starts_on={p.starts_on} ends_on={p.ends_on} />
                  {/* 서비스 횟수: 10회 → 12회처럼 늘려 준다. 횟수 제한 없는 이용권에는 칸이 없다 */}
                  {p.total_count != null && (
                    <div className="label">
                      <span className="flex items-center gap-1">
                        횟수 <Hint label="횟수">서비스로 더 주려면 늘려 주세요. 지금까지 {list.filter((u) => u.counted).length}회 사용</Hint>
                      </span>
                      <Input name="total_count" aria-label="횟수" type="number" min={1} max={1000} defaultValue={p.total_count} required />
                    </div>
                  )}
                  <label className={`label ${p.total_count != null ? "sm:col-span-2" : "sm:col-span-3"}`}>
                    메모
                    <Textarea name="memo" rows={2} defaultValue={p.memo ?? ""} />
                  </label>
                  <div className="flex gap-2 sm:col-span-3">
                    <SubmitButton>저장</SubmitButton>
                    <SubmitButton
                      variant="destructive"
                      className="ml-auto"
                      formAction={deleteMembership.bind(null, memberId, p.id)}
                      formNoValidate
                      confirm={`'${p.name}' 이용권 기록이 삭제됩니다. 계속할까요?`}
                    >
                      이용권 삭제
                    </SubmitButton>
                  </div>
                </form>
                )}
              </details>
              {/* 이용권에 딸린 줄(횟수 · 메모 · 홀딩 이력)은 제목 줄에 붙이고, 이용권 사이는 넓게 */}
              {(line || p.memo || !!p.membership_holds.length) && (
                <div className="mt-1 space-y-0.5 text-xs text-muted-foreground tabular-nums">
                  {line && <p>{line}</p>}
                  {p.memo && <p>{p.memo}</p>}
                  {p.membership_holds.map((h) => (
                    <p key={h.id}>
                      홀딩 {fmtDay(h.starts_on)} ~ {h.ends_on ? `${fmtDay(h.ends_on)} 해제 (${holdDays(h)}일 연장)` : "홀딩 중"}
                    </p>
                  ))}
                </div>
              )}
            </li>
          );
        })}
        {!passes.length && <li className="text-muted-foreground">이용권이 없습니다.{canWrite && " ‘이용권 추가’로 상품에서 발급해 주세요."}</li>}
      </ul>
      </CardContent>
    </Card>
  );
}
