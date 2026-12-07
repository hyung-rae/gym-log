-- 이용권 · 수업 · PT 재설계 3단계: 관리 화면용. 기획안: 아티팩트 "Gym Log" #plan-staff (2026-12-07)
-- - classes.instructor(글자)를 강사 표시 이름으로 맞춰 둔다: 강사를 고르면 그 직원 이름, 비우면 null.
--   화면(시간표 · 목록 · 대시보드)은 이 글자만 읽으면 된다. 강사 직원을 지우면 이름이 글자로 남는다(keep_instructor_name)
-- - 강사 고르기 · 시간표 강사 필터용 목록 gym_instructors()

-- 표시 이름: 직원 이름 → 계정 이름 → 이메일 앞부분(직원 아이디)
create function public.staff_display_name(p_gym_id uuid, p_user_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(btrim(s.name), ''), u.raw_user_meta_data ->> 'name', split_part(u.email, '@', 1))
  from public.gym_staff s left join auth.users u on u.id = s.user_id
  where s.gym_id = p_gym_id and s.user_id = p_user_id
$$;
revoke all on function public.staff_display_name(uuid, uuid) from public, anon, authenticated;

-- 강사를 고르거나 바꾸면 이름 글자를 맞춘다. 강사 없이 넣는 수업은 넣은 글자를 그대로 둔다(예전 데이터 · 테스트).
-- 강사 삭제의 FK set null(깊이 > 1)은 건너뛴다: 남긴 이름이 "강사 지정 필요" 표시가 된다
create function public.class_instructor_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.instructor_id is not null then
    new.instructor := public.staff_display_name(new.gym_id, new.instructor_id);
  elsif tg_op = 'UPDATE' then
    new.instructor := null;
  end if;
  return new;
end $$;
-- 이름 순서상 강사 검사(classes_instructor) 뒤
create trigger classes_instructor_name before insert or update of instructor_id on public.classes
for each row execute function public.class_instructor_name();

-- 직원 이름을 바꾸면 그 사람이 강사인 수업 글자도
create function public.staff_rename_classes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.classes set instructor = public.staff_display_name(new.gym_id, new.user_id)
  where gym_id = new.gym_id and instructor_id = new.user_id;
  return new;
end $$;
create trigger gym_staff_rename_classes after update of name on public.gym_staff
for each row execute function public.staff_rename_classes();

-- 강사 후보(대표 · 직원). 같은 체육관의 대표 · 직원만 부른다 (키오스크 · 회원은 빈 결과). 대표가 먼저
create function public.gym_instructors() returns table (user_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select s.user_id, public.staff_display_name(s.gym_id, s.user_id)
  from public.gym_staff s
  where s.role in ('owner', 'staff')
    and s.gym_id in (select gym_id from public.gym_staff where user_id = auth.uid() and role in ('owner', 'staff'))
  order by s.role <> 'owner', s.created_at, s.user_id
$$;
revoke all on function public.gym_instructors() from public, anon;
grant execute on function public.gym_instructors() to authenticated;
