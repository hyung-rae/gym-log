-- 곧 끝나는 반복 수업 알림용 뷰 (대시보드 · 수업 화면). PRD: docs/wiki/prd-classes.md F1 "끝나갈 때 알림".
-- 반복 규칙을 저장하지 않으므로(20261206000400) 시리즈는 저절로 이어지지 않는다: 마지막 회차가 다가오면 직원이 다시 등록해야 한다.
-- 시리즈마다 휴강 아닌 마지막 회차 한 줄. 그 뒤에 같은 이름의 수업이 이미 있으면(이어서 등록함) 뺀다.
-- 개인 수업(PT)은 뺀다: 횟수만큼 만들고 끝나는 것이 정상이다.
-- 기간(오늘 ~ N일 뒤)은 화면이 last_starts_at으로 거른다 (lib/calendar.ts SERIES_SOON_DAYS).
-- security_invoker: 부르는 사람의 RLS가 그대로 걸린다 (직원만 자기 체육관, 키오스크·회원은 0행).
create view public.class_series_ending with (security_invoker = true) as
select l.gym_id, l.series_id, l.id as last_class_id, l.title, l.starts_at as last_starts_at
from (
  select distinct on (c.series_id) c.*
  from public.classes c
  where c.series_id is not null and c.canceled_at is null
  order by c.series_id, c.starts_at desc, c.id
) l
where l.kind = 'group'
  and not exists (
    select 1 from public.classes n
    where n.gym_id = l.gym_id and n.title = l.title and n.canceled_at is null and n.starts_at > l.starts_at
  );

revoke all on public.class_series_ending from anon, authenticated;
grant select on public.class_series_ending to authenticated;
