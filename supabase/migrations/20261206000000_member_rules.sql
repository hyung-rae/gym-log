-- 회원 규칙: 활성 회원만 출석, 전화번호는 숫자만 저장하고 체육관 안에서 중복 불가.
-- 앱·AI 에이전트 어느 경로로 들어와도 같은 규칙이 걸리도록 DB에 둔다.

-- 정지·만료 회원 출석 차단. 에러 코드 MEM01은 app/error-note.tsx에서 문구로 바꾼다.
create function public.check_member_active() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.members where id = new.member_id and status <> 'active') then
    raise exception '활성 회원만 출석할 수 있습니다' using errcode = 'MEM01';
  end if;
  return new;
end $$;

create trigger attendances_member_active before insert on public.attendances
for each row execute function public.check_member_active();

-- 010-1234-5678 / 01012345678 이 같은 번호로 취급되도록 숫자만 남긴다
create function public.normalize_member_phone() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.phone := nullif(regexp_replace(new.phone, '\D', '', 'g'), '');
  return new;
end $$;

create trigger members_normalize_phone before insert or update of phone on public.members
for each row execute function public.normalize_member_phone();

-- 기존 데이터 정리. 정리 후 중복 번호가 있으면 아래 unique 인덱스 생성이 실패한다: 직접 정리 후 다시 적용.
update public.members set phone = nullif(regexp_replace(phone, '\D', '', 'g'), '') where phone ~ '\D';

-- shortcut: 가족이 한 번호를 같이 쓰면 두 번째 회원은 번호 없이 등록해야 함. 그런 요구가 생기면 경고로 완화.
create unique index members_gym_phone_key on public.members (gym_id, phone);
