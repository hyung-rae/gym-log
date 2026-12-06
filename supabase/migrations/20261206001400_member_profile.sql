-- 회원 기본 정보: 생년월일, 성별 (둘 다 선택). PRD: docs/wiki/prd-members.md §4.4 P-4 (3단계).
-- 미래 날짜는 화면(max=오늘)에서 막는다: check에 current_date를 쓰면 저장 시점에만 검사되어 의미가 흐려진다.

alter table public.members
  add column birth_date date check (birth_date >= date '1900-01-01'),
  add column gender text check (gender in ('male', 'female')); -- null = 선택 안 함
