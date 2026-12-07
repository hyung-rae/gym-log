-- 홀딩은 시작일에 유효한 이용권 모두에 건다 (2026-12-07 결정).
-- 전에는 먼저 시작한 이용권 하나만 연장해서, 헬스 + PT처럼 이용권을 같이 쓰는 회원은 나머지 이용권의 멈춘 일수를 잃었다.
-- 홀딩 기록(membership_holds)이 이용권마다 하나씩 생기고, 해제하면 모두 닫히며 각 이용권 종료일이 멈춘 일수만큼 미뤄진다.
-- 홀딩 시작일 뒤에 시작하는 이용권(재등록)은 전처럼 통째로 밀린다. 이미 열려 있던 홀딩(이용권 하나)은 그대로 해제된다.

-- 20261206002000 본문, 유효한 이용권 하나 → 모두
create or replace function public.start_hold(p_member_id uuid, p_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.is_member_staff(p_member_id);
  d date := coalesce(p_on, public.kst_today());
  st text;
begin
  if gym is null then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  -- 회원 행을 잠가 동시에 두 번 눌러도 홀딩이 한 번만 생긴다
  select status into st from public.members where id = p_member_id for update;
  if (public.open_hold(p_member_id)).id is not null then
    raise exception '이미 홀딩 중입니다' using errcode = 'HLD02';
  end if;
  if st <> 'active' then
    raise exception '활성 회원만 홀딩할 수 있습니다' using errcode = 'HLD03';
  end if;
  if d > public.kst_today() then
    raise exception '홀딩 시작일은 오늘이나 지난 날짜여야 합니다' using errcode = 'HLD04';
  end if;
  insert into public.membership_holds (gym_id, membership_id, starts_on)
  select gym, id, d from public.memberships
  where member_id = p_member_id and starts_on <= d and ends_on >= d;
  if not found then
    raise exception '홀딩 시작일에 유효한 이용권이 없습니다' using errcode = 'HLD01';
  end if;
  update public.members set status = 'paused' where id = p_member_id;
  return (public.open_hold(p_member_id)).id;
end $$;

-- 20261206002000 본문, 열린 홀딩을 모두 닫고 그 이용권들을 연장
create or replace function public.end_hold(p_member_id uuid, p_on date) returns int
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(p_on, public.kst_today());
  h public.membership_holds;
  days int;
begin
  if public.is_member_staff(p_member_id) is null then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  perform 1 from public.members where id = p_member_id for update;
  h := public.open_hold(p_member_id); -- 열린 홀딩은 모두 같은 날 시작했다
  if h.id is null then
    raise exception '홀딩 중이 아닙니다' using errcode = 'HLD05';
  end if;
  if d < h.starts_on or d > public.kst_today() then
    raise exception '해제일은 홀딩 시작일부터 오늘 사이여야 합니다' using errcode = 'HLD06';
  end if;
  days := d - h.starts_on;
  with closed as (
    update public.membership_holds mh set ends_on = d
    from public.memberships ms
    where ms.id = mh.membership_id and ms.member_id = p_member_id and mh.ends_on is null
    returning mh.membership_id
  )
  update public.memberships set ends_on = ends_on + days where id in (select membership_id from closed);
  -- 홀딩 시작일 뒤에 시작하는 이용권(홀딩이 걸리지 않은 재등록)은 통째로 민다
  update public.memberships set starts_on = starts_on + days, ends_on = ends_on + days
  where member_id = p_member_id and starts_on > h.starts_on;
  update public.members set status = 'active' where id = p_member_id and status = 'paused';
  return days;
end $$;
