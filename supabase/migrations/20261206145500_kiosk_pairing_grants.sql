-- 20261206144000에서 빠진 실행 권한. 원격 DB는 새 함수를 authenticated에 자동으로 열지 않는다 (명시적 grant 필요).
-- gym_staff_list는 다시 만들면서 예전 grant가 사라졌다.
grant execute on function public.kiosk_request_pairing() to authenticated;
grant execute on function public.approve_kiosk(text, text) to authenticated;
grant execute on function public.rename_gym_staff(uuid, text) to authenticated;
grant execute on function public.gym_staff_list() to authenticated;
