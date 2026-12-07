-- 출석 → 수업 참석 자동 표시 (prd-classes F6 개정, 2026-12-07).
-- 출석 시각이 [수업 시작 30분 전, 수업 끝) 안이면 그 회원의 예약을 참석으로 바꾼다. 휴강 수업은 건너뛴다.
-- 참석 카드가 "예약자 중 지금 와 있는 사람" 현황이 된다. 직원의 수동 참석 체크·해제는 그대로.
-- 출석은 하루 1건이라, 오늘 이미 출석한 회원이 키오스크를 다시 누르면(already) 그 시각으로 한 번 더 맞춘다.
create function public.attend_booked_classes(p_gym uuid, p_member uuid, p_at timestamptz) returns void
language sql security definer set search_path = '' as $$
  update public.class_bookings b set attended = true
  from public.classes c
  where c.id = b.class_id and b.gym_id = p_gym and b.member_id = p_member
    and not b.attended and c.canceled_at is null
    and p_at >= c.starts_at - interval '30 minutes'
    and p_at < c.starts_at + make_interval(mins => c.duration_min);
$$;
revoke all on function public.attend_booked_classes(uuid, uuid, timestamptz) from public, anon, authenticated;

-- 참석 → 출석 트리거(attend_to_checkin)가 되돌아 돌지만, 이 출석이 이미 그날 출석이라 새로 만들지 않는다
create function public.checkin_to_attend() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.attend_booked_classes(new.gym_id, new.member_id, new.checked_in_at);
  return new;
end $$;

create trigger attendances_attend_classes after insert on public.attendances
for each row execute function public.checkin_to_attend();

-- 20261206144000 본문 + already일 때 참석 맞추기
create or replace function public.kiosk_check_in(p_member_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.my_kiosk_gym();
  day_start timestamptz := ((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul';
  st text;
begin
  if gym is null then
    raise exception '키오스크 계정이 아닙니다' using errcode = '42501';
  end if;
  -- 회원 행을 잠가 두 번 연달아 눌러도 출석이 1건만 생긴다
  select status into st from public.members where id = p_member_id and gym_id = gym for update;
  if not found then
    raise exception '회원을 찾을 수 없습니다' using errcode = 'KSK02';
  end if;
  if exists (
    select 1 from public.attendances
    where gym_id = gym and member_id = p_member_id and checked_in_at >= day_start and checked_in_at < day_start + interval '1 day'
  ) then
    perform public.attend_booked_classes(gym, p_member_id, now()); -- 아침 운동 후 저녁 수업에 다시 온 경우
    return 'already';
  end if;
  -- 상태를 이용권보다 먼저: 정지·탈퇴 회원은 이용권이 있어도 MEM01 (출석 트리거와 같은 코드)
  if st <> 'active' then
    raise exception '활성 회원만 출석할 수 있습니다' using errcode = 'MEM01';
  end if;
  if not public.has_valid_pass(p_member_id) then
    raise exception '유효한 이용권이 없습니다' using errcode = 'MEM03';
  end if;
  insert into public.attendances (gym_id, member_id) values (gym, p_member_id);
  update public.gym_staff set last_seen_at = now() where gym_id = gym and user_id = auth.uid();
  return 'checked_in';
end $$;
