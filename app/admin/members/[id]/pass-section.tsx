import { DatePicker } from "@/app/date-picker";
import { MoreSummary } from "@/app/more-summary";
import { Select } from "@/app/select";
import { FormDialog } from "@/app/form-dialog";
import { SubmitButton } from "@/app/submit-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { passState, type Pass } from "@/lib/membership";
import { createMembership, deleteMembership, endHold, startHold, updateMembership } from "../actions";
import { fmtDay, PASS_TONE } from "../status";

export type Hold = { id: string; starts_on: string; ends_on: string | null }; // ends_on: 해제일, null = 홀딩 중
export type PassRow = Pass & { id: string; name: string; memo: string | null; membership_holds: Hold[] };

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
  today,
  hold,
  canHold,
  canWrite,
  error,
}: {
  memberId: string;
  passes: PassRow[];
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
        {canWrite && (
        <FormDialog label="이용권 추가" title="이용권 추가" action={createMembership.bind(null, memberId)} submitLabel="추가" error={error}>
          <label className="label">
            이름
            <Input name="name" placeholder="예: 3개월권" required />
          </label>
          <label className="label">
            시작일
            <DatePicker name="starts_on" defaultValue={today} required />
          </label>
          <label className="label">
            기간
            <Select
              name="months"
              defaultValue="1"
              options={[...[1, 3, 6, 12].map((n) => ({ value: String(n), label: `${n}개월` })), { value: "", label: "종료일 직접 입력" }]}
            />
          </label>
          <label className="label">
            종료일 <span className="text-xs text-muted-foreground">기간을 &lsquo;종료일 직접 입력&rsquo;으로 골랐을 때만 씁니다</span>
            <DatePicker name="ends_on" />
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
          return (
            <li key={p.id}>
              {!canWrite ? (
                <div className="flex items-center gap-3 py-1.5">{rowSummary(p, state)}</div>
              ) : (
              <details>
                <MoreSummary className="gap-3 py-1.5">{rowSummary(p, state)}</MoreSummary>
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
              </details>
              )}
              {p.memo && <p className="pb-1.5 text-xs text-muted-foreground">{p.memo}</p>}
              {p.membership_holds.map((h) => (
                <p key={h.id} className="pb-1.5 text-xs text-muted-foreground tabular-nums">
                  홀딩 {fmtDay(h.starts_on)} ~ {h.ends_on ? `${fmtDay(h.ends_on)} 해제 (${holdDays(h)}일 연장)` : "홀딩 중"}
                </p>
              ))}
            </li>
          );
        })}
        {!passes.length && <li className="py-2 text-muted-foreground">이용권이 없습니다. &lsquo;이용권 추가&rsquo;로 등록해 주세요.</li>}
      </ul>
      </CardContent>
    </Card>
  );
}
