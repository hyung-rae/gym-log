# 데이터 모델

원본: `supabase/migrations/`. 이 문서와 다르면 마이그레이션이 맞다.

```
gyms ─┬─< gym_staff >── auth.users
      ├─< members ──┬─< attendances
      │             └─< class_bookings >─┐
      └─< classes ──────────────────────┘
```

## 테이블

| 테이블 | 용도 | 핵심 컬럼 / 제약 |
|---|---|---|
| `gyms` | 체육관(테넌트) | `name` 비어 있으면 안 됨 |
| `gym_staff` | 대표·직원·키오스크 소속 | PK `(gym_id, user_id)`, `role in ('owner','staff','kiosk')`, `name`(직원·기기 이름 1~40자), `last_seen_at`(키오스크 마지막 출석), `password_changed_at`(직원이 직접 바꾼 시각, null = 대표가 정한 초기 비밀번호). 키오스크는 업무 테이블 RLS를 통과하지 못하고 키오스크 RPC만 쓴다 |
| `kiosk_pairings` | 키오스크 기기 연결 코드 | PK `code`(8자리, 0/O/1/I 제외), `user_id`(익명 기기, unique), 10분. 기기가 만들고 대표가 승인하면 지워진다. RPC로만 |
| `invite_attempts` | 틀린 코드 시도 기록 | 대표의 회원 코드 확인·추가와 키오스크 승인을 합쳐 계정당 1시간 10회. 정책 없음, RPC 안에서만 |
| `members` | 회원 | `name` 필수, `status in ('active','paused','inactive')`, `unique (gym_id, id)`, `unique (gym_id, phone)` (phone은 숫자만), `user_id`(카카오 회원 계정, **not null**, `unique (gym_id, user_id)`, 계정 삭제는 restrict. 회원 기록은 `add_member_by_code`로만 생기고 직원은 `user_id`·`gym_id`·`phone`을 바꾸지 못한다), `phone`(추가할 때 계정 번호 `auth.users.phone`을 `010…`으로 복사), `birth_date`(1900-01-01 이후, 선택)·`gender`(`male`/`female`/null) |
| `member_codes` | 회원 코드 (2026-12-07, `20261207100000`) | PK `code`(8자리, 0/O/1/I 제외), `user_id`(카카오 회원, unique), 10분·1회용. 회원이 만들고 대표가 회원 추가에 쓰면 지워진다. RPC로만. (이전 `member_link_codes`는 없앰) |
| `pass_products` | 이용권 상품 (2026-12-07, `20261207150000`) | 대표가 만든다. `name`(1~40자), 기간 `duration_months` 또는 `duration_days` 중 하나 필수, `total_count`(총 횟수) 선택(주 횟수는 2026-12-07에 없앰, `20261207200000`), `archived_at`(판매 중지). 직원은 읽기만. 발급된 상품은 지울 수 없다(23503) |
| `memberships` | 회원 이용권 = 상품에서 발급 | `product_id` 필수(FK `(gym_id, product_id) → pass_products`). 발급할 때 `membership_from_product`가 상품의 이름(비우면)·`total_count`를 복사하고 종료일을 비우면 기간으로 계산한다(판매 중지 상품은 `PAS01`). `starts_on ≤ ends_on`, FK `(gym_id, member_id) → members` cascade, 내용 컬럼(`name`, 날짜, `memo`)과 `total_count`(서비스 횟수, 2026-12-07 `20261207240000`)만 수정 가능(상품은 발급 뒤 고정). 상태는 저장하지 않고 `lib/membership.ts`에서 계산 |
| `membership_holds` | 홀딩 기록 | FK `(gym_id, membership_id) → memberships` cascade, `ends_on`(해제일) null = 홀딩 중, 이용권마다 열린 홀딩 1개. 직원만 읽기, 쓰기는 `start_hold`·`end_hold` RPC로만 |
| `member_overview` (뷰) | 회원 목록·대시보드 | `security_invoker`(RLS 그대로). 회원 + `last_visit_at`, `no_visit_30d`, `has_valid_pass`, `pass_ends_on`, `passes`(JSON, 화면 배지용). 읽기만 |
| `attendances` | 입장 출석 | FK `(gym_id, member_id) → members` cascade, 활성 회원만 insert 가능 |
| `courses` | 수업 (이름 · 구분 · 강사 · 시간 · 정원을 한 번 정해 둔다) | `color` 1~8(시간표 색, 비우고 만들면 `course_default_color()`가 수업 수에 따라 돌아가며 정한다, `20261208010000`). `kind` `group` / `private`(PT: 정원 1 · 강사 필수 `CLS12`, 만든 뒤 못 바꿈), `instructor_id` 대표 · 직원만(`CLS11`), `archived_at` 값 = 숨김(새 일정 · 반복 생성 안 함, `CLS05`). 일정이 있으면 삭제 불가(23503). 쓰기는 대표 또는 그 수업의 강사. 고치면 `course_to_classes()`가 앞으로의 일정에 반영(이름 · 정원은 모두, 시간 · 강사는 따로 안 바꾼 일정만) |
| `course_pass_products` | 수업이 쓸 수 있는 이용권 상품 | PK `(course_id, product_id)`, 두 복합 FK cascade. 쓰기는 대표 또는 `is_course_instructor(course_id)` |
| `course_schedules` | 반복 규칙 (끝 없는 매주 반복) | `weekdays int[]`(ISO 1~7), `start_time`, `starts_on`, `ends_on`(null = 계속), `member_id`(PT 자동 예약), `generated_through`(여기까지 일정을 만들었다: 지운 일정이 다시 생기지 않는다). 만들기 · 끝내기 · 바꾸기는 RPC로 |
| `classes` | 일정 (수업을 시간표에 넣은 한 번) | `course_id` 필수, `schedule_id` null = 한 번짜리. `title` · `kind` · `capacity`는 수업 값 복사(`class_from_course()`), `duration_min` · `instructor_id`는 비우면 수업 값. 클라이언트 update는 `starts_at` · `duration_min` · `instructor_id` · `canceled_at` 열만. `canceled_at` 값 = 휴강. unique `(schedule_id, starts_at)`. `instructor`(글자)는 지워진 강사 이름 기록용 |
| `class_bookings` | 수업 예약·참석 | PK `(class_id, member_id)`, `attended` boolean, 두 복합 FK cascade. `membership_id`(쓴 이용권, null = 이용권 없이 넣은 예약 = 차감 없음, 이용권을 지우면 null), `waived`(횟수 돌려줌). insert 트리거 `booking_pass`가 비워 둔 `membership_id`를 `pick_pass`로 채운다(`20261207160000`) |

상태 표시 이름은 `app/admin/members/status.ts` (활성/정지/탈퇴).

## 규칙

- **삭제는 cascade, 단 기록 있는 회원은 삭제 금지.** 출석·이용권·예약 기록이 있는 회원의 직접 삭제는 `check_member_deletable`이 거부한다(`MEM02`, 회원 PRD X-1). 그만둔 회원은 상태를 탈퇴로 바꾼다. 기록 없는 회원(잘못 등록)과 체육관 삭제 cascade는 통과하고, 그때 딸린 행은 cascade로 함께 지워진다. 화면에서는 `SubmitButton confirm`으로 확인을 받는다.
- **회원**: 전화번호는 트리거 `normalize_member_phone`이 숫자만 남겨 저장(표시는 `fmtPhone`, 검색은 `memberFilter`). 체육관 안에서 중복 불가(`23505`). 정지·탈퇴 회원 출석은 `check_member_active`가 거부(`MEM01`). 상태 표시 이름은 활성/정지/**탈퇴** ("만료"는 이용권에만).
- **정원**: `class_bookings` insert 트리거 `check_class_capacity`가 수업 행을 `for update`로 잠그고 인원을 센다. 동시 예약에도 정원을 넘지 않는다(초과 시 `CLS01`). 수업 정원을 예약 인원보다 줄이는 update는 `check_class_capacity_update`가 거부(`CLS02`). 예약은 `attended` 컬럼만 update 가능(다른 수업으로 옮겨 정원을 우회하는 것 차단).
- **휴강**: 수업은 지우지 않고 `canceled_at`으로 휴강 처리한다. 휴강 수업은 새 예약(`check_class_capacity`), 참석 체크(`check_attend_not_canceled`), 예약 취소(`check_unbook_not_canceled`)가 거부된다(`CLS03`, 참석 해제는 허용). 예약을 비워 수업을 삭제하는 우회를 막기 위해서다. 체육관 삭제의 cascade는 통과(예약 있는 회원의 직접 삭제는 `MEM02`로 먼저 막힌다). 예약이 있는 수업의 직접 삭제는 `check_class_deletable`이 거부(`CLS04`)하지만, 체육관 삭제 같은 FK cascade는 `pg_trigger_depth() > 1`이라 통과한다.
- **참석 → 출석**: 예약의 `attended`가 켜지면 `attend_to_checkin`이 그 회원의 수업 날짜(KST)에 출석이 없을 때만 출석 1건을 수업 시작 시각으로 만든다. 참석을 꺼도 출석은 남고, 정지·탈퇴 회원과 **아직 시작 전인 수업**은 출석만 건너뛴다(미래 출석 방지). 처음부터 `attended=true`로 넣은 예약도 같다.
- **반복 일정**: 규칙(`course_schedules`)을 저장하고 일정은 **화면을 열 때** 만든다(스케줄러 없음). `generate_classes(gym, through)`가 규칙마다 `generated_through` 다음 날부터 채우며(최대 1년 앞, 규칙 행 잠금 + unique 인덱스로 중복 없음), 관리 화면은 `ensure_classes`, 회원 앱은 `member_classes`가 부른다. 숨긴 수업 · 강사 없는 PT 수업은 건너뛴다. 수업 PRD §11.
- **역할**: 업무 테이블(`members`·`attendances`·`classes`·`class_bookings`·`memberships`·`pass_products`·`courses`·`course_pass_products`·`course_schedules`) RLS는 읽기만 `role in ('owner','staff')`, 쓰기(insert·update·delete)는 `can_write(gym_id)` = owner만 통과한다 (`20261206143000`, 직원은 읽기 전용). **예외: 강사** (`20261207150000`) — `courses`·`course_pass_products`·`course_schedules`·`classes`·`class_bookings` 쓰기는 대표 또는 그 수업의 강사(`instructor_id = auth.uid()`, 예약은 `is_class_instructor(class_id)`, 상품 · 반복 규칙은 `is_course_instructor(course_id)`)도 통과한다. 직원은 자기를 강사로 한 수업만 만들고, 남에게 넘길 수 없다. 앱은 `requireGym()`의 `canWrite`로 쓰기 버튼을 숨긴다. 키오스크 계정은 `gyms`(이름)와 자기 `gym_staff` 행만 읽고, 출석은 `kiosk_find`·`kiosk_check_in`으로만 한다. 앱에서는 `requireGym()`이 키오스크를 `/kiosk`로 보낸다.
- **키오스크 출석**: 전화번호 뒷자리 4자리로 찾아 가린 이름(`김*수`)만 돌려준다. 오늘(KST) 이미 출석했으면 새로 만들지 않는다(`already`). 정지·탈퇴는 `MEM01`, 오늘 유효한 이용권이 없으면 `MEM03` (`20261206001000`. `20261207160000`의 "입장 가능" 조건은 `20261207180000`에서 없앴다). 직원 화면 출석은 이용권이 없어도 허용하고 검색 결과에 경고 배지만 단다.
- **시간**: 모든 시각은 `timestamptz`(UTC 저장). 화면·"오늘" 계산은 KST (`lib/time.ts`).

## 함수

| 함수 | 종류 | 설명 |
|---|---|---|
| `create_gym(name)` | security definer RPC | 체육관 + owner 행을 한 번에 생성. 익명·키오스크 계정 호출 불가 |
| `can_write(gym_id)` | 함수 (security definer) | 그 체육관의 owner인가. 업무 테이블 쓰기 정책과 직원용 RPC(`is_member_staff` 경유)가 쓴다 |
| `kiosk_request_pairing()` | security definer RPC | 익명 기기만. 10분짜리 연결 코드 `(code, expires_at)` 발급(이전 코드 교체). 이미 연결된 기기면 `KSK06` |
| `approve_kiosk(code, name)` | security definer RPC | owner만. 코드의 기기를 이름과 함께 키오스크로 연결. 결과 코드를 **반환**(틀린 시도 기록이 롤백되지 않게): `ok`, 없음·만료 `KSK07`, 1시간 10회 초과 `KSK08`. 빈 이름은 `23514` |
| `rename_gym_staff(user_id, name)` | security definer RPC | owner만. 직원·키오스크 이름과 대표 본인 이름 변경 (다른 대표는 못 바꿈, `20261207220000`). 1~40자 |
| `mark_password_changed()` | security definer RPC | 본인 `gym_staff.password_changed_at = now()` (직원이 비밀번호를 바꾼 뒤) |
| `is_anonymous_account()` | 내부 함수 | JWT `is_anonymous`. 키오스크 기기 계정 판별 (`create_gym` 거부, `kiosk_request_pairing`은 이것만 허용) |
| `gym_staff_list()` / `remove_gym_staff(user_id)` | security definer RPC | owner만. 대표·직원·키오스크 목록(이메일·이름·마지막 출석·비밀번호 변경 시각) / 해제(owner는 해제 안 됨). 직원 계정 삭제는 서버 액션이 관리자 API로 auth 사용자를 지운다(cascade) |
| `member_request_code()` | security definer RPC | 카카오 회원 계정만(`42501`), 휴대폰 번호가 없으면 `MCD04`. 10분짜리 회원 코드 `(code, expires_at)` 발급(이전 코드 교체) |
| `member_code_lookup(code)` | security definer RPC | owner만. 추가 전 확인 `(result, nickname, phone_tail)`: 카카오 닉네임 · 번호 뒷자리. 코드는 쓰지 않는다 |
| `add_member_by_code(code, name, birth_date, gender, memo)` | security definer RPC | owner만. 회원 기록 생성(번호는 계정 번호 복사) 후 코드 삭제. `(result, member_id)`, 결과 코드: `ok`, 없음·만료 `MCD01`, 이미 이 체육관 회원 `MCD02`, 시도 초과 `MCD03`(키오스크 승인과 합산) |
| `member_code_owner(code)` · `local_phone(p)` | 내부 함수 | 두 RPC의 공통 검사(대표 · 시도 횟수 · 코드) / `8210…` → `010…` |
| `is_kakao_account()` | 내부 함수 | JWT `app_metadata.provider = 'kakao'`. 회원 계정 판별 (`create_gym`은 거부, `member_request_code`는 이것만 허용) |
| `member_classes(gym_id, from, to)` | security definer RPC | 연결된 회원만. 기간(8일 전부터, 한 번에 31일까지) 수업과 인원 수·내 예약 여부·휴강, `kind`, `pass`(내가 예약 안 한 시작 전·휴강 아닌 수업의 `pick_pass` reason, 그 밖은 null), 강사 이름(직원 이름 → 계정 이름 → 삭제된 강사 글자). 남의 PT는 빠진다. 명단은 없음 |
| `member_book(class_id)` / `member_cancel(class_id)` | security definer RPC | 회원 본인 예약·취소. `MEM01` 상태, `CLS13` PT(회원이 직접 못 함), `CLS09` 이미 시작, `CLS10` 2주 넘음, 이미 예약이면 성공, 이용권 `MEM03`(없음)·`PAS03`(총 횟수), 정원·휴강은 기존 트리거. 취소(행 삭제)하면 횟수도 돌아온다 |
| `member_record(gym_id)` | security definer RPC | 연결된 회원 본인 기록(JSON): `passes`(최근 10개, 메모 제외, `total_count`·`used`), `checkins`(최근 30회), `classes`(시작한 수업 최근 20개, 참석·휴강), `month_checkins`(오늘 포함 30일)·`month_classes`·`month_attended`(`[오늘-30일, 오늘)` KST, 휴강 제외) |
| `my_member_links()` | security definer RPC | 회원 본인의 연결 목록(체육관 이름, 회원 이름, 상태, 열린 홀딩 시작일 `hold_since`) |
| `guard_member_user_id()` | 트리거 | 직원·대표의 `members` 직접 insert, `user_id`·`gym_id`·`phone` 변경 차단 (`42501`). 회원 기록은 `add_member_by_code`로만 |
| `kiosk_find(last4)` / `kiosk_check_in(member_id)` | security definer RPC | 키오스크 계정만. 4자리 숫자가 아니면 `KSK01`, 다른 체육관 회원 `KSK02` |
| `attend_to_checkin()` | 트리거 (security definer) | 참석 체크 시 그날 출석이 없으면 수업 시각으로 출석 생성. 강사(직원)가 켜도 출석이 생기도록 definer (`20261207150000`) |
| `membership_from_product()` | 트리거 (security definer) | 이용권 발급 때 상품 값 복사 · 종료일 계산. 다른 체육관 상품 `23503`, 판매 중지 `PAS01` |
| `check_class_instructor()` | 트리거 | 강사는 그 체육관 대표 · 직원(`CLS11`, `20261207190000`이 대표를 뺐다가 `20261207220000`이 되돌림), 개인 수업은 강사 필수(`CLS12`). 강사 삭제·체육관 삭제 cascade는 건너뜀 |
| `keep_instructor_name()` | 트리거 (`gym_staff` 삭제 전) | 지워지는 강사의 수업에 이름을 `classes.instructor` 글자로 남긴다 |
| `is_class_instructor(class_id)` | 함수 (security definer) | 내가 그 수업의 강사인가. 예약·상품 연결 RLS용 |
| `pt_ending(gym, within)` · `attach_passes(member)` | invoker RPC · 내부 함수(트리거) | 횟수가 곧 끝나는 반복 PT 목록(남은 횟수 ≤ within 또는 차감 없이 잡힌 앞으로의 일정 있음). 이용권 발급 · 횟수 · 기간 수정 시 차감 없던 앞으로의 예약에 이용권을 붙인다 (수업 PRD §10) |
| `checkin_to_attend()` · `attend_booked_classes(gym, member, at)` | 트리거 · 내부 함수 | 출석 시각이 `[시작 30분 전, 끝)`인 휴강 아닌 예약 수업을 참석으로. `kiosk_check_in`의 `already`도 같은 함수를 부른다 |
| `generate_classes(gym, through)` | 내부 함수 (security definer, grant 없음) | 반복 규칙의 일정을 `through`(최대 오늘 + 366일)까지 만든다. PT 규칙이면 회원 예약도 함께 |
| `ensure_classes(gym, through)` | RPC (definer, 대표 · 직원만 아니면 42501) | 관리 화면(대시보드 · 수업 목록 4주 앞, 시간표는 보는 기간 끝)이 열릴 때 부른다 |
| `create_schedule(course_id, starts_on, start_time, weekdays, member_id?)` → uuid | RPC (invoker) | 반복 규칙을 만들고 4주 앞까지 일정을 채운다. 요일 오류 · 숨긴 수업 `CLS05`, PT인데 회원 없음 `CLS14` |
| `end_schedule(schedule_id, from)` → int | RPC (invoker) | `from` 날짜부터 반복을 끝낸다: 예약 없는 일정(PT는 그 회원 예약뿐인 일정)은 지우고, 남긴 일정 수를 돌려준다. 쓸 수 없는 규칙이면 `CLS08` |
| `replace_schedule(schedule_id, from, start_time, weekdays)` → uuid | RPC (invoker) | 끝내기 + 같은 수업 · 회원으로 새 반복 (요일 · 시각 바꾸기) |
| `check_member_active()` | 트리거 | 정지·탈퇴 회원 출석 차단 (`MEM01`) |
| `pass_use_count(membership_id, week_start?)` | 함수 (invoker, authenticated) | 이용권 사용 횟수 = 그 이용권 예약 중 돌려주지 않았고(`waived`) 휴강 아닌 수업. 시작 전 취소는 행이 지워져 빠지고, 노쇼는 남는다. `week_start`(월요일)를 주면 그 주(KST) 수업만 |
| `pick_pass(class_id, member_id)` → `(membership_id, reason)` | 함수 (invoker, authenticated) | 수업 날짜(KST)에 유효하고 수업이 받는 상품(`course_pass_products`)인 이용권 중 총 횟수가 남은 것, 종료일 가까운 것부터. reason `ok`·`none`·`used_up`. 예약 트리거·`member_book`·`member_classes`가 쓰고, 대표·강사 화면의 넘침 경고에도 쓴다 |
| `booking_pass()` | 트리거 (definer) | 예약 insert 전에 그 회원의 이용권 행을 `for no key update`로 잠그고(같은 회원 동시 예약 직렬화, 잠금 순서 수업 → 이용권) `membership_id`를 자동으로 채운다. 직접 준 이용권이 그 회원 것이 아니면 `23503`. 대표·강사 예약은 넘쳐도 되고 쓸 이용권이 없으면 null(차감 없음) |
| `gym_instructors()` | security definer RPC | 같은 체육관 대표 · 직원 (user_id, 표시 이름, 대표가 먼저. `20261207220000`), 대표 · 직원이 부른다. 수업 강사 고르기 · 시간표 강사 필터용 (`20261207170000`) |
| `class_instructor_name()` · `staff_rename_classes()` | 트리거 (definer) | `classes.instructor`(글자)를 강사 표시 이름(`staff_display_name`: 직원 이름 → 계정 이름 → 이메일 앞부분)으로 맞춘다. 강사를 비우면 null, 강사 없이 넣은 글자는 그대로, 직원 이름을 바꾸면 따라간다. 강사 직원 삭제(FK set null)는 건너뛰어 이름이 남는다("강사 지정 필요") |
| `has_valid_pass(member_id)` | 함수 (invoker) | 오늘(KST)을 포함하는 이용권이 있는가. `member_overview`가 목록 필터와 `kiosk_check_in`의 `MEM03`에 쓴다 (회원 예약은 `pick_pass`). invoker라 RLS 범위 안에서만 보인다(키오스크·회원 계정이 직접 부르면 항상 false) |
| `start_hold(member_id, on)` / `end_hold(member_id, on)` | security definer RPC | owner만 (`is_member_staff` → `can_write`). 시작: 그날 유효한 **이용권 모두**에 홀딩 기록(이용권마다 1건, 2026-12-07 `20261207230000`: 전에는 먼저 시작한 하나만이라 헬스 + PT를 같이 쓰면 나머지가 멈춘 일수를 잃었다) + `status = paused` (`HLD01` 유효 이용권 없음, `HLD02` 이미 홀딩, `HLD03` 활성 아님, `HLD04` 미래). 해제: 미룬 일수(해제일 − 시작일)만큼 홀딩한 이용권 종료일과, 홀딩 시작 뒤에 시작하는 이용권(재등록)의 시작·종료일을 미루고 `status = active` (`HLD05` 홀딩 아님, `HLD06` 해제일 범위). `on` null = 오늘 |
| `guard_hold_status()` | 트리거 | 홀딩 중인 회원의 `status`를 직접 바꾸는 것 차단 (`HLD07`). 해제는 `end_hold`로만 |
| `pass_ends_on(member_id)` | 함수 (invoker) | 이용 종료일: 오늘 이후 끝나는 이용권 중 가장 늦은 종료일 |
| `kst_today()` | 함수 | 오늘 날짜(KST) |
| `normalize_member_phone()` | 트리거 | 회원 전화번호를 숫자만 남겨 저장 |
| `check_class_capacity()` | 트리거 | 정원 초과(`CLS01`)·휴강 수업(`CLS03`) 예약 차단 |
| `check_class_capacity_update()` | 트리거 | 정원을 현재 예약 인원보다 줄이는 수정 차단 (`CLS02`) |
| `check_attend_not_canceled()` | 트리거 | 휴강 수업 참석 체크 차단 (`CLS03`) |
| `check_unbook_not_canceled()` | 트리거 | 휴강 수업 예약 취소 차단 (`CLS03`) |
| `check_class_deletable()` | 트리거 | 예약 있는 수업 직접 삭제 차단 (`CLS04`) |
| `check_member_deletable()` | 트리거 | 출석·이용권·예약 기록 있는 회원 직접 삭제 차단 (`MEM02`). 체육관 행이 이미 없으면(체육관 삭제 cascade) 통과 |

## 권한(Grant)

Supabase는 public 스키마의 새 테이블·함수에 `anon`/`authenticated` 전체 권한을 **기본 부여**한다. 마이그레이션은 이를 전부 회수한 뒤 필요한 것만 준다.

- `anon`: 아무것도 접근 불가. `alter default privileges`로 이후 만드는 테이블도 마찬가지.
- `authenticated`: `gyms`, `gym_staff`는 읽기만, `members`·`attendances`·`classes`는 CRUD, `class_bookings`는 읽기·추가·삭제 + `attended`·`waived`만 수정. 실제 범위는 RLS가 제한.
- **새 테이블은 `authenticated`에 기본 전체 권한이 생긴다** — RLS를 반드시 켜고, 필요하면 권한을 좁힌다.
- `gym_staff` 쓰기 정책은 없다. 직원 추가는 서버 액션이 관리자 API(`service_role`, `select·insert·update`만 grant)로, 키오스크 추가는 `approve_kiosk`, 이름 변경은 `rename_gym_staff`, 해제는 `remove_gym_staff`로만.
- 원격 DB는 마이그레이션이 만든 함수·테이블을 `authenticated`·`service_role`에 자동으로 열지 않는다. 앱이 부르는 RPC는 `grant execute ... to authenticated`를 마이그레이션에 적는다 (`rls.test.mjs`의 grant 검사가 잡는다).

## 마이그레이션 규칙

1. 새 파일 `supabase/migrations/YYYYMMDDHHMMSS_설명.sql` 추가. **이미 적용된 파일은 고치지 않는다.**
2. 새 업무 테이블은 반드시: `gym_id not null`, RLS enable, `staff all` 정책(기존 정책과 같은 서브쿼리), `authenticated` grant, `(gym_id, ...)` 인덱스.
3. 다른 테이블을 참조하면 `(gym_id, ...)` 복합 FK로 테넌트를 묶는다.
4. `supabase/tests/rls.test.mjs`에 격리 테스트를 추가하고 `npm run test:db`.
