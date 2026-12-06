-- 반복 수업: 등록 시점에 회차를 펼쳐 개별 수업 행으로 만들고 series_id로 묶는다. 반복 규칙(요일·종료)은 저장하지 않는다.
-- 생성·"이후 모두" 수정·휴강은 RPC 하나 = 문장 하나라 전부 되거나 전부 안 된다. RLS는 그대로 적용(security invoker).
-- PRD: docs/wiki/prd-classes.md F1. 시리즈 부모 테이블을 두지 않는 이유: classes를 cascade로 지우면 check_class_deletable이 못 막는다.
-- shortcut: 'Asia/Seoul' 고정 (lib/time.ts와 같은 가정). gyms.timezone이 생기면 함께 바꾼다.

alter table public.classes add column series_id uuid;
create index on public.classes (series_id, starts_at) where series_id is not null;

-- 요일은 ISO(1=월 … 7=일). 종료는 p_until(종료일) 또는 p_count(횟수) 중 하나. 최대 100개.
create function public.create_class_series(
  p_gym_id uuid,
  p_title text,
  p_instructor text,
  p_starts_on date,
  p_start_time time,
  p_weekdays int[],
  p_until date default null,
  p_count int default null,
  p_duration_min int default 50,
  p_capacity int default null
) returns uuid
language plpgsql set search_path = '' as $$
declare
  sid uuid := gen_random_uuid();
  n int;
begin
  if p_starts_on is null or p_start_time is null then
    raise exception '시작 날짜와 시각이 필요합니다' using errcode = '23502';
  end if;
  if coalesce(cardinality(p_weekdays), 0) = 0 or not (p_weekdays <@ array[1, 2, 3, 4, 5, 6, 7])
     or (p_until is null) = (p_count is null) or p_count < 1 or p_until < p_starts_on
     -- 'infinity'는 generate_series가 끝나지 않는다
     or not isfinite(p_starts_on) or not coalesce(isfinite(p_until), true) then
    raise exception '반복 조건이 올바르지 않습니다' using errcode = 'CLS05';
  end if;
  if p_count > 100 then
    raise exception '한 번에 최대 100개까지 만들 수 있습니다' using errcode = 'CLS06';
  end if;

  -- 한도 검사용으로 최대 101개까지만 펼친다. 101주 뒤까지 보면 요일이 하나여도 101개가 나온다.
  insert into public.classes (gym_id, title, instructor, starts_at, duration_min, capacity, series_id)
  select p_gym_id, p_title, p_instructor, (d::date + p_start_time) at time zone 'Asia/Seoul', p_duration_min, p_capacity, sid
  from generate_series(p_starts_on, least(coalesce(p_until, p_starts_on + 7 * 101), p_starts_on + 7 * 101), interval '1 day') d
  where extract(isodow from d)::int = any (p_weekdays)
  order by d
  limit least(coalesce(p_count, 101), 101);

  get diagnostics n = row_count;
  if n = 0 then
    raise exception '기간 안에 선택한 요일이 없습니다' using errcode = 'CLS05';
  end if;
  if n > 100 then -- 예외로 위 insert도 함께 취소된다
    raise exception '한 번에 최대 100개까지 만들 수 있습니다' using errcode = 'CLS06';
  end if;
  return sid;
end $$;

-- 기준 수업과 같은 시리즈의 이후 회차(기준 포함)를 같은 값으로 덮어쓴다. 날짜는 회차마다 유지하고 시각만 바꾼다.
-- 정원을 예약 인원보다 줄이는 회차가 하나라도 있으면 CLS02로 전체 취소.
create function public.update_class_series(
  p_class_id uuid,
  p_title text,
  p_instructor text,
  p_starts_at timestamptz,
  p_duration_min int,
  p_capacity int
) returns int
language plpgsql set search_path = '' as $$
declare
  base public.classes;
  n int;
begin
  select * into base from public.classes where id = p_class_id; -- RLS: 다른 체육관 수업은 보이지 않는다
  if base.series_id is null then
    raise exception '반복 수업이 아닙니다' using errcode = 'CLS08';
  end if;
  if p_starts_at is null then
    raise exception '시작 시각이 필요합니다' using errcode = '23502';
  end if;
  if (p_starts_at at time zone 'Asia/Seoul')::date <> (base.starts_at at time zone 'Asia/Seoul')::date then
    raise exception '이후 수업 모두 수정에서는 날짜를 바꿀 수 없습니다' using errcode = 'CLS07';
  end if;

  update public.classes c
  set title = p_title,
      instructor = p_instructor,
      starts_at = ((c.starts_at at time zone 'Asia/Seoul')::date + (p_starts_at at time zone 'Asia/Seoul')::time) at time zone 'Asia/Seoul',
      duration_min = p_duration_min,
      capacity = p_capacity
  where c.series_id = base.series_id and c.starts_at >= base.starts_at;
  get diagnostics n = row_count;
  return n;
end $$;

-- 이후 회차(기준 포함) 일괄 휴강/되돌리기. 이미 같은 상태인 회차는 건드리지 않는다(처음 휴강 시각 유지).
create function public.set_class_series_canceled(p_class_id uuid, p_canceled boolean) returns int
language plpgsql set search_path = '' as $$
declare
  base public.classes;
  n int;
begin
  select * into base from public.classes where id = p_class_id;
  if base.series_id is null then
    raise exception '반복 수업이 아닙니다' using errcode = 'CLS08';
  end if;
  update public.classes
  set canceled_at = case when p_canceled then now() end
  where series_id = base.series_id and starts_at >= base.starts_at and (canceled_at is null) = p_canceled;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.create_class_series(uuid, text, text, date, time, int[], date, int, int, int) from public, anon;
revoke all on function public.update_class_series(uuid, text, text, timestamptz, int, int) from public, anon;
revoke all on function public.set_class_series_canceled(uuid, boolean) from public, anon;
grant execute on function public.create_class_series(uuid, text, text, date, time, int[], date, int, int, int) to authenticated;
grant execute on function public.update_class_series(uuid, text, text, timestamptz, int, int) to authenticated;
grant execute on function public.set_class_series_canceled(uuid, boolean) to authenticated;
