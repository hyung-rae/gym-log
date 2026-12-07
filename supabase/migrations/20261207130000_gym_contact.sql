-- 체육관 대표 번호·주소: 가입 ③단계에서 이름과 함께 받는다. 주소는 다음 우편번호 서비스로 고른 도로명 주소 + 직접 쓰는 상세 주소.
-- 비워 둘 수 있게 nullable (기존 체육관, /onboarding 경로는 이름만 받는다)
alter table public.gyms
  add column phone text check (length(phone) <= 20),
  add column address text check (length(address) <= 200),
  add column address_detail text check (length(address_detail) <= 100);

-- create_gym에 연락처 인자를 더한다 (기본값 null이라 이름만 넘기는 호출도 그대로). 같은 이름의 1인자 함수가 남으면 호출이 모호해져서 지우고 다시 만든다
drop function public.create_gym(text);
create function public.create_gym(gym_name text, gym_phone text default null, gym_address text default null, gym_address_detail text default null) returns uuid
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
  insert into public.gyms (name, phone, address, address_detail)
  values (gym_name, nullif(trim(gym_phone), ''), nullif(trim(gym_address), ''), nullif(trim(gym_address_detail), ''))
  returning id into new_id;
  insert into public.gym_staff (gym_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;

revoke all on function public.create_gym(text, text, text, text) from public, anon;
grant execute on function public.create_gym(text, text, text, text) to authenticated;
