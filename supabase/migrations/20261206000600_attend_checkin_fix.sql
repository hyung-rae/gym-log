-- 참석→출석 보완 (20261206000500 리뷰):
-- 1) 시작 전 수업에 참석을 켜면 미래 시각 출석이 생겨 "오늘 출석"에 잡혔다 → 시작 전이면 출석을 만들지 않는다.
-- 2) 처음부터 attended=true로 넣은 예약(에이전트·SQL)도 같은 규칙을 탄다.
create or replace function public.attend_to_checkin() returns trigger
language plpgsql set search_path = '' as $$
declare
  starts timestamptz;
  day_start timestamptz;
begin
  if new.attended and (tg_op = 'INSERT' or not old.attended) then
    select starts_at into starts from public.classes where id = new.class_id;
    if starts > now() then
      return new; -- 참석 표시는 남기되 출석은 만들지 않는다
    end if;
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

drop trigger class_bookings_attend_checkin on public.class_bookings;
create trigger class_bookings_attend_checkin after insert or update of attended on public.class_bookings
for each row execute function public.attend_to_checkin();
