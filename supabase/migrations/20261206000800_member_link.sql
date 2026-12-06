-- 회원 로그인(카카오) ↔ 체육관 회원 기록 연결. PRD: docs/wiki/prd-member-app.md M2.
-- 직원이 회원 상세에서 연결 코드 발급 → 회원이 카카오로 로그인 후 코드 입력 → members.user_id 연결.
-- 회원 계정은 gym_staff 행이 없으므로 업무 테이블 RLS를 통과하지 못한다. 자기 정보는 RPC로만 본다.

alter table public.members add column user_id uuid references auth.users on delete set null;
alter table public.members add constraint members_gym_user_key unique (gym_id, user_id);

-- members는 직원에게 update가 열려 있으므로, user_id는 아래 RPC(security definer = 소유자 권한)로만 바뀌게 막는다.
-- 직원이 아무 계정이나 회원에 직접 연결하는 것 방지
create function public.guard_member_user_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and (tg_op = 'INSERT' and new.user_id is not null
          or tg_op = 'UPDATE' and (new.user_id is distinct from old.user_id
                                   -- 연결된 회원을 다른 체육관으로 옮기면 연결도 따라가므로 막는다
                                   or old.user_id is not null and new.gym_id is distinct from old.gym_id)) then
    raise exception '회원 연결은 연결 코드로만 할 수 있습니다' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger members_guard_user_id before insert or update of user_id, gym_id on public.members
for each row execute function public.guard_member_user_id();

-- 연결 코드: 회원마다 사용 가능한 코드 1개, 24시간, 1회용
create table public.member_link_codes (
  code text primary key,
  gym_id uuid not null,
  member_id uuid not null,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  used_at timestamptz,
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index on public.member_link_codes (gym_id, member_id);
alter table public.member_link_codes enable row level security;
create policy "staff read" on public.member_link_codes for select to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
revoke all on public.member_link_codes from anon, authenticated;
grant select on public.member_link_codes to authenticated;

-- 8자리, 0/O/1/I 제외 32자 (create_invite와 같은 방식: uuid의 무작위 바이트 % 32, 치우침 없음)
create function public.random_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  pos constant int[] := array[0, 1, 2, 3, 4, 5, 10, 11];
  b bytea := uuid_send(gen_random_uuid());
  c text := '';
begin
  for i in 1..8 loop
    c := c || substr(alphabet, get_byte(b, pos[i]) % 32 + 1, 1);
  end loop;
  return c;
end $$;

-- 호출자가 그 회원 체육관의 owner/staff인지
create function public.is_member_staff(p_member_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.gym_id from public.members m
  join public.gym_staff s on s.gym_id = m.gym_id and s.user_id = auth.uid() and s.role in ('owner', 'staff')
  where m.id = p_member_id
$$;

-- 직원이 연결 코드 발급. 이전에 쓰지 않은 코드는 지운다 (회원마다 1개)
create function public.create_link_code(p_member_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.is_member_staff(p_member_id);
  c text;
begin
  if gym is null then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  -- 회원 행을 잠가 동시 발급에도 사용 가능한 코드가 1개만 남게. 이미 연결된 회원은 발급하지 않는다
  perform 1 from public.members where id = p_member_id and user_id is null for update;
  if not found then
    raise exception '이미 연결된 회원입니다' using errcode = 'LNK02';
  end if;
  delete from public.member_link_codes where member_id = p_member_id and used_at is null;
  loop
    c := public.random_code();
    insert into public.member_link_codes (code, gym_id, member_id, created_by) values (c, gym, p_member_id, auth.uid())
    on conflict (code) do nothing;
    exit when found;
  end loop;
  return c;
end $$;

-- 회원이 코드 입력. 실패는 예외 대신 코드로 돌려준다 (틀린 시도 기록이 롤백되지 않게, redeem_invite와 같음):
-- 'ok' 연결됨, LNK01 없음·만료·사용됨, LNK02 이미 연결됨(그 회원 또는 이 계정이 그 체육관에서), LNK03 시도 초과, LNK04 회원(카카오) 계정이 아니거나 직원·키오스크
create function public.redeem_link_code(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  lc public.member_link_codes;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('redeem_link_code:' || auth.uid()::text));
  if not public.is_kakao_account() or exists (select 1 from public.gym_staff where user_id = auth.uid()) then
    return 'LNK04';
  end if;
  -- 시도 기록은 초대 코드와 같은 표를 쓴다: 어느 코드든 틀린 횟수를 합쳐 1시간 10회
  if (select count(*) from public.invite_attempts where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    return 'LNK03';
  end if;
  select * into lc from public.member_link_codes
  where code = upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g')) and used_at is null and expires_at > now()
  for update;
  if not found then
    insert into public.invite_attempts (user_id) values (auth.uid());
    return 'LNK01';
  end if;
  -- 회원 행을 잠가 두 계정이 같은 회원에 동시에 연결되지 않게
  perform 1 from public.members where id = lc.member_id for update;
  if exists (select 1 from public.members where id = lc.member_id and user_id is not null)
     or exists (select 1 from public.members where gym_id = lc.gym_id and user_id = auth.uid()) then
    return 'LNK02';
  end if;
  update public.members set user_id = auth.uid() where id = lc.member_id;
  update public.member_link_codes set used_at = now() where code = lc.code;
  return 'ok';
end $$;

-- 직원이 연결 해제 (휴대폰 분실, 잘못 연결)
create function public.unlink_member(p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_member_staff(p_member_id) is null then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  update public.members set user_id = null where id = p_member_id;
end $$;

-- 회원 본인의 연결 목록 (여러 체육관 가능). 다른 회원 정보는 나오지 않는다
create function public.my_member_links() returns table (gym_id uuid, gym_name text, member_id uuid, name text, status text)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, m.id, m.name, m.status
  from public.members m join public.gyms g on g.id = m.gym_id
  where m.user_id = auth.uid()
  order by g.name, m.id
$$;


-- "회원 계정 = 카카오 계정" 규칙을 DB에서도 (앱의 lib/gym.ts isMemberAccount와 같은 기준).
-- app_metadata는 서버만 쓸 수 있어 위조할 수 없다
create function public.is_kakao_account() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'kakao'
$$;

-- 카카오 계정은 체육관을 만들거나 직원·키오스크로 합류하지 않는다 (20261206000700의 두 함수에 한 줄씩 추가)
create or replace function public.create_gym(gym_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if public.is_kakao_account() then
    raise exception '회원(카카오) 계정은 체육관을 만들 수 없습니다' using errcode = '42501';
  end if;
  if exists (select 1 from public.gym_staff where user_id = auth.uid() and role = 'kiosk') then
    raise exception '키오스크 계정은 체육관을 만들 수 없습니다' using errcode = '42501';
  end if;
  insert into public.gyms (name) values (gym_name) returning id into new_id;
  insert into public.gym_staff (gym_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;

create or replace function public.redeem_invite(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  inv public.gym_invites;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if public.is_kakao_account() then
    raise exception '회원(카카오) 계정은 직원으로 합류할 수 없습니다' using errcode = '42501';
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

revoke all on function public.random_code() from public, anon, authenticated;
revoke all on function public.is_kakao_account() from public, anon, authenticated;
revoke all on function public.is_member_staff(uuid) from public, anon, authenticated;
revoke all on function public.create_link_code(uuid) from public, anon;
revoke all on function public.redeem_link_code(text) from public, anon;
revoke all on function public.unlink_member(uuid) from public, anon;
revoke all on function public.my_member_links() from public, anon;
grant execute on function public.create_link_code(uuid) to authenticated;
grant execute on function public.redeem_link_code(text) to authenticated;
grant execute on function public.unlink_member(uuid) to authenticated;
grant execute on function public.my_member_links() to authenticated;
