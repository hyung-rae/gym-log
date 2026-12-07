import { Tip } from "@/app/tip";
import { DateTimePicker } from "@/app/date-picker";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/app/select";
import { MultiSelect } from "@/app/multi-select";
import { Hint } from "@/app/hint";
import { FormCheck } from "@/app/form-check";
import { COURSE_TONES } from "@/lib/calendar";
import { isoToLocalInput } from "@/lib/time";
import type { Supabase } from "@/lib/supabase/server";

// 수업 폼에 필요한 강사 후보 · 상품 (수업 만들기 · 수정 · 일정 상세 · 시간표 강사 필터)
export async function classFormData(supabase: Supabase, gymId: string) {
  const [{ data: instructors, error: e1 }, { data: products, error: e2 }] = await Promise.all([
    supabase.rpc("gym_instructors"),
    supabase.from("pass_products").select("id, name, archived_at").eq("gym_id", gymId).order("created_at"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  return { instructors: instructors as Instructor[], products };
}

// 수업 목록·상세 공통 휴강 표시 (주의 = amber, ui-guidelines 4절)
export function CanceledBadge() {
  return <Badge variant="secondary" className="bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">휴강</Badge>;
}

export type Course = {
  id: string;
  title: string;
  kind: string;
  instructor_id: string | null;
  duration_min: number;
  capacity: number | null;
  color: number;
};
export type Instructor = { user_id: string; name: string };
export type ProductOption = { id: string; name: string; archived_at: string | null };

// 강사 칸: 대표는 대표 · 직원 목록에서 고르고(그룹은 비워도 됨), 직원은 본인으로 고정 (기획안 #plan-staff)
function InstructorField({ value, instructors, canAssign, me, hint }: { value: string | null; instructors: Instructor[]; canAssign: boolean; me: string; hint: string }) {
  if (!canAssign)
    return (
      <p className="text-sm">
        <span className="text-muted-foreground">강사 </span>
        {instructors.find((i) => i.user_id === (value ?? me))?.name ?? "나"}
      </p>
    );
  return (
    // 도움말 버튼이 label 안에 있으면 버튼이 라벨 대상이 되므로 div + aria-label
    <div className="label">
      <span className="flex items-center gap-1">
        강사 <Hint label="강사">{hint}</Hint>
      </span>
      <Select
        name="instructor_id"
        aria-label="강사"
        defaultValue={value ?? ""}
        options={[{ value: "", label: "강사 미정" }, ...instructors.map((i) => ({ value: i.user_id, label: i.name }))]}
      />
    </div>
  );
}

// 수업 만들기 · 수정 폼이 같은 입력란을 쓴다 (c 없으면 만들기). 여기서 정한 값을 일정이 그대로 쓴다.
// 구분은 만들 때만 고른다. 개인(PT)을 고르면 정원 칸을 숨긴다 (CSS로 전환: group-has).
export function CourseFields({
  c,
  instructors,
  products,
  linked = [],
  canAssign,
  me,
  nextColor = 1,
}: {
  c?: Course;
  nextColor?: number; // 만들 때 미리 골라 둘 색 (수업 수에 따라 돌아가며)
  instructors: Instructor[];
  products: ProductOption[];
  linked?: string[]; // 이 수업이 받는 상품
  canAssign: boolean; // 대표: 강사를 고른다
  me: string; // 로그인한 사람 (직원이면 강사)
}) {
  const privateOnly = c?.kind === "private";
  // 판매 중지 상품은 이미 연결된 것만 보인다
  const shown = products.filter((p) => !p.archived_at || linked.includes(p.id));
  return (
    <div className="group/kind space-y-4">
      <FormCheck rule="course" kind={c?.kind} />
      <label className="label">
        수업명
        <Input name="title" required maxLength={40} placeholder="예: 스피닝, 그룹 PT" defaultValue={c?.title} />
      </label>
      {!c && (
        <fieldset className="space-y-1">
          <legend className="text-sm">구분</legend>
          <div className="flex flex-wrap gap-x-4">
            <label className="inline-flex items-center gap-1.5 text-sm pointer-coarse:min-h-11">
              <input type="radio" name="kind" value="group" defaultChecked className="accent-primary" />그룹 수업
            </label>
            <label className="inline-flex items-center gap-1.5 text-sm pointer-coarse:min-h-11">
              <input type="radio" name="kind" value="private" className="accent-primary" />개인 수업(PT)
            </label>
          </div>
        </fieldset>
      )}
      <fieldset className="space-y-1.5">
        <legend className="text-sm">색 <span className="text-xs text-muted-foreground">시간표에서 이 색으로 보입니다</span></legend>
        <div className="flex flex-wrap gap-2">
          {COURSE_TONES.map((t, i) => (
            <Tip key={t.name} label={t.name} inline>
            <label
              className={`inline-flex size-7 cursor-pointer rounded-full ring-offset-2 ring-offset-background has-checked:ring-2 has-checked:ring-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 pointer-coarse:size-9 ${t.dot}`}
            >
              <input type="radio" name="color" value={i + 1} defaultChecked={(c?.color ?? nextColor) === i + 1} aria-label={t.name} className="sr-only" />
            </label>
            </Tip>
          ))}
        </div>
      </fieldset>
      <InstructorField
        value={c?.instructor_id ?? null}
        instructors={instructors}
        canAssign={canAssign}
        me={me}
        hint="개인 수업(PT)은 강사가 필수입니다. 강사는 대표와, 직원 메뉴에서 추가한 직원 중에서 고릅니다. 일정마다 다른 강사로 바꿀 수 있습니다."
      />
      <div className="grid grid-cols-2 gap-3">
        <label className="label">
          시간(분)
          <Input name="duration_min" type="number" min={1} defaultValue={c?.duration_min ?? 50} required />
        </label>
        {privateOnly ? (
          <p className="self-end pb-2 text-sm text-muted-foreground">정원 1명 (개인 수업)</p>
        ) : (
          <label className="label group-has-[input[value=private]:checked]/kind:hidden">
            정원
            <Input name="capacity" type="number" min={1} placeholder="제한 없음" defaultValue={c?.capacity ?? ""} />
          </label>
        )}
      </div>
      <div className="label">
        <span className="flex items-center gap-1">
          쓸 수 있는 이용권 <Hint label="쓸 수 있는 이용권">이 이용권이 있는 회원이 예약할 수 있고, 예약마다 1회 사용합니다. 고르지 않으면 회원이 직접 예약할 수 없습니다</Hint>
        </span>
        {shown.length ? (
          <MultiSelect
            name="product_ids"
            aria-label="쓸 수 있는 이용권"
            defaultValue={linked}
            placeholder="선택 안 함"
            options={shown.map((p) => ({ value: p.id, label: p.name, note: p.archived_at ? "판매 중지" : undefined }))}
          />
        ) : (
          <p className="text-xs font-normal text-muted-foreground">이용권 상품이 없습니다. 설정의 ‘이용권 상품’에서 만들면 여기서 고를 수 있습니다.</p>
        )}
      </div>
      {c && <p className="text-xs text-muted-foreground">이름 · 정원은 앞으로의 일정에 모두 반영되고, 시간 · 강사는 따로 바꾸지 않은 일정에만 반영됩니다. 지난 일정은 그대로입니다.</p>}
    </div>
  );
}

// 일정 상세의 수정 폼: 일정마다 바꿀 수 있는 것은 시각 · 길이 · 강사(대강)뿐이다. 이름 · 정원 · 이용권은 수업에서 바꾼다
export function SessionFields({
  c,
  instructors,
  canAssign,
  me,
}: {
  c: { starts_at: string; duration_min: number; instructor_id: string | null };
  instructors: Instructor[];
  canAssign: boolean;
  me: string;
}) {
  return (
    <>
      <label className="label">
        시작 시간
        <DateTimePicker name="starts_at" required defaultValue={isoToLocalInput(c.starts_at)} />
      </label>
      <label className="label">
        시간(분)
        <Input name="duration_min" type="number" min={1} defaultValue={c.duration_min} required />
      </label>
      <InstructorField value={c.instructor_id} instructors={instructors} canAssign={canAssign} me={me} hint="이 일정만 다른 강사가 맡을 때 바꿉니다(대강). 수업의 강사는 그대로입니다." />
    </>
  );
}
