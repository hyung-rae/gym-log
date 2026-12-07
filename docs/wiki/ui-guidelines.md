# UI/UX 규칙

새 화면·컴포넌트를 만들 때 따르는 규칙. **새 스타일을 만들기 전에 `components/ui`의 shadcn 컴포넌트와 아래 공통 컴포넌트로 되는지 먼저 본다.** 규칙에 없는 패턴이 필요하면 여기에 먼저 추가하고 같은 커밋에서 코드를 바꾼다.

**자동 검사**: `npm run lint`가 아래 규칙 중 일부를 에러로 잡는다 (`eslint.config.mjs`의 `uiRules`, `app/**/*.{ts,tsx}`의 클래스 문자열 대상).

| 잡는 것 | 관련 절 |
|---|---|
| 임의 hex 색 (`bg-[#…]`) | 4 |
| shadcn 토큰·neutral·emerald·amber·red 외 색상 팔레트 (`text-blue-500`, `border-gray-200` …), 없어진 `brand` 색 | 4 |
| 없어진 옛 공통 클래스 (`btn` `card` `input` `badge` `data-table` `skeleton` …) | 5 |
| 임의 글자 크기 (`text-[13px]`, 아바타 글자 `text-[11px]`만 예외) | 3 |
| `outline-none` | 11 |
| `className` 없는 `<button>` (`{...props}`로 받는 래퍼는 제외) | 5 |

`dark:` 짝 누락, `globals.css`의 `@apply`, 화면 구조·문구는 검사하지 않으니 체크리스트로 확인한다. 검사 대상을 늘릴 때는 `classRules`에 정규식과 메시지 한 줄을 추가한다.

사용자는 체육관 프런트 직원. 데스크톱(마우스)과 태블릿·폰(터치)을 모두 쓴다. 기준은 **여유 있는 기본 밀도, 터치로도 누를 수 있게**.

**디자인 기준: shadcn/ui 기본 테마 + 짙은 회색 떠 있는 사이드바 + 노션식 화면 탭.** `components/ui/`의 shadcn 컴포넌트(style `radix-vega`, base color `neutral`, `components.json`)를 그대로 쓴다. 흰 바탕, 얇은 테두리와 은은한 그림자의 카드, `rounded-md` 버튼·입력, 검정(다크에서는 흰) 주요 버튼. 사이드바만 예외로 짙은 회색 둥근 면을 바탕에서 띄운다. 본문 영역 맨 위 화면 탭 줄은 항상 유지한다(사이드바 위로 올리지 않는다). 색은 shadcn 토큰과 의미색 3개만 쓴다.

## 1. 앱 셸 (손대지 말고 재사용)

공통 틀 [`app/shell.tsx`](../../app/shell.tsx) `AppShell`이 로그인한 계정의 모든 화면을 감싼다 (2026-12-07, 계정 구조 #shell): 대표·직원은 [`app/admin/layout.tsx`](../../app/admin/layout.tsx), 회원은 [`app/m/(app)/layout.tsx`](../../app/m/(app)/layout.tsx)가 메뉴만 바꿔 쓴다. 키오스크와 셸 밖 화면(로그인·가입·온보딩·회원 번호 입력)은 예외.

| 영역 | 데스크톱 (`lg` 1024px+) | 모바일 |
|---|---|---|
| 화면 탭 | 사이드바 오른쪽 본문 영역 맨 위 탭 줄: 뒤로·앞으로 + 탭 (여는 규칙은 6절 "화면 탭 열기 규칙"). 모든 탭이 같은 모양이고 색으로만 구분한다: 선택 `bg-background border shadow-xs`, 비선택 `bg-muted text-muted-foreground` (`tabs.tsx` `TabBar`). 제목 앞에 그 메뉴 아이콘(사이드바와 같은 것), 여는 중(선택 탭 주소가 아직 안 바뀜)에는 그 자리에 스피너. 탭이 많으면 좁아져서 4.5rem 미만은 아이콘만 남는다. 탭이 하나뿐이면 닫기(×)를 두지 않는다. 탭은 끌어서 순서를 바꾼다(`@dnd-kit/sortable`, 5px 넘게 움직여야 드래그) | 없음 |
| 내비게이션 | 왼쪽 **짙은 회색 떠 있는 사이드바**: 바탕에서 띄운(`my-2 ml-2`) `rounded-2xl bg-sidebar shadow-lg` 240px, 접으면 64px 아이콘 레일 (`sidebar.tsx`). 항목은 `nav.tsx` `SIDE_ITEM`(흐린 흰 글자, 호버·현재 메뉴 `bg-sidebar-accent`, 현재 메뉴는 `aria-current`로). 접기 버튼은 lucide `PanelLeftClose`/`PanelLeftOpen` | 하단 탭 (`nav.tsx` `variant="tab"`, 메뉴 수만큼 같은 폭으로 나눔: 대표·직원 3칸). 회원은 시간표 · 내 예약 · 내 기록 · 내 정보 (`app/m/member-nav.tsx`) |
| 서비스·체육관 | 사이드바 맨 위 앱 아이콘만(`size-7`, `alt="Gym Log"`) + 그 아래 로그인 계정의 체육관 (`GymChip`). 회원이 여러 체육관이면 그 줄을 눌러 드롭다운(`Popover`, 체육관 링크 + 지금 체육관 체크)에서 전환 (`app/m/member-nav.tsx` `MemberGyms`) | 상단 바 `Gym Log / 체육관` |
| 내 정보 · 로그아웃 | 사이드바 맨 아래 프로필 칩(`ProfileChip`: 사진·이름 한 줄, 로그아웃 아이콘 버튼과 같은 높이 `h-9`(터치 `h-11`), 내 정보 화면이면 켜짐) + 로그아웃 아이콘 버튼 | 상단 바 오른쪽 프로필 사진 버튼 (회원은 하단 탭에도) |
| 본문 | `bg-background` 위 `Card`·`Table`, `max-w-6xl`(회원 `max-w-3xl`), 좌우 `px-12`. 화면 탭 줄은 대표·직원만 | 좌우 `px-4`, 하단 탭에 가리지 않게 `pb-20` |

- **메뉴 추가**는 [`nav.tsx`](../../app/admin/nav.tsx)의 `NAV`에 `{ href, label, icon }` 한 줄. 사이드바·하단 탭·탭 기본 이름이 모두 여기서 나온다. 지금 메뉴는 대시보드 · 회원 · 수업 (2026-12-07 출석 메뉴를 없애고 오늘 출석 목록 · 출석 처리를 대시보드 "오늘 출석" 카드로 옮겼다). 하단 탭은 5칸이 넘으면 좁아지니 그때는 모바일 구조를 먼저 정한다.
- **owner 전용 설정 메뉴**는 `OWNER_NAV`(지금은 `이용권 상품` `/admin/products` · `직원` `/admin/staff` · `키오스크` `/admin/kiosks`, 2026-12-07에 한 화면에서 나눴다). 사이드바 아래 "설정" 묶음으로 owner에게만 보이고(`layout.tsx` `OwnerNav`), 하단 탭에는 넣지 않는다. 모바일은 대시보드 버튼 둘(`lg:hidden`)과 내 정보 소속 카드의 버튼으로 들어간다.
- 페이지 안에서 셸(사이드바·탭 바)을 다시 그리거나 `position: fixed` 요소를 새로 만들지 않는다.
- **위계(위에 오는 순서)**: 등록 팝업(`FormDialog`, 화면 전체를 덮는 모달) > 스낵바(성공 알림) > 탭 줄·사이드바·모바일 상하단 바 > 본문. 모달은 `FormDialog` 하나만 쓰고 새로 만들지 않는다. 예외: 폼 없이 보여 주기만 하는 팝업(내 회원 코드)은 같은 모양(`DIALOG` 클래스, `app/form-dialog.tsx`)의 `<dialog>`에 머리(제목 + 닫기)만 같게 둔다.
- **셸 밖 화면**(랜딩·관리자 로그인·가입·온보딩·회원 로그인·휴대폰 번호)은 **데스크톱에서도 휴대폰 한 열**: [`app/mobile-screen.tsx`](../../app/mobile-screen.tsx) `MobileScreen`으로 감싼다 (2026-12-07). `max-w-sm` 세로 flex 한 열, 좌우 `px-5`, 위아래 safe-area(`env(safe-area-inset-*)`) 여백, 맨 위 가운데 홈(`/`)으로 가는 `Gym Log` 버튼(`Button variant="ghost"` + `text-xl font-bold` + 오른쪽 앱 아이콘 `app/apple-icon.png` `size-8 rounded-lg`). `sm` 이상에서는 `bg-muted` 바탕 가운데에 휴대폰 크기(최대 48rem 높이) `rounded-xl border` 면으로 띄운다.
  - 순서: 제목 `text-xl font-bold`(+ 설명 `text-sm`) → `ErrorNote` → 입력 → **화면 아래** 주요 버튼(전체 폭) → 그 아래 보조 버튼. 폼은 `Card`로 감싸지 않고 바로 놓는다: `<form className="flex flex-1 flex-col gap-3">` + 주요 `SubmitButton className="mt-auto w-full"`. 폼이 없는 화면은 주요 버튼(또는 입구 카드 묶음)에 `mt-auto`.
  - 다른 화면으로 가는 길·보조 행동은 텍스트 링크가 아니라 `Button variant="secondary"`(위에 가운데 `text-xs` 한 줄 안내), 주요 버튼 아래에 둔다.
- **가입(`/signup`)은 퍼널**: 한 화면에 질문 하나(이메일 → 인증 코드 → 체육관 정보 → 비밀번호). 체육관 정보는 이름 · 대표 번호(숫자만 저장, 표시는 `fmtPhone`) · 위치— 입력은 `GymFields`(`app/gym-fields.tsx`, 위치는 `app/address-field.tsx`: 다음 우편번호 서비스를 `<dialog>` 안에 embed, 도로명 주소는 검색으로만 고르고 상세 주소는 직접 입력), 검사는 `readGymForm`(`lib/gym-info.ts`). 대표는 내 정보 "체육관" 카드에서 같은 `GymFields`로 바로 고친다(보기 줄·접는 폼 없이 회원 상세처럼 폼이 곧 보기, 2열: 이름 | 대표 번호, 위치는 한 줄 전체, 오른쪽 아래 저장). 직원은 `fieldset disabled`로 같은 칸을 보기만, 설명 줄에 역할. 직원·키오스크 관리는 제목 줄 오른쪽 `outline sm` 버튼 + 끝에 `ArrowUpRight` 아이콘(`data-icon="inline-end"`). 맨 위 4칸 진행 바(`bg-primary` / `bg-muted`, `aria-current="step"`) + `체육관 시작하기 · n/4`, 제목은 질문형(“~을 알려 주세요”), 첫 입력 `autoFocus`. 같은 단계의 보조 행동(다시 받기·이전)은 같은 폼 안 `formAction` + `formNoValidate` `variant="secondary"` 버튼으로, 주요 버튼을 DOM 앞에 둬 Enter가 주요 행동이 되게 한다. 입력 아래 도움말(스팸함 확인 등)은 라벨 안 힌트 줄로.

## 2. 화면 구조

모든 페이지는 같은 순서로 쌓는다. 바깥은 `<div className="space-y-4">`.

```tsx
<div className="space-y-4">
  <PageHeader title="회원" description="보조 설명(선택)" icon={/* 제목·설명 왼쪽 썸네일(선택), 한 줄 */}>
    <FormDialog label="회원 등록" …>…</FormDialog>   {/* 오른쪽, 최대 2개 */}
  </PageHeader>
  <ErrorNote searchParams={searchParams} />
  {/* 도구 줄: 검색 */}
  {/* 본문: Card / Table */}
</div>
```

- **`PageHeader` 필수** ([`app/page-header.tsx`](../../app/page-header.tsx)). 화면 탭 이름도 여기서 정해진다. 제목이 문자열이 아니면(배지 포함 등) `tabTitle`을 넘긴다.
- 헤더 오른쪽의 주요 행동은 **최대 2개**, 가장 중요한 하나만 기본 `Button`(primary), 나머지는 `variant="outline"`.
- 삭제처럼 되돌릴 수 없는 행동은 헤더에 둘 때도 `variant="destructive"` + `confirm`.

## 3. 밀도·타이포그래피

`text-sm`은 Tailwind 기본값 **14px** 그대로 쓴다 (재정의하지 않는다). 크기는 아래 네 단계만 쓴다.

| 용도 | 클래스 |
|---|---|
| 본문, 표, 버튼, 입력 | `text-sm` (14px) |
| 보조 정보, 라벨, 표 헤더, 배지 | `text-xs` (12px) + `text-muted-foreground` |
| 페이지 제목 | `text-2xl font-semibold tracking-tight` (`PageHeader`가 처리) |
| 대시보드 숫자 지표 | `text-2xl font-semibold tabular-nums` |
| 섹션 제목 (`h2`, `CardTitle`) | `text-base font-semibold` |

- 굵기는 `font-medium`(강조), `font-semibold`(섹션 제목)까지. `font-bold`는 페이지 제목·로고·아바타 글자만.
- 숫자·시간·전화번호는 `tabular-nums`.
- 간격은 4px 단위: 섹션 사이 `space-y-4`, 카드 안 `gap-2~3`, 버튼 사이 `gap-1.5~2`.
- `text-[13px]` 같은 임의 크기, `text-xl` 이상 새 크기는 쓰지 않는다.

## 4. 색

shadcn 토큰(`globals.css`의 `:root` / 다크 `@media (prefers-color-scheme: dark)`) + **의미 있는 3색**만 쓴다. 다크 모드는 OS 설정을 따른다(`.dark` 클래스 아님). 토큰은 다크 값을 이미 갖고 있어 `dark:` 짝이 필요 없다. 그라데이션은 쓰지 않는다.

- **글꼴**: Pretendard Variable (`app/layout.tsx`에서 동적 서브셋). shadcn init이 넣는 Inter로 바꾸지 않는다.
- **테마 값은 `globals.css`의 토큰에서만 바꾼다.** Tailwind 팔레트(`blue-*` …)나 hex로 흉내 내지 않는다.

| 쓰임 | 토큰 |
|---|---|
| 바탕 / 글자 | `bg-background` / `text-foreground` |
| 카드·표 면 | `bg-card` (Card·Table이 처리) |
| 주요 버튼·현재 위치 강조 | `bg-primary text-primary-foreground` |
| 선택 바탕·아이콘 칩·호버 | `bg-accent text-accent-foreground` / `bg-muted`, 호버 `hover:bg-accent` 또는 `hover:bg-muted/50` |
| 보조 글자 | `text-muted-foreground` |
| 테두리·구분선 | `border` / `divide-y` (색 지정 없이 `border-border`) |
| 사이드바 | `bg-sidebar`, `text-sidebar-foreground`, `bg-sidebar-accent` — shadcn 기본(밝은 면)과 달리 라이트·다크 모두 짙은 회색으로 토큰을 바꿨다 |
| 위험 | `text-destructive`, `variant="destructive"` |

| 의미 | 색 | 예 |
|---|---|---|
| 정상·활성·완료 | emerald | 활성 회원 |
| 주의·일시중지 | amber | 정지 회원 |
| 위험·실패·마감 | red / `destructive` | 삭제, 에러, 정원 마감 |

- **화면 위 주의 안내**(직원이 조치해야 하는 일: 강사 지정 필요): `PageHeader`·`ErrorNote` 아래에 `<p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">` 한 줄. 무엇이 몇 개인지 + 할 일을 적고, 대상은 `font-medium underline underline-offset-4` 링크. 닫기 버튼은 없다(조치하면 사라진다).

- 토큰으로 안 되는 특수한 곳만 `neutral-*`을 쓰고, 그때는 `dark:` 짝을 함께 쓴다. 의미색도 `dark:` 짝 필수.
- 모양: shadcn 기본을 따른다. 버튼·입력 `rounded-md`, 카드 `rounded-xl`, 배지 둥근 알약(Badge 기본). 알약 버튼·`rounded-2xl` 면은 쓰지 않는다.
- 그림자: Card의 `shadow-xs ring-1`, 팝업·스낵바·선택된 탭(`shadow-card`)만. 새 그림자를 만들지 않는다.
- 의미를 색으로만 전달하지 않는다. 배지·텍스트(“마감”, “정지”)를 같이 쓴다.
- hex·rgb 임의 색(`bg-[#...]`) 금지.
- **수업 색 8개**(2026-12-08, 시간표에서 수업끼리 구분하는 용도만): `globals.css`의 `--course-1` … `--course-8` 토큰(`bg-course-N` `from-course-N`, 라이트 · 다크 값 따로). 수업마다 고른다(`courses.color` 1~8 = `lib/calendar.ts` `COURSE_TONES` 순서, `courseTone(color)`). 수업 만들기 · 수정 폼의 색 칩은 `size-7 rounded-full` 라벨 + 숨긴 라디오(고르면 `ring-2 ring-foreground`, 색 이름은 `title` · `aria-label`), 만들 때는 수업 수에 따라 다음 색이 미리 골라져 있다. 클래스는 `COURSE_TONES`에 있는 것만 쓴다(직접 `bg-course-3` 금지). 의미색(emerald · amber · red)과 달리 뜻이 없으므로 상태 표시에 쓰지 않고, 수업 이름을 늘 함께 보인다.

## 5. 컴포넌트 (components/ui, shadcn)

새 버튼·입력·카드는 반드시 `components/ui/`의 shadcn 컴포넌트로 만든다. 높이는 직접 정하지 않는다 — `Button`·`Input`이 **마우스 36px / 터치(`pointer-coarse`) 44px**를 처리한다(shadcn 원본에 `pointer-coarse:` 한 줄을 더했다). 컴포넌트 추가는 `npx shadcn@latest add <이름>`, 추가한 뒤 `cn` import가 `@/lib/utils`인지 확인한다.

| 컴포넌트 | 언제 |
|---|---|
| `Button` (기본) | 화면(또는 폼)의 주요 행동 하나. 저장, 등록, 출석 |
| `Button variant="outline"` | 보조 행동. 검색, 취소성 이동, 토글의 꺼진 상태 |
| `Button variant="secondary"` | 솔리드 보조 버튼. 셸 밖 화면의 다른 입구·이전 단계처럼 텍스트 링크로 두던 것 |
| `Button variant="ghost"` (`size="icon"`) | 덜 중요한 행동, 표·목록 행 안의 행동, 아이콘 버튼. 행 안에서 위험한 행동이면 `hover:text-destructive` |
| `Button variant="destructive"` | 삭제 등 되돌릴 수 없는 행동 (항상 `confirm`) |
| `Button asChild` + `Link` | 버튼 모양 링크. 트리거처럼 `Button`을 못 쓰는 곳은 `buttonVariants({ variant })` |
| `SubmitButton` | 폼 제출. `Button`을 감싸 같은 `variant`/`size`를 받는다 (7절) |
| `Input` / `Textarea` | 텍스트 입력. 선택·날짜는 아래 컴포넌트를 쓴다 |
| `.label` (CSS) | `<label className="label">라벨 <Input …/></label>` 처럼 입력을 감싸는 세로형 라벨. **라벨의 부연설명은 글줄로 두지 않고 라벨 옆 `Hint`**(`app/hint.tsx`, (?) 툴팁: 마우스는 올리면, 터치는 누르면, 팝업 안에서도 보임)에 넣는다(2026-12-07 결정: 폼을 짧게). 모양은 `<span className="flex items-center gap-1">라벨 <Hint label="라벨">설명</Hint></span>` (툴팁이 있는 라벨과 없는 라벨의 높이가 같다: 나란한 칸의 입력이 어긋나지 않는다). 버튼이 `<label>` 안에 있으면 라벨 대상이 버튼이 되므로 그 칸은 `<div className="label">` + 입력에 `aria-label`(달력처럼 `aria-label`을 못 받는 부품은 `role="group" aria-label`). 칸끼리의 관계를 설명해야 하면 툴팁 대신 폼 아래 **요약 문장**(`<p aria-live="polite" className="rounded-md bg-muted p-3 text-sm text-muted-foreground">`, 입력을 따라 바뀜. 예: 이용권 상품 `app/admin/products/term-fields.tsx`) |
| `Card` + `CardHeader`·`CardTitle`·`CardDescription`·`CardAction`·`CardContent` | 내용 묶음. 목록 카드는 `size="sm"` |
| `Badge` + 톤 | 상태 표시. 회원 상태는 `STATUS_TONE` ([`members/status.ts`](../../app/admin/members/status.ts)) |
| `Table` … `TableCell` / `.row-link` | 목록 표 (아래 6절) |
| `Skeleton` | 로딩 자리표시 |
| `Select`·`Popover` | `app/select.tsx`·`app/multi-select.tsx`·`app/date-picker.tsx`·`app/hint.tsx`·`app/more-menu.tsx` 안에서만 쓴다 (7절). 예외: 회원 사이드바 체육관 전환 드롭다운(`MemberGyms`)은 링크 목록이라 `Popover` |

새 공통 패턴이 3곳 이상에서 반복되면 그때 컴포넌트나 `globals.css` 클래스로 올린다.

## 6. 목록·표

- **화면의 주 목록(회원, 수업 목록, 직원, 키오스크)은 카드 그리드(기본) ↔ 표 전환** — `ViewSwitch` ([`app/view-switch.tsx`](../../app/view-switch.tsx)):
  ```tsx
  <ViewSwitch id="members" toolbar={/* 필터 탭 등, 왼쪽 */} cards={<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">…</ul>} table={<Table>…</Table>} />
  ```
  - 표 셀 여백은 `components/ui/table.tsx`가 정한다(2026-12-07): 머리 `h-11 px-4`, 셀 `px-4 py-3`. 화면에서 셀마다 패딩을 덧붙이지 않는다.
  - 전환 버튼은 toolbar 줄 오른쪽. 고른 보기는 `id`별로 이 브라우저에 기억한다(localStorage). 한 화면에 목록이 여럿이면 같은 `id`를 주어 함께 바뀌게 한다. 목록 제목은 toolbar로(직원 `id="staff"`, 키오스크 `id="kiosks"`).
  - **관리 카드 `ItemCard`**(`app/admin/item-card.tsx`, 2026-12-07): 상세 화면이 없는 관리 목록(이용권 상품 · 직원 · 키오스크, 앞으로 생기는 같은 종류)의 카드는 모두 이 틀을 쓴다. 목록은 `<ul className={CARD_LIST}>`.
    - **회원 카드와 같은 짜임**(2026-12-08): 글자를 기본으로 쓰고 아이콘은 머리 하나만.
    - **1줄**: `check`(일괄 처리하는 목록만 `SelectCheck`) · `avatar`(둥근 `size-10 bg-accent` 안에 첫 글자나 종류 아이콘 하나: 직원 = 이름 첫 글자, 상품 = 티켓, 키오스크 = 태블릿) · `title`(그 자리에서 고치는 `InlineName`, 못 고치면 글자) + `subtitle`(`text-xs` 보조 한 줄: 상품 조건 "10회 · 유효기간 3개월", 직원 아이디, 키오스크 연결일) · 오른쪽에 `status`(상태 `Badge` 하나: 상품 "판매 중"(초록) / "판매 중지"(`secondary`)) · `menu`(`MoreMenu` "⋯").
    - **2줄**(`children`, `text-xs text-muted-foreground`, 양 끝 정렬): 왼쪽에 배지나 글자 하나, 오른쪽에 글자 하나(직원: 비밀번호 배지 / "추가일", 상품: "수업 N개에서 사용", 키오스크: "마지막 출석 …").
    - **행동 버튼 줄도 스위치도 없다**(2026-12-08): 행동은 모두 "⋯" 메뉴(수정 · 판매 중지 / 다시 판매 · 비밀번호 재설정 · 삭제 · 해제). 상태를 바꾸는 항목은 지금 상태의 반대를 글자로 쓴다. 입력이 필요한 행동은 메뉴가 `FormDialog openEvent`를 연다. 위험한 행동은 `danger` + `confirm`.
    - 꺼진 · 중지된 항목은 `muted`(바탕 · 글자 흐리게)로, 필요하면 "판매 중지 N개"처럼 제목 아래 따로 모은다.
    - 고른 카드 테두리(`ring-2 ring-primary`)는 `check` 자리의 체크박스만 본다(`has-[[data-check]_:checked]`). 카드 안 팝업의 선택 상자(숨은 `option`)에 켜지면 안 된다.
    - 표 보기도 같은 부품 · 같은 글자: 이름 열(`InlineName`) → 카드의 `subtitle` · 2줄 글자를 흐린 열(`text-muted-foreground`)로 → "상태" 열에 같은 배지 → 마지막 열(`w-0`)에 같은 `menu`. 카드와 표가 같은 값을 다른 말로 쓰지 않게 글자는 함수 하나로 만든다(`usedBy` · `lastSeen`). 이 목록은 상세 화면이 없어 `.row-link`·hover 그림자를 쓰지 않는다.
    - 상세 화면이 있는 목록(회원)은 카드 전체가 링크라 이 틀을 쓰지 않는다: 아바타 + 이름 링크(`.row-link`) + 배지.
    - 직원 · 키오스크는 골라서 일괄 처리(키오스크 해제, 직원은 아이디 계정만 삭제 `deleteStaffs`, 이메일로 합류한 예전 직원은 체크가 잠기고 이름도 고치지 않는다: 본인 계정). 메뉴는 키오스크 "해제", 직원 "비밀번호 재설정"(팝업) · "삭제"(이메일 직원은 "해제").
    - 이름은 `InlineName`(`app/admin/inline-name.tsx`)으로 그 자리에서 고친다: 글자처럼 보이는 입력칸(호버·포커스 때만 테두리, 아이콘 없음), Enter·바깥 클릭 저장, Esc 되돌리기, 비우거나 그대로면 저장 안 함.
  - **골라서 일괄 삭제**(회원, 쓰기 권한(`canWrite`)일 때만): `ViewSwitch`에 `select={{ ids, action, noun: "회원", unit: "명" }}`(`ids`는 지울 수 있는 행만, `action`은 FormData `id`들을 받아 `.delete().in("id", …)` 하는 서버 액션). 카드는 맨 앞에, 표는 첫 열에 `SelectCheck`, 전체 선택 `SelectAll`은 카드 보기에서 toolbar 왼쪽(자동), 표 보기에서 머리 행 첫 칸(`<TableHead className="w-0">`). 체크박스는 네이티브 `accent-primary`, 터치 44px 영역. 고른 카드는 `has-checked:ring-2 has-checked:ring-primary`, 행은 `has-checked:bg-muted`. 하나라도 고르면 toolbar 자리가 선택 바(`N명 선택` · ghost "선택 해제" · 오른쪽 destructive "삭제" + `confirm`)로 바뀐다. DB가 막는 행(기록 있는 회원, 예약 있는 수업)은 `locked="…삭제할 수 없습니다"`로 체크박스를 끄고 이유를 `title`·`aria-label`에 쓴다. 한 문장으로 지우므로 막힌 행이 섞이면 아무것도 지우지 않고 에러를 보인다.
  - 카드: `<li className="card relative flex flex-col gap-3 transition-shadow hover:shadow-card">` + 제목 링크에 `.row-link`(카드 전체 클릭). 표와 같은 정보를 보이고, 빈 목록·“N개까지만” 안내는 `ViewSwitch` 밖에 한 번만 둔다.
- **표는 `Table`** (`components/ui/table`, 가로 스크롤 래퍼 포함). 테두리 면이 필요하면 `<div className="rounded-xl border bg-card">`로 감싼다. 카드 안에 들어가는 짧은 목록(예약자, 오늘 출석)은 전환 없이 `ul.divide-y`. 항목이 여러 줄(제목 줄 + 딸린 보조 줄)이면 항목은 `py-3 first:pt-0 last:pb-0`, 보조 줄은 제목 줄 바로 아래 `mt-1 space-y-0.5 text-xs text-muted-foreground`로 묶어 항목 안은 좁게 · 항목 사이는 넓게(예: 회원 상세 이용권).
- 상세로 가는 목록은 첫 열 링크에 `.row-link` → 행 전체가 클릭된다. 행 안에 다른 버튼이 있으면 `row-link`를 쓰지 않는다(버튼이 가려짐).
- **화면 탭 열기 규칙 (노션식, 2026-12-07)**. 링크는 모두 보통 `Link`로 쓰고, 탭 처리는 `TabBar`가 `/admin` 링크 클릭을 보고 한다(`tabs.tsx`, 판단은 `tab-state.ts`). 데스크톱(탭 줄이 보이는 `lg` 이상)만 해당하고, 모바일은 보통 링크다.
  1. 평소 클릭은 **현재 탭 안에서** 이동한다 (목록→상세, 사이드바, 같은 화면 안 이동 모두). 목록으로 돌아가는 건 탭 줄의 뒤로(←). 경로 줄(브레드크럼)은 두지 않는다.
  2. 예외: **상세에서 다른 종류의 상세로** 갈 때(수업 상세→회원, 회원 상세의 수업 기록→수업)는 새 탭을 열고 그 탭으로 간다. 하던 작업 화면을 남기려는 것. 같은 종류끼리(이전·다음 회차)는 현재 탭.
  3. **Cmd/Ctrl 클릭·가운데 클릭은 새 탭을 뒤에** 연다(현재 화면에 머문다). Shift까지 누르면 그 탭으로 간다. 브라우저 새 탭이 필요하면 우클릭 메뉴.
  4. 새 탭은 모두 **현재 탭 오른쪽**에 열린다 (`+` 버튼 포함). `+`는 대시보드 탭.
  5. 같은 경로 탭이 이미 있으면 새로 만들지 않고 그 탭을 쓴다 (뒤에 열기면 아무것도 안 함).
  6. 터치 기기는 `+` 버튼과 2번 예외로만 새 탭이 생긴다. 상세 탭이 삭제 등으로 자기 목록으로 돌아오면 이미 열린 목록 탭으로 합쳐진다 (`syncTab`).
- 모바일에서 덜 중요한 열은 `hidden sm:table-cell`로 숨긴다. 이름·핵심 상태는 항상 보인다.
- 긴 텍스트 열은 `min-w-0 truncate`, 숫자·날짜·전화번호 열은 `whitespace-nowrap`.
- 한 번에 많이 불러오는 목록은 `limit`을 두고, 잘렸으면 “N개까지만 표시합니다. 검색으로 좁혀 주세요.”를 표 아래에 쓴다.

### 시간표 (수업 월·주·일, [`classes/calendar.tsx`](../../app/admin/classes/calendar.tsx))

- `Card` 한 장 위에 격자. 칸·시간 선은 `border`.
- 오늘(현재 위치)은 날짜 숫자를 `bg-primary text-primary-foreground` 원으로, 주간 열 바탕은 `bg-muted/50`. `aria-current="date"`.
- 수업 블록: 수업 색(4절)의 옅은 바탕만(`bg-card` + `COURSE_TONES[i].block`, 호버 진하게. 왼쪽 강조선은 없앴고, 뒤 시간선이 비치지 않게 불투명) `rounded-md`, 블록끼리 2px 틈. 높이에 맞춰 줄 수를 줄인다: 40px 미만(30분 수업 등)은 한 줄 "시각 이름", 58px 미만은 두 줄("시각 이름" / 인원 · 강사), 그 이상은 세 줄(시각 / 이름 / 인원 · 강사). 겹쳐서 폭이 좁은 한 줄 · 두 줄 블록은 이름이 먼저라 첫 줄에서 시각을 빼고(두 줄이면 둘째 줄 앞에 "19:40 · 0/20명"). PT 블록(정원 1)도 예약이 있으면 마감으로 표시하고, 이용권 없이 잡힌 PT는 거기에 더해 오른쪽 위 `bg-amber-500` 점(월 달력 줄은 오른쪽 끝, 마감 점 옆)으로 알린다. 잘린 내용은 `Tip` 툴팁에 다 있다(시각 범위 / 이름 / 예약 · 강사 · 상태). 시간표의 다른 누를 수 있는 것도 모두 `Tip`: 기간 화살표, 요일 · 날짜, 빈 칸 "+", 월 달력의 수업 줄, 월 달력 "+N개 더"(가려진 수업을 색 점 · 시각 · 이름 목록으로 미리 보인다). 휴강은 색 없이 `bg-muted` + 취소선 + `휴강` 배지. 블록 안 보조 글자는 `text-muted-foreground`. 월 달력 · 폰 주 목록 · 수업 목록 카드에는 같은 색의 점(`COURSE_TONES[i].dot`, `size-1.5`~`size-2 rounded-full`)을 이름 · 시각 앞에 둔다.
- 시각은 시간표 안에서 24시간 `19:00`.
- **기간 이동**(2026-12-08): 보고 있는 기간 글자 양옆에 화살표 아이콘 버튼(`Button variant="ghost" size="icon"` + lucide `ChevronLeft` / `ChevronRight`, `aria-label` · `title` "이전 주" / "다음 주"), 그 오른쪽에 글자 버튼 "오늘"(`ghost`).
- **머리 고정**(2026-12-08, 데스크톱 `lg`+): 보기 탭 · 기간 이동 줄(`lg:sticky lg:top-0 lg:h-14 bg-background`)과 그 아래 요일 줄(`lg:sticky lg:top-14`)은 스크롤해도 위에 붙는다. 요일 줄은 월 · 주 · 일 보기 모두에 있다: 월은 요일만, 주 · 일은 요일 + 날짜 동그라미(오늘은 `bg-primary`). 주는 누르면 그날 일 보기로 가는 링크, 일은 한 칸짜리 같은 모양의 글자. 제목 줄(`PageHeader`)은 함께 올라간다. 붙었을 때도 위 테두리 · 둥근 모서리가 남도록 세 보기 모두 `Card` 하나가 아니라 머리(`rounded-t-xl border border-foreground/10 bg-card`, 바깥에 모서리 뒤를 가리는 `bg-background` 면)와 본문(`rounded-b-xl border-t-0 overflow-hidden`) 두 면으로 그린다(`calendar.tsx` `HEAD_STICKY` · `HEAD` · `BODY`). 시간 범위는 06:00 ~ 자정(마지막 줄 23:00), 더 이른 수업이 있으면 위로 넓힌다.
- **마감 표시**(2026-12-08): 주 · 일 시간표 블록은 배지 대신 블록에 빨간 테두리(`ring-1 ring-red-500 ring-inset`) + 인원수를 빨갛게(`font-medium text-red-700 dark:text-red-300`). 겹쳐서 블록이 좁아 글자가 잘려도 테두리는 남는다. "마감" 글자는 `Tip` 툴팁 · `aria-label`에 있다. 자리가 넉넉한 폰 주 목록은 `마감` 배지 그대로.
- 좁은 칸(월간)에는 배지 대신 빨간 점(`마감`)과 `title`·`sr-only`로 뜻을 함께 준다. 폰·터치에서 작은 링크를 누르게 하지 않고 칸 전체를 일간 링크로.
- **빈 칸을 눌러 추가**(2026-12-08): 주 · 일 시간표는 열마다 1시간 단위(60px) `SlotButton`을 수업 블록보다 **먼저** 그려 아래 층에 둔다. 칸을 칠하지 않고 월 칸과 같은 `size-7` "+"만 가운데에 보인다(호버 · 포커스 때, 터치는 안 보여도 누르면 열린다). 분은 팝업에서 고친다. 월 칸은 마우스로 올리면 보이는 `size-7` "+"(터치 · 폰은 숨김: 칸이 일간 링크), 폰 주 목록은 날짜 줄 오른쪽 "추가". 모두 `aria-label` "12월 9일 (수) 10:00에 일정 추가". 누르면 window 이벤트(`ADD_SESSION`)로 날짜 · 시각을 보내고, 머리줄의 `FormDialog openEvent`가 그 값으로 채워 열린다. 마우스 없이도 되도록 머리줄에 같은 팝업을 여는 "일정 추가" 버튼을 반드시 둔다. 넣을 수업이 없는 사람에게는 빈 칸 버튼을 그리지 않는다(`canAdd`).

## 7. 폼

- **새 항목 추가(등록)는 가운데 팝업 `FormDialog`** ([`app/form-dialog.tsx`](../../app/form-dialog.tsx)). 버튼은 `PageHeader` 오른쪽, 폼 필드만 children으로 넘긴다:
  ```tsx
  <FormDialog label="회원 추가" title="회원 추가" action={addMemberByCode} submitLabel="추가" openParam="new"
              error={<ErrorNote searchParams={searchParams} />}>
    <label className="label">이름<input className="input" name="name" required /></label>
  </FormDialog>
  ```
  - 패널 안 필드는 한 줄에 하나(세로로 쌓기). 짧은 숫자 두 개 정도만 `grid grid-cols-2`.
  - 네이티브 `<dialog>`(`showModal`)로 화면 가운데 열린다: 폭 448px(모바일은 좌우 16px 여백), shadcn Dialog 모양(`bg-background rounded-lg border shadow-lg`), 화면 전체에 어두운 막. 내용이 길면 팝업 안에서 스크롤된다.
  - 취소·등록 버튼, Esc·배경 클릭 닫기, 포커스 가두기·닫은 뒤 버튼으로 복귀, 첫 입력 포커스, 성공 시 닫기, 실패 시 입력값 유지와 에러 표시는 컴포넌트가 처리한다.
  - 실패(`?error=`)로 돌아오면 페이지가 다시 마운트되어 팝업이 닫힌다. 그래서 제출할 때 입력값을 `sessionStorage`(`form-dialog:제목`, 30초)에 두었다가 다시 열고 되돌린다. 비밀번호 칸은 저장하지 않아 다시 입력해야 하고, `Select`·`DatePicker`(숨은 input)는 처음 값으로 돌아간다. 같은 화면에 `FormDialog`가 여럿이면 `title`을 서로 다르게 둔다.
  - 상세 화면이 없는 목록의 행 수정(이용권 상품의 유효기간 · 횟수)은 같은 `FormDialog`를 `openEvent`로 두고 "⋯" 메뉴(`MoreMenu`)의 "수정"으로 연다(10절). 글자 버튼이 맞는 곳은 `variant="ghost"`(+ 아이콘 없는 고스트 "수정" 버튼). 칸은 추가 팝업과 같은 컴포넌트를 `defaultValue`로 채워 쓰고, 제목은 `‘이름’ 수정`.
  - 다른 화면에서 바로 등록 팝업을 열려면 링크에 `?new`(= `openParam`)를 붙인다. 예: 대시보드 `/admin/members?new`.
- **상세 화면 틀(수업·회원 같음)**: `PageHeader`(제목 + 상태 배지, 설명 줄 = 일시·강사 / 번호·등록일, 오른쪽 주 행동 + 삭제는 지울 수 있을 때만 `destructive`) → 숫자 카드 3칸(`grid-cols-3`, 폰에서도 한 줄, `Card size="sm"` 라벨 `text-xs` + 값 `text-base sm:text-2xl` + 단위·보조 `text-xs`) → `lg:grid-cols-3` 두 단: 왼쪽 2칸 현장 업무(수업: 예약자 / 회원: 이용권 → 수업 → 출석 기록), 오른쪽 1칸 `aside`(수업: 반복 → 수업 정보(읽기 전용 `dl` + 수업 목록 링크) → "이 일정만 수정" 폼 `lg:grid-cols-1`). 모바일은 왼쪽 단이 먼저.
- 기존 항목 수정은 상세 화면 안에서: 카드 안 `grid gap-3 sm:grid-cols-2` 폼, 상세 화면의 주 수정 폼(수업·회원 정보 수정)은 접지 않고 펼쳐 두고, 칸 사이를 `gap-y-5`로 넉넉히 띄운다(제목과는 `mt-4`). 행마다 있는 수정(회원권 행)이나 가끔 쓰는 동작(홀딩 시작)만 `<details>`로 접는다. 접는 영역의 머리는 `<summary>` 대신 `MoreSummary`(`app/more-summary.tsx`): 기본 화살표 없이 오른쪽 끝 더보기(⋯), 열리면 ⋯ 바탕이 채워진다. 버튼 모양 토글(직원 목록의 비밀번호 재설정)은 예외.
- 버튼은 `SubmitButton` ([`app/submit-button.tsx`](../../app/submit-button.tsx)): 전송 중 비활성, `confirm="…"`으로 확인 창.
- **확인 창은 브라우저 기본 `window.confirm` 대신 전용 `confirmDialog`** ([`app/confirm.tsx`](../../app/confirm.tsx), 루트 레이아웃의 `ConfirmHost` 하나가 그린다): `FormDialog`와 같은 모양의 작은 `<dialog role="alertdialog">`에 제목 · 설명 · 오른쪽 `outline` 닫기 + 확인 버튼. `SubmitButton confirm`은 문구를 첫 문장(제목)과 나머지(설명)로 나누고, 확인 버튼 글자는 누른 버튼 글자(삭제 · 해제 · 예약 취소 …), `destructive`에 처음 포커스는 닫기. 안내형(회원 체육관 없음)은 `await confirmDialog({ title, message, confirmLabel })`로 기본 버튼. Esc · 배경 클릭 · 닫기는 취소.
- 회원을 골라 행동하는 UI(출석, 예약, 앞으로 이용권 배정 등)는 드롭다운이 아니라 **`MemberSearch`** ([`app/member-search.tsx`](../../app/member-search.tsx)). 예외: 등록 팝업 안에서 회원을 고를 때(개인 수업(PT) 등록)는 `?q=`가 팝업을 닫으므로 `MemberPicker`(`app/admin/classes/member-picker.tsx`: 검색 입력 + `outline` 검색, Enter는 제출 대신 검색, 결과는 라디오 `member_id`).
- 팝업 안에서 고른 값에 따라 칸을 바꿀 때(수업 구분 그룹/개인 → 정원 ↔ 회원)는 JS 없이 CSS로: 감싼 요소에 `group/kind`, 바뀌는 칸에 `group-has-[input[value=private]:checked]/kind:hidden`(또는 `:block`).
- **선택 상자는 `<select>` 대신 `Select`** ([`app/select.tsx`](../../app/select.tsx), Radix Select): `<Select name="gender" defaultValue="" options={[{ value: "", label: "선택 안 함" }, …]} />`. 값 `""`도 쓸 수 있다.
- **제출 전 검사 안내는 폼 맨 위 `FormCheck` 자리**([`app/form-check.tsx`](../../app/form-check.tsx)): 서버 에러(`ErrorNote`)와 같은 모양(`AlertBox`, `app/inline-alert.tsx`)으로 뜨고, 칸을 바꾸면 사라진다. 지금: 수업 등록 · 수정(`rule="class"`), 회원 이용권 수정(`rule="pass"`).
- **여러 개 고르는 목록은 체크박스 나열 대신 `MultiSelect`** ([`app/multi-select.tsx`](../../app/multi-select.tsx), Select와 같은 모양 + Radix Popover): `<MultiSelect name="product_ids" defaultValue={linked} options={[{ value, label, note? }]} />`. 고르는 동안 목록이 열려 있고, 칸에는 고른 이름을 `, `로 잇는다(넘치면 말줄임). 값마다 숨은 input(name)이라 서버 액션은 `fd.getAll(name)` 그대로. 쓰는 곳: 수업의 쓸 수 있는 이용권, 이용권 상품의 쓸 수 있는 수업. 요일처럼 항목이 적고 늘 보여야 하는 것은 칩(`WeekdayChips`, [`classes/add-session.tsx`](../../app/admin/classes/add-session.tsx): 체크박스를 숨긴 `size-10 rounded-full` 라벨, 고르면 `bg-primary`, 터치 44px).
- **날짜는 `<input type="date">` 대신 `DatePicker`**, 날짜+시각은 `DateTimePicker`(날짜 달력 + 시·분 `Select`, 5분 단위), 시각만은 `TimePicker`(`name`으로 `HH:mm`, 같은 시·분 `Select`) ([`app/date-picker.tsx`](../../app/date-picker.tsx), react-day-picker 달력 팝오버): `<DatePicker name="starts_on" defaultValue={today} min=… max=… required />`. 값은 기존과 같은 `YYYY-MM-DD` / `YYYY-MM-DDTHH:mm` 문자열이라 서버 액션은 그대로 읽는다. 필수가 아니면 달력에 "지우기"가 생긴다.
  - 둘 다 `FormDialog` 안에서는 목록·달력을 팝업 안에 그려 가려지지 않고, 폼 `reset`(등록 성공 후)에 처음 값으로 돌아간다.
  - `DateTimePicker`는 들어간 자리 폭(컨테이너 쿼리 `@sm` = 384px)으로 배치를 바꾼다: 넓으면 날짜·시·분 한 줄, 좁은 옆 패널에서는 날짜 한 줄 + 시·분 한 줄.
- 여러 개 고르는 짧은 선택(요일 등)은 체크박스를 숨긴 원형 칩: `has-checked:bg-primary has-checked:text-primary-foreground` (`classes/class-fields.tsx` `RepeatFields`).
- 필수 표시는 HTML `required`, 입력 형식은 `type="tel"`, `type="number"` 등 맞는 타입과 `autoComplete`를 쓴다.
- 에러는 서버 액션 `failIf()` → `?error=코드` → `ErrorNote`. 문구는 `app/error-note.tsx`의 `MESSAGES`에만 둔다. 화면에는 **닫을 수 있는 인라인 알림** `InlineAlert`([`app/inline-alert.tsx`](../../app/inline-alert.tsx): `bg-destructive/10` 한 줄 + 왼쪽 경고 아이콘 + 오른쪽 닫기 X). 닫기는 주소의 `?error`를 지우는 것이라 새로고침해도 다시 뜨지 않고, 같은 에러가 다시 오면 또 보인다.

## 8. 상태 (빠뜨리지 않기)

| 상태 | 규칙 |
|---|---|
| 로딩 | URL 데이터를 읽는 페이지는 `<Suspense fallback={<PageSkeleton />}>`로 감싼다 (`app/skeletons.tsx`, 헤더+목록 모양, `app/admin/loading.tsx`도 이것). 일부만 늦게 오는 곳은 `ListSkeleton` 또는 `Skeleton` 막대. 루트 `app/loading.tsx`는 셸 밖 화면(로그인·가입·키오스크)으로 갈 때도 보여서 작은 가운데 스피너만 둔다. 셸 안에서는 스피너로 화면을 막지 않는다 |
| 전송 중 | `SubmitButton`이 자동으로 비활성 + 스피너. 직접 만들지 않는다 |
| 성공 알림 | 서버 액션은 `done(경로, 코드)`로 끝내고 문구는 `app/toaster.tsx`의 `NOTICES`에 추가한다. 성공 알림은 **스낵바**: 화면 위 가운데(폰·데스크톱 같음, safe-area 아래 12px)에 반전색 알약(`rounded-full bg-foreground text-background` + 체크 아이콘)으로 내려왔다가 3초 뒤 저절로 사라진다. 닫기 버튼은 없다. 에러는 스낵바로 띄우지 않는다(읽고 닫는 `InlineAlert`). 화면에서 바로 보이는 변화(참석 토글 등)는 알림 없이 `redirect` |
| 빈 상태 | “없습니다” + **다음 행동**. 검색 결과 없음과 데이터 자체 없음을 구분한다. 목록 화면의 빈 문구는 `grid min-h-[50vh] place-items-center`로 남은 영역 가운데에 둔다 |
| 에러 | `ErrorNote` (폼·액션). 화면 전체 실패(`error.tsx`)·없는 항목(`not-found.tsx`)은 `StatusPanel` + 다음 행동(다시 시도·대시보드로) |
| 불가 상태 | 버튼을 숨기기보다 이유를 쓴다. 예: “정지 회원은 출석할 수 없습니다” |
| 위험 행동 | `confirm` 문구는 "무엇을 할까요?" 한 문장(제목) + **무엇이 사라지는지**(설명) |

## 9. 문구

- 한국어. 안내·결과는 “~습니다.”, 확인 질문은 “~할까요?”, 요청은 “~해 주세요.”
- 버튼은 짧은 동사형 명사: “저장”, “회원 등록”, “출석”, “예약 취소”. “확인”, “OK”처럼 무엇이 일어나는지 모르는 말은 피한다.
- 화면 용어 통일: 회원 / 출석 / 수업 / 예약 / 참석 / 회원 상태 활성·정지·탈퇴 / 이용권 만료·만료 임박. 같은 것을 다른 말로 부르지 않는다.
- 아이콘 대신 이모지를 쓰지 않는다 (`✓`처럼 텍스트에 붙는 기호는 허용).

## 10. 아이콘

- 기존 아이콘은 인라인 SVG(`app/icons.tsx` 등: `viewBox="0 0 24 24"`, `fill="none" stroke="currentColor" strokeWidth={1.8}`, 둥근 선 끝). 새 아이콘은 shadcn과 같은 `lucide-react`를 써도 된다.
- 크기: 사이드바·버튼 안 `size-4`, 모바일 하단 탭 `size-5`, 탭 닫기 등 아주 작은 곳 `size-3`.
- 장식용 아이콘은 `aria-hidden`. **아이콘만 있는 버튼은 `aria-label` + 툴팁(`Tip`) 필수.**
- **툴팁은 `Tip`**(`app/tip.tsx`, 2026-12-08): 요소 하나(링크 · 버튼)를 감싸면 마우스를 올리거나 포커스할 때 `Hint`와 같은 모양(`bg-foreground text-background text-xs rounded-md`)으로 뜬다. 새로 만드는 곳은 브라우저 기본 `title` 대신 이것을 쓰고, 아이콘만 있는 버튼은 `aria-label` + `Tip`(`title`과 함께 쓰면 두 개가 뜬다). `label`에 여러 줄 내용을 넣을 수 있다. `<dialog>`(팝업) 안에서는 Portal이 가려지므로 `inline`을 준다(닫기 버튼, 색 칩). 사이드바 안 항목은 `SideTip`(`app/admin/sidebar.tsx`): 접혀서 글자가 안 보일 때만 오른쪽에 뜬다. 앱 전체의 `title`을 `Tip`으로 바꿨고, 화면 탭 줄의 탭 이름만 `title`로 남겼다(이름이 이미 보이고, 좁아져 아이콘만 남을 때의 대비).
- **카드 · 행의 행동은 "⋯" 메뉴**(2026-12-08, 스위치는 없앴다): `MoreMenu`(`app/more-menu.tsx`: `ghost` 아이콘 버튼 + 글자 메뉴, 위험한 항목은 `danger` + `confirm`). 켜고 끄는 상태(판매 중 / 판매 중지)는 배지로 보여 주고 바꾸기는 메뉴 항목("판매 중지" / "다시 판매")으로 한다. 메뉴의 "수정"은 `event` 이름으로 `FormDialog openEvent`를 연다(팝업은 메뉴 밖에 둔다).

## 11. 접근성 최소 기준

- 글자 대비 4.5:1, 입력창 테두리 등 비텍스트 3:1. 보조 글자는 `text-muted-foreground`보다 연하게 쓰지 않는다.
- 현재 메뉴·탭은 `aria-current="page"` / `aria-selected`.
- 포커스 윤곽(`globals.css`가 브랜드색으로 통일)을 `outline-none`으로 지우지 않는다.
- 터치 영역은 `Button`·`Input`이 보장한다. 그것 없이 만든 클릭 요소는 `pointer-coarse:min-h-11`을 직접 붙인다.

## 12. 반응형 확인

- 브레이크포인트는 두 개만: `sm`(640, 표 열·폼 2열) / `lg`(1024, 셸 전환).
- 새 화면은 **375px(모바일)과 1280px(데스크톱)**, 라이트·다크에서 확인한다. 가로 스크롤은 표(`overflow-x-auto`) 안에서만 허용.

## 13. 키오스크 화면 (`/kiosk`)

입구 태블릿에서 회원이 서서 누르는 화면은 관리 화면 규칙의 예외다. 셸(사이드바·탭) 없이 단독으로 쓰고, 그 화면에서만 아래를 허용한다.

- 글자: 안내 `text-2xl`, 결과 문구 `text-4xl`, 이름 `text-3xl`. 숫자 키는 `text-2xl tabular-nums`.
- 숫자 키·선택 버튼: `buttonVariants({ variant: "outline" })`/기본에 `h-20 rounded-xl text-2xl`만 더한 큰 버튼 (`app/kiosk/kiosk.tsx`의 `KEY` / `KEY_PRIMARY`, 글자 키는 `KEY_TEXT`로 `text-lg`). 색은 컴포넌트 그대로 쓴다.
- 결과 화면은 3초, 고르는 중 자리를 뜨면 20초 뒤 처음 화면으로 돌아간다 (앞사람 이름이 남지 않게). 처음으로 돌아간 뒤 늦게 온 응답은 버린다.
- 네트워크 오류도 화면이 멈추지 않게 결과 화면("잠시 후 다시 시도해 주세요")으로 처리하고, 그래도 깨지면 `app/kiosk/error.tsx`가 몇 초 뒤 스스로 다시 시도한다.
- 회원 이름은 가운데를 가린 형태(`김*수`)만, 전화번호·회원 ID는 보이지 않는다.
- 기기 연결 화면(`/kiosk/setup`)은 태블릿이 코드를 **보여 주는** 화면이다 (`app/kiosk/setup/pairing-code.tsx`): 코드 `font-mono text-4xl tracking-widest`(4자씩 띄움) + 남은 시간, 안내 `text-base`. 만료 10초 전에 새 코드로 바꾸고, 3초마다 연결됐는지 확인해 연결되면 `/kiosk`로 간다. 다른 계정으로 로그인된 기기면 먼저 확인을 받고 이 기기에서만 로그아웃한다. 대표 쪽 입력은 `/admin/kiosks`의 `FormDialog` "기기 연결"(코드 + 기기 이름). 오류 화면은 자동 재시도 없이 관리자 로그인 링크를 둔다 (`app/kiosk/setup/error.tsx`).

## 14. 회원 화면 (`/m`)

회원도 관리 화면과 같은 틀(1절 `AppShell`)을 쓴다 (2026-12-07, 계정 구조 #shell). 메뉴는 시간표 · 내 예약 · 내 기록(`/m?tab=`), 화면 탭 줄은 없다. 시간표(`/m`)는 `PageHeader`(제목 = 메뉴 이름, 설명 = 체육관) 아래 내 상태 카드 → 주 선택 → 날짜별 카드. 여러 체육관이면 폰에서만 본문 맨 위에 전환 버튼(데스크톱은 사이드바 체육관 드롭다운). 등록된 체육관이 없으면 시간표·내 예약·내 기록 메뉴를 눌렀을 때 `confirmDialog`로 안내하고("회원 코드 열기"), 확인하면 `/m/me?code`로 가서 내 회원 코드 팝업을 바로 연다(내 정보 탭은 그대로 이동). 주소로 `/m`에 직접 오면 지금처럼 `/m/me`로 보낸다. `/m/login`은 관리자 로그인과 같은 셸 밖 패턴(맨 위 `Gym Log` 홈 버튼). 나머지(컴포넌트, 색, 글자 크기)는 관리 화면 규칙과 같다.

- **카카오 로그인 버튼만 예외**: 카카오 디자인 가이드 색(바탕 `#FEE500`, 글자 `rgba(0,0,0,.85)`, 말풍선 심벌)을 `style`로 지정한다 (`app/m/kakao-button.tsx`의 `KakaoButton`, 문구는 "카카오로 시작하기" 하나: 처음이면 가입). 다른 곳에서 hex 색을 쓰지 않는다.
- 다른 회원의 이름·명단은 보이지 않는다. 회원에게는 숫자(남은 자리 등)만.
- **내 정보는 세 계정이 같은 부품**(`app/my-info.tsx`): `MyInfo`(가운데 `max-w-3xl` 한 열 안 `max-w-2xl`, 대표·직원 틀도 회원 틀과 같은 자리. 제목 → 프로필 카드: `Avatar size-14` + 이름 + 계정 배지 + 로그인 수단 한 줄 + 오른쪽 `outline sm` 로그아웃 → 섹션들) 안에 `InfoSection`(`CardTitle` + 설명 + `action`) · `InfoField`(읽기 전용 칸: 라벨 위 + `bg-muted` 칸 안 값, 폼 입력과 같은 모양. 구분선·좌우 정렬 줄 대신 `grid gap-4 sm:grid-cols-2`로 쌓는다). 순서는 로그인·보안 → 소속(대표·직원은 "체육관") → 계정별 추가. `InfoSection`의 `action`은 제목 줄 오른쪽 버튼(`CardAction`). 대표·직원 `/admin/me`(로그인·보안은 `InfoField` 이메일·아이디 + 대표만 "이름" 입력과 `outline` 저장 한 줄(수업 강사 이름, 아래 `text-xs` 힌트) + "비밀번호" 줄의 버튼 모양 `<details>` 토글 `바꾸기/닫기` → 펼치면 `bg-muted/50` 면 안 2열 폼, 힌트와 `sm` 제출 버튼은 한 줄. 초기 비밀번호를 쓰는 직원은 펼친 채로, 예전 `/admin/password`는 여기로 보낸다), 회원 `/m/me`(카카오·번호 `InfoField` 2열, 내 체육관은 구분선 대신 `grid gap-2` 테두리 타일 링크(`rounded-lg border` + 상태 배지 + `ChevronRight`), 없으면 `bg-muted/50` 안내 칸, 내 회원 코드는 화면에 늘 띄우지 않고 `outline` "회원 코드 보기" → 팝업 안 `bg-muted` 면에 `font-mono text-4xl` 4자씩 띄움 + `m:ss 남음` 1초 카운트다운(열려 있는 동안만 코드를 받는다), `app/m/(app)/me/member-code.tsx`).
- 휴대폰 번호(`/m/phone`): 셸 밖 `MobileScreen`(제목 `text-xl font-bold` 질문형, 아래 전체 폭 저장), `type="tel"` `inputMode="numeric"`. 지금은 문구에 "인증"을 쓰지 않는다(POC).
- 관리 화면 "회원 추가" 팝업의 회원 코드 칸은 `app/admin/members/member-code-check.tsx`: 입력 + `outline` [확인] 한 줄, 결과는 아래 한 줄(맞으면 emerald, 틀리면 `text-destructive`). 8자리를 다 넣으면 [확인]을 누르지 않아도 확인하고, 맞으면 이름 칸이 비었거나 자동으로 채운 값일 때만 카카오 닉네임으로 채운다. 카카오 사진은 `<img>` 한 장(원격 이미지 설정을 두지 않는다).

## 15. 랜딩 (`/`)

공개 소개 화면 (`app/page.tsx`). 1절 `MobileScreen` 한 열: 가운데 정렬 제목 `text-2xl font-bold` + 설명 `text-sm`(카드 밖 문구는 가운데, 카드 안은 왼쪽), 화면 아래(`mt-auto`)에 **두 입구 카드**(`Card`, 한 열로 쌓기). 새 클래스·색·글자 크기를 더하지 않는다.

- **체육관** 카드: `grid grid-cols-2`로 `Button` 체육관 시작하기(`/signup`) + `variant="outline"` 관리자 로그인(`/login`). **개인 회원** 카드: 전체 폭 `KakaoButton`. 카드 둘 아래 전체 폭 `variant="ghost"` "입구 태블릿이라면 · 키오스크 기기 연결"(`/kiosk/setup`, 예전엔 `/login` 아래에 있었다).
- 로그인했으면 두 입구 대신 **지금 계정 카드** 하나(남은 높이 가운데 `my-auto`, 배지·이름·한 줄 정보, 전체 폭 이동 버튼 + `outline` 로그아웃, 아래 "다른 계정으로 들어가려면 먼저 로그아웃하세요."). 키오스크 기기(익명 계정)는 비로그인과 같다. 로그인 확인은 `Suspense` 안에서 하고 fallback은 같은 자리의 `Skeleton`.
- 두 로그인 화면은 (주요 버튼 아래에서) 서로를 `variant="secondary"` 버튼으로 가리킨다: `/login` 아래 "처음이거나 다른 입구로 오셨나요?" + 체육관 시작하기·회원 로그인, `/m/login` 아래 "체육관 관리자이신가요?" + 관리자 로그인.

## 체크리스트 (PR 전에)

- [ ] `npm run lint`가 통과한다 (UI 자동 검사 포함)
- [ ] `PageHeader`를 썼고 탭 이름이 맞게 나온다
- [ ] 버튼·입력·카드는 `components/ui` 컴포넌트만 썼다 (직접 높이·색 지정 없음)
- [ ] 색은 shadcn 토큰 위주, 토큰 아닌 색에는 `dark:` 짝이 있다, 의미색은 emerald/amber/red만
- [ ] 빈 상태·에러·로딩이 있다, 위험 행동에 `confirm`이 있다
- [ ] 아이콘 버튼에 `aria-label`이 있다
- [ ] 375px / 1280px에서 깨지지 않는다
