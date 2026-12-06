import type { Supabase } from "@/lib/supabase/server";
import { passState, type Pass } from "@/lib/membership";
import { fmt, kstDay } from "@/lib/time";
import { PASS_TONE, fmtDay, passLabel } from "@/app/(app)/members/status";
import { CanceledBadge } from "@/app/(app)/classes/class-fields";

type MemberRecord = {
  passes: (Pass & { name: string })[];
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
      <section className="card space-y-1">
        <h2 className="text-xs font-medium text-neutral-500">이용권</h2>
        {/* 홀딩 중에는 날짜가 해제 때 밀리므로(end_hold) 지금 날짜로 계산한 만료·임박 배지를 보이지 않는다 */}
        <p>
          {holdSince ? (
            <span className={`badge ${PASS_TONE.soon}`}>홀딩 중</span>
          ) : (
            <span className={`badge ${PASS_TONE[pass.state]}`}>{passLabel(pass)}</span>
          )}
        </p>
        <ul className="space-y-0.5 text-sm">
          {current && (
            <li>
              <span className="font-medium">{current.name}</span> <span className="text-neutral-500 tabular-nums">{span(current)}</span>
            </li>
          )}
          {next && (
            <li>
              <span className="text-neutral-500">{current ? "다음 " : ""}</span>
              <span className="font-medium">{next.name}</span> <span className="text-neutral-500 tabular-nums">{fmtDay(next.starts_on)}부터</span>
            </li>
          )}
          {!current && !next && last && (
            <li>
              <span className="font-medium">{last.name}</span>{" "}
              <span className="text-neutral-500 tabular-nums">{holdSince ? span(last) : `${fmtDay(last.ends_on)}에 끝났습니다`}</span>
            </li>
          )}
        </ul>
        {holdSince ? (
          <p className="text-xs text-neutral-500">날짜는 홀딩을 해제할 때 홀딩한 기간만큼 뒤로 밀립니다.</p>
        ) : (
          (pass.state === "expired" || pass.state === "none") && <p className="text-xs text-neutral-500">이용권은 데스크에서 등록할 수 있습니다.</p>
        )}
      </section>

      <section className="card space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-medium text-neutral-500">수업 기록</h2>
          {r.month_classes > 0 && (
            <p className="text-xs text-neutral-500 tabular-nums">
              최근 30일 참석 {r.month_attended}/{r.month_classes}회
            </p>
          )}
        </div>
        {r.classes.length ? (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {r.classes.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-36 shrink-0 whitespace-nowrap text-neutral-500 tabular-nums">{when(c.starts_at)}</span>
                <span className={`min-w-0 flex-1 truncate ${c.canceled ? "text-neutral-500 line-through" : "font-medium"}`}>{c.title}</span>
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
          <p className="py-1 text-sm text-neutral-500">지난 수업이 없습니다.</p>
        )}
        {r.classes.length === 20 && <p className="text-xs text-neutral-500">최근 수업 20개까지 보여 줍니다.</p>}
      </section>

      <section className="card space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-medium text-neutral-500">출석</h2>
          <p className="text-xs text-neutral-500 tabular-nums">최근 30일 {r.month_checkins}회</p>
        </div>
        {r.checkins.length ? (
          <ul className="divide-y divide-neutral-200 text-sm tabular-nums dark:divide-neutral-800">
            {r.checkins.map((t, i) => (
              <li key={`${i}-${t}`} className="py-1.5">
                {when(t)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-1 text-sm text-neutral-500">출석 기록이 없습니다.</p>
        )}
        {r.checkins.length === 30 && <p className="text-xs text-neutral-500">최근 출석 30건까지 보여 줍니다.</p>}
      </section>
    </>
  );
}
