"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Select as S } from "radix-ui";
import { SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Radix는 빈 문자열을 항목 값으로 못 쓴다(선택 해제용 예약). "선택 안 함" 같은 "" 값은 이걸로 바꿔 다룬다
const EMPTY = "__empty__";

// <select> 대신 쓰는 선택 상자. 값은 숨은 input(name)으로 폼에 실린다.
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
        <SelectTrigger ref={findDialog} aria-label={ariaLabel} className={`w-full pointer-coarse:min-h-11 ${className}`}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        {/* components/ui/select의 SelectContent는 포털 위치를 못 정해서, 같은 모양의 Content를 직접 그린다 */}
        <S.Portal container={container ?? undefined}>
          <S.Content
            position="popper"
            sideOffset={4}
            className="relative z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) origin-(--radix-select-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <S.Viewport>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value || EMPTY} className="pointer-coarse:min-h-11">
                  {o.label}
                </SelectItem>
              ))}
            </S.Viewport>
          </S.Content>
        </S.Portal>
      </S.Root>
    </>
  );
}
