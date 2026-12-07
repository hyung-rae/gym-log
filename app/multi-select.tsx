"use client";

import { useEffect, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

// 여러 개 고르는 선택 상자 (Select와 같은 모양). 목록은 고르는 동안 열려 있고, 고른 값마다 숨은 input(name)으로 폼에 실린다.
// 등록 팝업(<dialog>) 안에서는 목록을 그 안에 그려야 가려지지 않는다(top layer). 그래서 체크는 폼 밖이라 이름 없이 상태만 바꾼다
export function MultiSelect({
  name,
  options,
  defaultValue = [],
  placeholder = "선택 안 함",
  "aria-label": ariaLabel,
}: {
  name: string;
  options: { value: string; label: string; note?: string }[];
  defaultValue?: string[];
  placeholder?: string;
  "aria-label"?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const initial = useRef(defaultValue);

  // form.reset()(등록 성공 후)이면 처음 값으로
  useEffect(() => {
    const form = trigger?.closest("form");
    const reset = () => setValue(initial.current);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [trigger]);

  const chosen = options.filter((o) => value.includes(o.value));
  const toggle = (v: string) => setValue((cur) => (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]));

  return (
    <Popover.Root>
      {value.map((v) => (
        <input key={v} type="hidden" name={name} value={v} />
      ))}
      <Popover.Trigger
        ref={setTrigger}
        type="button"
        aria-label={ariaLabel}
        data-placeholder={chosen.length ? undefined : ""}
        className="flex h-9 w-full items-center justify-between gap-1.5 rounded-md border border-input bg-transparent py-2 pr-2 pl-2.5 text-left text-sm font-normal whitespace-nowrap shadow-xs transition-[color,box-shadow] data-placeholder:text-muted-foreground pointer-coarse:min-h-11 dark:bg-input/30 dark:hover:bg-input/50"
      >
        <span className="min-w-0 truncate">{chosen.length ? chosen.map((o) => o.label).join(", ") : placeholder}</span>
        <ChevronDownIcon className="pointer-events-none size-4 shrink-0 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal container={trigger?.closest("dialog") ?? undefined}>
        <Popover.Content
          align="start"
          sideOffset={4}
          className="z-50 max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) overflow-y-auto rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
        >
          {options.map((o) => (
            <label
              key={o.value}
              className="relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm font-normal select-none hover:bg-accent has-focus-visible:bg-accent pointer-coarse:min-h-11"
            >
              <input type="checkbox" className="sr-only" checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
              <span className="min-w-0 truncate">{o.label}</span>
              {o.note && <span className="shrink-0 text-xs text-muted-foreground">{o.note}</span>}
              {value.includes(o.value) && <CheckIcon className="pointer-events-none absolute right-2 size-4" />}
            </label>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
