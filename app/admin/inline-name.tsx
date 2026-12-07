"use client";

import { Tip } from "@/app/tip";
import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { Spinner } from "@/app/submit-button";

// 이름을 그 자리에서 바로 고친다: 글자처럼 보이는 입력칸(호버·포커스 때만 테두리)을 눌러 고치고 Enter·바깥 클릭이면 저장, Esc면 되돌린다.
// 비우거나 그대로면 저장하지 않는다. 저장은 서버 액션(redirect + 토스트)
export function InlineName({ action, name, label }: { action: (fd: FormData) => Promise<void>; name: string; label: string }) {
  const form = useRef<HTMLFormElement>(null);
  const save = (input: HTMLInputElement) => {
    const v = input.value.trim();
    if (!v || v === name) input.value = name;
    else form.current?.requestSubmit();
  };
  return (
    <form ref={form} action={action} className="flex min-w-0 items-center gap-1">
        <Tip label="눌러서 이름 바꾸기">
        <input
          key={name} // 저장 뒤 새 이름으로 다시 그린다
          name="name"
          defaultValue={name}
          placeholder={label}
          maxLength={40}
          autoComplete="off"
          aria-label={`${label} 이름`}
          onBlur={(e) => save(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur(); // blur에서 저장
            } else if (e.key === "Escape") {
              e.currentTarget.value = name;
              e.currentTarget.blur();
            }
          }}
          className="-mx-1.5 h-8 min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 font-medium hover:border-input focus:border-input focus:bg-background focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:h-11"
        />
        </Tip>
      <Pending />
    </form>
  );
}

function Pending() {
  const { pending } = useFormStatus();
  return pending ? <Spinner /> : null;
}
