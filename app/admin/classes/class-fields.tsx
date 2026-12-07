import { DatePicker, DateTimePicker } from "@/app/date-picker";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/app/select";
import { MultiSelect } from "@/app/multi-select";
import { Hint } from "@/app/hint";
import { FormCheck } from "@/app/form-check";
import { MemberPicker } from "./member-picker";
import { isoToLocalInput } from "@/lib/time";
import { REPEAT_WEEKS } from "@/lib/calendar";
import type { Supabase } from "@/lib/supabase/server";

// 수업 폼에 필요한 강사 후보 · 상품 (등록 팝업 · 상세 수정 폼 · 시간표 강사 필터)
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

type Values = {
  title: string;
  kind: string;
  instructor_id: string | null;
  starts_at: string;
  duration_min: number;
  capacity: number | null;
};
export type Instructor = { user_id: string; name: string };
export type ProductOption = { id: string; name: string; archived_at: string | null };

// 수업 등록 · 수정 폼이 같은 입력란을 쓴다 (c 없으면 등록).
// 강사: 대표는 대표 · 직원 목록에서 고르고(그룹은 비워도 됨), 직원은 본인으로 고정 (기획안 #plan-staff).
// 구분은 등록 때만 고른다. 개인(PT)을 고르면 정원 칸 대신 회원 고르기 (CSS로 전환: group-has).
export function ClassFields({
  c,
  instructors,
  products,
  linked = [],
  canAssign,
  me,
}: {
  c?: Values;
  instructors: Instructor[];
  products: ProductOption[];
  linked?: string[]; // 이 수업이 받는 상품
  canAssign: boolean; // 대표: 강사를 고른다
  me: string; // 로그인한 사람 (직원이면 강사)
}) {
  const fixed = !canAssign && (instructors.find((i) => i.user_id === (c?.instructor_id ?? me))?.name ?? "나");
  const privateOnly = c?.kind === "private";
  // 판매 중지 상품은 이미 연결된 것만 보인다
  const shown = products.filter((p) => !p.archived_at || linked.includes(p.id));
  return (
    // 등록 팝업은 세로로 쌓고, 수정 폼에서는 칸들이 바깥 grid에 바로 들어가게 contents
    <div className={c ? "contents" : "group/kind space-y-4"}>
      <FormCheck rule="class" kind={c?.kind} startsOn={c && isoToLocalInput(c.starts_at).slice(0, 10)} />
      <label className="label">
        수업명
        <Input name="title" required placeholder="예: 스피닝, 그룹 PT" defaultValue={c?.title} />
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
      {fixed ? (
        <p className="text-sm">
          <span className="text-muted-foreground">강사 </span>
          {fixed}
        </p>
      ) : (
        // 도움말 버튼이 label 안에 있으면 버튼이 라벨 대상이 되므로 div + aria-label
        <div className="label">
          <span className="flex items-center gap-1">
            강사 <Hint label="강사">{privateOnly ? "개인 수업은 강사가 필수입니다." : "개인 수업(PT)은 강사가 필수입니다."} 강사는 대표와, 직원 메뉴에서 추가한 직원 중에서 고릅니다.</Hint>
          </span>
          <Select
            name="instructor_id"
            aria-label="강사"
            defaultValue={c?.instructor_id ?? ""}
            options={[{ value: "", label: "강사 미정" }, ...instructors.map((i) => ({ value: i.user_id, label: i.name }))]}
          />
        </div>
      )}
      <label className="label">
        {c ? (
          "시작 시간"
        ) : (
          // 등록 팝업에서 반복 요일을 고르면 라벨만 바꾼다 (CSS, 요일 칩은 같은 form 안 RepeatFields)
          <span>
            <span className="in-[form:has([name=weekdays]:checked)]:hidden">시작 시간</span>
            <span className="hidden in-[form:has([name=weekdays]:checked)]:inline">첫 수업 날짜 · 시간</span>
          </span>
        )}
        <DateTimePicker name="starts_at" required defaultValue={c && isoToLocalInput(c.starts_at)} />
      </label>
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
      {!c && (
        <div className="hidden group-has-[input[value=private]:checked]/kind:block">
          <MemberPicker />
        </div>
      )}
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
    </div>
  );
}

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"]; // 값은 ISO 요일 1~7 (create_class_series)

// 등록 폼 전용. 요일을 하나라도 고르면 반복 수업으로 만든다 (createClass)
export function RepeatFields() {
  return (
    <fieldset className="space-y-2">
      <legend className="flex items-center gap-1 text-sm text-muted-foreground">
        매주 반복 (선택)
        <Hint label="매주 반복">
          요일을 고르면 첫 수업 날짜부터 매주 같은 시각에 만듭니다. 그 날짜가 고른 요일이 아니면 다음 해당 요일부터 시작합니다. 최대 100개. 끝나기 2주 전부터 대시보드와 수업 화면에서 알려 드립니다.
        </Hint>
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {WEEKDAYS.map((d, i) => (
          // 요일 칩: 체크박스는 숨기고 고르면 주색으로 채운다 (키보드 포커스는 칩 윤곽으로)
          <label
            key={d}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-input text-sm select-none hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 pointer-coarse:size-11"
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
          <Input name="count" type="number" min={1} max={100} />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">종료일이나 횟수 중 하나만 입력해 주세요. 둘 다 비우면 {REPEAT_WEEKS}주 동안 만듭니다.</p>
    </fieldset>
  );
}
