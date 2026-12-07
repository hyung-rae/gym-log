"use client";

import { Tip } from "@/app/tip";
import { useEffect, useState } from "react";
import { DatePicker, TimePicker } from "@/app/date-picker";
import { FormCheck } from "@/app/form-check";
import { Select } from "@/app/select";
import { Button } from "@/components/ui/button";
import { WEEKDAYS } from "@/lib/calendar";
import { MemberPicker } from "./member-picker";

// 일정 추가: 시간표의 빈 칸 · 머리줄 버튼이 이 이름의 window 이벤트로 날짜 · 시각을 보내면
// 같은 openEvent를 가진 FormDialog가 열리고, 안의 AddSessionFields가 그 값으로 채운다 (MoreMenu의 수정과 같은 방식)
export const ADD_SESSION = "session-add";
type Slot = { day: string; time: string };
const send = (slot: Slot) => window.dispatchEvent(new CustomEvent<Slot>(ADD_SESSION, { detail: slot }));

// 시간표의 누를 수 있는 빈 칸 (모양은 부르는 쪽이 className으로)
export function SlotButton({ day, time = "", label, className, style, children }: Slot & { label: string; className: string; style?: React.CSSProperties; children?: React.ReactNode }) {
  return (
    <Tip label={label}>
      <button type="button" aria-label={label} className={className} style={style} onClick={() => send({ day, time })}>
        {children}
      </button>
    </Tip>
  );
}

// 머리줄의 "일정 추가" (키보드 · 터치에서 빈 칸 대신 쓰는 길)
export function AddSessionButton({ day }: { day: string }) {
  return (
    <Button type="button" onClick={() => send({ day, time: "" })}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
        <path d="M12 5v14M5 12h14" />
      </svg>
      일정 추가
    </Button>
  );
}

// 반복 요일 칩: 체크박스는 숨기고 고르면 주색으로 채운다 (키보드 포커스는 칩 윤곽으로). 값은 ISO 요일 1~7
export function WeekdayChips({ defaultValue = [] }: { defaultValue?: number[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {WEEKDAYS.map((d, i) => (
        <label
          key={d}
          className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-input text-sm select-none hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 pointer-coarse:size-11"
        >
          <input type="checkbox" name="weekdays" value={i + 1} defaultChecked={defaultValue.includes(i + 1)} className="sr-only" />
          {d}
        </label>
      ))}
    </div>
  );
}

export type CourseOption = { id: string; title: string; kind: string; summary: string };

// "일정 추가" 팝업 안. 수업을 고르고 날짜 · 시작 시각만 넣는다. 요일을 고르면 그날부터 매주 계속 반복한다.
// 개인 수업(PT)이면 회원을 고른다. view: 추가한 뒤 돌아갈 시간표 보기(월 · 주 · 일)
export function AddSessionFields({ courses, today, view }: { courses: CourseOption[]; today: string; view: string }) {
  // n: 열 때마다 바뀌어 안의 입력들을 새 값으로 다시 만든다 (Select · DatePicker는 처음 값만 읽는다)
  const [slot, setSlot] = useState({ day: today, time: "", n: 0 });
  const [courseId, setCourseId] = useState(courses.length === 1 ? courses[0].id : "");
  useEffect(() => {
    const on = (e: Event) => setSlot((s) => ({ ...(e as CustomEvent<Slot>).detail, n: s.n + 1 }));
    window.addEventListener(ADD_SESSION, on);
    return () => window.removeEventListener(ADD_SESSION, on);
  }, []);
  const course = courses.find((c) => c.id === courseId);

  if (!courses.length)
    return <p className="text-sm text-muted-foreground">일정에 넣을 수업이 없습니다. 먼저 ‘수업 목록’에서 수업을 만들어 주세요.</p>;
  return (
    <div key={slot.n} className="space-y-4">
      <FormCheck rule="session" />
      <input type="hidden" name="view" value={view} />
      <input type="hidden" name="course_kind" value={course?.kind ?? ""} />
      <div className="label">
        수업
        <Select
          name="course_id"
          aria-label="수업"
          placeholder="수업 고르기"
          defaultValue={courseId}
          onChange={setCourseId}
          options={courses.map((c) => ({ value: c.id, label: c.kind === "private" ? `${c.title} (PT)` : c.title }))}
        />
        {course && <span className="text-xs font-normal text-muted-foreground">{course.summary}</span>}
      </div>
      {/* 한 줄씩: 반씩 나누면 시 · 분 칸이 좁아 "오전 10시"가 잘린다 */}
      <div className="grid gap-3">
        <label className="label">
          날짜
          <DatePicker name="date" required defaultValue={slot.day} />
        </label>
        <div className="label">
          시작 시각
          <TimePicker name="time" required defaultValue={slot.time} />
        </div>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm text-muted-foreground">매주 반복 (선택)</legend>
        <WeekdayChips />
        <p className="text-xs text-muted-foreground">
          요일을 고르면 위 날짜부터 매주 계속 반복합니다. 그 날짜가 고른 요일이 아니면 다음 해당 요일부터 시작합니다. 끝낼 때는 일정에서 ‘반복 끝내기’를 누릅니다.
        </p>
      </fieldset>
      {course?.kind === "private" && <MemberPicker />}
    </div>
  );
}
