import { DatePicker } from "@/app/date-picker";
import { MoreSummary } from "@/app/more-summary";
import { Select } from "@/app/select";
import { FormDialog } from "@/app/form-dialog";
import { SubmitButton } from "@/app/submit-button";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { passState, passTerms, type Pass } from "@/lib/membership";
import { fmt } from "@/lib/time";
import { createMembership, deleteMembership, endHold, startHold, updateMembership } from "../actions";
import { fmtDay, PASS_TONE } from "../status";

export type Hold = { id: string; starts_on: string; ends_on: string | null }; // ends_on: 해제일, null = 홀딩 중
export type PassRow = Pass & {
  id: string;
  name: string;
  memo: string | null;
  total_count: number | null;
  weekly_limit: number | null;
  allows_entry: boolean;
  membership_holds: Hold[];
};
// 이 이용권으로 잡은 예약 (최근 순). counted: 1회 사용 (돌려주지 않았고 휴강 아님)
export type Use = { class_id: string; title: string; starts_at: string; counted: boolean; waived: boolean; canceled: boolean };
export type Product = { id: string; name: string; duration_months: number | null; duration_days: number | null; total_count: number | null; weekly_limit: number | null; allows_entry: boolean };

// "10회 중 3회 사용 · 남은 7회 · 이번 주 1/2회"
function usage(p: PassRow, uses: Use[], week: [string, string]) {
  const used = uses.filter((u) => u.counted);
  const weekUsed = used.filter((u) => u.starts_at >= week[0] && u.starts_at < week[1]).length;
  return [
    p.total_count ? `${p.total_count}회 중 ${used.length}회 사용 · 남은 ${Math.max(0, p.total_count - used.length)}회` : used.length ? `${used.length}회 사용` : null,
    p.weekly_limit && `이번 주 ${weekUsed}/${p.weekly_limit}회`,
    p.allows_entry && "입장 가능",
  ]
    .filter(Boolean)
    .join(" · ");
}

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
  week,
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
  week: [string, string]; // 이번 주 [월요일 0시, 다음 월요일 0시) ISO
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
          <label className="label">
            시작일 <span>종료일 · 횟수는 상품대로 정해집니다</span>
            <DatePicker name="starts_on" defaultValue={today} required />
          </label>
          <label className="label">
            이름 <span>비우면 상품 이름</span>
            <Input name="name" />
          </label>
          <label className="label">
            메모
            <Textarea name="memo" rows={2} />
          </label>
        </FormDialog>
        )}
        </CardAction>
      </CardHeader>
      <CardContent>
      {hold && !canWrite ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{fmtDay(hold.starts_on)}부터 홀딩 중입니다.</p>
      ) : hold ? (
        <form action={endHold.bind(null, memberId)} className="flex flex-wrap items-end gap-2 rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950">
          <p className="mr-auto self-center text-amber-800 dark:text-amber-200">
            {fmtDay(hold.starts_on)}부터 홀딩 중입니다. 해제하면 멈춘 일수만큼 종료일이 미뤄집니다.
          </p>
          <label className="label">
            해제일 <span className="text-xs text-muted-foreground">이날부터 다시 이용</span>
            <DatePicker name="on" min={hold.starts_on} max={today} defaultValue={today} required />
          </label>
          <SubmitButton>홀딩 해제</SubmitButton>
        </form>
      ) : (
        canWrite && canHold && (
          <details className="text-sm">
            <MoreSummary className="text-muted-foreground">홀딩 시작</MoreSummary>
            <form action={startHold.bind(null, memberId)} className="flex flex-wrap items-end gap-2 pt-2">
              <label className="label">
                시작일 <span className="text-xs text-muted-foreground">이날부터 이용 안 함</span>
                <DatePicker name="on" max={today} defaultValue={today} required />
              </label>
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
          const line = usage(p, list, week);
          return (
            <li key={p.id}>
              <details>
                <MoreSummary className="gap-3 py-1.5">{rowSummary(p, state)}</MoreSummary>
                {/* 사용 내역: 어느 수업에 썼나 (기획안 #plan-use 6) */}
                <ul className="space-y-0.5 pb-2 text-xs text-muted-foreground tabular-nums">
                  {list.map((u) => (
                    <li key={u.class_id} className={u.counted ? undefined : "line-through"}>
                      {fmt(u.starts_at, { dateStyle: "short", timeStyle: "short" })} {u.title}
                      {u.canceled ? " · 휴강" : u.waived ? " · 돌려줌" : ""}
                    </li>
                  ))}
                  {!list.length && <li>이 이용권으로 잡은 예약이 없습니다.</li>}
                </ul>
                {canWrite && (
                <form action={updateMembership.bind(null, memberId, p.id)} className="grid gap-3 pb-3 pt-1 sm:grid-cols-2">
                  <label className="label">
                    이름
                    <Input name="name" defaultValue={p.name} required />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="label">
                      시작일
                      <DatePicker name="starts_on" defaultValue={p.starts_on} required />
                    </label>
                    <label className="label">
                      종료일
                      <DatePicker name="ends_on" defaultValue={p.ends_on} required />
                    </label>
                  </div>
                  <label className="label sm:col-span-2">
                    메모
                    <Textarea name="memo" rows={2} defaultValue={p.memo ?? ""} />
                  </label>
                  <div className="flex gap-2 sm:col-span-2">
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
              {line && <p className="pb-1.5 text-xs text-muted-foreground tabular-nums">{line}</p>}
              {p.memo && <p className="pb-1.5 text-xs text-muted-foreground">{p.memo}</p>}
              {p.membership_holds.map((h) => (
                <p key={h.id} className="pb-1.5 text-xs text-muted-foreground tabular-nums">
                  홀딩 {fmtDay(h.starts_on)} ~ {h.ends_on ? `${fmtDay(h.ends_on)} 해제 (${holdDays(h)}일 연장)` : "홀딩 중"}
                </p>
              ))}
            </li>
          );
        })}
        {!passes.length && <li className="py-2 text-muted-foreground">이용권이 없습니다.{canWrite && " ‘이용권 추가’로 상품에서 발급해 주세요."}</li>}
      </ul>
      </CardContent>
    </Card>
  );
}
