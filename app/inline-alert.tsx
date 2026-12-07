"use client";

import { useSearchParams } from "next/navigation";
import { CircleAlert, X } from "lucide-react";

// 화면 안 안내(에러) 한 줄: 읽고 직접 닫는다. 닫기 = 주소의 ?error를 지우기라 새로고침해도 다시 뜨지 않고,
// 같은 에러가 다시 오면(?error가 다시 붙으면) 또 보인다. useSearchParams라 Suspense 안에서 쓴다 (ErrorNote)
export function InlineAlert({ children }: { children: React.ReactNode }) {
  const shown = useSearchParams().has("error");
  if (!shown) return null;
  const close = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("error");
    window.history.replaceState(null, "", url); // Next가 useSearchParams에 반영해 위에서 숨겨진다
  };
  return <AlertBox onClose={close}>{children}</AlertBox>;
}

// 같은 모양, 닫기는 부르는 쪽이 정한다 (제출 전 검사 FormCheck)
export function AlertBox({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-md bg-destructive/10 py-1 pr-1 pl-3 text-sm text-destructive">
      <CircleAlert aria-hidden className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 py-1">{children}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="안내 닫기"
        className="grid size-7 shrink-0 place-items-center rounded-md pointer-coarse:size-11 hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-destructive/40"
      >
        <X aria-hidden className="size-3.5" />
      </button>
    </div>
  );
}
