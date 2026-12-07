-- 발급한 이용권의 총 횟수를 고칠 수 있게 한다 (2026-12-07 결정): "PT 10회 + 서비스 2회"는 이용권의 횟수를 12로.
-- 기간 서비스(종료일 연장)와 같은 방식이고, 쓰기는 전처럼 대표만(RLS can_write). 상품(product_id)은 그대로 못 바꾼다.
grant update (total_count) on public.memberships to authenticated;
