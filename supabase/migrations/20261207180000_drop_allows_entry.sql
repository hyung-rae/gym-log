-- 이용권 상품의 "입장 가능"을 없앤다 (2026-12-07 결정): 모든 이용권으로 키오스크 출석.
-- 키오스크는 다시 "오늘 유효한 이용권"(has_valid_pass)만 본다. 수업 예약 규칙(pick_pass)은 그대로.

-- 20261207160000 본문, has_entry_pass → has_valid_pass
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
  if not public.has_valid_pass(p_member_id) then
    raise exception '유효한 이용권이 없습니다' using errcode = 'MEM03';
  end if;
  insert into public.attendances (gym_id, member_id) values (gym, p_member_id);
  update public.gym_staff set last_seen_at = now() where gym_id = gym and user_id = auth.uid();
  return 'checked_in';
end $$;

-- 20261207160000 본문, passes에서 allows_entry만 뺌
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
        'name', p.name, 'starts_on', p.starts_on, 'ends_on', p.ends_on,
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

-- 20261207150000 본문, 입장 복사만 뺌
create or replace function public.membership_from_product() returns trigger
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
  new.ends_on := coalesce(new.ends_on,
    (new.starts_on + make_interval(months => coalesce(p.duration_months, 0), days => coalesce(p.duration_days, 0)))::date - 1);
  return new;
end $$;

drop function public.has_entry_pass(uuid);
alter table public.memberships drop column allows_entry;
alter table public.pass_products drop column allows_entry;
