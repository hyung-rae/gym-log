-- 회원 시간표·예약·취소. PRD: docs/wiki/prd-member-app.md M3.
-- 회원은 테이블 권한 없이 RPC 세 개만 쓴다. 본인·체육관은 members.user_id = auth.uid()로 정하므로 남의 회원 id를 넘길 방법이 없다.
-- 직원 규칙(지난 수업 사후 기록, 이용권 없어도 허용)은 그대로 두고 회원 규칙만 여기서 더한다.
-- 정원(CLS01)·휴강(CLS03)은 기존 트리거가 그대로 검사한다 (definer 함수 안의 insert/delete에도 트리거는 돈다).

-- shortcut: 회원 예약은 2주 앞까지 (PRD M3 열린 질문 1의 안). 체육관별로 바꿔야 하면 gyms에 컬럼을 둔다.
create function public.member_booking_window() returns interval
language sql immutable set search_path = '' as $$ select interval '14 days' $$;

-- 호출자가 그 체육관에 연결된 회원이면 회원 행
create function public.my_member(p_gym_id uuid) returns public.members
language sql stable security definer set search_path = '' as $$
  select * from public.members where gym_id = p_gym_id and user_id = auth.uid()
$$;

-- 기간 안의 수업과 남은 자리 계산용 인원 수, 내 예약 여부. 다른 회원의 이름·명단은 내보내지 않는다.
create function public.member_classes(p_gym_id uuid, p_from timestamptz, p_to timestamptz)
returns table (id uuid, title text, instructor text, starts_at timestamptz, duration_min int, capacity int, booked int, canceled boolean, mine boolean)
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
    select c.id, c.title, c.instructor, c.starts_at, c.duration_min, c.capacity,
           (select count(*)::int from public.class_bookings b where b.class_id = c.id),
           c.canceled_at is not null,
           exists (select 1 from public.class_bookings b where b.class_id = c.id and b.member_id = me.id)
    from public.classes c
    where c.gym_id = p_gym_id and c.starts_at >= p_from and c.starts_at < p_to
    order by c.starts_at, c.id;
end $$;

-- 회원 예약. 순서: 연결 → 상태(MEM01) → 이용권(MEM03) → 시작 전(CLS09) → 예약 가능 기간(CLS10) → 정원·휴강(트리거)
create function public.member_book(p_class_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cls public.classes;
  me public.members;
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
  if not public.has_valid_pass(me.id) then
    raise exception '이용권이 만료되었습니다' using errcode = 'MEM03';
  end if;
  if cls.starts_at <= now() then
    raise exception '이미 시작한 수업입니다' using errcode = 'CLS09';
  end if;
  if cls.starts_at > now() + public.member_booking_window() then
    raise exception '예약 가능 기간이 아닙니다' using errcode = 'CLS10';
  end if;
  -- 이미 예약했으면 그대로 성공 (두 번 눌러도 안전). 정원 트리거보다 먼저 봐야 마감 수업에서 엉뚱한 CLS01이 안 난다
  if exists (select 1 from public.class_bookings where class_id = cls.id and member_id = me.id) then
    return;
  end if;
  insert into public.class_bookings (gym_id, class_id, member_id) values (cls.gym_id, cls.id, me.id)
  on conflict (class_id, member_id) do nothing;
end $$;

-- 회원 예약 취소: 시작 전까지 언제든 (PRD §3 결정 4). 휴강 수업은 트리거가 CLS03.
create function public.member_cancel(p_class_id uuid) returns void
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
  if cls.starts_at <= now() then
    raise exception '이미 시작한 수업입니다' using errcode = 'CLS09';
  end if;
  delete from public.class_bookings where class_id = cls.id and member_id = me.id;
end $$;

revoke all on function public.member_booking_window() from public, anon, authenticated;
revoke all on function public.my_member(uuid) from public, anon, authenticated;
revoke all on function public.member_classes(uuid, timestamptz, timestamptz) from public, anon;
revoke all on function public.member_book(uuid) from public, anon;
revoke all on function public.member_cancel(uuid) from public, anon;
grant execute on function public.member_classes(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.member_book(uuid) to authenticated;
grant execute on function public.member_cancel(uuid) to authenticated;
