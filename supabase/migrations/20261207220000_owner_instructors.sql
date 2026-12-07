-- 대표도 강사가 될 수 있다 (2026-12-07 결정, 20261207190000 "강사는 직원만"을 되돌린다).
-- 직원이 없는 1인 체육관은 대표가 직접 가르치는데, 강사를 직원으로만 묶으면 개인 수업(PT)을 만들 수 없었다(CLS12).
-- 20261207190000이 비운 예전 수업의 강사는 되돌리지 않는다: 수업에서 다시 고른다.
-- 대표 이름: 강사 이름으로 보이므로 대표가 내 정보(/admin/me)에서 정한다 (gym_staff.name, 비우면 계정 이름 → 이메일 앞부분).

-- 20261207190000 본문, 직원 → 대표 · 직원
create or replace function public.check_class_instructor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.instructor_id is not null and not exists (
    select 1 from public.gym_staff where gym_id = new.gym_id and user_id = new.instructor_id and role in ('owner', 'staff')
  ) then
    raise exception '강사는 대표나 직원만 될 수 있습니다' using errcode = 'CLS11';
  end if;
  if new.kind = 'private' and new.instructor_id is null then
    raise exception '개인 수업은 강사가 필요합니다' using errcode = 'CLS12';
  end if;
  return new;
end $$;

-- 강사 후보(대표 · 직원). 같은 체육관의 대표 · 직원만 부른다 (키오스크 · 회원은 빈 결과). 대표가 먼저 (20261207170000 본문 그대로)
create or replace function public.gym_instructors() returns table (user_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select s.user_id, public.staff_display_name(s.gym_id, s.user_id)
  from public.gym_staff s
  where s.role in ('owner', 'staff')
    and s.gym_id in (select gym_id from public.gym_staff where user_id = auth.uid() and role in ('owner', 'staff'))
  order by s.role <> 'owner', s.created_at, s.user_id
$$;

-- 대표가 자기 이름도 바꾼다 (20261206144000 본문 + 본인 행). 다른 대표의 이름은 여전히 못 바꾼다.
-- 이름이 바뀌면 그 사람이 강사인 수업의 이름 글자도 따라간다 (gym_staff_rename_classes 트리거)
create or replace function public.rename_gym_staff(p_user_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.my_owner_gym();
begin
  if gym is null then
    raise exception 'owner만 바꿀 수 있습니다' using errcode = '42501';
  end if;
  update public.gym_staff set name = btrim(coalesce(p_name, ''))
  where gym_id = gym and user_id = p_user_id and (role <> 'owner' or user_id = auth.uid());
end $$;
