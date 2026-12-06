-- 직원(staff)은 읽기 전용: 업무 테이블 쓰기와 쓰기 RPC는 can_write()를 통과해야 한다.
-- 지금은 "그 체육관의 대표인가". 직원 권한 세부 설정은 나중에 이 함수만 바꿔 확장한다.
create function public.can_write(p_gym uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.gym_staff
    where user_id = auth.uid() and gym_id = p_gym and role = 'owner'
  )
$$;
grant execute on function public.can_write(uuid) to authenticated;

-- "staff all"(owner·staff 읽기/쓰기)을 읽기와 쓰기로 나눈다
do $$
declare t text;
begin
  foreach t in array array['members', 'attendances', 'classes', 'class_bookings', 'memberships'] loop
    execute format('drop policy "staff all" on public.%I', t);
    execute format($p$create policy "staff read" on public.%I for select to authenticated
      using (gym_id in (select gym_id from public.gym_staff where user_id = (select auth.uid()) and role in ('owner', 'staff')))$p$, t);
    execute format('create policy "owner insert" on public.%I for insert to authenticated with check (public.can_write(gym_id))', t);
    execute format('create policy "owner update" on public.%I for update to authenticated using (public.can_write(gym_id)) with check (public.can_write(gym_id))', t);
    execute format('create policy "owner delete" on public.%I for delete to authenticated using (public.can_write(gym_id))', t);
  end loop;
end $$;

-- 쓰기 RPC(start_hold · end_hold · create_link_code · unlink_member)가 쓰는 검사. 이름은 그대로 두고 쓰기 권한으로 좁힌다
create or replace function public.is_member_staff(p_member_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.gym_id from public.members m
  where m.id = p_member_id and public.can_write(m.gym_id)
$$;
