"use client";

import { useSyncExternalStore, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";

const noop = () => () => {};

// 폼 제출 버튼: 전송 중에는 비활성(중복 제출 방지).
// confirm이 있으면 하이드레이션 전에는 비활성 — JS 없이 눌려 확인 없이 삭제되는 것을 막는다.
export function SubmitButton({ confirm: message, disabled, ...props }: ComponentProps<"button"> & { confirm?: string }) {
  const { pending } = useFormStatus();
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  return (
    <button
      {...props}
      disabled={disabled || pending || (!!message && !hydrated)}
      onClick={message ? (e) => !window.confirm(message) && e.preventDefault() : undefined}
    />
  );
}
