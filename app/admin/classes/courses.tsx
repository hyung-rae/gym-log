import { FormDialog } from "@/app/form-dialog";
import { MoreMenu } from "@/app/more-menu";
import { ViewSwitch } from "@/app/view-switch";
import { CARD_LIST, ItemCard } from "@/app/admin/item-card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { courseTone, repeatLabel } from "@/lib/calendar";
import { kstDay } from "@/lib/time";
import type { Supabase } from "@/lib/supabase/server";
import { deleteCourse, setCourseArchived, updateCourse } from "./actions";
import { CourseFields, type Instructor, type ProductOption } from "./class-fields";

// 수업 목록: 수업(이름 · 구분 · 강사 · 시간 · 정원 · 이용권)을 만들어 두고, 시간표에서 골라 일정에 넣는다.
// 상세 화면이 없는 관리 목록이라 이용권 상품과 같은 짜임(ItemCard + ⋯ 메뉴 + 수정 팝업)
export async function CourseList({
  supabase,
  gymId,
  canWrite,
  userId,
  instructors,
  products,
  nav,
  error,
}: {
  supabase: Supabase;
  gymId: string;
  canWrite: boolean;
  userId: string;
  instructors: Instructor[];
  products: ProductOption[];
  nav: React.ReactNode;
  error: React.ReactNode;
}) {
  const { data, error: e } = await supabase
    .from("courses")
    .select("id, title, kind, color, instructor_id, duration_min, capacity, archived_at, course_pass_products(product_id), course_schedules(weekdays, start_time, starts_on, ends_on), classes(count)")
    .eq("gym_id", gymId)
    .order("archived_at", { nullsFirst: true })
    .order("created_at");
  if (e) throw e;
  const today = kstDay();
  const courses = data.map((c) => ({
    ...c,
    tone: courseTone(c.color),
    linked: c.course_pass_products.map((l) => l.product_id),
    used: (c.classes as unknown as { count: number }[])[0]?.count ?? 0,
    instructor: instructors.find((i) => i.user_id === c.instructor_id)?.name ?? "강사 미정",
    // 끝나지 않은 반복만 (시작 전에 끝낸 규칙 = 바꾸기 뒤 다시 끝낸 것은 뺀다). 끝이 정해졌으면 그 날짜를 붙인다
    repeats: c.course_schedules
      .filter((s) => !s.ends_on || (s.ends_on >= today && s.ends_on >= s.starts_on))
      .map((s) => repeatLabel(s.weekdays, s.start_time) + (s.ends_on ? ` (${Number(s.ends_on.slice(5, 7))}/${Number(s.ends_on.slice(8))}까지)` : "")),
    // 대표, 또는 이 수업의 강사(직원)가 쓴다 (DB RLS와 같은 규칙)
    mine: canWrite || c.instructor_id === userId,
  }));
  type C = (typeof courses)[number];
  const terms = (c: C) => `${c.duration_min}분 · ${c.kind === "private" ? "1명" : c.capacity ? `정원 ${c.capacity}명` : "정원 제한 없음"}`;
  const passes = (c: C) => (c.linked.length ? `이용권 ${c.linked.length}개` : "이용권 없음");
  const repeat = (c: C) => (c.repeats.length ? c.repeats.join(", ") : "반복 없음");
  const status = (c: C) =>
    c.archived_at ? <Badge variant="secondary">숨김</Badge> : c.kind === "private" ? <Badge variant="secondary">PT</Badge> : null;
  const menu = (c: C) =>
    c.mine && (
      <>
        <MoreMenu
          label={c.title}
          items={[
            { label: "수정", event: `course-edit:${c.id}` },
            // 숨김: 새 일정에 넣을 수 없고 반복도 멈춘다. 이미 만든 일정 · 예약은 그대로
            { label: c.archived_at ? "다시 쓰기" : "숨기기", action: setCourseArchived.bind(null, c.id, !c.archived_at) },
            // 일정이 있는 수업은 DB도 삭제를 거부한다(23503): 메뉴에 두지 않는다
            ...(c.used ? [] : [{ label: "삭제", action: deleteCourse.bind(null, c.id), confirm: `‘${c.title}’ 수업을 삭제할까요? 되돌릴 수 없습니다.`, danger: true }]),
          ]}
        />
        <FormDialog label="수정" openEvent={`course-edit:${c.id}`} title={`‘${c.title}’ 수정`} submitLabel="저장" action={updateCourse.bind(null, c.id)} error={error}>
          <CourseFields c={c} instructors={instructors} products={products} linked={c.linked} canAssign={canWrite} me={userId} />
        </FormDialog>
      </>
    );

  const cardList = (list: C[]) => (
    <ul className={CARD_LIST}>
      {list.map((c) => (
        <li key={c.id}>
          <ItemCard avatar={c.title[0]} title={<div className="flex items-center gap-1.5 font-medium"><span aria-hidden className={`size-2 shrink-0 rounded-full ${c.tone.dot}`} /><span className="truncate">{c.title}</span></div>} subtitle={`${c.instructor} · ${terms(c)}`} status={status(c)} menu={menu(c)} muted={!!c.archived_at}>
            <span className="truncate">{repeat(c)}</span>
            <span className="shrink-0">{passes(c)}</span>
          </ItemCard>
        </li>
      ))}
    </ul>
  );
  const active = courses.filter((c) => !c.archived_at);
  const hidden = courses.filter((c) => c.archived_at);

  return (
    <>
      <ViewSwitch
        id="courses"
        toolbar={nav}
        cards={
          <div className="space-y-3">
            {cardList(active)}
            {hidden.length > 0 && (
              <>
                <h3 className="pt-2 text-sm font-medium text-muted-foreground">숨긴 수업 {hidden.length}개</h3>
                {cardList(hidden)}
              </>
            )}
          </div>
        }
        table={
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>수업</TableHead>
                  <TableHead className="hidden sm:table-cell">강사</TableHead>
                  <TableHead>시간 · 정원</TableHead>
                  <TableHead className="hidden lg:table-cell">반복</TableHead>
                  <TableHead className="hidden sm:table-cell">이용권</TableHead>
                  <TableHead><span className="sr-only">관리</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {courses.map((c) => (
                  <TableRow key={c.id} className={c.archived_at ? "bg-muted/60 text-muted-foreground" : undefined}>
                    <TableCell className="min-w-32">
                      <span className="flex items-center gap-2">
                        <span aria-hidden className={`size-2 shrink-0 rounded-full ${c.tone.dot}`} />
                        <span className="min-w-0 truncate font-medium">{c.title}</span>
                        {status(c)}
                      </span>
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{c.instructor}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{terms(c)}</TableCell>
                    <TableCell className="hidden text-muted-foreground tabular-nums lg:table-cell">{repeat(c)}</TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">{passes(c)}</TableCell>
                    <TableCell className="w-0">{menu(c)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        }
      />
      {!courses.length && (
        <p className="grid min-h-[50vh] place-items-center px-4 text-center text-sm text-muted-foreground">
          수업이 없습니다. 오른쪽 위 ‘수업 만들기’로 수업을 만든 뒤 시간표에서 일정에 넣어 주세요.
        </p>
      )}
    </>
  );
}
