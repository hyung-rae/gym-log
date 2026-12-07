# 개발 가이드

## 로컬 실행

```bash
cp .env.example .env.local   # Supabase URL, Publishable key 입력
npm install
npm run dev
```

| 명령 | 용도 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` | 프로덕션 빌드 (타입 검사 포함) |
| `npm run lint` | ESLint + UI 규칙 자동 검사 ([UI/UX 규칙](ui-guidelines.md)) |
| `npm test` | 전체 테스트: `lib/*.test.mjs`(날짜 계산 등) + DB 테스트 |
| `npm run test:db` | 마이그레이션을 인메모리 Postgres(PGlite)에 적용해 RLS·제약 검증. Supabase 없이 돈다 |

## 새 기능 추가 순서

예: "이용권" 추가

1. **마이그레이션** — 테이블, RLS, grant ([데이터 모델](data-model.md#마이그레이션-규칙)).
2. **DB 테스트** — 다른 체육관에서 읽기·쓰기 불가 테스트 추가.
3. **서버 액션** — `app/admin/<기능>/actions.ts`:
   ```ts
   "use server";
   export async function createThing(fd: FormData) {
     const { supabase, gymId } = await requireGym(); // 항상 첫 줄
     const { error } = await supabase.from("things").insert({ gym_id: gymId, name: text(fd, "name") });
     failIf(error, "/things");                        // 실패 → /things?error=<코드>
     done("/things", "thing_created");                 // 성공 → ?notice=<코드> 토스트 (이전 ?error= 도 사라진다)

   }
   ```
4. **페이지** — 서버 컴포넌트에서 `requireGym()`으로 조회(목록 쿼리엔 `.eq("gym_id", gymId)`), `<form action={...}>`로 액션 연결, 버튼은 `<SubmitButton>`, `<ErrorNote searchParams={searchParams} />`로 에러 표시.
   화면은 [UI/UX 규칙](ui-guidelines.md)을 따른다 (`PageHeader`, 공통 클래스, 빈·에러 상태).
5. `app/admin/nav.tsx`의 `NAV`에 메뉴 추가 (아이콘 포함).

## 코드 규칙

- **데이터 접근은 서버에서만.** 브라우저용 Supabase 클라이언트는 두지 않는다.
- **모든 서버 액션 첫 줄은 `requireGym()`.**
- **검증은 DB 제약이 맡는다.** `text()`는 빈 문자열을 null로 바꿀 뿐이고, 숫자도 문자열 그대로 보내 Postgres가 형변환·검사한다(`parseInt`는 `1e2`→1, `abc`→NaN→null로 조용히 틀림). HTML `required`는 UX용.
- **에러는 코드로.** `failIf()`가 Postgres SQLSTATE/Auth 에러 코드를 `?error=`로 넘기고, 문구는 `app/error-note.tsx`의 `MESSAGES`에만 둔다. 새 에러 상황이면 거기에 코드를 추가한다. URL로 문구를 받지 않는 건 피싱 문구 주입을 막기 위해서다.
- **서버 액션은 성공하면 `done(경로, 코드)`** 로 끝낸다 (이전 `?error=`가 남지 않고 성공 토스트가 뜬다). 문구는 `app/toaster.tsx`의 `NOTICES`에만 둔다 — `failIf`와 같은 이유. **제출 전 검사**: 필수 · 최소 · 최대는 입력 속성(`required` `min` `max`)으로 브라우저가 막고, 칸끼리의 조건(반복 요일 ↔ 종료일 · 횟수, PT 강사 · 회원, 이후 모두 수정의 날짜, 이용권 종료일 ≥ 시작일)은 폼 안 `<FormCheck rule="…" />`(`app/form-check.tsx`)가 서버와 같은 코드 · 문구(`MESSAGES`)로 막는다. 서버 검사는 그대로 둔다(최종 방어). 새 규칙은 `RULES`에 넣고 서버 쪽 코드와 맞춘다. `done`은 돌아갈 경로를 `revalidatePath`한다(같은 화면에서 두 번째 저장해도 예전 화면 캐시가 보이지 않게). 그래서 `lib/form.ts`는 `next/cache`를 불러오는 **서버 전용** 모듈이다: `"use client"` 파일은 여기서 아무것도 가져오지 않는다(전화번호 모양은 서버에서 맞춰 넘긴다, 예: `findMembers`).
- **버튼은 `SubmitButton`.** 전송 중 비활성으로 중복 제출을 막는다. 되돌릴 수 없는 동작은 `confirm="..."` — 하이드레이션 전엔 비활성이라 확인 없이 실행되지 않는다.
- **`.bind()` 인자는 클라이언트가 조작할 수 있다.** 리다이렉트 경로 같은 값은 bind하지 말고 서버에서 정한다.
- **클라이언트 컴포넌트는 꼭 필요할 때만.** 지금은 `submit-button.tsx`, `admin/error.tsx`뿐.
- 의도적인 단순화에는 `// shortcut: <한계>, <언제 바꿀지>` 주석을 단다. `grep -rn "shortcut:"`으로 기술 부채 목록을 볼 수 있다.

## Next.js 16 주의점

이 버전은 예전 Next.js와 다르다. 모르면 `node_modules/next/dist/docs/`를 먼저 본다.

- `middleware.ts` → **`proxy.ts`** (export 이름도 `proxy`).
- **Cache Components 켜짐**: `cookies()`, `params`, `searchParams`를 읽는 코드는 `<Suspense>` 안에 있어야 한다. 지금은 `app/loading.tsx`가 모든 페이지의 경계 역할을 한다.
- `params`, `searchParams`, `cookies()`는 모두 **Promise** — `await` 필요.
- `error.tsx`는 `retry` prop을 받는다 (`reset`보다 권장).
- 페이지 props 타입은 전역 헬퍼 `PageProps<"/경로">`, `LayoutProps<"/">` 사용.
- `next dev`가 `AGENTS.md`를 다시 만든다. 그대로 커밋해 둔다.
