-- 회원 목록·대시보드용 뷰. PRD: docs/wiki/prd-members.md §4.3 L-1~L-4, S-4 (2단계).
-- security_invoker: 부르는 사람의 RLS가 그대로 걸린다 (직원만 자기 체육관, 키오스크·회원은 0행).

-- 뷰가 직원 권한으로 이 함수들을 부르므로 authenticated에 연다.
-- invoker 함수라 키오스크·회원 계정이 직접 불러도 RLS로 memberships가 안 보여 false/null만 나온다.
grant execute on function public.kst_today() to authenticated;
grant execute on function public.has_valid_pass(uuid) to authenticated;
grant execute on function public.pass_ends_on(uuid) to authenticated;

-- has_valid_pass·pass_ends_on은 member_id만으로 찾는다 (기존 인덱스는 gym_id가 앞)
create index on public.memberships (member_id, ends_on);

create view public.member_overview with (security_invoker = true) as
select
  m.id,
  m.gym_id,
  m.name,
  m.phone,
  m.status,
  m.created_at,
  v.last_visit_at,
  -- 30일 미방문 필터. 방문 기록이 없으면 미방문으로 본다 (.or() 대신 컬럼: 검색 필터의 .or()와 겹치지 않게)
  coalesce(v.last_visit_at < now() - interval '30 days', true) as no_visit_30d,
  public.has_valid_pass(m.id) as has_valid_pass,
  public.pass_ends_on(m.id) as pass_ends_on,
  -- 화면 배지는 lib/membership.ts passState로 계산한다 (회원 상세와 같은 함수)
  coalesce(
    (select json_agg(json_build_object('starts_on', p.starts_on, 'ends_on', p.ends_on)) from public.memberships p where p.member_id = m.id),
    '[]'::json
  ) as passes
from public.members m
left join lateral (
  select max(a.checked_in_at) as last_visit_at from public.attendances a where a.gym_id = m.gym_id and a.member_id = m.id
) v on true;

revoke all on public.member_overview from anon, authenticated;
grant select on public.member_overview to authenticated;
