"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { DayPicker } from "react-day-picker";
import { ko } from "react-day-picker/locale";
import "react-day-picker/style.css";
import { Select } from "@/app/select";
import { Button, buttonVariants } from "@/components/ui/button";

// 값은 <input type="date">와 같은 "YYYY-MM-DD" 문자열 (서버 액션은 그대로)
const toDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmt = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });

const calendarIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0 text-muted-foreground" aria-hidden>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4M8 3v4M3 10h18" />
  </svg>
);

// <input type="date"> 대신 쓰는 날짜 선택. 버튼을 누르면 달력 팝오버가 열린다.
// required는 버튼 위에 겹친 투명 input이 브라우저 검증 말풍선을 띄운다.
export function DatePicker({
  name,
  defaultValue = "",
  required,
  min,
  max,
  placeholder = "날짜 선택",
  onChange,
}: {
  name?: string; // DateTimePicker처럼 값을 직접 받는 쪽은 생략
  defaultValue?: string;
  required?: boolean;
  min?: string;
  max?: string;
  placeholder?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const findDialog = useCallback((el: HTMLElement | null) => setContainer(el?.closest("dialog") ?? null), []);

  const set = (v: string) => {
    setValue(v);
    onChange?.(v);
  };

  // form.reset()(등록 성공 후)이면 처음 값으로
  useEffect(() => {
    const form = input.current?.form;
    const reset = () => setValue(defaultValue);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);

  const selected = value ? toDate(value) : undefined;
  const start = min ? toDate(min) : new Date(new Date().getFullYear() - 100, 0);
  const end = max ? toDate(max) : new Date(new Date().getFullYear() + 10, 11);
  const today = new Date();
  const todayOk = (!min || toStr(today) >= min) && (!max || toStr(today) <= max);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <div className="relative">
        <Popover.Trigger ref={findDialog} className={`${buttonVariants({ variant: "outline" })} w-full justify-start gap-2 text-left font-normal`}>
          {calendarIcon}
          <span className={`truncate ${value ? "" : "text-muted-foreground"}`}>{selected ? fmt.format(selected) : placeholder}</span>
        </Popover.Trigger>
        <input
          ref={input}
          name={name}
          value={value}
          required={required}
          onChange={() => {}}
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
        />
      </div>
      <Popover.Portal container={container ?? undefined}>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 rounded-md bg-popover p-3 text-popover-foreground shadow-md ring-1 ring-foreground/10 data-[state=open]:animate-[pop_120ms_ease-out]"
        >
          <DayPicker
            mode="single"
            locale={ko}
            captionLayout="dropdown"
            startMonth={start}
            endMonth={end}
            defaultMonth={selected ?? (today > end ? end : today < start ? start : today)}
            disabled={[...(min ? [{ before: start }] : []), ...(max ? [{ after: end }] : [])]}
            selected={selected}
            required={required}
            onSelect={(d?: Date) => {
              if (d) set(toStr(d));
              setOpen(false);
            }}
          />
          <div className="mt-2 flex justify-between gap-2 border-t pt-2">
            {required ? (
              <span />
            ) : (
              <Button type="button" variant="ghost" onClick={() => (set(""), setOpen(false))}>
                지우기
              </Button>
            )}
            {todayOk && (
              <Button type="button" variant="ghost" className="text-primary" onClick={() => (set(toStr(today)), setOpen(false))}>
                오늘
              </Button>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => ({
  value: String(h).padStart(2, "0"),
  label: `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시`,
}));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

// <input type="datetime-local"> 대신: 날짜 선택 + 시·분 선택(5분 단위). 값은 "YYYY-MM-DDTHH:mm" (localInputToISO가 그대로 읽는다)
export function DateTimePicker({ name, defaultValue = "", required }: { name: string; defaultValue?: string; required?: boolean }) {
  const d0 = defaultValue.slice(0, 10);
  const h0 = defaultValue.slice(11, 13);
  const m0 = defaultValue.slice(14, 16) || "00";
  const [date, setDate] = useState(d0);
  const [hour, setHour] = useState(h0);
  const [minute, setMinute] = useState(m0);
  const hidden = useRef<HTMLInputElement>(null);
  // 예전에 5분 단위가 아닌 시각으로 만든 수업도 그대로 보이게
  const minutes = (MINUTES.includes(m0) ? MINUTES : [...MINUTES, m0].sort()).map((m) => ({ value: m, label: `${m}분` }));

  useEffect(() => {
    const form = hidden.current?.form;
    const reset = () => (setDate(d0), setHour(h0), setMinute(m0));
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [d0, h0, m0]);

  return (
    // 들어간 자리 폭(컨테이너 쿼리)으로 배치: 좁으면 날짜 한 줄 + 시·분 한 줄, 넓으면 한 줄 (좁은 옆 패널에서 넘치지 않게)
    <div className="@container">
      <div className="grid grid-cols-2 gap-2 @sm:grid-cols-[1fr_7rem_5.5rem]">
        <div className="col-span-2 @sm:col-span-1">
          <DatePicker defaultValue={d0} required={required} onChange={setDate} />
        </div>
        {/* 시를 안 골랐으면 이 투명 input이 필수 검증 말풍선을 띄운다 (날짜는 DatePicker가 따로 검사) */}
        <div className="relative">
          <Select defaultValue={h0} options={HOURS} placeholder="시" onChange={setHour} aria-label="시" />
          <input
            ref={hidden}
            name={name}
            value={date && hour ? `${date}T${hour}:${minute}` : ""}
            required={required && !!date}
            onChange={() => {}}
            tabIndex={-1}
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
          />
        </div>
        <Select defaultValue={m0} options={minutes} onChange={setMinute} aria-label="분" />
      </div>
    </div>
  );
}

// 시작 시각만 고른다 (일정 추가 · 반복 바꾸기: 날짜는 따로). 값은 "HH:mm"
export function TimePicker({ name, defaultValue = "", required }: { name: string; defaultValue?: string; required?: boolean }) {
  const h0 = defaultValue.slice(0, 2);
  const m0 = defaultValue.slice(3, 5) || "00";
  const [hour, setHour] = useState(h0);
  const [minute, setMinute] = useState(m0);
  const hidden = useRef<HTMLInputElement>(null);
  const minutes = (MINUTES.includes(m0) ? MINUTES : [...MINUTES, m0].sort()).map((m) => ({ value: m, label: `${m}분` }));

  useEffect(() => {
    const form = hidden.current?.form;
    const reset = () => (setHour(h0), setMinute(m0));
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [h0, m0]);

  return (
    <div className="grid grid-cols-2 gap-2">
      {/* 시를 안 골랐으면 이 투명 input이 필수 검증 말풍선을 띄운다 */}
      <div className="relative">
        <Select defaultValue={h0} options={HOURS} placeholder="시" onChange={setHour} aria-label="시" />
        <input
          ref={hidden}
          name={name}
          value={hour ? `${hour}:${minute}` : ""}
          required={required}
          onChange={() => {}}
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
        />
      </div>
      <Select defaultValue={m0} options={minutes} onChange={setMinute} aria-label="분" />
    </div>
  );
}
