-- 이용권 판단의 기준 함수. PRD: docs/wiki/prd-members.md §4.1 M-3·M-5, §5.
-- 키오스크·회원 셀프 예약(security definer RPC)과 2단계 목록 뷰가 이 함수를 쓴다.
-- 직원 화면 표시는 lib/membership.ts passState (같은 규칙, DB 테스트로 결과 일치 확인).
-- security invoker: 직원이 직접 부르면 RLS가 그대로 걸리고, definer RPC 안에서는 그 RPC 권한으로 읽는다.

-- shortcut: 'Asia/Seoul' 고정 (lib/time.ts와 같은 가정). 체육관별 시간대가 생기면 gym_id를 받는다.
create function public.kst_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Seoul')::date
$$;

-- 오늘(KST)을 포함하는 이용권이 있는가. 앞으로 시작할 이용권만 있으면 false.
create function public.has_valid_pass(p_member_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.memberships
    where member_id = p_member_id and starts_on <= public.kst_today() and ends_on >= public.kst_today()
  )
$$;

-- 이용 종료일: 오늘 이후로 끝나는 이용권 중 가장 늦은 종료일 (재등록으로 이어지는 이용권 포함). 없으면 null.
create function public.pass_ends_on(p_member_id uuid) returns date
language sql stable set search_path = '' as $$
  select max(ends_on) from public.memberships where member_id = p_member_id and ends_on >= public.kst_today()
$$;

-- 지금은 definer RPC 안에서만 쓴다. 2단계 뷰(security_invoker)에서 직원이 쓰게 되면 그때 authenticated에 연다.
revoke all on function public.kst_today() from public, anon, authenticated;
revoke all on function public.has_valid_pass(uuid) from public, anon, authenticated;
revoke all on function public.pass_ends_on(uuid) from public, anon, authenticated;
