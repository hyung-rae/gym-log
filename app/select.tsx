"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Select as S } from "radix-ui";

// Radix는 빈 문자열을 항목 값으로 못 쓴다(선택 해제용 예약). "선택 안 함" 같은 "" 값은 이걸로 바꿔 다룬다
const EMPTY = "__empty__";

// <select className="input"> 대신 쓰는 선택 상자. 값은 숨은 input(name)으로 폼에 실린다.
// 등록 팝업(<dialog>) 안에서는 목록을 그 안에 그려야 가려지지 않는다(top layer).
export function Select({
  name,
  defaultValue = "",
  options,
  className = "",
  placeholder,
  onChange,
  "aria-label": ariaLabel,
}: {
  name?: string; // 값을 onChange로만 받는 쪽(DateTimePicker)은 생략
  defaultValue?: string;
  options: { value: string; label: string }[];
  className?: string;
  placeholder?: string; // 값이 ""인데 "" 항목이 없을 때 보이는 글자
  onChange?: (value: string) => void;
  "aria-label"?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const hasEmpty = options.some((o) => o.value === "");
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const findDialog = useCallback((el: HTMLElement | null) => setContainer(el?.closest("dialog") ?? null), []);

  // form.reset()(등록 성공 후)이면 처음 값으로
  useEffect(() => {
    const form = input.current?.form;
    const reset = () => setValue(defaultValue);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);

  return (
    <>
      <input ref={input} type="hidden" name={name} value={value} />
      <S.Root
        value={value === "" && hasEmpty ? EMPTY : value}
        onValueChange={(v) => {
          const next = v === EMPTY ? "" : v;
          setValue(next);
          onChange?.(next);
        }}
      >
        <S.Trigger
          ref={findDialog}
          aria-label={ariaLabel}
          className={`input group flex items-center justify-between gap-2 text-left data-placeholder:text-neutral-400 ${className}`}
        >
          <span className="truncate">
            <S.Value placeholder={placeholder} />
          </span>
          <S.Icon className="shrink-0 text-neutral-400 transition-transform group-data-[state=open]:rotate-180">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </S.Icon>
        </S.Trigger>
        <S.Portal container={container ?? undefined}>
          <S.Content
            position="popper"
            sideOffset={6}
            className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl bg-white p-1 text-sm text-neutral-900 shadow-xl ring-1 ring-neutral-900/5 data-[state=open]:animate-[pop_120ms_ease-out] dark:bg-neutral-900 dark:text-neutral-100 dark:ring-white/10"
          >
            <S.Viewport>
              {options.map((o) => (
                <S.Item
                  key={o.value}
                  value={o.value || EMPTY}
                  className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 outline-0 select-none pointer-coarse:min-h-11 data-highlighted:bg-neutral-100 data-[state=checked]:font-medium data-[state=checked]:text-brand dark:data-highlighted:bg-neutral-800 dark:data-[state=checked]:text-brand-light"
                >
                  <S.ItemText>{o.label}</S.ItemText>
                  <S.ItemIndicator className="ml-auto">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden>
                      <path d="m5 12 5 5 9-10" />
                    </svg>
                  </S.ItemIndicator>
                </S.Item>
              ))}
            </S.Viewport>
          </S.Content>
        </S.Portal>
      </S.Root>
    </>
  );
}
