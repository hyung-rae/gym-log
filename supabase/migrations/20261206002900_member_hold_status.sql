-- 회원 앱에 "홀딩 중" 표시. PRD: docs/wiki/prd-member-app.md M4 (홀딩은 docs/wiki/prd-members.md §4.5, 20261206002000).
-- 홀딩하면 members.status가 paused가 되어 예약·키오스크 출석은 MEM01로 막힌다. 회원 화면이 "정지"와 구분해 보여 주도록
-- 연결 목록에 열린 홀딩의 시작일(hold_since)을 더한다. 반환 열이 바뀌므로 drop 후 다시 만든다.
-- 번호: 회원관리 세션의 002000(membership_holds, open_hold)보다 뒤여야 한다 (sql 함수 본문은 만들 때 검사된다).

drop function public.my_member_links();

create function public.my_member_links()
returns table (gym_id uuid, gym_name text, member_id uuid, name text, status text, hold_since date)
language sql stable security definer set search_path = '' as $$
  -- 실제로 막혀 있을 때(paused)만 홀딩으로 보인다. 홀딩 중 상태 변경은 guard_hold_status(HLD07)가 막지만 화면 기준을 한 곳에 둔다
  select g.id, g.name, m.id, m.name, m.status, case when m.status = 'paused' then (public.open_hold(m.id)).starts_on end
  from public.members m join public.gyms g on g.id = m.gym_id
  where m.user_id = auth.uid()
  order by g.name, m.id
$$;

revoke all on function public.my_member_links() from public, anon;
grant execute on function public.my_member_links() to authenticated;
