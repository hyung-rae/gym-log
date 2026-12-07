"use client";

import { useSyncExternalStore, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

const noop = () => () => {};

export function Spinner({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} shrink-0 motion-safe:animate-spin`} aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth={2.5} className="opacity-25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
    </svg>
  );
}

// 폼 제출 버튼 (shadcn Button + variant/size): 전송 중에는 비활성(중복 제출 방지) + 스피너.
// confirm이 있으면 하이드레이션 전에는 비활성 — JS 없이 눌려 확인 없이 삭제되는 것을 막는다.
export function SubmitButton({ confirm: message, disabled, children, ...props }: ComponentProps<typeof Button> & { confirm?: string }) {
  const { pending } = useFormStatus();
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  return (
    <Button
      {...props}
      aria-busy={pending || undefined}
      disabled={disabled || pending || (!!message && !hydrated)}
      onClick={message ? (e) => !window.confirm(message) && e.preventDefault() : undefined}
    >
      {pending && <Spinner />}
      {children}
    </Button>
  );
}
