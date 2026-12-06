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
| `gym_staff` | 직원 소속 | PK `(gym_id, user_id)`, `role in ('owner','staff')` |
| `members` | 회원 | `name` 필수, `status in ('active','paused','inactive')`, `unique (gym_id, id)`, `unique (gym_id, phone)` (phone은 숫자만) |
| `memberships` | 이용권(기간권) | `starts_on ≤ ends_on`, FK `(gym_id, member_id) → members` cascade, 내용 컬럼(`name`, 날짜, `memo`)만 수정 가능. 상태는 저장하지 않고 `lib/membership.ts`에서 계산 |
| `attendances` | 입장 출석 | FK `(gym_id, member_id) → members` cascade, 활성 회원만 insert 가능 |
| `classes` | 수업 일정 | `starts_at` 필수, `duration_min > 0`, `capacity > 0` 또는 null(무제한), `canceled_at` null = 정상 / 값 = 휴강 |
| `class_bookings` | 수업 예약·참석 | PK `(class_id, member_id)`, `attended` boolean, 두 복합 FK cascade |

상태 표시 이름은 `app/(app)/members/status.ts` (활성/정지/만료).

## 규칙

- **삭제는 cascade.** 회원을 지우면 출석·예약이 함께 지워진다. 화면에서는 `SubmitButton confirm`으로 확인을 받는다.
- **회원**: 전화번호는 트리거 `normalize_member_phone`이 숫자만 남겨 저장(표시는 `fmtPhone`, 검색은 `memberFilter`). 체육관 안에서 중복 불가(`23505`). 정지·만료 회원 출석은 `check_member_active`가 거부(`MEM01`).
- **정원**: `class_bookings` insert 트리거 `check_class_capacity`가 수업 행을 `for update`로 잠그고 인원을 센다. 동시 예약에도 정원을 넘지 않는다(초과 시 `CLS01`). 수업 정원을 예약 인원보다 줄이는 update는 `check_class_capacity_update`가 거부(`CLS02`). 예약은 `attended` 컬럼만 update 가능(다른 수업으로 옮겨 정원을 우회하는 것 차단).
- **휴강**: 수업은 지우지 않고 `canceled_at`으로 휴강 처리한다. 휴강 수업은 새 예약(`check_class_capacity`), 참석 체크(`check_attend_not_canceled`), 예약 취소(`check_unbook_not_canceled`)가 거부된다(`CLS03`, 참석 해제는 허용). 예약을 비워 수업을 삭제하는 우회를 막기 위해서다. 회원·체육관 삭제의 cascade는 통과. 예약이 있는 수업의 직접 삭제는 `check_class_deletable`이 거부(`CLS04`)하지만, 체육관 삭제 같은 FK cascade는 `pg_trigger_depth() > 1`이라 통과한다.
- **시간**: 모든 시각은 `timestamptz`(UTC 저장). 화면·"오늘" 계산은 KST (`lib/time.ts`).

## 함수

| 함수 | 종류 | 설명 |
|---|---|---|
| `create_gym(name)` | security definer RPC | 체육관 + owner 행을 한 번에 생성. 익명 호출 불가 |
| `check_member_active()` | 트리거 | 정지·만료 회원 출석 차단 (`MEM01`) |
| `normalize_member_phone()` | 트리거 | 회원 전화번호를 숫자만 남겨 저장 |
| `check_class_capacity()` | 트리거 | 정원 초과(`CLS01`)·휴강 수업(`CLS03`) 예약 차단 |
| `check_class_capacity_update()` | 트리거 | 정원을 현재 예약 인원보다 줄이는 수정 차단 (`CLS02`) |
| `check_attend_not_canceled()` | 트리거 | 휴강 수업 참석 체크 차단 (`CLS03`) |
| `check_unbook_not_canceled()` | 트리거 | 휴강 수업 예약 취소 차단 (`CLS03`) |
| `check_class_deletable()` | 트리거 | 예약 있는 수업 직접 삭제 차단 (`CLS04`) |

## 권한(Grant)

Supabase는 public 스키마의 새 테이블·함수에 `anon`/`authenticated` 전체 권한을 **기본 부여**한다. 마이그레이션은 이를 전부 회수한 뒤 필요한 것만 준다.

- `anon`: 아무것도 접근 불가. `alter default privileges`로 이후 만드는 테이블도 마찬가지.
- `authenticated`: `gyms`, `gym_staff`는 읽기만, `members`·`attendances`·`classes`는 CRUD, `class_bookings`는 읽기·추가·삭제 + `attended`만 수정. 실제 범위는 RLS가 제한.
- **새 테이블은 `authenticated`에 기본 전체 권한이 생긴다** — RLS를 반드시 켜고, 필요하면 권한을 좁힌다.
- `gym_staff` 쓰기 정책이 없으므로 직원 추가는 아직 `create_gym`으로만 가능 ([로드맵](roadmap.md)).

## 마이그레이션 규칙

1. 새 파일 `supabase/migrations/YYYYMMDDHHMMSS_설명.sql` 추가. **이미 적용된 파일은 고치지 않는다.**
2. 새 업무 테이블은 반드시: `gym_id not null`, RLS enable, `staff all` 정책(기존 정책과 같은 서브쿼리), `authenticated` grant, `(gym_id, ...)` 인덱스.
3. 다른 테이블을 참조하면 `(gym_id, ...)` 복합 FK로 테넌트를 묶는다.
4. `supabase/tests/rls.test.mjs`에 격리 테스트를 추가하고 `npm run test:db`.
