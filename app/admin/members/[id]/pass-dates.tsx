"use client";

import { useState } from "react";
import { DatePicker } from "@/app/date-picker";
import { Hint } from "@/app/hint";
import { addDays } from "@/lib/time";

const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

// 이용권 수정의 시작일 · 종료일. 시작일을 바꾸면 종료일이 같은 일수만큼 따라 움직여 기간이 유지된다
// (홀딩 · 서비스로 늘린 일수도 그대로). 종료일은 따로 고칠 수 있다: 저장 전 화면에서만 맞추고, 저장은 보이는 날짜 그대로
export function PassDates({ starts_on, ends_on }: { starts_on: string; ends_on: string }) {
  const [start, setStart] = useState(starts_on);
  const [end, setEnd] = useState(ends_on);
  const [moved, setMoved] = useState(0); // 종료일 칸을 새 값으로 다시 그리는 열쇠
  return (
    <div className="grid grid-cols-2 gap-3 sm:col-span-2">
      {/* 도움말 버튼이 label 안에 있으면 버튼이 라벨 대상이 되므로 div + 그룹 이름 */}
      <div className="label" role="group" aria-label="시작일">
        <span className="flex items-center gap-1">
          시작일 <Hint label="시작일">바꾸면 종료일도 같은 일수만큼 따라 움직입니다</Hint>
        </span>
        <DatePicker
          name="starts_on"
          defaultValue={starts_on}
          required
          onChange={(v) => {
            if (!v) return;
            setEnd(addDays(end, days(start, v)));
            setStart(v);
            setMoved(moved + 1);
          }}
        />
      </div>
      <label className="label">
        종료일
        <DatePicker key={moved} name="ends_on" defaultValue={end} required onChange={(v) => v && setEnd(v)} />
      </label>
    </div>
  );
}
