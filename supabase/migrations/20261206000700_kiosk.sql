-- 역할 분리 + 초대 코드 + 키오스크 출석. PRD: docs/wiki/prd-member-app.md M1.
-- 키오스크 계정은 gym_staff(role='kiosk')로 체육관에 속하지만 업무 테이블은 못 읽고 RPC 두 개(kiosk_find, kiosk_check_in)만 쓴다.

-- 1) 역할 ---------------------------------------------------------------
alter table public.gym_staff drop constraint gym_staff_role_check;
alter table public.gym_staff add constraint gym_staff_role_check check (role in ('owner', 'staff', 'kiosk'));

-- 2) 업무 테이블 RLS를 owner/staff만으로 좁힌다 (지금까지는 소속만 봐서 키오스크도 전부 읽을 수 있게 된다).
-- gyms(이름)와 gym_staff(내 행)는 키오스크도 읽어야 화면을 고를 수 있으므로 그대로 둔다.
drop policy "staff all" on public.members;
drop policy "staff all" on public.attendances;
drop policy "staff all" on public.classes;
drop policy "staff all" on public.class_bookings;
drop policy "staff all" on public.memberships;
create policy "staff all" on public.members for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
create policy "staff all" on public.attendances for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
create policy "staff all" on public.classes for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
create policy "staff all" on public.class_bookings for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
create policy "staff all" on public.memberships for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));

-- 3) 초대 코드: owner가 발급 → 새 계정이 코드를 입력해 직원 또는 키오스크로 합류. 24시간, 1회용.
create table public.gym_invites (
  code text primary key,
  gym_id uuid not null references public.gyms on delete cascade,
  role text not null check (role in ('staff', 'kiosk')),
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  used_at timestamptz,
  used_by uuid references auth.users on delete set null
);
create index on public.gym_invites (gym_id, created_at desc);
alter table public.gym_invites enable row level security;
-- 목록 보기·지우기(발급 취소)만 테이블로, 발급·사용은 RPC로
create policy "owner read" on public.gym_invites for select to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role = 'owner'));
create policy "owner delete" on public.gym_invites for delete to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role = 'owner'));
revoke all on public.gym_invites from anon, authenticated;
grant select, delete on public.gym_invites to authenticated;

-- 호출자가 owner인 체육관 (shortcut: 여러 곳이면 첫 번째. requireGym과 같은 가정)
create function public.my_owner_gym() returns uuid
language sql stable security definer set search_path = '' as $$
  select gym_id from public.gym_staff where user_id = auth.uid() and role = 'owner' order by created_at limit 1
$$;

-- 8자리, 헷갈리는 0/O/1/I를 뺀 32자 알파벳. 32는 256의 약수라 바이트 % 32에 치우침이 없다.
-- gen_random_uuid()의 무작위 바이트를 쓴다 (버전·변형 비트가 있는 6, 8번 바이트는 피함). 32^8 ≈ 1조.
create function public.create_invite(p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.my_owner_gym();
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  pos constant int[] := array[0, 1, 2, 3, 4, 5, 10, 11];
  b bytea;
  c text;
begin
  if gym is null then
    raise exception 'owner만 초대 코드를 만들 수 있습니다' using errcode = '42501';
  end if;
  loop
    b := uuid_send(gen_random_uuid());
    c := '';
    for i in 1..8 loop
      c := c || substr(alphabet, get_byte(b, pos[i]) % 32 + 1, 1);
    end loop;
    insert into public.gym_invites (code, gym_id, role, created_by) values (c, gym, p_role, auth.uid())
    on conflict (code) do nothing;
    exit when found;
  end loop;
  return c;
end $$;

-- 코드 대입 방지: 틀린 코드는 계정마다 1시간에 10번까지. 기록이 롤백되지 않도록 실패는 예외 대신 코드로 돌려준다.
create table public.invite_attempts (
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now()
);
create index on public.invite_attempts (user_id, at);
alter table public.invite_attempts enable row level security; -- 정책 없음: RPC 안에서만 쓴다
revoke all on public.invite_attempts from anon, authenticated;

-- 체육관에 아직 속하지 않은 계정만 사용 가능 (앱은 첫 소속만 보므로, 키오스크는 새 계정으로 만든다).
-- 성공하면 역할('staff'/'kiosk'), 실패하면 에러 코드: INV01 없음·만료·사용됨, INV02 이미 소속, INV03 시도 초과.
create function public.redeem_invite(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  inv public.gym_invites;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  -- 같은 계정의 동시 사용을 줄 세운다 (두 체육관에 동시에 합류하는 것 방지)
  perform pg_advisory_xact_lock(hashtext('redeem_invite:' || auth.uid()::text));
  -- 소속 확인을 코드 조회보다 먼저: 이미 소속된 계정으로 코드 유효성을 떠보지 못하게
  if exists (select 1 from public.gym_staff where user_id = auth.uid()) then
    return 'INV02';
  end if;
  if (select count(*) from public.invite_attempts where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    return 'INV03';
  end if;
  select * into inv from public.gym_invites
  where code = upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g')) and used_at is null and expires_at > now()
  for update;
  if not found then
    insert into public.invite_attempts (user_id) values (auth.uid());
    return 'INV01';
  end if;
  insert into public.gym_staff (gym_id, user_id, role) values (inv.gym_id, auth.uid(), inv.role);
  update public.gym_invites set used_at = now(), used_by = auth.uid() where code = inv.code;
  return inv.role;
end $$;

-- 키오스크 계정은 체육관을 만들 수 없다 (온보딩 화면 가드와 별개로 DB에서도)
create or replace function public.create_gym(gym_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if exists (select 1 from public.gym_staff where user_id = auth.uid() and role = 'kiosk') then
    raise exception '키오스크 계정은 체육관을 만들 수 없습니다' using errcode = '42501';
  end if;
  insert into public.gyms (name) values (gym_name) returning id into new_id;
  insert into public.gym_staff (gym_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;

-- owner용 직원·키오스크 목록 (gym_staff 정책은 내 행만 보이므로 여기서 이메일과 함께)
create function public.gym_staff_list() returns table (user_id uuid, email text, role text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.user_id, u.email::text, s.role, s.created_at
  from public.gym_staff s left join auth.users u on u.id = s.user_id
  where s.gym_id = public.my_owner_gym()
  order by s.created_at
$$;

-- owner가 직원·키오스크 해제 (태블릿 분실 등). owner는 해제할 수 없다.
create function public.remove_gym_staff(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.my_owner_gym();
begin
  if gym is null then
    raise exception 'owner만 해제할 수 있습니다' using errcode = '42501';
  end if;
  delete from public.gym_staff where gym_id = gym and user_id = p_user_id and role <> 'owner';
end $$;

-- 4) 키오스크 --------------------------------------------------------------
create index on public.members (gym_id, right(phone, 4));

create function public.my_kiosk_gym() returns uuid
language sql stable security definer set search_path = '' as $$
  select gym_id from public.gym_staff where user_id = auth.uid() and role = 'kiosk' order by created_at limit 1
$$;

-- 이름 가운데를 가린다: 김민수 → 김*수, 남궁민수 → 남**수, 김민 → 김*
create function public.mask_name(n text) returns text
language sql immutable set search_path = '' as $$
  select case
    when char_length(trim(n)) <= 1 then '*'
    when char_length(trim(n)) = 2 then left(trim(n), 1) || '*'
    else left(trim(n), 1) || repeat('*', char_length(trim(n)) - 2) || right(trim(n), 1)
  end
$$;

-- 전화번호 뒷자리 4자리 → 후보(회원 id, 가린 이름). 전화번호·실명은 내보내지 않는다.
-- shortcut: 후보 토큰 = 회원 id. 키오스크는 어차피 뒷자리로 같은 회원을 찾을 수 있어 노출 범위가 같다.
create function public.kiosk_find(p_last4 text) returns table (member_id uuid, masked_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  gym uuid := public.my_kiosk_gym();
begin
  if gym is null then
    raise exception '키오스크 계정이 아닙니다' using errcode = '42501';
  end if;
  if p_last4 is null or p_last4 !~ '^\d{4}$' then
    raise exception '숫자 4자리를 입력해 주세요' using errcode = 'KSK01';
  end if;
  return query
    select m.id, public.mask_name(m.name)
    from public.members m
    where m.gym_id = gym and right(m.phone, 4) = p_last4
    order by m.name, m.id
    limit 20;
end $$;

-- 출석. 오늘(KST) 이미 출석했으면 새로 만들지 않고 'already'. 정지·만료 회원은 출석 트리거가 MEM01로 거부.
create function public.kiosk_check_in(p_member_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.my_kiosk_gym();
  day_start timestamptz := ((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul';
begin
  if gym is null then
    raise exception '키오스크 계정이 아닙니다' using errcode = '42501';
  end if;
  -- 회원 행을 잠가 두 번 연달아 눌러도 출석이 1건만 생긴다
  perform 1 from public.members where id = p_member_id and gym_id = gym for update;
  if not found then
    raise exception '회원을 찾을 수 없습니다' using errcode = 'KSK02';
  end if;
  if exists (
    select 1 from public.attendances
    where gym_id = gym and member_id = p_member_id and checked_in_at >= day_start and checked_in_at < day_start + interval '1 day'
  ) then
    return 'already';
  end if;
  insert into public.attendances (gym_id, member_id) values (gym, p_member_id);
  return 'checked_in';
end $$;

revoke all on function public.my_owner_gym() from public, anon, authenticated;
revoke all on function public.my_kiosk_gym() from public, anon, authenticated;
revoke all on function public.mask_name(text) from public, anon, authenticated;
revoke all on function public.create_invite(text) from public, anon;
revoke all on function public.redeem_invite(text) from public, anon;
revoke all on function public.gym_staff_list() from public, anon;
revoke all on function public.remove_gym_staff(uuid) from public, anon;
revoke all on function public.kiosk_find(text) from public, anon;
revoke all on function public.kiosk_check_in(uuid) from public, anon;
grant execute on function public.create_invite(text) to authenticated;
grant execute on function public.redeem_invite(text) to authenticated;
grant execute on function public.gym_staff_list() to authenticated;
grant execute on function public.remove_gym_staff(uuid) to authenticated;
grant execute on function public.kiosk_find(text) to authenticated;
grant execute on function public.kiosk_check_in(uuid) to authenticated;
