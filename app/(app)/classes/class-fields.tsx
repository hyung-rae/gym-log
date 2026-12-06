import { isoToLocalInput } from "@/lib/time";

// 수업 목록·상세 공통 휴강 표시 (주의 = amber, ui-guidelines 4절)
export function CanceledBadge() {
  return <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">휴강</span>;
}

type Values ={ title: string; instructor: string | null; starts_at: string; duration_min: number; capacity: number | null };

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
        <input
          className="input"
          name="starts_at"
          type="datetime-local"
          required
          defaultValue={c && isoToLocalInput(c.starts_at)}
        />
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
