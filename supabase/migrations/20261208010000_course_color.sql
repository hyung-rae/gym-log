-- 수업 대표 색: 시간표에서 수업끼리 구분하는 색을 수업마다 고른다 (8색 중 하나, 화면 토큰 --course-1 … 8).
-- 비우고 만들면 그 체육관의 수업 수에 따라 돌아가며 정한다. 전에는 만든 순서로 화면이 정해서 수업을 지우면 색이 당겨졌다.
-- PRD: docs/wiki/prd-classes.md §11

alter table public.courses add column color smallint check (color between 1 and 8);

-- 이미 있는 수업: 만든 순서대로 (지금 화면에 보이는 색 그대로)
update public.courses c
set color = (r.n - 1) % 8 + 1
from (select id, row_number() over (partition by gym_id order by created_at, id) as n from public.courses) r
where r.id = c.id;

create function public.course_default_color() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.color is null then
    select count(*) % 8 + 1 into new.color from public.courses where gym_id = new.gym_id;
  end if;
  return new;
end $$;

create trigger courses_color before insert on public.courses
for each row execute function public.course_default_color();

alter table public.courses alter column color set not null;

grant update (color) on public.courses to authenticated;
