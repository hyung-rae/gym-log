-- 키오스크 출석에 이용권 검사 추가. PRD: docs/wiki/prd-members.md §4.1 M-5 (D-2 개정).
-- 지켜보는 직원이 없는 셀프 채널이라 유효 이용권이 없으면 MEM03으로 거부한다. 직원 화면 출석은 막지 않는다.
-- 배포 순서: 이 파일은 활성 회원의 이용권 입력을 마친 뒤 적용한다 (먼저 적용하면 키오스크가 모든 회원을 거부).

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
  return 'checked_in';
end $$;
