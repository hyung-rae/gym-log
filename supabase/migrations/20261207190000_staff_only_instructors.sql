-- 강사는 직원만 (2026-12-07 결정): 체육관 대표는 강사 후보에서 뺀다.
-- 이미 대표가 강사인 수업은 강사를 비운다(이름 글자도 지워져 "강사 미정"). 개인 수업(PT)이면 "강사 지정 필요"로 남는다.

-- 20261207150000 본문, 대표 · 직원 → 직원
create or replace function public.check_class_instructor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.instructor_id is not null and not exists (
    select 1 from public.gym_staff where gym_id = new.gym_id and user_id = new.instructor_id and role = 'staff'
  ) then
    raise exception '강사는 직원만 될 수 있습니다' using errcode = 'CLS11';
  end if;
  if new.kind = 'private' and new.instructor_id is null then
    raise exception '개인 수업은 강사가 필요합니다' using errcode = 'CLS12';
  end if;
  return new;
end $$;

-- 20261207170000 본문, 대표 · 직원 → 직원
create or replace function public.gym_instructors() returns table (user_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select s.user_id, public.staff_display_name(s.gym_id, s.user_id)
  from public.gym_staff s
  where s.role = 'staff'
    and s.gym_id in (select gym_id from public.gym_staff where user_id = auth.uid() and role in ('owner', 'staff'))
  order by s.created_at, s.user_id
$$;

-- 정리: 비우는 동안은 PT 강사 필수(CLS12) 검사를 끈다
alter table public.classes disable trigger classes_instructor;
update public.classes c set instructor_id = null
where exists (select 1 from public.gym_staff s where s.gym_id = c.gym_id and s.user_id = c.instructor_id and s.role = 'owner');
alter table public.classes enable trigger classes_instructor;
