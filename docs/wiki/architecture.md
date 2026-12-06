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
| 로그인·로그아웃 | `app/login/actions.ts` (서버 액션), 화면 `/login` |
| 이메일 인증 링크 처리 | `app/auth/callback/route.ts` (`token_hash` 또는 `code` → 세션) |
| 가입 + 체육관 생성 | `app/signup/` 3단계. ① 이메일 → 가입을 마친(비밀번호 있는) 이메일이면 RPC `email_registered`로 걸러 `/login`으로, 아니면 `signInWithOtp` 인증 코드 메일 (이메일은 `signup_email` 쿠키) ② 코드 입력 → `verifyOtp` = 이메일 인증 + 세션 (메일 링크 `/auth/callback?next=/signup`도 같은 곳으로) ③ `updateUser({ password })` + RPC `create_gym` (생성자 = owner) → `/admin`. 단계는 페이지가 세션·쿠키로 정하고, 이미 체육관이 있는 계정은 `/admin`으로 보낸다 |
| 직원 가입·합류 | `/signup?staff`: ③에서 비밀번호만 정하고 `/onboarding`에서 초대 코드. `/onboarding`은 체육관 직접 만들기도 남아 있다(옛 계정·실패 대비) |
| 세션 갱신 | `proxy.ts` (`getClaims()`), 서버 컴포넌트에서는 쿠키 쓰기 불가 |

직원만 로그인한다. 회원(`members`)은 로그인 계정이 아니라 데이터다.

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
  admin/                     관리 화면 /admin (로그인 후, 사이드바·탭 레이아웃)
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
