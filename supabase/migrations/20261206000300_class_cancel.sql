-- 휴강: 수업을 지우지 않고 취소 표시한다. 예약·참석 기록은 남기고 새 예약·참석 체크만 막는다.
-- PRD: docs/wiki/prd-classes.md F3. 에러 코드 → 문구는 app/error-note.tsx.

alter table public.classes add column canceled_at timestamptz; -- null = 정상, 값 = 휴강 처리 시각

-- 예약 insert: 휴강 수업 거부(CLS03) + 기존 정원 검사(CLS01)
create or replace function public.check_class_capacity() returns trigger
language plpgsql set search_path = '' as $$
declare
  cap int;
  canceled timestamptz;
  booked int;
begin
  select capacity, canceled_at into cap, canceled from public.classes where id = new.class_id for update;
  if canceled is not null then
    raise exception '휴강한 수업입니다' using errcode = 'CLS03';
  end if;
  if cap is not null then
    select count(*) into booked from public.class_bookings where class_id = new.class_id;
    if booked >= cap then
      raise exception '정원이 가득 찼습니다 (정원 %명)', cap using errcode = 'CLS01';
    end if;
  end if;
  return new;
end $$;

-- 휴강 수업은 참석 체크 불가. 해제는 허용 (휴강 전에 잘못 체크한 것 정리용)
-- for share: 커밋 전 휴강 update와 직렬화 (락 없이 읽으면 동시에 들어온 참석 체크가 통과한다)
create function public.check_attend_not_canceled() returns trigger
language plpgsql set search_path = '' as $$
declare
  canceled timestamptz;
begin
  if not new.attended then
    return new;
  end if;
  select canceled_at into canceled from public.classes where id = new.class_id for share;
  if canceled is not null then
    raise exception '휴강한 수업입니다' using errcode = 'CLS03';
  end if;
  return new;
end $$;

create trigger class_bookings_attend_canceled before update of attended on public.class_bookings
for each row execute function public.check_attend_not_canceled();

-- 휴강 수업은 예약 취소도 불가(CLS03): 예약을 비운 뒤 수업을 삭제해 기록이 사라지는 것을 막는다.
-- 회원·체육관 삭제의 FK cascade는 통과 (깊이 > 1, 아래 check_class_deletable과 같은 원리)
create function public.check_unbook_not_canceled() returns trigger
language plpgsql set search_path = '' as $$
declare
  canceled timestamptz;
begin
  if pg_trigger_depth() = 1 then
    select canceled_at into canceled from public.classes where id = old.class_id for share;
    if canceled is not null then
      raise exception '휴강한 수업은 예약을 취소할 수 없습니다' using errcode = 'CLS03';
    end if;
  end if;
  return old;
end $$;

create trigger class_bookings_unbook_canceled before delete on public.class_bookings
for each row execute function public.check_unbook_not_canceled();

-- 예약이 있는 수업은 직접 삭제 불가(CLS04) → 휴강으로 처리한다.
-- 체육관 삭제처럼 FK cascade로 지워질 때는 통과: cascade는 RI 트리거 안에서 실행되어 깊이가 1보다 크다.
-- 주의: 트리거 안에서 실행된 모든 delete가 통과한다. classes를 cascade로 지우는 FK·트리거를 새로 만들면 이 가드를 다시 검토.
create function public.check_class_deletable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if pg_trigger_depth() = 1 and exists (select 1 from public.class_bookings where class_id = old.id) then
    raise exception '예약이 있는 수업은 삭제할 수 없습니다' using errcode = 'CLS04';
  end if;
  return old;
end $$;

create trigger classes_deletable before delete on public.classes
for each row execute function public.check_class_deletable();
