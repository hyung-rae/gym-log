"use client";

import { useState } from "react";

// 텍스트를 클립보드에 복사. 결과는 버튼 글자로 알려 주고 스크린리더에도 읽힌다.
export function CopyButton({ text, label, className = "btn-ghost" }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  return (
    <button
      type="button"
      className={className}
      aria-live="polite"
      onClick={() =>
        // 비보안 컨텍스트(http LAN 접속)에선 navigator.clipboard가 없어 동기 예외 → 실패 표시로
        Promise.resolve()
          .then(() => navigator.clipboard.writeText(text))
          .then(
            () => setState("done"),
            () => setState("fail"),
          )
      }
    >
      {state === "done" ? "복사했습니다" : state === "fail" ? "복사하지 못했습니다" : label}
    </button>
  );
}
