-- 초대 코드 제거: 직원은 대표가 계정을 만들고(20261206153000), 키오스크는 기기 연결 코드로 붙는다(20261206144000).
-- invite_attempts는 남긴다: 회원 연결 코드(redeem_link_code)·키오스크 승인(approve_kiosk)이 틀린 시도 횟수에 쓴다.

drop function public.redeem_invite(text);
drop function public.create_invite(text);
drop table public.gym_invites;
