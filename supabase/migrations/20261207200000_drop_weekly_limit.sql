-- 이용권 상품의 "주 횟수"를 없앤다 (2026-12-07 결정): 상품은 기간 + 총 횟수(선택)만.
-- 예약 규칙은 총 횟수만 본다: pick_pass의 reason은 ok · none · used_up, 회원 예약 거부는 MEM03 · PAS03 (PAS02는 없어진다).

-- 이용권 사용 횟수 (20261207160000에서 주 단위 세기만 뺌). invoker: 직원이 부르면 RLS 그대로, 회원 · 키오스크가 부르면 0.
drop function public.pass_use_count(uuid, date);
create function public.pass_use_count(p_membership_id uuid) returns int
language sql stable set search_path = '' as $$
  select count(*)::int
  from public.class_bookings b join public.classes c on c.id = b.class_id
  where b.membership_id = p_membership_id and not b.waived and c.canceled_at is null
$$;
revoke all on function public.pass_use_count(uuid) from public, anon;
grant execute on function public.pass_use_count(uuid) to authenticated;

-- 이 회원이 이 수업에 쓸 이용권. reason: ok(골랐음) · none(쓸 이용권 없음) · used_up(횟수 다 씀).
-- invoker: 대표 · 강사 화면의 "넘침" 경고에도 쓴다.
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
    join public.class_pass_products cp on cp.class_id = cls.id and cp.product_id = m.product_id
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

-- 20261207160000 본문, PAS02(주 횟수)만 뺌
-- 순서: 연결 → 상태(MEM01) → PT(CLS13) → 시작 전(CLS09) → 예약 가능 기간(CLS10) → 이미 예약(성공)
--       → 이용권(MEM03 · PAS03) → 정원 · 휴강(트리거)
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
  -- 이미 예약했으면 그대로 성공 (두 번 눌러도 안전). 이용권 · 정원 검사보다 먼저 봐야 방금 쓴 횟수로 엉뚱한 PAS03이 안 난다
  if exists (select 1 from public.class_bookings where class_id = cls.id and member_id = me.id) then
    return;
  end if;
  -- 트리거와 같은 잠금을 먼저 잡고 고른다 (고른 뒤 다른 예약이 끼어들지 않게)
  perform 1 from public.memberships where member_id = me.id for no key update;
  pick := public.pick_pass(cls.id, me.id);
  if pick.reason = 'used_up' then
    raise exception '이용권 횟수를 다 썼습니다' using errcode = 'PAS03';
  elsif pick.membership_id is null then
    raise exception '이 수업에 쓸 수 있는 이용권이 없습니다' using errcode = 'MEM03';
  end if;
  insert into public.class_bookings (gym_id, class_id, member_id, membership_id) values (cls.gym_id, cls.id, me.id, pick.membership_id)
  on conflict (class_id, member_id) do nothing;
end $$;

-- 20261207180000 본문, passes에서 weekly_limit · week_used만 뺌
create or replace function public.member_record(p_gym_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.members := public.my_member(p_gym_id);
  -- 30일 집계 기준: 오늘 0시(KST). 수업 참석률은 직원 화면 회원 상세(class-history.tsx)와 같이 [오늘-30일, 오늘)
  day_start constant timestamptz := public.kst_today()::timestamp at time zone 'Asia/Seoul';
begin
  if me.id is null then
    raise exception '연결된 회원이 아닙니다' using errcode = '42501';
  end if;
  return jsonb_build_object(
    -- 이용권 상태 계산(lib/membership.ts passState)에 쓰는 최근 이용권. 메모는 직원용이라 뺀다
    'passes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', p.name, 'starts_on', p.starts_on, 'ends_on', p.ends_on,
        'total_count', p.total_count, 'used', public.pass_use_count(p.id)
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

-- 20261207180000 본문, 주 횟수 복사만 뺌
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
  new.ends_on := coalesce(new.ends_on,
    (new.starts_on + make_interval(months => coalesce(p.duration_months, 0), days => coalesce(p.duration_days, 0)))::date - 1);
  return new;
end $$;

alter table public.memberships drop column weekly_limit;
alter table public.pass_products drop column weekly_limit;
