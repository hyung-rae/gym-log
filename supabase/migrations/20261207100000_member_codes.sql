-- 회원 가입·추가 방향 전환 (계정 구조 아티팩트 #member-v2, 2026-12-07 확정).
-- 지금까지: 대표가 연결 코드 발급 → 회원이 입력. 계정 없는 회원 기록도 있었다.
-- 이제: 회원(카카오 + 휴대폰 번호)이 앱에서 회원 코드(8자리 · 10분)를 띄우고, 대표가 그 코드로 회원 기록을 만든다.
-- 모든 회원 기록에 계정이 있고, 번호는 계정의 번호(auth.users.phone)를 복사한다. 대표는 번호를 입력 · 수정하지 않는다.
-- 원격 적용 전에 테스트 데이터를 정리한다 (계정 없는 회원 기록이 있으면 아래 not null이 실패한다).

-- 1) 대표 발급 연결 코드 · 연결 해제 제거
drop function public.redeem_link_code(text);
drop function public.create_link_code(uuid);
drop function public.unlink_member(uuid);
drop table public.member_link_codes;

-- 2) 모든 회원 기록에 계정. 계정을 지우려면 회원 기록부터 (체육관 기록이 몰래 사라지지 않게)
alter table public.members alter column user_id set not null;
alter table public.members drop constraint members_user_id_fkey;
alter table public.members add constraint members_user_id_fkey foreign key (user_id) references auth.users on delete restrict;

-- 3) 회원 기록은 add_member_by_code로만 생기고, 계정 · 체육관 · 번호는 직원이 바꾸지 못한다
drop policy "owner insert" on public.members;
create or replace function public.guard_member_user_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and (tg_op = 'INSERT'
          or new.user_id is distinct from old.user_id
          or new.gym_id is distinct from old.gym_id
          or new.phone is distinct from old.phone) then
    raise exception '회원은 회원 코드로만 추가하고, 번호는 회원 계정의 번호를 씁니다' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger members_guard_user_id on public.members;
create trigger members_guard_user_id before insert or update of user_id, gym_id, phone on public.members
for each row execute function public.guard_member_user_id();

-- 계정 번호(E.164 숫자, 예 821012345678)를 회원 기록 형식(01012345678)으로
create function public.local_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case when p ~ '^82' then '0' || substr(p, 3) else nullif(p, '') end
$$;

-- 4) 회원 코드: 계정마다 하나, 10분, 1회용. 키오스크 연결 코드(kiosk_pairings)와 같은 방식
create table public.member_codes (
  code text primary key,
  user_id uuid not null unique references auth.users on delete cascade,
  expires_at timestamptz not null
);
alter table public.member_codes enable row level security;
revoke all on public.member_codes from anon, authenticated; -- RPC로만

-- 회원: 코드 요청. 부를 때마다 이전 코드를 지우고 새 코드. 휴대폰 번호가 있는 카카오 계정만 (MCD04)
create function public.member_request_code() returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  c text;
  e timestamptz := now() + interval '10 minutes';
begin
  if not public.is_kakao_account() or exists (select 1 from public.gym_staff s where s.user_id = auth.uid()) then
    raise exception '회원(카카오) 계정만 회원 코드를 받을 수 있습니다' using errcode = '42501';
  end if;
  if (select nullif(u.phone, '') from auth.users u where u.id = auth.uid()) is null then
    raise exception '휴대폰 번호를 먼저 입력해 주세요' using errcode = 'MCD04';
  end if;
  perform pg_advisory_xact_lock(hashtext('member_code:' || auth.uid()::text));
  delete from public.member_codes m where m.user_id = auth.uid() or m.expires_at < now();
  loop
    c := public.random_code();
    begin
      insert into public.member_codes values (c, auth.uid(), e);
      exit;
    exception when unique_violation then null; -- 다른 회원 코드와 겹치면 다시 뽑는다
    end;
  end loop;
  return query select c, e;
end $$;

-- 대표: 코드 확인 · 추가 공통. 틀린 시도는 invite_attempts에 남겨 1시간 10회 (approve_kiosk와 합산).
-- 실패는 예외가 아니라 코드로 돌려준다 (틀린 시도 기록이 롤백되지 않게):
-- MCD01 없음·만료, MCD02 이미 이 체육관 회원, MCD03 시도 초과
create function public.member_code_owner(p_code text, out gym uuid, out uid uuid, out result text)
language plpgsql security definer set search_path = '' as $$
begin
  gym := public.my_owner_gym();
  if gym is null then
    raise exception 'owner만 회원을 추가할 수 있습니다' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('member_code_owner:' || auth.uid()::text));
  if (select count(*) from public.invite_attempts a where a.user_id = auth.uid() and a.at > now() - interval '1 hour') >= 10 then
    result := 'MCD03';
    return;
  end if;
  select m.user_id into uid from public.member_codes m
  where m.code = upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g')) and m.expires_at > now()
  for update;
  if uid is null then
    insert into public.invite_attempts (user_id) values (auth.uid());
    result := 'MCD01';
  elsif exists (select 1 from public.members m where m.gym_id = gym and m.user_id = uid) then
    result := 'MCD02';
  else
    result := 'ok';
  end if;
end $$;

-- 대표: 추가 전 확인. 맞는 사람인지 카카오 닉네임 · 번호 뒷자리로 본다 (코드는 쓰지 않는다)
create function public.member_code_lookup(p_code text) returns table (result text, nickname text, phone_tail text)
language plpgsql security definer set search_path = '' as $$
declare
  o record;
begin
  select * into o from public.member_code_owner(p_code);
  if o.result <> 'ok' then
    return query select o.result, null::text, null::text;
    return;
  end if;
  return query
  select 'ok', coalesce(u.raw_user_meta_data ->> 'name', u.raw_user_meta_data ->> 'full_name'), right(u.phone, 4)
  from auth.users u where u.id = o.uid;
end $$;

-- 대표: 코드로 회원 기록 만들기. 번호는 계정 번호를 복사하고 코드는 지운다(1회용)
create function public.add_member_by_code(p_code text, p_name text, p_birth_date date, p_gender text, p_memo text)
returns table (result text, member_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  o record;
  id uuid;
begin
  select * into o from public.member_code_owner(p_code);
  if o.result <> 'ok' then
    return query select o.result, null::uuid;
    return;
  end if;
  insert into public.members (gym_id, user_id, name, phone, birth_date, gender, memo)
  select o.gym, o.uid, btrim(coalesce(p_name, '')), public.local_phone(u.phone), p_birth_date, nullif(p_gender, ''), nullif(btrim(coalesce(p_memo, '')), '')
  from auth.users u where u.id = o.uid
  returning members.id into id;
  delete from public.member_codes m where m.user_id = o.uid;
  return query select 'ok', id;
end $$;

revoke all on function public.local_phone(text) from public, anon, authenticated;
revoke all on function public.member_code_owner(text) from public, anon, authenticated;
revoke all on function public.member_request_code() from public, anon;
revoke all on function public.member_code_lookup(text) from public, anon;
revoke all on function public.add_member_by_code(text, text, date, text, text) from public, anon;
grant execute on function public.member_request_code() to authenticated;
grant execute on function public.member_code_lookup(text) to authenticated;
grant execute on function public.add_member_by_code(text, text, date, text, text) to authenticated;
