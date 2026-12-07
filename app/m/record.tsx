import type { Supabase } from "@/lib/supabase/server";
import { passState, usageLine, type Pass, type PassUsage } from "@/lib/membership";
import { fmt, kstDay } from "@/lib/time";
import { PASS_TONE, fmtDay, passLabel } from "@/app/admin/members/status";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CanceledBadge } from "@/app/admin/classes/class-fields";

export type RecordPass = Pass & PassUsage & { name: string; allows_entry: boolean };
type MemberRecord = {
  passes: RecordPass[];
  checkins: string[];
  month_checkins: number;
  classes: { id: string; title: string; starts_at: string; canceled: boolean; attended: boolean }[];
  month_classes: number;
  month_attended: number;
};

// 회원 "내 기록": 이용권, 지난 수업 참석, 최근 출석. PRD: docs/wiki/prd-member-app.md M4
export async function MyRecord({ supabase, gymId, holdSince }: { supabase: Supabase; gymId: string; holdSince: string | null }) {
  const { data, error } = await supabase.rpc("member_record", { p_gym_id: gymId });
  if (error) throw error;
  const r = data as MemberRecord;
  const today = kstDay();
  const pass = passState(r.passes, today);
  // 배지(passLabel)는 이어지는 이용권까지 합친 종료일이라, 이름 옆에는 각 이용권의 기간을 따로 보여 준다
  const current = r.passes.find((p) => p.starts_on <= today && today <= p.ends_on);
  const next = r.passes.filter((p) => p.starts_on > today).sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
  const last = r.passes[0]; // 가장 늦게 끝나는 이용권 (만료 상태면 마지막 이용권)
  const span = (p: Pass) => `${fmtDay(p.starts_on)} ~ ${fmtDay(p.ends_on)}`;
  const when = (iso: string) => fmt(iso, { month: "numeric", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" });

  return (
    <>
      <Card size="sm">
        <CardContent className="space-y-1">
        <h2 className="text-xs font-medium text-muted-foreground">이용권</h2>
        {/* 홀딩 중에는 날짜가 해제 때 밀리므로(end_hold) 지금 날짜로 계산한 만료·임박 배지를 보이지 않는다 */}
        <p>
          {holdSince ? (
            <Badge variant="secondary" className={PASS_TONE.soon}>홀딩 중</Badge>
          ) : (
            <Badge variant="secondary" className={PASS_TONE[pass.state]}>{passLabel(pass)}</Badge>
          )}
        </p>
        <ul className="space-y-0.5 text-sm">
          {/* 지금 쓰는 이용권은 모두 (헬스 + PT처럼 여러 개일 수 있다), 횟수가 있으면 사용 · 남은 횟수 */}
          {r.passes
            .filter((p) => p.starts_on <= today && today <= p.ends_on)
            .map((p, i) => (
              <li key={i}>
                <span className="font-medium">{p.name}</span> <span className="text-muted-foreground tabular-nums">{span(p)}</span>
                {usageLine(p) && <span className="block text-xs text-muted-foreground tabular-nums">{usageLine(p)}</span>}
              </li>
            ))}
          {next && (
            <li>
              <span className="text-muted-foreground">{current ? "다음 " : ""}</span>
              <span className="font-medium">{next.name}</span> <span className="text-muted-foreground tabular-nums">{fmtDay(next.starts_on)}부터</span>
            </li>
          )}
          {!current && !next && last && (
            <li>
              <span className="font-medium">{last.name}</span>{" "}
              <span className="text-muted-foreground tabular-nums">{holdSince ? span(last) : `${fmtDay(last.ends_on)}에 끝났습니다`}</span>
            </li>
          )}
        </ul>
        {holdSince ? (
          <p className="text-xs text-muted-foreground">날짜는 홀딩을 해제할 때 홀딩한 기간만큼 뒤로 밀립니다.</p>
        ) : (
          (pass.state === "expired" || pass.state === "none") && <p className="text-xs text-muted-foreground">이용권은 데스크에서 등록할 수 있습니다.</p>
        )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardContent className="space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-medium text-muted-foreground">수업 기록</h2>
          {r.month_classes > 0 && (
            <p className="text-xs text-muted-foreground tabular-nums">
              최근 30일 참석 {r.month_attended}/{r.month_classes}회
            </p>
          )}
        </div>
        {r.classes.length ? (
          <ul className="divide-y">
            {r.classes.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-36 shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">{when(c.starts_at)}</span>
                <span className={`min-w-0 flex-1 truncate ${c.canceled ? "text-muted-foreground line-through" : "font-medium"}`}>{c.title}</span>
                {/* 참석 표시는 직원이 한다: 표시가 없다고 불참으로 단정하지 않는다 */}
                {c.canceled ? <CanceledBadge /> : c.attended && (
                  <span className="shrink-0 text-xs text-emerald-700 dark:text-emerald-400">
                    참석 <span aria-hidden>✓</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-1 text-sm text-muted-foreground">지난 수업이 없습니다.</p>
        )}
        {r.classes.length === 20 && <p className="text-xs text-muted-foreground">최근 수업 20개까지 보여 줍니다.</p>}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardContent className="space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-medium text-muted-foreground">출석</h2>
          <p className="text-xs text-muted-foreground tabular-nums">최근 30일 {r.month_checkins}회</p>
        </div>
        {r.checkins.length ? (
          <ul className="divide-y text-sm tabular-nums">
            {r.checkins.map((t, i) => (
              <li key={`${i}-${t}`} className="py-1.5">
                {when(t)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-1 text-sm text-muted-foreground">출석 기록이 없습니다.</p>
        )}
        {r.checkins.length === 30 && <p className="text-xs text-muted-foreground">최근 출석 30건까지 보여 줍니다.</p>}
        </CardContent>
      </Card>
    </>
  );
}
