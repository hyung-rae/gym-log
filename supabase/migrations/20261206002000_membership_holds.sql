-- 홀딩: 이용권을 잠시 멈췄다가, 해제할 때 멈춘 일수만큼 종료일을 미룬다. PRD: docs/wiki/prd-members.md §4.5 H-1~H-3 (4단계).
-- 쓰기는 RPC(start_hold, end_hold)로만: 홀딩 기록·이용권 날짜·회원 상태가 항상 함께 바뀌어야 하므로.
-- 에러 코드 → 문구는 app/error-note.tsx: HLD01 유효 이용권 없음, HLD02 이미 홀딩 중, HLD03 활성 회원 아님,
-- HLD04 시작일이 미래, HLD05 홀딩 중 아님, HLD06 해제일이 시작일 전이거나 미래, HLD07 홀딩 중 상태 직접 변경.

create table public.membership_holds (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null,
  membership_id uuid not null,
  starts_on date not null,
  ends_on date, -- 해제일(이날부터 다시 이용). null = 홀딩 중
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  foreign key (gym_id, membership_id) references public.memberships (gym_id, id) on delete cascade
);
create index on public.membership_holds (gym_id, membership_id);
create unique index on public.membership_holds (membership_id) where ends_on is null; -- 이용권마다 열린 홀딩 1개

alter table public.membership_holds enable row level security;
create policy "staff read" on public.membership_holds for select to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
revoke all on public.membership_holds from anon, authenticated;
grant select on public.membership_holds to authenticated;

-- 회원의 열린 홀딩 (회원 행을 잠근 뒤 부른다). 회원당 하나지만 순서를 정해 결과가 항상 같게 한다.
-- 회원 앱 my_member_links(20261206002900)도 이 함수를 쓴다: 이름·인자·반환형을 바꾸지 않는다.
create function public.open_hold(p_member_id uuid) returns public.membership_holds
language sql stable set search_path = '' as $$
  select h.* from public.membership_holds h join public.memberships ms on ms.id = h.membership_id
  where ms.member_id = p_member_id and h.ends_on is null
  order by h.starts_on, h.id limit 1
$$;

-- H-1. p_on: 홀딩 시작일(이날부터 이용 안 함), null = 오늘. 지난 날짜로 늦게 입력할 수 있다.
create function public.start_hold(p_member_id uuid, p_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.is_member_staff(p_member_id);
  d date := coalesce(p_on, public.kst_today());
  st text;
  pass uuid;
  hold uuid;
begin
  if gym is null then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  -- 회원 행을 잠가 동시에 두 번 눌러도 홀딩이 하나만 생긴다
  select status into st from public.members where id = p_member_id for update;
  if (public.open_hold(p_member_id)).id is not null then
    raise exception '이미 홀딩 중입니다' using errcode = 'HLD02';
  end if;
  if st <> 'active' then
    raise exception '활성 회원만 홀딩할 수 있습니다' using errcode = 'HLD03';
  end if;
  if d > public.kst_today() then
    raise exception '홀딩 시작일은 오늘이나 지난 날짜여야 합니다' using errcode = 'HLD04';
  end if;
  -- 시작일에 유효한 이용권. 겹치면 먼저 시작한 것 (재등록 이용권은 해제 때 함께 밀린다)
  select id into pass from public.memberships
  where member_id = p_member_id and starts_on <= d and ends_on >= d
  order by starts_on, ends_on limit 1;
  if pass is null then
    raise exception '홀딩 시작일에 유효한 이용권이 없습니다' using errcode = 'HLD01';
  end if;
  insert into public.membership_holds (gym_id, membership_id, starts_on) values (gym, pass, d) returning id into hold;
  update public.members set status = 'paused' where id = p_member_id;
  return hold;
end $$;

-- H-2. p_on: 해제일(이날부터 다시 이용), null = 오늘. 미룬 일수 = 해제일 - 시작일.
-- 홀딩한 이용권은 종료일만, 홀딩 시작 뒤에 시작하는 이용권(재등록)은 시작·종료일을 함께 미룬다. 돌려주는 값: 미룬 일수
create function public.end_hold(p_member_id uuid, p_on date) returns int
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(p_on, public.kst_today());
  h public.membership_holds;
  days int;
begin
  if public.is_member_staff(p_member_id) is null then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  perform 1 from public.members where id = p_member_id for update;
  h := public.open_hold(p_member_id);
  if h.id is null then
    raise exception '홀딩 중이 아닙니다' using errcode = 'HLD05';
  end if;
  if d < h.starts_on or d > public.kst_today() then
    raise exception '해제일은 홀딩 시작일부터 오늘 사이여야 합니다' using errcode = 'HLD06';
  end if;
  days := d - h.starts_on;
  update public.membership_holds set ends_on = d where id = h.id;
  update public.memberships set ends_on = ends_on + days where id = h.membership_id;
  update public.memberships set starts_on = starts_on + days, ends_on = ends_on + days
  where member_id = p_member_id and id <> h.membership_id and starts_on > h.starts_on;
  update public.members set status = 'active' where id = p_member_id and status = 'paused';
  return days;
end $$;

-- 홀딩 중에는 상태를 end_hold로만 바꾼다. 홀딩 전에 열어 둔 수정 폼을 저장해 active로 덮어쓰면
-- 홀딩이 열린 채 남고, 나중에 해제할 때 그동안 이용한 날까지 연장된다. end_hold는 홀딩을 닫은 뒤 상태를 바꾸므로 통과한다.
create function public.guard_hold_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'paused' and new.status <> 'paused' and (public.open_hold(new.id)).id is not null then
    raise exception '홀딩 중인 회원은 상태를 바꿀 수 없습니다' using errcode = 'HLD07';
  end if;
  return new;
end $$;
create trigger guard_hold_status before update of status on public.members
  for each row execute function public.guard_hold_status();

revoke all on function public.open_hold(uuid) from public, anon, authenticated;
revoke all on function public.guard_hold_status() from public, anon, authenticated;
revoke all on function public.start_hold(uuid, date) from public, anon;
revoke all on function public.end_hold(uuid, date) from public, anon;
grant execute on function public.start_hold(uuid, date) to authenticated;
grant execute on function public.end_hold(uuid, date) to authenticated;
