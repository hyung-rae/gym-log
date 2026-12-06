-- 키오스크 B안: 태블릿(익명 계정)이 연결 코드를 띄우고, 대표가 관리 화면에서 코드 + 기기 이름으로 승인한다.
-- 코드는 10분짜리이고 기기마다 하나. 새어 나가도 그 태블릿을 대표 체육관에 붙일 뿐이라 남의 기기를 연결할 수 없다.

alter table public.gym_staff
  add column name text check (char_length(btrim(name)) between 1 and 40), -- 기기 이름 · (나중에) 직원 이름
  add column last_seen_at timestamptz; -- 키오스크 마지막 출석 시각 (출석 기록엔 기기가 남지 않는다)

create table public.kiosk_pairings (
  code text primary key,
  user_id uuid not null unique references auth.users on delete cascade,
  expires_at timestamptz not null
);
alter table public.kiosk_pairings enable row level security;
revoke all on public.kiosk_pairings from anon, authenticated; -- RPC로만

-- 태블릿: 연결 코드 요청. 부를 때마다 이 기기의 이전 코드를 지우고 새 코드(10분)를 만든다
create function public.kiosk_request_pairing() returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  c text;
  e timestamptz := now() + interval '10 minutes';
begin
  if not public.is_anonymous_account() then
    raise exception '키오스크 기기(익명 계정)만 요청할 수 있습니다' using errcode = '42501';
  end if;
  if exists (select 1 from public.gym_staff s where s.user_id = auth.uid()) then
    raise exception '이미 연결된 기기입니다' using errcode = 'KSK06';
  end if;
  perform pg_advisory_xact_lock(hashtext('kiosk_pairing:' || auth.uid()::text));
  delete from public.kiosk_pairings p where p.user_id = auth.uid() or p.expires_at < now();
  loop
    c := public.random_code();
    begin
      insert into public.kiosk_pairings values (c, auth.uid(), e);
      exit;
    exception when unique_violation then null; -- 다른 기기 코드와 겹치면 다시 뽑는다
    end;
  end loop;
  return query select c, e;
end $$;

-- 대표: 코드 + 기기 이름으로 승인. 틀린 시도 기록이 롤백되지 않게 실패는 예외가 아니라 코드로 돌려준다
-- KSK07 없음·만료, KSK08 1시간 10번 초과
create function public.approve_kiosk(p_code text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.my_owner_gym();
  pr public.kiosk_pairings;
begin
  if gym is null then
    raise exception 'owner만 승인할 수 있습니다' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('approve_kiosk:' || auth.uid()::text));
  if (select count(*) from public.invite_attempts a where a.user_id = auth.uid() and a.at > now() - interval '1 hour') >= 10 then
    return 'KSK08';
  end if;
  delete from public.kiosk_pairings p
  where p.code = upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g')) and p.expires_at > now()
  returning * into pr;
  if pr.code is null then
    insert into public.invite_attempts (user_id) values (auth.uid());
    return 'KSK07';
  end if;
  insert into public.gym_staff (gym_id, user_id, role, name) values (gym, pr.user_id, 'kiosk', btrim(coalesce(p_name, '')));
  return 'ok';
end $$;

-- 대표: 키오스크(나중엔 직원) 이름 변경. 빈 이름은 check 제약이 거부한다(23514)
create function public.rename_gym_staff(p_user_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.my_owner_gym();
begin
  if gym is null then
    raise exception 'owner만 바꿀 수 있습니다' using errcode = '42501';
  end if;
  update public.gym_staff set name = btrim(coalesce(p_name, ''))
  where gym_id = gym and user_id = p_user_id and role <> 'owner';
end $$;

-- 목록에 이름 · 마지막 출석 추가 (반환 형태가 바뀌어 다시 만든다)
drop function public.gym_staff_list();
create function public.gym_staff_list()
returns table (user_id uuid, email text, role text, name text, last_seen_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.user_id, u.email::text, s.role, s.name, s.last_seen_at, s.created_at
  from public.gym_staff s left join auth.users u on u.id = s.user_id
  where s.gym_id = public.my_owner_gym()
  order by s.created_at
$$;

-- 출석하면 기기의 마지막 출석 시각을 남긴다 (나머지는 20261206001000과 같다)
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
  update public.gym_staff set last_seen_at = now() where gym_id = gym and user_id = auth.uid();
  return 'checked_in';
end $$;

-- 태블릿의 "연결 끊기"는 없앤다 (입구의 회원이 누를 수 있었다). 해제는 대표가 remove_gym_staff로
drop function public.leave_kiosk();

revoke all on function public.kiosk_request_pairing() from public, anon;
revoke all on function public.approve_kiosk(text, text) from public, anon;
revoke all on function public.rename_gym_staff(uuid, text) from public, anon;
revoke all on function public.gym_staff_list() from public, anon;
