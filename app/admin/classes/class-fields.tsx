import { DatePicker, DateTimePicker } from "@/app/date-picker";
import { isoToLocalInput } from "@/lib/time";

// 수업 목록·상세 공통 휴강 표시 (주의 = amber, ui-guidelines 4절)
export function CanceledBadge() {
  return <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">휴강</span>;
}

type Values = { title: string; instructor: string | null; starts_at: string; duration_min: number; capacity: number | null };

// 수업 등록·수정 폼이 같은 입력란을 쓴다 (c 없으면 등록)
export function ClassFields({ c }: { c?: Values }) {
  return (
    <>
      <label className="label">
        수업명
        <input className="input" name="title" required placeholder="예: 스피닝, PT" defaultValue={c?.title} />
      </label>
      <label className="label">
        강사
        <input className="input" name="instructor" defaultValue={c?.instructor ?? ""} />
      </label>
      <label className="label">
        시작 시간
        <DateTimePicker name="starts_at" required defaultValue={c && isoToLocalInput(c.starts_at)} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="label">
          시간(분)
          <input className="input" name="duration_min" type="number" min={1} defaultValue={c?.duration_min ?? 50} required />
        </label>
        <label className="label">
          정원
          <input className="input" name="capacity" type="number" min={1} placeholder="제한 없음" defaultValue={c?.capacity ?? ""} />
        </label>
      </div>
    </>
  );
}

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"]; // 값은 ISO 요일 1~7 (create_class_series)

// 등록 폼 전용. 요일을 하나라도 고르면 반복 수업으로 만든다 (createClass)
export function RepeatFields() {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm text-neutral-600 dark:text-neutral-400">매주 반복 (선택)</legend>
      <div className="flex flex-wrap gap-1.5">
        {WEEKDAYS.map((d, i) => (
          // 요일 칩: 체크박스는 숨기고 고르면 브랜드색으로 채운다 (키보드 포커스는 칩 윤곽으로)
          <label
            key={d}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-neutral-300 text-sm select-none hover:bg-neutral-100 has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand pointer-coarse:size-11 dark:border-neutral-700 dark:hover:bg-neutral-800"
          >
            <input type="checkbox" name="weekdays" value={i + 1} className="sr-only" />
            {d}
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="label">
          종료일
          <DatePicker name="until" />
        </label>
        <label className="label">
          횟수
          <input className="input" name="count" type="number" min={1} max={100} />
        </label>
      </div>
      <p className="text-xs text-neutral-500">
        요일을 고르면 시작 시간의 날짜부터 매주 같은 시각에 만듭니다. 시작 날짜가 고른 요일이 아니면 다음 해당 요일부터 시작합니다. 종료일이나 횟수 중 하나만 입력해 주세요. 최대 100개.
      </p>
    </fieldset>
  );
}
