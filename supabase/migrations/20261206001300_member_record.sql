-- 회원 본인 기록: 이용권, 최근 출석, 지난 수업 참석. PRD: docs/wiki/prd-member-app.md M4.
-- M3와 같이 테이블 권한 없이 RPC 하나로 본다. 본인은 my_member(= members.user_id = auth.uid())로만 정한다.
-- "지난 수업"은 이미 시작한 수업: 시작 전 수업은 회원 화면의 "내 예약"에 있다.

create function public.member_record(p_gym_id uuid) returns jsonb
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
      select jsonb_agg(jsonb_build_object('name', p.name, 'starts_on', p.starts_on, 'ends_on', p.ends_on) order by p.ends_on desc, p.starts_on desc)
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

-- 회원별 최근 출석·30일 집계용 (기존 (gym_id, member_id)는 시각 정렬이 없어 회원 출석을 다 읽고 정렬한다)
create index on public.attendances (gym_id, member_id, checked_in_at desc);

revoke all on function public.member_record(uuid) from public, anon;
grant execute on function public.member_record(uuid) to authenticated;
