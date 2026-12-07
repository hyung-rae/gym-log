-- 반복 PT와 이용권 횟수 (수업 PRD §11, 2026-12-08 결정): 반복은 횟수를 다 써도 계속 만들고(자리 유지),
-- 횟수가 얼마 안 남으면 직원에게 알린다. 재등록하면 "차감 없음"으로 잡혀 있던 앞으로의 예약에 새 이용권을 붙인다.

-- ── 이용권 이어 붙이기 ──────────────────────────────────────
-- 그 회원의 앞으로의 예약 중 이용권 없이 들어간 것(차감 없음)에, 지금 쓸 수 있는 이용권을 앞 일정부터 붙인다.
-- 규칙은 예약할 때와 같다(pick_pass: 수업이 받는 상품 · 그 날짜에 유효 · 횟수 남음). 지난 일정 · 휴강 · 돌려준 예약은 건드리지 않는다.
-- 내부용: 이용권을 발급하거나 횟수 · 기간을 고칠 때 트리거가 부른다. 잠금 순서는 booking_pass와 같이 이용권 행 먼저.
create function public.attach_passes(p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b record;
  pick uuid;
begin
  perform 1 from public.memberships where member_id = p_member_id for no key update;
  for b in
    select bk.gym_id, bk.class_id
    from public.class_bookings bk join public.classes c on c.id = bk.class_id
    where bk.member_id = p_member_id and bk.membership_id is null and not bk.waived
      and c.canceled_at is null and c.starts_at > now()
    order by c.starts_at, c.id
  loop
    pick := (public.pick_pass(b.class_id, p_member_id)).membership_id;
    if pick is not null then
      update public.class_bookings set membership_id = pick where class_id = b.class_id and member_id = p_member_id;
    end if;
  end loop;
end $$;
revoke all on function public.attach_passes(uuid) from public, anon, authenticated;

create function public.memberships_attach() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.attach_passes(new.member_id);
  return null;
end $$;
revoke all on function public.memberships_attach() from public, anon, authenticated;
create trigger memberships_attach after insert or update of total_count, starts_on, ends_on on public.memberships
for each row execute function public.memberships_attach();

-- ── 횟수가 곧 끝나는 반복 PT ────────────────────────────────
-- 살아 있는 PT 반복(회원이 정해진 규칙)마다:
--   left_count = 그 수업에 쓸 수 있는 이용권들의 (총 횟수 − 이미 지난 수업에 쓴 횟수). 앞으로 잡힌 예약은 아직 "남은" 쪽이다
--                (일정은 미리 만들어지며 차감되므로, 예약 기준 잔여로 세면 알림이 몇 주 일찍 뜬다)
--   unpaid     = 앞으로의 일정 중 이용권 없이(차감 없음) 잡힌 예약 수
-- 남은 횟수가 p_within 이하이거나 차감 없는 일정이 있으면 돌려준다. 횟수 제한 없는 이용권이 있으면 뺀다.
-- invoker: RLS 그대로(직원만 본다). 대시보드 · 일정 상세가 부른다
create function public.pt_ending(p_gym_id uuid, p_within int default 3)
returns table (schedule_id uuid, course_id uuid, title text, member_id uuid, member_name text,
               left_count int, unpaid int, next_class_id uuid, next_unpaid_at timestamptz)
language sql stable set search_path = '' as $$
  with s as (
    select cs.id, cs.course_id, cs.member_id, co.title
    from public.course_schedules cs join public.courses co on co.id = cs.course_id
    where cs.gym_id = p_gym_id and cs.member_id is not null and co.archived_at is null
      and (cs.ends_on is null or cs.ends_on >= public.kst_today())
  ), p as (
    select s.id,
      coalesce(bool_or(m.id is not null and m.total_count is null), false) as unlimited,
      coalesce(sum(greatest(0, m.total_count - (
        select count(*) from public.class_bookings b join public.classes c on c.id = b.class_id
        where b.membership_id = m.id and not b.waived and c.canceled_at is null and c.starts_at <= now()
      ))), 0)::int as left_count
    from s
    left join public.course_pass_products cp on cp.course_id = s.course_id
    left join public.memberships m on m.product_id = cp.product_id and m.member_id = s.member_id and m.ends_on >= public.kst_today()
    group by s.id
  ), u as (
    select s.id,
      (count(*) filter (where b.membership_id is null))::int as unpaid,
      min(c.starts_at) filter (where b.membership_id is null) as next_unpaid_at,
      (array_agg(c.id order by c.starts_at))[1] as next_class_id
    from s
    join public.classes c on c.schedule_id = s.id and c.canceled_at is null and c.starts_at > now()
    join public.class_bookings b on b.class_id = c.id and b.member_id = s.member_id and not b.waived
    group by s.id
  )
  select s.id, s.course_id, s.title, s.member_id, mb.name, p.left_count, coalesce(u.unpaid, 0), u.next_class_id, u.next_unpaid_at
  from s
  join p on p.id = s.id
  join public.members mb on mb.id = s.member_id
  left join u on u.id = s.id
  where not p.unlimited and (p.left_count <= p_within or coalesce(u.unpaid, 0) > 0)
  order by p.left_count, u.next_unpaid_at nulls last, mb.name
$$;
revoke all on function public.pt_ending(uuid, int) from public, anon;
grant execute on function public.pt_ending(uuid, int) to authenticated;
