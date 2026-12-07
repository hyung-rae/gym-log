# 배포·운영

## 환경변수

| 이름 | 값 | 위치 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project>.supabase.co` | Supabase > Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | 같은 곳 (Publishable key) |

| `SUPABASE_SECRET_KEY` | `sb_secret_...` | 같은 곳 (Secret key). **`NEXT_PUBLIC_` 접두사를 붙이지 않는다** |

앞의 두 값은 브라우저에 노출돼도 되는 값이다(권한은 RLS가 지킨다).
**secret 키는 RLS를 우회한다.** 서버 전용 `lib/supabase/admin.ts`(`import "server-only"`)에서만 읽고, 직원 계정 관리(`app/admin/staff/actions.ts`)에서 대표인지 먼저 확인한 뒤에만 쓴다. 로컬은 `.env.local`, 배포는 Vercel 환경 변수에 넣는다. 없으면 직원 추가와 회원 휴대폰 번호 저장(`app/m/actions.ts` `saveMemberPhone`, 본인 계정에만)이 실패한다.

## Supabase 설정

1. 프로젝트 생성 (리전: Seoul 권장).
2. 마이그레이션 적용 — 둘 중 하나:
   - SQL Editor에 `supabase/migrations/*.sql`을 파일명 순서대로 붙여 넣어 실행
   - Supabase CLI: `supabase link --project-ref <ref>` 후 `supabase db push`
3. Authentication > URL Configuration
   - Site URL: 프로덕션 주소
   - Redirect URLs: `http://localhost:3000/auth/callback**`, `https://<도메인>/auth/callback**`, 프리뷰 배포를 쓰면 `https://*-<팀>.vercel.app/auth/callback**`
     (끝의 `**`: 회원 카카오 로그인은 `/auth/callback?next=/m`으로 돌아오므로 쿼리까지 허용)
4. **가입 인증 메일 템플릿 변경 (필수)** — 가입(`/signup`)은 메일로 받은 **인증 코드를 화면에 입력**해야 다음 단계로 넘어간다.
   Authentication > Emails 에서 **Confirm signup** 과 **Magic Link** 두 템플릿 모두(처음 보는 이메일은 앞의 것, 이미 있는 이메일은 뒤의 것이 나간다) 본문에 코드와 링크를 넣는다:
   ```html
   <p>Gym Log 인증 코드: <strong>{{ .Token }}</strong></p>
   <p>이 기기에서 열었다면 <a href="{{ .SiteURL }}/auth/callback?next=/signup&token_hash={{ .TokenHash }}&type=email">여기를 눌러도 됩니다</a>.</p>
   ```
   `{{ .Token }}`이 없으면 코드가 메일에 안 나와 가입을 마칠 수 없다. 링크는 `next=/signup`이 있어야 가입 3단계(체육관 정보)로 돌아온다. 코드 길이·만료는 Authentication > Providers > Email의 OTP 설정(기본 6자리·1시간).
   현재 설정: 두 템플릿 모두 코드+링크로 변경, 가입 흐름 확인 완료 (2026-12-06). `20261206070000_email_registered` 원격 적용 완료.
   템플릿 Source 편집은 **custom SMTP를 설정해야** 열린다(Authentication > Emails > SMTP Settings). 기본 SMTP는 조직 팀원 주소로만, 시간당 몇 통만 보내므로 실사용 전에는 어차피 필요하다.
   현재 설정: Gmail SMTP (`smtp.gmail.com:587`, 앱 비밀번호, 하루 약 500통). 도메인이 생기면 Resend 등으로 옮긴다.
5. **익명 로그인 켜기 (키오스크 기기 연결)** — Authentication > Sign In / Providers > **Allow anonymous sign-ins ON**. 입구 태블릿은 `/kiosk`를 열면 연결 코드가 뜨고, 대표가 `/admin/kiosks` "기기 연결"에 그 코드와 기기 이름을 넣어 승인한다(가입 없음). 꺼져 있으면 연결 화면에 `KSK05` 안내가 뜬다. 로컬 `supabase/config.jsonc`도 켜 두었다. 익명 계정은 키오스크 외에는 쓸 수 없게 DB가 막는다.
5-1. (선택) 이메일 가입을 막으려면 Authentication > Sign In / Providers > Email에서 가입을 끈다. 이때 **카카오 가입은 켜 둔다**(회원 로그인). 직원 계정은 대표가 `/admin/staff`에서 만든다(가입 불필요). 단, 그러면 새 대표의 `/signup`도 막힌다.
6. **카카오 로그인 (회원 화면 `/m`)** — 메뉴 이름은 2026-12 Kakao·Supabase 문서 기준
   - **Kakao Developers** (developers.kakao.com)
     1. 앱 생성. [앱] > [일반] > [앱 기본 정보]의 "앱 대표 도메인"에 서비스 주소, 앱 아이콘(`app/apple-icon.png` 등 덤벨 아이콘).
        [앱] > [일반] > [비즈니스 정보]에서 **개인 개발자 비즈 앱 전환** (사업자번호 불필요, 본인인증·약관 동의). "비즈 앱 전환"(사업자 정보 등록) 버튼이 아니다. 아래 6의 이메일 때문에 필수.
     2. [앱] > [플랫폼 키] > [REST API 키] 값 복사 (= Supabase Client ID).
     3. 같은 [REST API 키] 편집 화면의 **[리다이렉트 URI]**에 `https://<project-ref>.supabase.co/auth/v1/callback` 등록 (현재 `gqkczupdinnlwwvhipiu`). [카카오 로그인] 메뉴가 아니다. 우리 앱 `/auth/callback`이 아니라 Supabase 주소.
     4. 같은 화면 [클라이언트 시크릿]: 코드 생성, **[활성화] ON**, 코드 복사 (= Supabase Client Secret).
     5. [카카오 로그인] > [사용 설정] > [상태] **ON** (OFF면 `KOE004`). OpenID Connect는 필요 없다.
     6. [카카오 로그인] > [동의항목]: `profile_nickname`(닉네임, 필수), `profile_image`(프로필 사진, 선택), **`account_email`(이메일, 선택)** 설정. Supabase Kakao provider는 scope에 `account_email`을 **항상** 넣으므로(코드로 뺄 수 없음, 2026-12-07 확인) 이메일 항목이 없으면 `KOE205`. 선택 동의라 회원이 체크를 풀어도 로그인된다(아래 Allow users without an email). Web 플랫폼 "사이트 도메인"은 필요 없다.
   - **Supabase** > Authentication > Sign In / Providers > Kakao: Enabled, Client ID·Secret 입력, **Allow users without an email ON** (이메일을 선택 동의에서 해제한 회원용. scope는 바꾸지 않는다). Redirect URLs는 위 3번(`/auth/callback**`).
   - 현재 설정: 개인 개발자 비즈 앱 전환, 이메일 선택 동의, 로컬에서 카카오 로그인 → 연결 코드 화면 확인 완료 (2026-12-07).
   - ⚠️ 첫 배포 전 실제 카카오 로그인 1회로 확인: `/m/login` → 카카오 동의 → `/m/me` → 직원이 회원 상세에서 발급한 연결 코드 입력 → `/m` 시간표.
   - 오류 코드

     | 코드 | 원인 | 해결 |
     |---|---|---|
     | `KOE004` | 카카오 로그인 상태 OFF | 위 5 |
     | `KOE006` | 리다이렉트 URI 미등록·오타 | 위 3 (끝에 `/` 없이 정확히) |
     | `KOE010` | 클라이언트 시크릿 불일치 | 위 4 코드를 다시 복사해 Supabase에 입력 |
     | `KOE205` | 앱에 설정하지 않은 동의항목 요청 (메시지에 항목 표시). 보통 `account_email` | 위 1(개인 개발자 비즈 앱) + 6(이메일 선택 동의) |
     | `/m/login?error=login_failed` | 카카오에서 돌아왔지만 세션 발급 실패 | 위 3번 Redirect URLs, 시작한 브라우저에서 끝까지 진행했는지 |
   - **회원 휴대폰 번호 (POC, 2026-12-07)**: 카카오 로그인 뒤 `/m/phone`에서 번호를 입력하면 서버가 관리자 키로 계정 번호(`auth.users.phone`)에 인증된 번호로 넣는다. 문자를 보내지 않으므로 Supabase Phone provider · 문자 업체 설정은 아직 필요 없다. ⚠️ **실제 회원을 받기 전에** 문자 인증을 붙인다(국내 업체 + Send SMS 훅, `saveMemberPhone`만 교체).
   - 카카오로 로그인한 계정은 회원 계정으로만 쓰인다 (`lib/gym.ts`의 `isMemberAccount`): 체육관을 만들거나 관리 화면에 들어가지 않는다.

## Vercel

1. GitHub 저장소 연결 → Framework: Next.js (자동 감지).
2. 위 환경변수를 Production·Preview 모두 등록.
3. 배포. 마이그레이션은 Vercel이 실행하지 않으므로 **배포 전에 DB에 먼저 적용**한다.

## 운영 체크리스트

- 스키마 변경은 새 마이그레이션 파일로만 (이미 적용된 파일 수정 금지).
- 배포 순서: 마이그레이션 적용 → 앱 배포 (컬럼 추가는 하위 호환이므로 안전, 컬럼 삭제는 앱 배포 후에).
- 백업: Supabase 대시보드 > Database > Backups.
