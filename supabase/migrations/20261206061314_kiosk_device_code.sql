-- 키오스크 기기 연결 코드: 태블릿은 이메일 가입 없이 익명 로그인 + owner가 발급한 키오스크 코드로 합류한다.
-- PRD: docs/wiki/prd-member-app.md M1 개정 (2026-12-06). Supabase에서 Anonymous sign-ins를 켜야 한다 (deployment.md).
-- 익명 계정도 Postgres에서는 authenticated 역할이라, "익명 계정은 키오스크만" 규칙을 RPC에서 지킨다.
-- 번호: 원격에 20261206002900까지 적용된 뒤라 실제 시각(UTC)으로 둔다 (db push는 마지막 원격 버전보다 앞선 파일을 거부).

-- 익명 로그인 계정인가 (JWT is_anonymous는 서버가 발급해 위조할 수 없다)
create function public.is_anonymous_account() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

-- 익명 계정은 체육관을 만들 수 없다 (20261206000800 버전에 한 줄 추가)
create or replace function public.create_gym(gym_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if public.is_kakao_account() or public.is_anonymous_account() then
    raise exception '회원(카카오)·키오스크 기기 계정은 체육관을 만들 수 없습니다' using errcode = '42501';
  end if;
  if exists (select 1 from public.gym_staff where user_id = auth.uid() and role = 'kiosk') then
    raise exception '키오스크 계정은 체육관을 만들 수 없습니다' using errcode = '42501';
  end if;
  insert into public.gyms (name) values (gym_name) returning id into new_id;
  insert into public.gym_staff (gym_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;

-- 초대 코드 사용 (20261206000800 버전 + 익명 계정은 키오스크 코드만: 직원 코드면 쓰지 않고 INV04)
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
  perform pg_advisory_xact_lock(hashtext('redeem_invite:' || auth.uid()::text));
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
  if public.is_anonymous_account() and inv.role <> 'kiosk' then
    return 'INV04';
  end if;
  insert into public.gym_staff (gym_id, user_id, role) values (inv.gym_id, auth.uid(), inv.role);
  update public.gym_invites set used_at = now(), used_by = auth.uid() where code = inv.code;
  return inv.role;
end $$;

-- 키오스크 기기가 스스로 연결을 끊는다 (로그아웃 전에). 익명 계정은 로그아웃하면 다시 로그인할 방법이 없어
-- gym_staff 행이 주인 없이 남으므로 지운다. 이메일로 만든 예전 키오스크 계정은 그대로 둔다.
create function public.leave_kiosk() returns void
language sql security definer set search_path = '' as $$
  delete from public.gym_staff
  where user_id = auth.uid() and role = 'kiosk' and public.is_anonymous_account()
$$;

revoke all on function public.is_anonymous_account() from public, anon, authenticated;
revoke all on function public.leave_kiosk() from public, anon;
grant execute on function public.leave_kiosk() to authenticated;
