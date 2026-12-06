-- 직원 계정: 대표가 만든다(서버 액션 + Supabase 관리자 API, 아이디@staff.gymlog.invalid). 가입·초대 코드 없음.
-- 초기 비밀번호를 그대로 쓰는지 알기 위해 본인이 바꾼 시각을 남긴다 (대표가 재설정하면 다시 null)

alter table public.gym_staff add column password_changed_at timestamptz;

-- 본인이 비밀번호를 바꾼 뒤 부른다 (권유 배너를 끈다)
create function public.mark_password_changed() returns void
language sql security definer set search_path = '' as $$
  update public.gym_staff set password_changed_at = now() where user_id = auth.uid()
$$;

-- 목록에 비밀번호 변경 여부 추가 (반환 형태가 바뀌어 다시 만든다)
drop function public.gym_staff_list();
create function public.gym_staff_list()
returns table (user_id uuid, email text, role text, name text, last_seen_at timestamptz, password_changed_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.user_id, u.email::text, s.role, s.name, s.last_seen_at, s.password_changed_at, s.created_at
  from public.gym_staff s left join auth.users u on u.id = s.user_id
  where s.gym_id = public.my_owner_gym()
  order by s.created_at
$$;

revoke all on function public.mark_password_changed() from public, anon;
revoke all on function public.gym_staff_list() from public, anon;
grant execute on function public.mark_password_changed() to authenticated;
grant execute on function public.gym_staff_list() to authenticated;
