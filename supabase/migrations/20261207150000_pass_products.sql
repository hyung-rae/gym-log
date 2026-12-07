-- 이용권 · 수업 · PT 재설계 1단계: DB 기반. 기획안: 아티팩트 "Gym Log" #part-plan (2026-12-07)
-- - 이용권 상품(pass_products)을 대표가 만들고, 회원 이용권은 반드시 상품에서 발급한다 (값은 발급 때 복사)
-- - 수업은 구분(그룹 / 개인 = PT)과 강사(직원)를 갖고, 쓸 수 있는 상품을 고른다 (class_pass_products)
-- - 예약에는 쓴 이용권을 기록한다 (자동 선택 · 횟수 규칙은 다음 마이그레이션)
-- - 강사(직원)는 자기가 강사인 수업만 쓴다 (등록 · 수정 · 휴강 · 예약 · 참석)

-- 실제 회원을 받기 전이라 수업 · 예약 · 이용권(홀딩 포함)은 지우고 시작한다 (기획안 결정). 출석은 남긴다.
-- truncate는 행 트리거(CLS03 · CLS04)를 타지 않는다.
truncate public.class_bookings, public.classes, public.membership_holds, public.memberships;

-- ── 이용권 상품 ─────────────────────────────────────────────
-- 기간(개월 또는 일) 필수, 총 횟수 · 주 횟수는 선택, 입장 가능 여부. 어떤 수업에 쓰는지는 수업 쪽에서 고른다.
create table public.pass_products (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  duration_months int check (duration_months between 1 and 120),
  duration_days int check (duration_days between 1 and 3650),
  total_count int check (total_count between 1 and 1000),
  weekly_limit int check (weekly_limit between 1 and 50),
  allows_entry boolean not null,
  archived_at timestamptz, -- 판매 중지. 발급된 이용권이 있는 상품은 지울 수 없으니 이것으로 목록에서 내린다
  created_at timestamptz not null default now(),
  check ((duration_months is null) <> (duration_days is null)),
  unique (gym_id, id)
);
create index on public.pass_products (gym_id);

alter table public.pass_products enable row level security;
create policy "staff read" on public.pass_products for select to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
create policy "owner insert" on public.pass_products for insert to authenticated with check (public.can_write(gym_id));
create policy "owner update" on public.pass_products for update to authenticated using (public.can_write(gym_id)) with check (public.can_write(gym_id));
create policy "owner delete" on public.pass_products for delete to authenticated using (public.can_write(gym_id));
revoke all on public.pass_products from anon, authenticated;
grant select, insert, delete on public.pass_products to authenticated;
grant update (name, duration_months, duration_days, total_count, weekly_limit, allows_entry, archived_at) on public.pass_products to authenticated;

-- ── 회원 이용권 = 상품에서 발급 ─────────────────────────────
-- 기본 no action: 같은 문장의 체육관 삭제 cascade는 통과하고, 발급된 상품의 직접 삭제는 거부(23503)
alter table public.memberships
  add column product_id uuid not null,
  add column total_count int check (total_count > 0),
  add column weekly_limit int check (weekly_limit > 0),
  add column allows_entry boolean not null,
  add foreign key (gym_id, product_id) references public.pass_products (gym_id, id);
create index on public.memberships (gym_id, product_id);
-- product_id · 횟수 · 입장은 발급 뒤 바꾸지 않는다 (update 권한은 기존 name · starts_on · ends_on · memo 그대로)

-- 발급할 때 상품 값을 복사한다: 이름(비우면 상품 이름) · 총 횟수 · 주 횟수 · 입장, 종료일을 비우면 기간으로 계산.
-- 나중에 상품을 고쳐도 이미 준 이용권은 그대로. definer: 넣는 행의 체육관 상품만 읽고, 그 행은 RLS가 따로 검사한다.
create function public.membership_from_product() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.pass_products;
begin
  select * into p from public.pass_products where gym_id = new.gym_id and id = new.product_id;
  if p.id is null then -- 없거나 다른 체육관 상품 (FK와 같은 코드로, 이름 not null보다 먼저)
    raise exception '이 체육관의 이용권 상품이 아닙니다' using errcode = '23503';
  end if;
  if p.archived_at is not null then
    raise exception '판매 중지된 상품입니다' using errcode = 'PAS01';
  end if;
  new.name := coalesce(nullif(btrim(new.name), ''), p.name);
  new.total_count := p.total_count;
  new.weekly_limit := p.weekly_limit;
  new.allows_entry := p.allows_entry;
  new.ends_on := coalesce(new.ends_on,
    (new.starts_on + make_interval(months => coalesce(p.duration_months, 0), days => coalesce(p.duration_days, 0)))::date - 1);
  return new;
end $$;
create trigger memberships_from_product before insert on public.memberships
for each row execute function public.membership_from_product();

-- ── 수업: 구분 · 강사(직원) ─────────────────────────────────
-- instructor(글자)는 이제 "삭제된 강사 이름" 기록용. 화면은 강사 이름(gym_staff)을 먼저, 없으면 이 글자를 보인다.
alter table public.classes
  add column kind text not null default 'group' check (kind in ('group', 'private')),
  add column instructor_id uuid,
  add foreign key (gym_id, instructor_id) references public.gym_staff (gym_id, user_id) on delete set null (instructor_id),
  add check (kind = 'group' or capacity = 1); -- 개인 수업(PT)은 1명
create index on public.classes (gym_id, instructor_id, starts_at) where instructor_id is not null;

-- 강사는 그 체육관 대표 · 직원만(키오스크 아님, CLS11), 개인 수업은 강사 필수(CLS12).
-- 강사 삭제(FK set null) · 체육관 삭제 cascade는 검사하지 않는다: 남은 PT는 "강사 지정 필요"로 보인다.
create function public.check_class_instructor() returns trigger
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
create trigger classes_instructor before insert or update of instructor_id, kind on public.classes
for each row execute function public.check_class_instructor();

-- 강사(직원)를 지우면 그 수업들에 이름을 글자로 남긴다. 체육관째 지울 때는 수업도 함께 지워지니 건너뛴다.
create function public.keep_instructor_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.gyms where id = old.gym_id) then
    return old;
  end if;
  update public.classes c
  set instructor = coalesce(old.name, u.raw_user_meta_data ->> 'name', split_part(u.email, '@', 1))
  from auth.users u
  where u.id = old.user_id and c.gym_id = old.gym_id and c.instructor_id = old.user_id;
  return old;
end $$;
create trigger gym_staff_keep_instructor_name before delete on public.gym_staff
for each row execute function public.keep_instructor_name();

-- ── 수업이 쓸 수 있는 이용권 상품 ───────────────────────────
create table public.class_pass_products (
  class_id uuid not null,
  product_id uuid not null,
  gym_id uuid not null,
  primary key (class_id, product_id),
  foreign key (gym_id, class_id) references public.classes (gym_id, id) on delete cascade,
  foreign key (gym_id, product_id) references public.pass_products (gym_id, id) on delete cascade
);
create index on public.class_pass_products (gym_id, product_id);

-- ── 예약에 쓴 이용권 ────────────────────────────────────────
-- null = 이용권 없이 대표 · 강사가 넣은 예약 (차감 없음). 이용권을 지우면 기록만 비운다.
alter table public.class_bookings
  add column membership_id uuid,
  add foreign key (gym_id, membership_id) references public.memberships (gym_id, id) on delete set null (membership_id);
create index on public.class_bookings (membership_id) where membership_id is not null;

-- ── 강사 권한: 대표(can_write) 또는 그 수업의 강사 ──────────
drop policy "owner insert" on public.classes;
drop policy "owner update" on public.classes;
drop policy "owner delete" on public.classes;
-- instructor_id는 FK + check_class_instructor로 "이 체육관 대표 · 직원"이 보장된다. 직원은 남에게 넘길 수 없다(with check)
create policy "owner or instructor insert" on public.classes for insert to authenticated
  with check (public.can_write(gym_id) or instructor_id = (select auth.uid()));
create policy "owner or instructor update" on public.classes for update to authenticated
  using (public.can_write(gym_id) or instructor_id = (select auth.uid()))
  with check (public.can_write(gym_id) or instructor_id = (select auth.uid()));
create policy "owner or instructor delete" on public.classes for delete to authenticated
  using (public.can_write(gym_id) or instructor_id = (select auth.uid()));

create function public.is_class_instructor(p_class_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes where id = p_class_id and instructor_id = auth.uid())
$$;
revoke all on function public.is_class_instructor(uuid) from public, anon;
grant execute on function public.is_class_instructor(uuid) to authenticated;

drop policy "owner insert" on public.class_bookings;
drop policy "owner update" on public.class_bookings;
drop policy "owner delete" on public.class_bookings;
create policy "owner or instructor insert" on public.class_bookings for insert to authenticated
  with check (public.can_write(gym_id) or public.is_class_instructor(class_id));
create policy "owner or instructor update" on public.class_bookings for update to authenticated
  using (public.can_write(gym_id) or public.is_class_instructor(class_id))
  with check (public.can_write(gym_id) or public.is_class_instructor(class_id));
create policy "owner or instructor delete" on public.class_bookings for delete to authenticated
  using (public.can_write(gym_id) or public.is_class_instructor(class_id));

alter table public.class_pass_products enable row level security;
create policy "staff read" on public.class_pass_products for select to authenticated
  using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')));
create policy "owner or instructor insert" on public.class_pass_products for insert to authenticated
  with check (public.can_write(gym_id) or public.is_class_instructor(class_id));
create policy "owner or instructor delete" on public.class_pass_products for delete to authenticated
  using (public.can_write(gym_id) or public.is_class_instructor(class_id));
revoke all on public.class_pass_products from anon, authenticated;
grant select, insert, delete on public.class_pass_products to authenticated;

-- 강사(직원)가 참석을 켜도 출석이 생기도록: 출석 insert는 대표만 되는 RLS라 definer로 바꾼다 (그 예약 회원 1건만 만든다)
alter function public.attend_to_checkin() security definer;

-- ── 반복 수업 RPC: 구분 · 강사 · 상품 · (PT) 회원 ───────────
drop function public.create_class_series(uuid, text, text, date, time, int[], date, int, int, int);
drop function public.update_class_series(uuid, text, text, timestamptz, int, int);

-- 요일은 ISO(1=월 … 7=일). 종료는 p_until(종료일) 또는 p_count(횟수) 중 하나. 최대 100개.
-- 개인 수업은 정원 1로 만든다. p_member_id를 주면 모든 회차에 그 회원 예약을 넣는다 (PT).
create function public.create_class_series(
  p_gym_id uuid,
  p_title text,
  p_instructor_id uuid,
  p_starts_on date,
  p_start_time time,
  p_weekdays int[],
  p_until date default null,
  p_count int default null,
  p_duration_min int default 50,
  p_capacity int default null,
  p_kind text default 'group',
  p_product_ids uuid[] default '{}',
  p_member_id uuid default null
) returns uuid
language plpgsql set search_path = '' as $$
declare
  sid uuid := gen_random_uuid();
  n int;
begin
  if p_starts_on is null or p_start_time is null then
    raise exception '시작 날짜와 시각이 필요합니다' using errcode = '23502';
  end if;
  if coalesce(cardinality(p_weekdays), 0) = 0 or not (p_weekdays <@ array[1, 2, 3, 4, 5, 6, 7])
     or (p_until is null) = (p_count is null) or p_count < 1 or p_until < p_starts_on
     -- 'infinity'는 generate_series가 끝나지 않는다
     or not isfinite(p_starts_on) or not coalesce(isfinite(p_until), true) then
    raise exception '반복 조건이 올바르지 않습니다' using errcode = 'CLS05';
  end if;
  if p_count > 100 then
    raise exception '한 번에 최대 100개까지 만들 수 있습니다' using errcode = 'CLS06';
  end if;

  -- 한도 검사용으로 최대 101개까지만 펼친다. 101주 뒤까지 보면 요일이 하나여도 101개가 나온다.
  insert into public.classes (gym_id, title, instructor_id, kind, starts_at, duration_min, capacity, series_id)
  select p_gym_id, p_title, p_instructor_id, p_kind, (d::date + p_start_time) at time zone 'Asia/Seoul', p_duration_min,
         case when p_kind = 'private' then 1 else p_capacity end, sid
  from generate_series(p_starts_on, least(coalesce(p_until, p_starts_on + 7 * 101), p_starts_on + 7 * 101), interval '1 day') d
  where extract(isodow from d)::int = any (p_weekdays)
  order by d
  limit least(coalesce(p_count, 101), 101);

  get diagnostics n = row_count;
  if n = 0 then
    raise exception '기간 안에 선택한 요일이 없습니다' using errcode = 'CLS05';
  end if;
  if n > 100 then -- 예외로 위 insert도 함께 취소된다
    raise exception '한 번에 최대 100개까지 만들 수 있습니다' using errcode = 'CLS06';
  end if;

  insert into public.class_pass_products (class_id, product_id, gym_id)
  select c.id, p, p_gym_id from public.classes c, unnest(coalesce(p_product_ids, '{}')) p where c.series_id = sid;
  if p_member_id is not null then
    insert into public.class_bookings (gym_id, class_id, member_id)
    select p_gym_id, c.id, p_member_id from public.classes c where c.series_id = sid;
  end if;
  return sid;
end $$;

-- 기준 수업과 같은 시리즈의 이후 회차(기준 포함)를 같은 값으로 덮어쓴다. 날짜는 회차마다 유지하고 시각만 바꾼다.
-- 정원을 예약 인원보다 줄이는 회차가 하나라도 있으면 CLS02로 전체 취소. p_product_ids가 null이면 상품은 그대로.
create function public.update_class_series(
  p_class_id uuid,
  p_title text,
  p_instructor_id uuid,
  p_starts_at timestamptz,
  p_duration_min int,
  p_capacity int,
  p_product_ids uuid[] default null
) returns int
language plpgsql set search_path = '' as $$
declare
  base public.classes;
  ids uuid[];
  n int;
begin
  select * into base from public.classes where id = p_class_id; -- RLS: 다른 체육관 수업은 보이지 않는다
  if base.series_id is null then
    raise exception '반복 수업이 아닙니다' using errcode = 'CLS08';
  end if;
  -- 시각을 앞당기면 기준 회차가 starts_at 조건에서 빠지므로 대상을 먼저 정해 둔다
  ids := array(select id from public.classes where series_id = base.series_id and starts_at >= base.starts_at);
  if p_starts_at is null then
    raise exception '시작 시각이 필요합니다' using errcode = '23502';
  end if;
  if (p_starts_at at time zone 'Asia/Seoul')::date <> (base.starts_at at time zone 'Asia/Seoul')::date then
    raise exception '이후 수업 모두 수정에서는 날짜를 바꿀 수 없습니다' using errcode = 'CLS07';
  end if;

  update public.classes c
  set title = p_title,
      instructor_id = p_instructor_id,
      starts_at = ((c.starts_at at time zone 'Asia/Seoul')::date + (p_starts_at at time zone 'Asia/Seoul')::time) at time zone 'Asia/Seoul',
      duration_min = p_duration_min,
      capacity = p_capacity
  where c.id = any (ids);
  get diagnostics n = row_count;

  if p_product_ids is not null then
    delete from public.class_pass_products where class_id = any (ids);
    insert into public.class_pass_products (class_id, product_id, gym_id)
    select c.id, p, c.gym_id from public.classes c, unnest(p_product_ids) p where c.id = any (ids);
  end if;
  return n;
end $$;

revoke all on function public.create_class_series(uuid, text, uuid, date, time, int[], date, int, int, int, text, uuid[], uuid) from public, anon;
revoke all on function public.update_class_series(uuid, text, uuid, timestamptz, int, int, uuid[]) from public, anon;
grant execute on function public.create_class_series(uuid, text, uuid, date, time, int[], date, int, int, int, text, uuid[], uuid) to authenticated;
grant execute on function public.update_class_series(uuid, text, uuid, timestamptz, int, int, uuid[]) to authenticated;
