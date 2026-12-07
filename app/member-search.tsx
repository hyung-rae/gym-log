import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
  className,
}: {
  term: string;
  members: Member[] | null;
  action: (fd: FormData) => Promise<void>;
  label: string;
  autoFocus?: boolean;
  className?: string; // 다른 카드 안에 넣을 때 주면 카드 껍데기 없이 그린다
}) {
  const body = (
    <>
      <form role="search" className="flex gap-2">
        {/* key: action 후 ?q 없는 URL로 돌아오면 입력창을 비우고 다시 포커스 */}
        <Input
          key={term}
          name="q"
          type="search"
          defaultValue={term}
          placeholder="이름 또는 전화번호 뒷자리"
          aria-label="회원 검색"
          autoComplete="off"
          autoFocus={autoFocus}
        />
        <Button variant="outline" className="shrink-0">검색</Button>
      </form>
      {term && (
        <ul className="divide-y">
          {members?.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-1.5">
              <span className="min-w-0 truncate font-medium">{m.name}</span>
              <span className="shrink-0 text-sm text-muted-foreground">{fmtPhone(m.phone)}</span>
              {m.warning && <Badge variant="secondary" className={`shrink-0 ${m.warning.tone}`}>{m.warning.text}</Badge>}
              <form action={action} className="ml-auto shrink-0">
                <input type="hidden" name="member_id" value={m.id} />
                <SubmitButton>{label}</SubmitButton>
              </form>
            </li>
          ))}
          {!members?.length && <li className="py-3 text-sm text-muted-foreground">‘{term}’에 맞는 활성 회원이 없습니다.</li>}
        </ul>
      )}
    </>
  );
  return className === undefined ? (
    <Card>
      <CardContent className="space-y-2">{body}</CardContent>
    </Card>
  ) : (
    <section className={className}>{body}</section>
  );
}
