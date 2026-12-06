-- 가입 ①단계(app/signup): 이미 가입을 마친 이메일이면 인증 코드를 보내지 않고 로그인으로 보낸다.
-- 가입을 마쳤다 = 비밀번호가 있다. ②까지만 하고 멈춘 계정(비밀번호 없음)은 false → 다시 인증해 ③으로 간다.
-- 이메일 가입 여부가 드러난다(계정 열거). 가입 화면 안내를 위해 받아들인 선택이다. 인증 코드 발송은 Supabase가 이메일별로 제한한다.
create function public.email_registered(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users
    where lower(email) = lower(trim(p_email)) and coalesce(encrypted_password, '') <> ''
  );
$$;

revoke all on function public.email_registered(text) from public;
grant execute on function public.email_registered(text) to anon, authenticated;
