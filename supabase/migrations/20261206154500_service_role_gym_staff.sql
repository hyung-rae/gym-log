-- 직원 계정 관리(app/admin/staff/actions.ts)는 관리자 키(service_role)로 gym_staff를 읽고 쓴다.
-- 원격 DB는 마이그레이션이 만든 표를 service_role에 자동으로 열지 않으므로 필요한 것만 연다 (삭제는 auth 계정 삭제의 cascade로)
grant select, insert, update on public.gym_staff to service_role;
