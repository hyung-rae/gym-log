# Gym Log

체육관 회원 관리 (Next.js 16 + Supabase + Vercel). 직원 전용, 멀티테넌트(체육관별 데이터 격리).

## 기능 (MVP)

- 회원: 등록 · 검색 · 수정 · 상태(활성/정지/만료) · 삭제
- 출석: 회원 출석 체크 · 오늘 출석 목록 · 취소
- 수업: 수업 등록(정원) · 회원 예약 · 참석 체크

프로젝트 문서: [docs/wiki](docs/wiki/README.md)

## 시작하기

1. [Supabase](https://supabase.com) 프로젝트 생성
2. SQL Editor에서 `supabase/migrations/` 의 SQL 실행 (또는 Supabase CLI `supabase db push`)
3. Authentication > URL Configuration
   - Site URL: 배포 주소 (로컬은 `http://localhost:3000`)
   - Redirect URLs: `http://localhost:3000/auth/callback`, `https://<배포주소>/auth/callback`
   - Emails > Confirm signup 링크를 `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email` 로 변경 (다른 기기에서 인증 메일을 열어도 동작)
4. `.env.example` → `.env.local` 로 복사해 URL과 Publishable key 입력
5. 실행

```bash
npm install
npm run dev
```

회원가입 → 체육관 이름 입력 → 사용 시작.

## Vercel 배포

Vercel에 저장소를 연결하고 환경변수 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` 를 등록하면 끝.

## 구조

```
supabase/migrations/   스키마 + RLS (권한 검사는 전부 DB에서)
supabase/tests/        RLS·정원 제한 테스트 (npm run test:db, 인메모리 Postgres)
proxy.ts               세션 갱신, 비로그인 → /login
lib/gym.ts             requireGym(): 로그인 직원의 Supabase 클라이언트 + gym_id
app/(app)/*/actions.ts 서버 액션 (CRUD)
```

## 설계 메모

- **멀티테넌트**: 모든 테이블에 `gym_id`, RLS로 `gym_staff` 소속 체육관만 접근. 복합 FK `(gym_id, member_id)`로 다른 체육관 회원과의 연결도 DB가 차단.
- **AI 에이전트 확장**: 에이전트 도구는 `requireGym()`이 돌려주는 직원 세션의 Supabase 클라이언트로 CRUD하면 된다. 권한은 RLS가 보장하므로 에이전트용 별도 권한 로직이 필요 없다. (service_role 키를 에이전트에 주지 말 것)
- 시간대는 KST 고정 (`lib/time.ts`).
