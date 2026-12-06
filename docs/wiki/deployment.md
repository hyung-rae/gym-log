# 배포·운영

## 환경변수

| 이름 | 값 | 위치 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project>.supabase.co` | Supabase > Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | 같은 곳 (Publishable key) |

두 값 모두 브라우저에 노출돼도 되는 값이다(권한은 RLS가 지킨다).
**`service_role`/secret 키는 앱에 넣지 않는다** — RLS를 우회한다.

## Supabase 설정

1. 프로젝트 생성 (리전: Seoul 권장).
2. 마이그레이션 적용 — 둘 중 하나:
   - SQL Editor에 `supabase/migrations/*.sql`을 파일명 순서대로 붙여 넣어 실행
   - Supabase CLI: `supabase link --project-ref <ref>` 후 `supabase db push`
3. Authentication > URL Configuration
   - Site URL: 프로덕션 주소
   - Redirect URLs: `http://localhost:3000/auth/callback**`, `https://<도메인>/auth/callback**`, 프리뷰 배포를 쓰면 `https://*-<팀>.vercel.app/auth/callback**`
     (끝의 `**`: 회원 카카오 로그인은 `/auth/callback?next=/m`으로 돌아오므로 쿼리까지 허용)
4. **이메일 인증 템플릿 변경 (권장)** — Authentication > Emails > Confirm signup 의 링크를
   `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email` 로 바꾼다.
   기본 템플릿(PKCE `code`)은 **가입한 브라우저에서만** 인증된다. PC에서 가입하고 휴대폰 메일로 열면 실패 화면이 뜬다.
   템플릿 Source 편집은 **custom SMTP를 설정해야** 열린다(Authentication > Emails > SMTP Settings). 기본 SMTP는 조직 팀원 주소로만, 시간당 몇 통만 보내므로 실사용 전에는 어차피 필요하다.
   현재 설정: Gmail SMTP (`smtp.gmail.com:587`, 앱 비밀번호, 하루 약 500통). 도메인이 생기면 Resend 등으로 옮긴다.
5. (선택) 이메일 가입을 막으려면 Authentication > Sign In / Providers > Email에서 가입을 끈다. 이때 **카카오 가입은 켜 둔다**(회원 로그인). 직원·키오스크 계정은 대시보드에서 만들고 `/staff` 초대 코드로 합류.
6. **카카오 로그인 (회원 화면 `/m`)**
   - Kakao Developers: 앱 생성 → 플랫폼 키의 **REST API 키**(= Client ID), **카카오 로그인 Client Secret** 활성화 후 코드 복사(= Client Secret).
   - 카카오 로그인 사용 설정 **ON**, Redirect URI에 `https://<project-ref>.supabase.co/auth/v1/callback` 등록.
   - 동의 항목: `profile_nickname`, `profile_image` 둘 다 설정. **`account_email`은 비즈 앱만 받을 수 있으므로 넣지 않는다.**
   - ⚠️ 첫 배포 전 실제 카카오 로그인 1회로 확인: Supabase가 기본으로 요청하는 동의 항목이 앱에 설정되지 않았으면 카카오가 `KOE205`를 낸다. 나면 오류 메시지의 동의 항목을 추가하거나 비즈 앱으로 전환.
   - Supabase > Authentication > Sign In / Providers > Kakao: Enabled, Client ID·Secret 입력, **Allow users without an email ON**.
   - 카카오로 로그인한 계정은 회원 계정으로만 쓰인다 (`lib/gym.ts`의 `isMemberAccount`): 체육관 만들기·직원 초대 코드로 가지 않는다.

## Vercel

1. GitHub 저장소 연결 → Framework: Next.js (자동 감지).
2. 위 환경변수를 Production·Preview 모두 등록.
3. 배포. 마이그레이션은 Vercel이 실행하지 않으므로 **배포 전에 DB에 먼저 적용**한다.

## 운영 체크리스트

- 스키마 변경은 새 마이그레이션 파일로만 (이미 적용된 파일 수정 금지).
- 배포 순서: 마이그레이션 적용 → 앱 배포 (컬럼 추가는 하위 호환이므로 안전, 컬럼 삭제는 앱 배포 후에).
- 백업: Supabase 대시보드 > Database > Backups.
