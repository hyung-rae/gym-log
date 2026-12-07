-- 수업 재설계 (2026-12-08): 수업(courses)을 먼저 만들고, 캘린더에 일정(classes)으로 넣는다. PRD: docs/wiki/prd-classes.md §11
-- - courses: 이름 · 구분 · 강사 · 시간 · 정원 · 쓸 수 있는 이용권(course_pass_products). 등록할 때마다 다시 입력하지 않는다.
-- - course_schedules: 매주 반복 규칙(요일 · 시각). 끝이 없어도 된다(ends_on null). 일정은 화면을 열 때 앞으로 필요한 만큼 만든다(generate_classes).
-- - classes: 일정 1개. 예약 · 정원 · 차감 · 출석 연동은 그대로 이 테이블을 쓴다. title · kind · capacity는 수업 값을 복사해 둔다(트리거).
--   일정마다 바꿀 수 있는 것은 시각 · 길이 · 강사(대강) · 휴강뿐이다.
-- 기존 수업 데이터는 지운다(결정: 이전하지 않는다). 없애는 것: series_id, class_pass_products, create/update_class_series,
-- set_class_series_canceled("이후 모두" 수정 · 휴강), class_series_ending(곧 끝나는 반복 수업 알림: 끝이 없으니 필요 없다).

truncate public.class_bookings, public.class_pass_products, public.classes;

drop view public.class_series_ending;
do $$
declare r record;
begin
  for r in
    select oid::regprocedure as sig from pg_proc
    where pronamespace = 'public'::regnamespace and proname in ('create_class_series', 'update_class_series', 'set_class_series_canceled')
  loop
    execute 'drop function ' || r.sig;
  end loop;
end $$;

-- ── 수업 ────────────────────────────────────────────────────
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  title text not null check (btrim(title) <> ''),
  kind text not null default 'group' check (kind in ('group', 'private')),
  instructor_id uuid,
  duration_min int not null default 50 check (duration_min > 0),
  capacity int check (capacity > 0), -- null = 제한 없음
  archived_at timestamptz, -- 숨김: 새 일정을 넣지 않고 반복도 멈춘다. 일정이 있는 수업은 지울 수 없다(23503)
  created_at timestamptz not null default now(),
  unique (gym_id, id),
  foreign key (gym_id, instructor_id) references public.gym_staff (gym_id, user_id) on delete set null (instructor_id),
  check (kind = 'group' or capacity = 1) -- 개인 수업(PT)은 1명
);
create index on public.courses (gym_id, created_at);

-- 개인 수업은 정원 1로 맞춘다 (화면은 정원 칸을 보내지 않는다)
create function public.course_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind = 'private' then
    new.capacity := 1;
  end if;
  return new;
end $$;
create trigger courses_defaults before insert or update of capacity on public.courses
for each row execute function public.course_defaults();
-- 강사는 대표 · 직원(CLS11), 개인 수업은 강사 필수(CLS12): 일정과 같은 검사 (이름 순서상 courses_defaults 뒤)
create trigger courses_instructor before insert or update of instructor_id on public.courses
for each row execute function public.check_class_instructor();

alter table public.courses enable row level security;
create policy "staff read" on public.courses for select to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
-- 대표, 또는 자기가 강사인 수업 (classes와 같은 규칙)
create policy "owner or instructor insert" on public.courses for insert to authenticated
  with check (public.can_write(gym_id) or instructor_id = (select auth.uid()));
create policy "owner or instructor update" on public.courses for update to authenticated
  using (public.can_write(gym_id) or instructor_id = (select auth.uid()))
  with check (public.can_write(gym_id) or instructor_id = (select auth.uid()));
create policy "owner or instructor delete" on public.courses for delete to authenticated
  using (public.can_write(gym_id) or instructor_id = (select auth.uid()));
revoke all on public.courses from anon, authenticated;
grant select, insert, delete on public.courses to authenticated;
grant update (title, instructor_id, duration_min, capacity, archived_at) on public.courses to authenticated; -- 구분(kind)은 바꾸지 않는다

create function public.is_course_instructor(p_course_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.courses where id = p_course_id and instructor_id = auth.uid())
$$;
revoke all on function public.is_course_instructor(uuid) from public, anon;
grant execute on function public.is_course_instructor(uuid) to authenticated;

-- ── 수업이 쓸 수 있는 이용권 상품 (일정마다가 아니라 수업마다) ──
drop table public.class_pass_products;
create table public.course_pass_products (
  course_id uuid not null,
  product_id uuid not null,
  gym_id uuid not null,
  primary key (course_id, product_id),
  foreign key (gym_id, course_id) references public.courses (gym_id, id) on delete cascade,
  foreign key (gym_id, product_id) references public.pass_products (gym_id, id) on delete cascade
);
create index on public.course_pass_products (gym_id, product_id);
alter table public.course_pass_products enable row level security;
create policy "staff read" on public.course_pass_products for select to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
create policy "owner or instructor insert" on public.course_pass_products for insert to authenticated
  with check (public.can_write(gym_id) or public.is_course_instructor(course_id));
create policy "owner or instructor delete" on public.course_pass_products for delete to authenticated
  using (public.can_write(gym_id) or public.is_course_instructor(course_id));
revoke all on public.course_pass_products from anon, authenticated;
grant select, insert, delete on public.course_pass_products to authenticated;

-- ── 반복 규칙 ───────────────────────────────────────────────
-- 요일은 ISO(1=월 … 7=일). ends_on null = 계속. member_id = 개인 수업(PT) 회원: 만드는 일정마다 예약을 넣는다.
-- generated_through: 이 날짜까지는 일정을 만들었다. 그 안의 일정을 지워도 다시 만들지 않는다.
create table public.course_schedules (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null,
  course_id uuid not null,
  weekdays int[] not null check (cardinality(weekdays) > 0 and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]),
  start_time time not null,
  starts_on date not null check (isfinite(starts_on)),
  ends_on date check (isfinite(ends_on)),
  member_id uuid,
  generated_through date,
  created_at timestamptz not null default now(),
  unique (gym_id, id),
  foreign key (gym_id, course_id) references public.courses (gym_id, id) on delete cascade,
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index on public.course_schedules (gym_id, course_id);
alter table public.course_schedules enable row level security;
create policy "staff read" on public.course_schedules for select to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
create policy "owner or instructor insert" on public.course_schedules for insert to authenticated
  with check (public.can_write(gym_id) or public.is_course_instructor(course_id));
create policy "owner or instructor update" on public.course_schedules for update to authenticated
  using (public.can_write(gym_id) or public.is_course_instructor(course_id))
  with check (public.can_write(gym_id) or public.is_course_instructor(course_id));
revoke all on public.course_schedules from anon, authenticated;
-- 쓰기는 RPC(create_schedule · end_schedule)가 부르는 사람 권한으로 한다. 끝 날짜만 고칠 수 있다
grant select, insert on public.course_schedules to authenticated;
grant update (ends_on) on public.course_schedules to authenticated;

-- ── 일정(classes) ───────────────────────────────────────────
alter table public.classes
  drop column series_id,
  add column course_id uuid not null,
  add column schedule_id uuid, -- null = 한 번짜리 일정 (또는 규칙이 지워진 일정)
  alter column duration_min drop default, -- 비우면 수업 값 (class_from_course)
  add foreign key (gym_id, course_id) references public.courses (gym_id, id), -- 일정이 있는 수업은 못 지운다. 체육관 삭제는 문장 끝에 검사해 통과
  add foreign key (gym_id, schedule_id) references public.course_schedules (gym_id, id) on delete set null (schedule_id);
create index on public.classes (gym_id, course_id, starts_at);
-- 같은 규칙이 같은 시각 일정을 두 번 만들지 않는다 (동시에 화면을 열어도)
create unique index on public.classes (schedule_id, starts_at) where schedule_id is not null;

-- 일정을 넣을 때 수업 값을 복사한다: 이름 · 구분 · 정원은 항상, 길이 · 강사는 비어 있으면.
-- 이름 순서상 강사 검사(classes_instructor) · 이름 글자(classes_instructor_name)보다 먼저 돈다
create function public.class_from_course() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  co public.courses;
begin
  select * into co from public.courses where id = new.course_id and gym_id = new.gym_id;
  if co.id is null then
    raise exception '수업을 찾을 수 없습니다' using errcode = '23503';
  end if;
  if co.archived_at is not null then
    raise exception '숨긴 수업은 일정에 넣을 수 없습니다' using errcode = 'CLS05';
  end if;
  new.title := co.title;
  new.kind := co.kind;
  new.capacity := co.capacity;
  new.duration_min := coalesce(new.duration_min, co.duration_min);
  new.instructor_id := coalesce(new.instructor_id, co.instructor_id);
  return new;
end $$;
create trigger classes_course before insert on public.classes
for each row execute function public.class_from_course();

-- 일정에서 바꿀 수 있는 것: 시각 · 길이 · 강사(대강) · 휴강. 이름 · 구분 · 정원은 수업에서만 바꾼다
revoke update on public.classes from authenticated;
grant update (starts_at, duration_min, instructor_id, canceled_at) on public.classes to authenticated;

-- 수업을 고치면 앞으로의 일정에 반영한다: 이름 · 정원은 모두, 길이 · 강사는 따로 바꾸지 않은 일정만. 지난 일정은 당시 값 그대로.
-- 정원을 예약 인원보다 줄이는 일정이 하나라도 있으면 CLS02로 전체 취소 (check_class_capacity_update).
-- 강사 직원 삭제의 FK set null(깊이 > 1)은 건너뛴다: 일정 쪽 FK와 keep_instructor_name이 "강사 지정 필요"를 남긴다
create function public.course_to_classes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  update public.classes c set
    title = new.title,
    capacity = new.capacity,
    duration_min = case when c.duration_min = old.duration_min then new.duration_min else c.duration_min end,
    instructor_id = case when c.instructor_id is not distinct from old.instructor_id then new.instructor_id else c.instructor_id end,
    -- 강사 이름 글자: 여기서는 classes_instructor_name이 돌지 않는다(깊이 > 1)
    instructor = case when c.instructor_id is not distinct from old.instructor_id
      then public.staff_display_name(new.gym_id, new.instructor_id) else c.instructor end
  where c.course_id = new.id and c.starts_at > now();
  return new;
end $$;
create trigger courses_to_classes after update of title, capacity, duration_min, instructor_id on public.courses
for each row execute function public.course_to_classes();

-- ── 반복 일정 만들기 ────────────────────────────────────────
-- 그 체육관의 반복 규칙마다 아직 안 만든 날짜부터 p_through(최대 1년 앞)까지 일정을 만든다. 내부용.
-- 숨긴 수업 · 강사가 빈 개인 수업의 규칙은 건너뛴다(일정을 넣을 수 없다). PT 규칙이면 회원 예약도 넣는다
-- (쓸 이용권이 없으면 차감 없이 들어간다: booking_pass). 한 규칙이 실패해도 다른 규칙과 화면은 막지 않는다.
-- shortcut: 'Asia/Seoul' 고정 (lib/time.ts와 같은 가정)
create function public.generate_classes(p_gym_id uuid, p_through date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  hi constant date := least(p_through, public.kst_today() + 366);
  s public.course_schedules;
  upto date;
begin
  if hi is null then
    return;
  end if;
  for s in
    select cs.* from public.course_schedules cs
    join public.courses co on co.id = cs.course_id
    where cs.gym_id = p_gym_id
      and coalesce(cs.generated_through, cs.starts_on - 1) < least(hi, coalesce(cs.ends_on, hi))
      and co.archived_at is null and (co.kind = 'group' or co.instructor_id is not null)
    order by cs.id
    for update of cs
  loop
    upto := least(hi, coalesce(s.ends_on, hi));
    begin
      with made as (
        insert into public.classes (gym_id, course_id, schedule_id, starts_at)
        select s.gym_id, s.course_id, s.id, (d::date + s.start_time) at time zone 'Asia/Seoul'
        from generate_series(coalesce(s.generated_through + 1, s.starts_on), upto, interval '1 day') d
        where extract(isodow from d)::int = any (s.weekdays)
        order by d
        on conflict do nothing
        returning id
      )
      insert into public.class_bookings (gym_id, class_id, member_id)
      select s.gym_id, made.id, s.member_id from made where s.member_id is not null;
      update public.course_schedules set generated_through = upto where id = s.id;
    exception when others then
      raise warning 'generate_classes: schedule % failed: %', s.id, sqlerrm;
    end;
  end loop;
end $$;
revoke all on function public.generate_classes(uuid, date) from public, anon, authenticated;

-- 관리 화면이 부른다: 대시보드 · 수업 화면을 열 때, 시간표는 보고 있는 기간 끝까지. 대표 · 직원만
create function public.ensure_classes(p_gym_id uuid, p_through date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.gym_staff where gym_id = p_gym_id and user_id = auth.uid() and role in ('owner', 'staff')
  ) then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  perform public.generate_classes(p_gym_id, p_through);
end $$;
revoke all on function public.ensure_classes(uuid, date) from public, anon;
grant execute on function public.ensure_classes(uuid, date) to authenticated;

-- 반복 넣기. invoker: 규칙 insert에 RLS가 그대로 걸린다(대표 또는 그 수업 강사). 넣자마자 4주 앞까지 일정을 만든다.
-- 개인 수업(PT)은 회원 필수(CLS14), 그룹은 회원 없음. 조건 오류 CLS05
create function public.create_schedule(
  p_course_id uuid,
  p_starts_on date,
  p_start_time time,
  p_weekdays int[],
  p_member_id uuid default null
) returns uuid
language plpgsql set search_path = '' as $$
declare
  co public.courses;
  sid uuid;
begin
  select * into co from public.courses where id = p_course_id;
  if co.id is null then
    raise exception '수업을 찾을 수 없습니다' using errcode = '23503';
  end if;
  if p_starts_on is null or p_start_time is null then
    raise exception '시작 날짜와 시각이 필요합니다' using errcode = '23502';
  end if;
  if coalesce(cardinality(p_weekdays), 0) = 0 or not (p_weekdays <@ array[1, 2, 3, 4, 5, 6, 7]) or not isfinite(p_starts_on) then
    raise exception '반복 조건이 올바르지 않습니다' using errcode = 'CLS05';
  end if;
  if co.archived_at is not null then
    raise exception '숨긴 수업은 일정에 넣을 수 없습니다' using errcode = 'CLS05';
  end if;
  if co.kind = 'private' and p_member_id is null then
    raise exception '개인 수업은 회원이 필요합니다' using errcode = 'CLS14';
  end if;
  insert into public.course_schedules (gym_id, course_id, weekdays, start_time, starts_on, member_id)
  values (co.gym_id, co.id, p_weekdays, p_start_time, p_starts_on, case when co.kind = 'private' then p_member_id end)
  returning id into sid;
  perform public.ensure_classes(co.gym_id, greatest(public.kst_today(), p_starts_on) + 28);
  return sid;
end $$;
revoke all on function public.create_schedule(uuid, date, time, int[], uuid) from public, anon;
grant execute on function public.create_schedule(uuid, date, time, int[], uuid) to authenticated;

-- 반복 끝내기: p_from(KST 날짜)부터는 만들지 않는다. 그 뒤의 아직 시작 안 한 일정 중 예약 없는 것은 지운다
-- (PT 규칙이 넣은 그 회원의 예약은 함께 지운다). 다른 예약이 있거나 휴강인 일정은 남기고, 남은 개수를 돌려준다.
create function public.end_schedule(p_schedule_id uuid, p_from date) returns int
language plpgsql set search_path = '' as $$
declare
  s public.course_schedules;
  cut timestamptz;
  kept int;
begin
  select * into s from public.course_schedules where id = p_schedule_id for update;
  if s.id is null then
    raise exception '반복 일정이 아닙니다' using errcode = 'CLS08';
  end if;
  if p_from is null or not isfinite(p_from) then
    raise exception '반복 조건이 올바르지 않습니다' using errcode = 'CLS05';
  end if;
  update public.course_schedules set ends_on = p_from - 1 where id = s.id;
  if not found then -- 읽을 수는 있지만 고칠 수 없는 직원 (RLS가 0행으로 만든다)
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  cut := greatest(p_from::timestamp at time zone 'Asia/Seoul', now());
  if s.member_id is not null then
    delete from public.class_bookings b using public.classes c
    where c.id = b.class_id and c.schedule_id = s.id and c.starts_at >= cut and c.canceled_at is null and b.member_id = s.member_id;
  end if;
  delete from public.classes c
  where c.schedule_id = s.id and c.starts_at >= cut
    and not exists (select 1 from public.class_bookings b where b.class_id = c.id);
  select count(*) into kept from public.classes c where c.schedule_id = s.id and c.starts_at >= cut;
  return kept;
end $$;
revoke all on function public.end_schedule(uuid, date) from public, anon;
grant execute on function public.end_schedule(uuid, date) to authenticated;

-- 요일 · 시각 바꾸기 = 끝내기 + 같은 수업 · 회원으로 새 규칙. 한 문장이라 전부 되거나 전부 안 된다
create function public.replace_schedule(p_schedule_id uuid, p_from date, p_start_time time, p_weekdays int[]) returns uuid
language plpgsql set search_path = '' as $$
declare
  s public.course_schedules;
begin
  select * into s from public.course_schedules where id = p_schedule_id;
  if s.id is null then
    raise exception '반복 일정이 아닙니다' using errcode = 'CLS08';
  end if;
  perform public.end_schedule(s.id, p_from);
  return public.create_schedule(s.course_id, p_from, p_start_time, p_weekdays, s.member_id);
end $$;
revoke all on function public.replace_schedule(uuid, date, time, int[]) from public, anon;
grant execute on function public.replace_schedule(uuid, date, time, int[]) to authenticated;

-- ── 이용권 고르기: 일정이 아니라 수업이 받는 상품 기준 (20261207200000 본문, 조인만 바꿈) ──
create or replace function public.pick_pass(p_class_id uuid, p_member_id uuid, out membership_id uuid, out reason text)
language plpgsql stable set search_path = '' as $$
declare
  cls public.classes;
  d date;
  p public.memberships;
begin
  reason := 'none';
  select * into cls from public.classes where id = p_class_id;
  if cls.id is null then
    return;
  end if;
  d := (cls.starts_at at time zone 'Asia/Seoul')::date;
  for p in
    select m.* from public.memberships m
    join public.course_pass_products cp on cp.course_id = cls.course_id and cp.product_id = m.product_id
    where m.member_id = p_member_id and m.gym_id = cls.gym_id and m.starts_on <= d and m.ends_on >= d
    order by m.ends_on, m.created_at, m.id
  loop
    if p.total_count is not null and public.pass_use_count(p.id) >= p.total_count then
      reason := 'used_up';
      continue;
    end if;
    membership_id := p.id;
    reason := 'ok';
    return;
  end loop;
end $$;

-- ── 회원 시간표: 열 때 4주 앞까지 반복 일정을 만든다 (20261207160000 본문 + generate_classes, 그래서 stable이 아니다) ──
create or replace function public.member_classes(p_gym_id uuid, p_from timestamptz, p_to timestamptz)
returns table (id uuid, title text, instructor text, kind text, starts_at timestamptz, duration_min int, capacity int,
               booked int, canceled boolean, mine boolean, pass text)
language plpgsql security definer set search_path = '' as $$
declare
  me public.members := public.my_member(p_gym_id);
begin
  if me.id is null then
    raise exception '연결된 회원이 아닙니다' using errcode = '42501';
  end if;
  -- 화면에 필요한 범위만: 이번 주 월요일(최대 7일 전)부터, 한 번에 31일까지
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '31 days'
     or p_from < now() - interval '8 days' then
    raise exception '기간이 올바르지 않습니다' using errcode = '22023';
  end if;
  perform public.generate_classes(p_gym_id, public.kst_today() + 28);
  return query
    select x.id, x.title, x.instructor, x.kind, x.starts_at, x.duration_min, x.capacity, x.booked, x.canceled, x.mine,
           case when not x.mine and not x.canceled and x.starts_at > now() then (public.pick_pass(x.id, me.id)).reason end
    from (
      select c.id, c.title, coalesce(gs.name, u.raw_user_meta_data ->> 'name', c.instructor) as instructor, c.kind,
             c.starts_at, c.duration_min, c.capacity,
             (select count(*)::int from public.class_bookings b where b.class_id = c.id) as booked,
             c.canceled_at is not null as canceled,
             exists (select 1 from public.class_bookings b where b.class_id = c.id and b.member_id = me.id) as mine
      from public.classes c
      left join public.gym_staff gs on gs.gym_id = c.gym_id and gs.user_id = c.instructor_id
      left join auth.users u on u.id = c.instructor_id
      where c.gym_id = p_gym_id and c.starts_at >= p_from and c.starts_at < p_to
    ) x
    where x.kind = 'group' or x.mine
    order by x.starts_at, x.id;
end $$;
