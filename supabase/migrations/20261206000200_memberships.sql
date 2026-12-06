-- 이용권(기간권). PRD: docs/prd/members.md 4.1
-- 유효 = starts_on ≤ 오늘(KST) ≤ ends_on. 상태는 저장하지 않고 조회 시 계산한다.
-- 유효 이용권이 없어도 출석은 막지 않는다(PRD D-2: 화면 경고만).

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null,
  member_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  starts_on date not null,
  ends_on date not null,
  memo text,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (gym_id, id), -- 홀딩 테이블(4단계)의 복합 FK용
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index on public.memberships (gym_id, member_id);
create index on public.memberships (gym_id, ends_on);

alter table public.memberships enable row level security;
create policy "staff all" on public.memberships for all to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())))
  with check (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid())));

-- Supabase 기본 전체 권한 회수 후 필요한 것만. 다른 회원에게 이용권을 옮기지 못하게 내용 컬럼만 수정 가능.
revoke all on public.memberships from anon, authenticated;
grant select, insert, delete on public.memberships to authenticated;
grant update (name, starts_on, ends_on, memo) on public.memberships to authenticated;
