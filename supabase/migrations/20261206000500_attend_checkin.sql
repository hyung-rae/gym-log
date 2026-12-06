-- 수업 참석 → 출석 자동 기록. PRD: docs/wiki/prd-classes.md F6 (§8 결정 1).
-- 참석을 켜면, 그 회원의 수업 날짜(KST)에 출석이 없을 때만 출석 1건을 수업 시작 시각으로 만든다.
-- 참석을 꺼도 출석은 지우지 않는다. 정지·만료 회원은 출석 트리거(MEM01)에 걸리므로 출석만 건너뛴다.
-- shortcut: 'Asia/Seoul' 고정 (lib/time.ts와 같은 가정).

create function public.attend_to_checkin() returns trigger
language plpgsql set search_path = '' as $$
declare
  starts timestamptz;
  day_start timestamptz;
begin
  if new.attended and not old.attended then
    select starts_at into starts from public.classes where id = new.class_id;
    day_start := ((starts at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul';
    if exists (select 1 from public.members where id = new.member_id and status = 'active')
       and not exists (
         select 1 from public.attendances
         where gym_id = new.gym_id and member_id = new.member_id
           and checked_in_at >= day_start and checked_in_at < day_start + interval '1 day'
       ) then
      insert into public.attendances (gym_id, member_id, checked_in_at) values (new.gym_id, new.member_id, starts);
    end if;
  end if;
  return new;
end $$;

create trigger class_bookings_attend_checkin after update of attended on public.class_bookings
for each row execute function public.attend_to_checkin();
