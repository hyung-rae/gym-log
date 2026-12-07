# 아키텍처

## 스택

- **Next.js 16** (App Router, Cache Components 켜짐, Turbopack) — Vercel 배포
- **Supabase** — Postgres, Auth(이메일/비밀번호), RLS
- **Tailwind CSS 4** — 공통 클래스는 `app/globals.css`의 `.btn`, `.input`, `.card` 등

별도 API 서버나 ORM 없이 **서버 컴포넌트 / 서버 액션 → Supabase(사용자 세션) → RLS** 한 경로만 쓴다.

## 요청 흐름

```
브라우저
  │
  ▼
proxy.ts ─────────── 세션 토큰 갱신, 비로그인이면 /login 으로 (낙관적 검사일 뿐)
  │
  ▼
페이지(서버 컴포넌트) / 서버 액션
  │  requireGym()  ── lib/gym.ts: 로그인 확인 + 소속 gym_id 조회 (없으면 /onboarding)
  ▼
Supabase (직원 세션 JWT)
  │
  ▼
Postgres RLS ─────── 실제 권한 검사: gym_id ∈ 내 gym_staff 소속
```

**권한의 단일 진실 공급원은 DB의 RLS다.** 앱 코드에서 `gym_id`를 넣는 것은 편의일 뿐, 다른 체육관 ID를 넣어도 RLS가 거부한다. 서버 액션은 POST로 직접 호출될 수 있으므로 이 구조가 중요하다.

## 인증

| 단계 | 위치 |
|---|---|
| 로그인·로그아웃 | `app/login/actions.ts` (서버 액션), 화면 `/login` "이메일 또는 아이디": 대표는 이메일, 직원은 아이디(`@` 없으면 `아이디@staff.gymlog.invalid`로 바꿔 로그인, `lib/gym.ts` `staffEmail`) |
| 이메일 인증 링크 처리 | `app/auth/callback/route.ts` (`token_hash` 또는 `code` → 세션) |
| 가입 + 체육관 생성 | `app/signup/` 4단계 퍼널. ① 이메일 → 가입을 마친(비밀번호 있는) 이메일이면 RPC `email_registered`로 걸러 `/login`으로, 아니면 `signInWithOtp` 인증 코드 메일 (이메일은 `signup_email` 쿠키) ② 코드 입력 → `verifyOtp` = 이메일 인증 + 세션 (메일 링크 `/auth/callback?next=/signup`도 같은 곳으로) ③ 체육관 정보(이름·대표 번호·위치) → `signup_gym` 쿠키(JSON, `?edit`로 돌아와 고침) ④ `updateUser({ password })` + RPC `create_gym(이름, 번호, 주소, 상세 주소)` (생성자 = owner) → `/admin`. 단계는 페이지가 세션·쿠키로 정하고, 이미 체육관이 있는 계정은 `/admin`으로 보낸다 |
| 직원 계정 | 가입 없음. 대표가 `/admin/staff`에서 이름·아이디·초기 비밀번호로 만들고, 비밀번호 재설정·삭제도 한다 (`app/admin/staff/actions.ts`, 관리자 API `lib/supabase/admin.ts` + `SUPABASE_SECRET_KEY`, 호출 전에 대표인지 확인). 직원은 `/admin/password`에서 비밀번호를 바꾼다 (`mark_password_changed`, 초기 비밀번호면 안내 배너). 직원은 읽기 전용(`canWrite`, DB `can_write`) |
| 키오스크 기기 | 가입 없음. 태블릿 `/kiosk/setup`이 익명 로그인 후 연결 코드를 띄우고(`kiosk_request_pairing`), 대표가 `/admin/kiosks` "기기 연결"에 코드 + 기기 이름을 넣어 승인(`approve_kiosk`). 해제는 대표만 |
| 체육관 직접 만들기 | `/onboarding`: 이메일 인증은 마쳤지만 체육관이 없는 계정(가입 ③ 실패 등)이 체육관만 만든다 |
| 세션 갱신 | `proxy.ts` (`getClaims()`), 서버 컴포넌트에서는 쿠키 쓰기 불가 |

관리 화면(`/admin`)은 대표·직원만 로그인한다. 회원은 카카오로 로그인하고 휴대폰 번호를 입력한 뒤(`/m/phone`, POC는 입력만 · 실제 회원 전 문자 인증) `/m`을 쓴다. 체육관은 회원이 앱에 띄운 회원 코드로 `members` 행을 만든다(계정 없는 회원 기록은 없다). 입구는 랜딩 `/`에서 "체육관 관리자"(`/signup`·`/login`)와 "회원"(카카오)으로 나뉜다.

## 멀티테넌트

- 모든 업무 테이블에 `gym_id`.
- `gym_staff(gym_id, user_id, role)`가 "누가 어느 체육관 직원인가"를 정한다.
- RLS 정책: `gym_id in (select gym_id from gym_staff where user_id = auth.uid())` (using·with check 동일).
- 앱 쿼리에도 `.eq("gym_id", gymId)`를 붙인다 — 권한용이 아니라 인덱스를 타게 하는 성능용.
- 체육관 사이의 잘못된 연결(A 체육관 출석에 B 체육관 회원)은 **복합 FK** `(gym_id, member_id)`로 차단.
- 현재 한 사용자가 여러 체육관에 속하면 **첫 번째만** 사용 (`lib/gym.ts`의 shortcut 주석).

자세한 테이블은 [데이터 모델](data-model.md).

## 폴더 구조

```
proxy.ts                     세션 갱신 + 비로그인 리다이렉트
lib/
  supabase/server.ts         서버용 Supabase 클라이언트
  gym.ts                     requireGym(): 모든 페이지·액션의 진입점
  form.ts                    text(): FormData 값, failIf(): 에러 코드를 ?error= 로 돌려보냄
  time.ts                    KST 기준 날짜 계산·표시
app/
  layout.tsx, loading.tsx    루트 레이아웃, 공통 Suspense 경계
  error-note.tsx             ?error= 코드 → 한국어 문구 (문구는 여기서만 정의)
  submit-button.tsx          제출 버튼: 전송 중 비활성, confirm 지원 (유일한 클라이언트 컴포넌트)
  login/, auth/, onboarding/ 인증·체육관 생성
  page.tsx                   랜딩 / (공개)
  shell.tsx · my-info.tsx    로그인한 계정 공통 틀(사이드바·상단 바·하단 탭) · 내 정보 부품 (대표·직원·회원)
  admin/                     관리 화면 /admin (로그인 후, 공통 틀 + 화면 탭). 내 정보 /admin/me
    error.tsx                예상 못 한 에러 화면
    page.tsx                 대시보드
    members/                 회원 목록·상세 + actions.ts
    attendance/              출석 + actions.ts
    classes/                 수업 목록·상세 + actions.ts
supabase/
  migrations/                스키마·RLS (적용 순서 = 파일명 순)
  tests/                     PGlite로 RLS·제약 검증
docs/wiki/                   이 위키
```
