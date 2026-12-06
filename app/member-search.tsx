import { SubmitButton } from "@/app/submit-button";
import { fmtPhone } from "@/lib/form";

// warning: 출석·예약은 되지만 직원이 알아야 할 것 (예: 이용권 만료, 회원 PRD M-5)
type Member = { id: string; name: string; phone: string | null; warning?: { text: string; tone: string } | null };

// 회원을 이름/전화번호로 찾아 바로 action 실행 (출석 체크, 수업 예약). 검색은 GET ?q=, action은 hidden member_id를 받는다.
export function MemberSearch({
  term,
  members,
  action,
  label,
  autoFocus,
  className = "card space-y-2",
}: {
  term: string;
  members: Member[] | null;
  action: (fd: FormData) => Promise<void>;
  label: string;
  autoFocus?: boolean;
  className?: string; // 다른 카드 안에 넣을 때 card를 뺀다
}) {
  return (
    <section className={className}>
      <form role="search" className="flex gap-2">
        {/* key: action 후 ?q 없는 URL로 돌아오면 입력창을 비우고 다시 포커스 */}
        <input
          key={term}
          className="input"
          name="q"
          type="search"
          defaultValue={term}
          placeholder="이름 또는 전화번호 뒷자리"
          aria-label="회원 검색"
          autoComplete="off"
          autoFocus={autoFocus}
        />
        <button className="btn-ghost shrink-0">검색</button>
      </form>
      {term && (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {members?.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-1.5">
              <span className="min-w-0 truncate font-medium">{m.name}</span>
              <span className="shrink-0 text-sm text-neutral-500">{fmtPhone(m.phone)}</span>
              {m.warning && <span className={`badge shrink-0 ${m.warning.tone}`}>{m.warning.text}</span>}
              <form action={action} className="ml-auto shrink-0">
                <input type="hidden" name="member_id" value={m.id} />
                <SubmitButton className="btn">{label}</SubmitButton>
              </form>
            </li>
          ))}
          {!members?.length && <li className="py-3 text-sm text-neutral-500">‘{term}’에 맞는 활성 회원이 없습니다.</li>}
        </ul>
      )}
    </section>
  );
}
