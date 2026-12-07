-- 이용권 · 수업 · PT 재설계 2단계: 예약 규칙. 기획안: 아티팩트 "Gym Log" #plan-use (2026-12-07)
-- - 예약 1건 = 이용권 1회. 쓰는 이용권은 자동으로 고른다: 수업 날짜에 유효하고, 수업이 받는 상품이고, 횟수가 남은 것 중 종료일이 가까운 것
-- - 횟수에서 빠지는 예약: 시작 전 취소(행이 지워짐) · 휴강 수업 · 돌려준 예약(waived). 노쇼는 차감
-- - 주 횟수는 월~일(KST) 예약 수. 이월 없음
-- - 회원 셀프 예약은 규칙을 지키고(MEM03 · PAS02 · PAS03), 대표 · 강사 예약은 이용권이 없거나 넘쳐도 된다 (이용권 없이 = 차감 없음)
-- - 개인 수업(PT)은 회원이 직접 예약 · 취소하지 않고(CLS13), 남의 PT는 회원 시간표에 보이지 않는다
-- - 키오스크 입장은 "입장 가능" 이용권만

-- ── 횟수 돌려주기 ──────────────────────────────────────────
-- 노쇼 · PT 당일 취소를 대표 · 강사가 돌려줄 때 켠다. 쓰기 정책은 기존 "owner or instructor update"
alter table public.class_bookings add column waived boolean not null default false;
grant update (waived) on public.class_bookings to authenticated;

-- 이용권 사용 횟수. p_week_start(월요일)를 주면 그 주(KST) 수업만 센다.
-- invoker: 직원이 부르면 RLS 그대로, 회원 · 키오스크가 부르면 0.
create function public.pass_use_count(p_membership_id uuid, p_week_start date default null) returns int
language sql stable set search_path = '' as $$
  select count(*)::int
  from public.class_bookings b join public.classes c on c.id = b.class_id
  where b.membership_id = p_membership_id and not b.waived and c.canceled_at is null
    and (p_week_start is null
         or (c.starts_at at time zone 'Asia/Seoul')::date between p_week_start and p_week_start + 6)
$$;

-- 이 회원이 이 수업에 쓸 이용권. reason: ok(골랐음) · none(쓸 이용권 없음) · week_full(이번 주 다 씀) · used_up(횟수 다 씀).
-- 여러 이유가 겹치면 week_full을 알린다 (다음 주에는 예약할 수 있으니). invoker: 대표 · 강사 화면의 "넘침" 경고에도 쓴다.
create function public.pick_pass(p_class_id uuid, p_member_id uuid, out membership_id uuid, out reason text)
language plpgsql stable set search_path = '' as $$
declare
  cls public.classes;
  d date;
  wk date;
  p public.memberships;
begin
  reason := 'none';
  select * into cls from public.classes where id = p_class_id;
  if cls.id is null then
    return;
  end if;
  d := (cls.starts_at at time zone 'Asia/Seoul')::date;
  wk := d - (extract(isodow from d)::int - 1);
  for p in
    select m.* from public.memberships m
    join public.class_pass_products cp on cp.class_id = cls.id and cp.product_id = m.product_id
    where m.member_id = p_member_id and m.gym_id = cls.gym_id and m.starts_on <= d and m.ends_on >= d
    order by m.ends_on, m.created_at, m.id
  loop
    if p.total_count is not null and public.pass_use_count(p.id) >= p.total_count then
      if reason = 'none' then reason := 'used_up'; end if;
      continue;
    end if;
    if p.weekly_limit is not null and public.pass_use_count(p.id, wk) >= p.weekly_limit then
      reason := 'week_full';
      continue;
    end if;
    membership_id := p.id;
    reason := 'ok';
    return;
  end loop;
end $$;

-- 예약에 이용권을 붙인다. 비워 두면 자동 선택(없으면 null = 차감 없음), 직접 주면 그 회원 것인지만 본다.
-- 회원의 이용권 행을 잠가 같은 회원의 동시 예약이 횟수를 함께 넘지 않게 한다.
-- 트리거 이름 순서상 정원 검사(class_bookings_capacity: 수업 잠금) 뒤에 돈다 → 잠금 순서는 늘 수업 → 이용권.
-- no key update: 예약 FK 검사(key share)와는 부딪치지 않는다.
create function public.booking_pass() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.memberships where member_id = new.member_id for no key update;
  if new.membership_id is null then
    new.membership_id := (public.pick_pass(new.class_id, new.member_id)).membership_id;
  elsif not exists (select 1 from public.memberships where id = new.membership_id and member_id = new.member_id) then
    raise exception '이 회원의 이용권이 아닙니다' using errcode = '23503';
  end if;
  return new;
end $$;
create trigger class_bookings_pass before insert on public.class_bookings
for each row execute function public.booking_pass();

-- 키오스크 입장용: 오늘(KST) 유효하고 입장 가능한 이용권이 있는가. PT 전용권만 있으면 false.
-- 회원 목록의 "유효 이용권"(has_valid_pass)은 그대로 둔다.
create function public.has_entry_pass(p_member_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.memberships
    where member_id = p_member_id and allows_entry and starts_on <= public.kst_today() and ends_on >= public.kst_today()
  )
$$;

-- 20261207120000 본문 + 입장 가능 이용권
create or replace function public.kiosk_check_in(p_member_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  gym uuid := public.my_kiosk_gym();
  day_start timestamptz := ((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul';
  st text;
begin
  if gym is null then
    raise exception '키오스크 계정이 아닙니다' using errcode = '42501';
  end if;
  -- 회원 행을 잠가 두 번 연달아 눌러도 출석이 1건만 생긴다
  select status into st from public.members where id = p_member_id and gym_id = gym for update;
  if not found then
    raise exception '회원을 찾을 수 없습니다' using errcode = 'KSK02';
  end if;
  if exists (
    select 1 from public.attendances
    where gym_id = gym and member_id = p_member_id and checked_in_at >= day_start and checked_in_at < day_start + interval '1 day'
  ) then
    perform public.attend_booked_classes(gym, p_member_id, now()); -- 아침 운동 후 저녁 수업에 다시 온 경우
    return 'already';
  end if;
  -- 상태를 이용권보다 먼저: 정지·탈퇴 회원은 이용권이 있어도 MEM01 (출석 트리거와 같은 코드)
  if st <> 'active' then
    raise exception '활성 회원만 출석할 수 있습니다' using errcode = 'MEM01';
  end if;
  if not public.has_entry_pass(p_member_id) then
    raise exception '입장할 수 있는 이용권이 없습니다' using errcode = 'MEM03';
  end if;
  insert into public.attendances (gym_id, member_id) values (gym, p_member_id);
  update public.gym_staff set last_seen_at = now() where gym_id = gym and user_id = auth.uid();
  return 'checked_in';
end $$;

-- ── 회원 셀프 예약 · 취소 ──────────────────────────────────
-- 순서: 연결 → 상태(MEM01) → PT(CLS13) → 시작 전(CLS09) → 예약 가능 기간(CLS10) → 이미 예약(성공)
--       → 이용권(MEM03 · PAS02 · PAS03) → 정원 · 휴강(트리거)
create or replace function public.member_book(p_class_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cls public.classes;
  me public.members;
  pick record;
begin
  -- 수업 행을 먼저 잠근다: 두 번 누르기가 동시에 와도 두 번째는 첫 예약 커밋 뒤의 상태를 보고 아래 exists에서 끝난다
  select * into cls from public.classes where id = p_class_id for update;
  me := public.my_member(cls.gym_id);
  if cls.id is null or me.id is null then
    raise exception '연결된 회원이 아닙니다' using errcode = '42501';
  end if;
  if me.status <> 'active' then
    raise exception '활성 회원만 예약할 수 있습니다' using errcode = 'MEM01';
  end if;
  if cls.kind = 'private' then
    raise exception '개인 수업은 강사에게 요청해 주세요' using errcode = 'CLS13';
  end if;
  if cls.starts_at <= now() then
    raise exception '이미 시작한 수업입니다' using errcode = 'CLS09';
  end if;
  if cls.starts_at > now() + public.member_booking_window() then
    raise exception '예약 가능 기간이 아닙니다' using errcode = 'CLS10';
  end if;
  -- 이미 예약했으면 그대로 성공 (두 번 눌러도 안전). 이용권 · 정원 검사보다 먼저 봐야 방금 쓴 횟수로 엉뚱한 PAS02가 안 난다
  if exists (select 1 from public.class_bookings where class_id = cls.id and member_id = me.id) then
    return;
  end if;
  -- 트리거와 같은 잠금을 먼저 잡고 고른다 (고른 뒤 다른 예약이 끼어들지 않게)
  perform 1 from public.memberships where member_id = me.id for no key update;
  pick := public.pick_pass(cls.id, me.id);
  if pick.reason = 'week_full' then
    raise exception '이번 주 예약 횟수를 다 썼습니다' using errcode = 'PAS02';
  elsif pick.reason = 'used_up' then
    raise exception '이용권 횟수를 다 썼습니다' using errcode = 'PAS03';
  elsif pick.membership_id is null then
    raise exception '이 수업에 쓸 수 있는 이용권이 없습니다' using errcode = 'MEM03';
  end if;
  insert into public.class_bookings (gym_id, class_id, member_id, membership_id) values (cls.gym_id, cls.id, me.id, pick.membership_id)
  on conflict (class_id, member_id) do nothing;
end $$;

-- 회원 예약 취소: 시작 전까지 언제든, 지우면 횟수도 돌아온다. PT는 강사 · 대표가 처리(CLS13). 휴강 수업은 트리거가 CLS03.
create or replace function public.member_cancel(p_class_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cls public.classes;
  me public.members;
begin
  select * into cls from public.classes where id = p_class_id;
  me := public.my_member(cls.gym_id);
  if cls.id is null or me.id is null then
    raise exception '연결된 회원이 아닙니다' using errcode = '42501';
  end if;
  if cls.kind = 'private' then
    raise exception '개인 수업은 강사에게 요청해 주세요' using errcode = 'CLS13';
  end if;
  if cls.starts_at <= now() then
    raise exception '이미 시작한 수업입니다' using errcode = 'CLS09';
  end if;
  delete from public.class_bookings where class_id = cls.id and member_id = me.id;
end $$;

-- 회원 시간표: 구분(kind)과 예약 가능 여부(pass)를 더한다. 반환 열이 바뀌므로 drop 후 다시 만든다.
-- pass: 내가 예약하지 않은 시작 전 · 휴강 아닌 수업에만 pick_pass의 reason (ok면 예약 가능), 그 밖은 null.
-- 남의 PT는 보이지 않는다. 강사 이름은 직원 이름 → 계정 이름 → 삭제된 강사 이름(글자) 순.
drop function public.member_classes(uuid, timestamptz, timestamptz);
create function public.member_classes(p_gym_id uuid, p_from timestamptz, p_to timestamptz)
returns table (id uuid, title text, instructor text, kind text, starts_at timestamptz, duration_min int, capacity int,
               booked int, canceled boolean, mine boolean, pass text)
language plpgsql stable security definer set search_path = '' as $$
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
revoke all on function public.member_classes(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.member_classes(uuid, timestamptz, timestamptz) to authenticated;

-- 회원 내 기록: 이용권마다 횟수(쓴 · 총 · 이번 주 쓴 · 주 한도)와 입장 가능을 더한다. 나머지는 20261206001300 그대로
create or replace function public.member_record(p_gym_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.members := public.my_member(p_gym_id);
  -- 30일 집계 기준: 오늘 0시(KST). 수업 참석률은 직원 화면 회원 상세(class-history.tsx)와 같이 [오늘-30일, 오늘)
  day_start constant timestamptz := public.kst_today()::timestamp at time zone 'Asia/Seoul';
  week_start constant date := public.kst_today() - (extract(isodow from public.kst_today())::int - 1);
begin
  if me.id is null then
    raise exception '연결된 회원이 아닙니다' using errcode = '42501';
  end if;
  return jsonb_build_object(
    -- 이용권 상태 계산(lib/membership.ts passState)에 쓰는 최근 이용권. 메모는 직원용이라 뺀다
    'passes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', p.name, 'starts_on', p.starts_on, 'ends_on', p.ends_on, 'allows_entry', p.allows_entry,
        'total_count', p.total_count, 'used', public.pass_use_count(p.id),
        'weekly_limit', p.weekly_limit, 'week_used', public.pass_use_count(p.id, week_start)
      ) order by p.ends_on desc, p.starts_on desc)
      from (select * from public.memberships where gym_id = p_gym_id and member_id = me.id order by ends_on desc, starts_on desc limit 10) p
    ), '[]'::jsonb),
    'checkins', coalesce((
      select jsonb_agg(a.checked_in_at order by a.checked_in_at desc)
      from (select checked_in_at from public.attendances where gym_id = p_gym_id and member_id = me.id order by checked_in_at desc limit 30) a
    ), '[]'::jsonb),
    -- 출석은 오늘 출석도 바로 보이게 오늘 포함: [오늘-29일 0시, 지금]
    'month_checkins', (
      select count(*) from public.attendances
      where gym_id = p_gym_id and member_id = me.id and checked_in_at >= day_start - interval '29 days'
    ),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'starts_at', x.starts_at, 'canceled', x.canceled, 'attended', x.attended) order by x.starts_at desc, x.id)
      from (
        select c.id, c.title, c.starts_at, c.canceled_at is not null as canceled, b.attended
        from public.class_bookings b join public.classes c on c.id = b.class_id
        where b.gym_id = p_gym_id and b.member_id = me.id and c.starts_at <= now()
        order by c.starts_at desc, c.id limit 20
      ) x
    ), '[]'::jsonb),
    -- 참석률은 휴강을 뺀 수업 기준
    'month_classes', (
      select count(*) from public.class_bookings b join public.classes c on c.id = b.class_id
      where b.gym_id = p_gym_id and b.member_id = me.id and c.canceled_at is null
        and c.starts_at >= day_start - interval '30 days' and c.starts_at < day_start
    ),
    'month_attended', (
      select count(*) from public.class_bookings b join public.classes c on c.id = b.class_id
      where b.gym_id = p_gym_id and b.member_id = me.id and c.canceled_at is null and b.attended
        and c.starts_at >= day_start - interval '30 days' and c.starts_at < day_start
    )
  );
end $$;

-- 대표 · 강사 화면(횟수 표시 · 넘침 경고)이 부른다. invoker라 RLS가 그대로 걸린다
revoke all on function public.pass_use_count(uuid, date) from public, anon;
revoke all on function public.pick_pass(uuid, uuid) from public, anon;
revoke all on function public.booking_pass() from public, anon, authenticated;
revoke all on function public.has_entry_pass(uuid) from public, anon, authenticated;
grant execute on function public.pass_use_count(uuid, date) to authenticated;
grant execute on function public.pick_pass(uuid, uuid) to authenticated;
