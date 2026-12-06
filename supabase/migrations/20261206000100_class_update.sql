-- 수업 수정 지원: 정원을 현재 예약 인원보다 줄이지 못하게 하고, 정원 에러에 전용 코드를 붙인다.
-- (기본 코드 P0001은 모든 raise exception에 쓰여 화면 문구가 섞인다. 코드 → 문구는 app/error-note.tsx)

create or replace function public.check_class_capacity() returns trigger
language plpgsql set search_path = '' as $$
declare
  cap int;
  booked int;
begin
  select capacity into cap from public.classes where id = new.class_id for update;
  if cap is not null then
    select count(*) into booked from public.class_bookings where class_id = new.class_id;
    if booked >= cap then
      raise exception '정원이 가득 찼습니다 (정원 %명)', cap using errcode = 'CLS01';
    end if;
  end if;
  return new;
end $$;

-- update가 수업 행을 잠그므로 예약 트리거(같은 행 for update)와 직렬화된다
create function public.check_class_capacity_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  booked int;
begin
  if new.capacity is not null then
    select count(*) into booked from public.class_bookings where class_id = new.id;
    if booked > new.capacity then
      raise exception '현재 예약 %명보다 정원을 줄일 수 없습니다', booked using errcode = 'CLS02';
    end if;
  end if;
  return new;
end $$;

create trigger classes_capacity_update before update of capacity on public.classes
for each row execute function public.check_class_capacity_update();
