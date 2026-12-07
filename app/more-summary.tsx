import type { ReactNode } from "react";
import { Ellipsis } from "lucide-react";

// 접는 영역(<details>)의 머리. 브라우저 기본 화살표 대신 오른쪽 끝에 더보기(⋯), 열리면 ⋯ 바탕이 채워진다.
// className은 왼쪽 내용(제목·요약) 줄에 붙는다
export function MoreSummary({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <summary className="group/more flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
      <span className={`flex min-w-0 flex-1 items-center ${className}`}>{children}</span>
      <span
        aria-hidden
        className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground group-hover/more:bg-accent group-hover/more:text-foreground in-open:bg-accent in-open:text-foreground"
      >
        <Ellipsis className="size-4" />
      </span>
    </summary>
  );
}
