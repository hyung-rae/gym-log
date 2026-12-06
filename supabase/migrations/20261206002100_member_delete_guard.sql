-- 삭제 보호: 출석·이용권·예약 기록이 있는 회원은 삭제하지 않고 탈퇴로 바꾼다. PRD: docs/wiki/prd-members.md §4.6 X-1·X-2, D-4 (5단계).
-- 이력은 분쟁 때 근거라서. 기록이 없는 회원(잘못 등록)은 그대로 삭제된다. 에러 문구는 app/error-note.tsx MEM02.
-- 체육관 삭제 cascade는 막지 않는다: 그때는 체육관 행이 이미 지워져 있다 (check_class_deletable과 같은 방침).
-- security definer: 부른 직원의 RLS와 상관없이 기록과 체육관 행을 본다 (테이블은 읽기만).

create function public.check_member_deletable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.gyms where id = old.gym_id) then
    return old; -- 체육관 삭제 cascade
  end if;
  if exists (select 1 from public.attendances where member_id = old.id)
    or exists (select 1 from public.memberships where member_id = old.id)
    or exists (select 1 from public.class_bookings where member_id = old.id) then
    raise exception '기록이 있는 회원은 삭제할 수 없습니다. 탈퇴로 바꿔 주세요' using errcode = 'MEM02';
  end if;
  return old;
end $$;

create trigger check_member_deletable before delete on public.members
  for each row execute function public.check_member_deletable();

revoke all on function public.check_member_deletable() from public, anon, authenticated;
