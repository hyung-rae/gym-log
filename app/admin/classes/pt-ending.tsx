import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Supabase } from "@/lib/supabase/server";
import { fmt } from "@/lib/time";

// 횟수가 곧 끝나는 반복 PT (수업 PRD §11): 반복은 횟수를 다 써도 계속 만들어지므로(자리 유지) 직원에게 알린다.
// 재등록(이용권 발급)하면 차감 없이 잡혀 있던 앞으로의 예약에 새 이용권이 붙고, 그만두면 일정 상세에서 "반복 끝내기".
export const PT_ENDING_WITHIN = 3; // 남은 횟수가 이 이하면 알린다

type Row = {
  schedule_id: string;
  title: string;
  member_id: string;
  member_name: string;
  left_count: number;
  unpaid: number;
  next_class_id: string | null;
  next_unpaid_at: string | null;
};

const AMBER = "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300";
const RED = "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300";
const from = (r: Row) => (r.next_unpaid_at ? `${fmt(r.next_unpaid_at, { month: "numeric", day: "numeric" })}부터 ` : "");

async function load(supabase: Supabase, gymId: string) {
  const { data, error } = await supabase.rpc("pt_ending", { p_gym_id: gymId, p_within: PT_ENDING_WITHIN });
  if (error) throw error;
  return data as Row[];
}

// 대시보드 카드. 해당 회원이 없으면 그리지 않는다
export async function PtEndingCard({ supabase, gymId }: { supabase: Supabase; gymId: string }) {
  const rows = await load(supabase, gymId);
  if (!rows.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>PT 횟수가 곧 끝나는 회원 {rows.length}명</CardTitle>
        <p className="text-sm text-muted-foreground">
          반복 PT는 횟수를 다 써도 일정이 계속 잡힙니다. 재등록하면 이용권을 발급해 주세요(차감 없던 일정에 자동으로 붙습니다). 그만두면 일정에서 ‘반복 끝내기’.
        </p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y text-sm">
          {rows.map((r) => (
            <li key={r.schedule_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="min-w-0 flex-1">
                <Link href={`/admin/members/${r.member_id}`} className="font-medium hover:underline">
                  {r.member_name}
                </Link>
                <span className="ml-2 text-xs text-muted-foreground">{r.title}</span>
              </span>
              <Badge variant="secondary" className={r.left_count ? AMBER : RED}>
                {r.left_count ? `${r.left_count}회 남음` : "남은 횟수 없음"}
              </Badge>
              {r.unpaid > 0 && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {from(r)}차감 없는 일정 {r.unpaid}개
                </span>
              )}
              {r.next_class_id && (
                <Link href={`/admin/classes/${r.next_class_id}`} className="text-xs font-medium underline underline-offset-4">
                  다음 일정
                </Link>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// 일정 상세의 주의 안내: 이 일정의 반복이 곧 끝나는 PT일 때만
export async function PtEndingNote({ supabase, gymId, scheduleId }: { supabase: Supabase; gymId: string; scheduleId: string }) {
  const r = (await load(supabase, gymId)).find((x) => x.schedule_id === scheduleId);
  if (!r) return null;
  return (
    <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
      <Link href={`/admin/members/${r.member_id}`} className="font-medium underline underline-offset-4">
        {r.member_name}
      </Link>{" "}
      회원의 {r.left_count ? `PT 횟수가 ${r.left_count}회 남았습니다` : "남은 PT 횟수가 없습니다"}.
      {r.unpaid > 0 && ` ${from(r)}일정 ${r.unpaid}개가 이용권 없이(차감 없음) 잡혀 있습니다.`} 재등록하면 회원 화면에서 이용권을 발급해 주세요. 차감 없던 앞으로의 일정에
      자동으로 붙습니다. 그만두면 아래 ‘반복 끝내기’를 눌러 주세요.
    </p>
  );
}
