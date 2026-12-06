import { FormDrawer } from "@/app/form-drawer";
import { SubmitButton } from "@/app/submit-button";
import { passState, type Pass } from "@/lib/membership";
import { createMembership, deleteMembership, updateMembership } from "../actions";
import { fmtDay, PASS_TONE } from "../status";

export type PassRow = Pass & { id: string; name: string; memo: string | null };

// 이용권 하나의 상태 (회원 전체 상태는 페이지 제목의 배지)
const ROW_LABEL = { valid: "사용 중", soon: "만료 임박", upcoming: "시작 전", expired: "만료", none: "" } as const;

// 이용권 이력과 추가·수정·삭제. PRD: docs/wiki/prd-members.md M-1·M-2·M-4, P-2
export function PassSection({
  memberId,
  passes,
  today,
  error,
}: {
  memberId: string;
  passes: PassRow[];
  today: string;
  error: React.ReactNode;
}) {
  return (
    <section className="card space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">이용권</h2>
        <FormDrawer label="이용권 추가" title="이용권 추가" action={createMembership.bind(null, memberId)} submitLabel="추가" error={error}>
          <label className="label">
            이름
            <input className="input" name="name" placeholder="예: 3개월권" required />
          </label>
          <label className="label">
            시작일
            <input className="input" name="starts_on" type="date" defaultValue={today} required />
          </label>
          <label className="label">
            기간
            <select className="input" name="months" defaultValue="1">
              {[1, 3, 6, 12].map((n) => (
                <option key={n} value={n}>{n}개월</option>
              ))}
              <option value="">종료일 직접 입력</option>
            </select>
          </label>
          <label className="label">
            종료일 <span className="text-xs text-neutral-500">기간을 &lsquo;종료일 직접 입력&rsquo;으로 골랐을 때만 씁니다</span>
            <input className="input" name="ends_on" type="date" />
          </label>
          <label className="label">
            메모
            <textarea className="input" name="memo" rows={2} />
          </label>
        </FormDrawer>
      </div>

      <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
        {passes.map((p) => {
          const { state } = passState([p], today);
          return (
            <li key={p.id}>
              <details>
                <summary className="flex cursor-pointer items-center gap-3 py-1.5">
                  <span className="min-w-0 truncate font-medium">{p.name}</span>
                  <span className="whitespace-nowrap text-neutral-500 tabular-nums">
                    {fmtDay(p.starts_on)} ~ {fmtDay(p.ends_on)}
                  </span>
                  <span className={`badge ml-auto ${PASS_TONE[state]}`}>{ROW_LABEL[state]}</span>
                </summary>
                <form action={updateMembership.bind(null, memberId, p.id)} className="grid gap-3 pb-3 pt-1 sm:grid-cols-2">
                  <label className="label">
                    이름
                    <input className="input" name="name" defaultValue={p.name} required />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="label">
                      시작일
                      <input className="input" name="starts_on" type="date" defaultValue={p.starts_on} required />
                    </label>
                    <label className="label">
                      종료일
                      <input className="input" name="ends_on" type="date" defaultValue={p.ends_on} required />
                    </label>
                  </div>
                  <label className="label sm:col-span-2">
                    메모
                    <textarea className="input" name="memo" rows={2} defaultValue={p.memo ?? ""} />
                  </label>
                  <div className="flex gap-2 sm:col-span-2">
                    <SubmitButton className="btn">저장</SubmitButton>
                    <SubmitButton
                      className="btn-danger ml-auto"
                      formAction={deleteMembership.bind(null, memberId, p.id)}
                      formNoValidate
                      confirm={`'${p.name}' 이용권 기록이 삭제됩니다. 계속할까요?`}
                    >
                      이용권 삭제
                    </SubmitButton>
                  </div>
                </form>
              </details>
              {p.memo && <p className="pb-1.5 text-xs text-neutral-500">{p.memo}</p>}
            </li>
          );
        })}
        {!passes.length && <li className="py-2 text-neutral-500">이용권이 없습니다. &lsquo;이용권 추가&rsquo;로 등록해 주세요.</li>}
      </ul>
    </section>
  );
}
