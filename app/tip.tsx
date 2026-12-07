"use client";

import { Tooltip } from "radix-ui";

// 요소에 붙는 툴팁 (브라우저 기본 title 대신): 마우스를 올리거나 키보드로 포커스하면 바로 뜬다. 모양은 Hint와 같다.
// 감싼 요소 하나(링크 · 버튼)가 그대로 대상이 된다. 아이콘뿐인 버튼은 aria-label을 따로 준다(툴팁은 보이는 설명일 뿐).
// 화면 밖으로 잘리지 않게 Portal로 그린다. <dialog>(최상위 층) 안에서는 Portal이 가려지므로 inline으로 그 자리에 그린다.
// disabled면 툴팁 없이 자식만 (글자가 이미 보일 때: 펼친 사이드바 메뉴 등)
export function Tip({
  label,
  side = "top",
  inline = false,
  disabled = false,
  children,
}: {
  label: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  inline?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  if (disabled || !label) return children;
  const content = (
    <Tooltip.Content
      side={side}
      sideOffset={6}
      collisionPadding={8}
      className="z-50 w-max max-w-64 rounded-md bg-foreground px-2.5 py-1.5 text-xs leading-normal font-normal text-background shadow-md"
    >
      {label}
    </Tooltip.Content>
  );
  return (
    <Tooltip.Provider delayDuration={150}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        {inline ? content : <Tooltip.Portal>{content}</Tooltip.Portal>}
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
