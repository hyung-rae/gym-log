import { Card, CardContent } from "@/components/ui/card";

// 상세 화면이 없는 관리 목록(이용권 상품 · 직원 · 키오스크 …)의 카드 한 장. 회원 카드와 같은 짜임이다.
// 규칙: docs/wiki/ui-guidelines.md 6절 "관리 카드"
//   1줄: [체크] (머리) 이름 ············ [상태] [⋯]
//                      보조 글자
//   2줄: 왼쪽(배지 · 글자) ············ 오른쪽 글자
// check: SelectCheck (골라서 일괄 처리하는 목록만). avatar: 첫 글자나 아이콘 하나(ItemAvatar 안에 그린다).
// title: InlineName 또는 글자. subtitle: 이름 아래 한 줄(조건 · 아이디 …). status: 상태 배지 하나.
// menu: MoreMenu (+ 메뉴가 여는 FormDialog). children: 아랫줄(보통 왼쪽 하나 + 오른쪽 하나).
// muted: 꺼진 · 중지된 항목은 바탕과 글자를 흐리게.
// 행동 버튼 줄은 두지 않는다: 행동(수정 · 상태 바꾸기 · 삭제 …)은 모두 ⋯ 메뉴.
export const CARD_LIST = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

export function ItemCard({
  check,
  avatar,
  title,
  subtitle,
  status,
  menu,
  muted,
  children,
}: {
  check?: React.ReactNode;
  avatar: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  status?: React.ReactNode;
  menu?: React.ReactNode;
  muted?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Card size="sm" className={`h-full has-[[data-check]_:checked]:ring-2 has-[[data-check]_:checked]:ring-primary ${muted ? "bg-muted/60 text-muted-foreground shadow-none" : ""}`}>
      <CardContent className="gap-4">
        <div className="flex items-center gap-3">
          {/* 고른 카드 테두리는 이 체크박스만 본다: 그냥 has-checked면 카드 안 팝업의 선택 상자(숨은 option)에도 켜진다 */}
          {check && <span data-check className="contents">{check}</span>}
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
            {avatar}
          </span>
          <div className="min-w-0 flex-1">
            {title}
            {subtitle && <div className="truncate text-xs text-muted-foreground tabular-nums">{subtitle}</div>}
          </div>
          {(status || menu) && (
            <div className={`flex shrink-0 items-center gap-1 ${menu ? "-mr-2" : ""}`}>
              {status}
              {menu}
            </div>
          )}
        </div>
        {children && <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">{children}</div>}
      </CardContent>
    </Card>
  );
}
