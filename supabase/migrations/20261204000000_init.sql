-- 멀티테넌트: 모든 업무 테이블은 gym_id를 갖고, RLS로 "내가 속한 체육관" 데이터만 보이게 한다.
-- 앱(그리고 나중의 AI 에이전트)은 로그인한 직원 세션으로 접근하므로 권한 검사는 전부 여기서 끝난다.

create table public.gyms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.gym_staff (
  gym_id uuid not null references public.gyms on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (gym_id, user_id)
);
create index on public.gym_staff (user_id);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  name text not null check (length(trim(name)) > 0),
  phone text,
  status text not null default 'active' check (status in ('active', 'paused', 'inactive')),
  memo text,
  created_at timestamptz not null default now(),
  unique (gym_id, id) -- 아래 복합 FK용: 다른 체육관 회원과 연결되는 것을 DB가 막는다
);
create index on public.members (gym_id, name);

create table public.attendances (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null,
  member_id uuid not null,
  checked_in_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index on public.attendances (gym_id, checked_in_at desc);
create index on public.attendances (gym_id, member_id);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  title text not null check (length(trim(title)) > 0),
  instructor text,
  starts_at timestamptz not null,
  duration_min int not null default 50 check (duration_min > 0),
  capacity int check (capacity > 0), -- null = 정원 제한 없음
  created_at timestamptz not null default now(),
  unique (gym_id, id)
);
create index on public.classes (gym_id, starts_at);

create table public.class_bookings (
  class_id uuid not null,
  member_id uuid not null,
  gym_id uuid not null,
  attended boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (class_id, member_id),
  foreign key (gym_id, class_id) references public.classes (gym_id, id) on delete cascade,
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index on public.class_bookings (gym_id, member_id);

-- 정원 초과 예약 차단. 수업 행을 잠가 동시 예약에도 정원을 넘지 않는다.
create function public.check_class_capacity() returns trigger
language plpgsql set search_path = '' as $$
declare
  cap int;
  booked int;
begin
  select capacity into cap from public.classes where id = new.class_id for update;
  if cap is not null then
    select count(*) into booked from public.class_bookings where class_id = new.class_id;
    if booked >= cap then
      raise exception '정원이 가득 찼습니다 (정원 %명)', cap;
    end if;
  end if;
  return new;
end $$;

create trigger class_bookings_capacity before insert on public.class_bookings
for each row execute function public.check_class_capacity();

-- RLS ---------------------------------------------------------------
-- 정책은 "내가 속한 gym_id 목록" 서브쿼리로: 함수 호출보다 플래너가 최적화하기 쉽다.
-- gym_staff 자체 정책은 user_id만 보므로 재귀가 없다.

alter table public.gyms enable row level security;
alter table public.gym_staff enable row level security;
alter table public.members enable row level security;
alter table public.attendances enable row level security;
alter table public.classes enable row level security;
alter table public.class_bookings enable row level security;

create policy "read own memberships" on public.gym_staff
  for select to authenticated using (user_id = (select auth.uid()));

create policy "staff read gym" on public.gyms
  for select to authenticated
  using (id in (select gym_id from public.gym_staff where user_id = (select auth.uid())));

create policy "staff all" on public.members for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())));
create policy "staff all" on public.attendances for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())));
create policy "staff all" on public.classes for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())));
create policy "staff all" on public.class_bookings for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())));

-- 체육관 생성은 이 함수로만: 체육관과 owner 행을 한 번에 만든다.
create function public.create_gym(gym_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.gyms (name) values (gym_name) returning id into new_id;
  insert into public.gym_staff (gym_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;

-- 권한 ---------------------------------------------------------------
-- Supabase는 public 스키마 객체에 anon/authenticated 전체 권한을 기본 부여한다. 전부 회수 후 필요한 것만.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from public, anon;

grant select on public.gyms, public.gym_staff to authenticated;
grant select, insert, update, delete on public.members, public.attendances, public.classes to authenticated;
-- 예약은 참석 여부만 수정 가능: class_id를 바꿔 정원 트리거(insert 전용)를 우회하지 못하게
grant select, insert, delete on public.class_bookings to authenticated;
grant update (attended) on public.class_bookings to authenticated;
grant execute on function public.create_gym(text) to authenticated;
