"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { done, failIf, fmtPhone, memberFilter, searchTerm, text } from "@/lib/form";
import { kstDay, localInputToISO, parseDay } from "@/lib/time";

// 강사: 대표는 고른 값(비우면 미정), 직원은 본인 (DB도 직원이 남을 강사로 넣는 것을 RLS로 막는다)
const instructorOf = (fd: FormData, g: { canWrite: boolean; userId: string }) => (g.canWrite ? text(fd, "instructor_id") : g.userId);
const productIds = (fd: FormData) => fd.getAll("product_ids").map(String);

// 개인 수업(PT) 등록 팝업의 회원 고르기 (member-picker.tsx). 활성 회원만, 20명까지
export async function findMembers(term: string) {
  const { supabase, gymId } = await requireGym();
  const t = searchTerm(term);
  if (!t) return [];
  const { data } = await supabase.from("members").select("id, name, phone").eq("gym_id", gymId).eq("status", "active").or(memberFilter(t)).order("name").limit(20);
  // 전화번호는 여기서 화면 모양으로 (클라이언트가 lib/form(next/cache)을 불러오지 않게)
  return (data ?? []).map((m) => ({ ...m, phone: fmtPhone(m.phone) }));
}

const COURSES = "/admin/classes?view=courses";

// 수업 만들기 (이름 · 구분 · 강사 · 시간 · 정원 · 쓸 수 있는 이용권). 일정은 시간표에서 이 수업을 골라 넣는다
export async function createCourse(fd: FormData) {
  const g = await requireGym();
  const { supabase, gymId } = g;
  const kind = text(fd, "kind") === "private" ? "private" : "group";
  const { data, error } = await supabase
    .from("courses")
    .insert({
      gym_id: gymId,
      title: text(fd, "title"),
      kind,
      instructor_id: instructorOf(fd, g),
      duration_min: text(fd, "duration_min") ?? 50,
      capacity: kind === "private" ? 1 : text(fd, "capacity"), // 빈 값 = 무제한
      color: text(fd, "color"), // 비면 DB가 돌아가며 정한다 (course_default_color)
    })
    .select("id")
    .single();
  failIf(error, COURSES);
  // 상품 연결이 실패하면 방금 만든 수업을 지우고 알린다 (한 번에 되게)
  const links = productIds(fd).map((p) => ({ gym_id: gymId, course_id: data!.id, product_id: p }));
  const { error: e1 } = links.length ? await supabase.from("course_pass_products").insert(links) : { error: null };
  if (e1) {
    await supabase.from("courses").delete().eq("id", data!.id);
    failIf(e1, COURSES);
  }
  done(COURSES, "course_created");
}

// 수업 수정. 앞으로의 일정에 반영된다(DB course_to_classes): 정원을 예약 인원보다 줄이는 일정이 있으면 전체 거부(CLS02).
// 구분은 바꾸지 않는다(PT는 정원 1 고정)
export async function updateCourse(id: string, fd: FormData) {
  const g = await requireGym();
  const { supabase, gymId } = g;
  const { data: cur } = await supabase.from("courses").select("kind, instructor_id").eq("id", id).maybeSingle();
  const { error } = await supabase
    .from("courses")
    .update({
      title: text(fd, "title"),
      instructor_id: g.canWrite ? text(fd, "instructor_id") : (cur?.instructor_id ?? g.userId), // 직원은 강사를 못 바꾼다
      duration_min: text(fd, "duration_min"),
      capacity: cur?.kind === "private" ? 1 : text(fd, "capacity"),
      ...(text(fd, "color") ? { color: text(fd, "color") } : {}),
    })
    .eq("id", id);
  failIf(error, COURSES);
  // 이 수업이 받는 상품을 고른 것으로 바꾼다
  const { error: e1 } = await supabase.from("course_pass_products").delete().eq("course_id", id);
  failIf(e1, COURSES);
  const links = productIds(fd).map((p) => ({ gym_id: gymId, course_id: id, product_id: p }));
  const { error: e2 } = links.length ? await supabase.from("course_pass_products").insert(links) : { error: null };
  failIf(e2, COURSES);
  done(COURSES, "saved");
}

// 숨김: 새 일정에 넣을 수 없고 반복도 더 만들지 않는다. 이미 만든 일정 · 예약은 그대로
export async function setCourseArchived(id: string, archived: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("courses").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  failIf(error, COURSES);
  done(COURSES, archived ? "course_archived" : "course_restored");
}

// 일정이 하나라도 있으면 DB가 거부한다(23503) → 숨김으로
export async function deleteCourse(id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("courses").delete().eq("id", id);
  failIf(error, COURSES);
  done(COURSES, "course_deleted");
}

const CAL_VIEWS = ["month", "week", "day"];

// 일정 추가 (시간표의 빈 칸 · "일정 추가"). 요일을 고르면 그 날짜부터 매주 반복(끝 없음), 아니면 그날 한 번.
// 개인 수업(PT)은 회원을 골라 예약을 함께 넣는다. 돌아갈 곳은 넣은 날짜의 시간표 (경로는 서버에서 정한다)
export async function addSession(fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const day = parseDay(text(fd, "date"));
  const view = CAL_VIEWS.find((v) => v === text(fd, "view")) ?? "week";
  const back = `/admin/classes?view=${view}${day ? `&date=${day}` : ""}`;
  const courseId = text(fd, "course_id");
  const time = text(fd, "time");
  const weekdays = fd.getAll("weekdays").map(Number);
  const memberId = text(fd, "member_id");
  const { data: course } = courseId ? await supabase.from("courses").select("kind").eq("id", courseId).maybeSingle() : { data: null };
  if (!course) failIf({ message: "no course", code: "CLS17" }, back);
  const pt = course!.kind === "private";
  if (pt && !memberId) failIf({ message: "no member", code: "CLS14" }, back);

  let free = 0; // PT: 쓸 이용권이 없어 차감 없이 들어간 예약 수 (막지 않고 알린다, 기획안 #plan-pt 3·4)
  if (weekdays.length) {
    const { data: sid, error } = await supabase.rpc("create_schedule", {
      p_course_id: courseId,
      p_starts_on: day,
      p_start_time: time,
      p_weekdays: weekdays,
      p_member_id: pt ? memberId : null,
    });
    failIf(error, back);
    if (pt) {
      const { count } = await supabase.from("class_bookings").select("class_id, classes!inner(schedule_id)", { count: "exact", head: true }).eq("classes.schedule_id", sid).is("membership_id", null);
      free = count ?? 0;
    }
  } else {
    const { data, error } = await supabase
      .from("classes")
      .insert({ gym_id: gymId, course_id: courseId, starts_at: localInputToISO(day && time ? `${day}T${time}` : null) }) // 형식 오류 → null → not null 위반(23502)
      .select("id")
      .single();
    failIf(error, back);
    if (pt) {
      // PT 예약이 실패하면 방금 만든 일정을 지우고 알린다 (한 번에 되게)
      const { data: b, error: e1 } = await supabase.from("class_bookings").insert({ gym_id: gymId, class_id: data!.id, member_id: memberId }).select("membership_id").single();
      if (e1) {
        await supabase.from("classes").delete().eq("id", data!.id);
        failIf(e1, back);
      }
      free = b!.membership_id ? 0 : 1;
    }
  }
  done(back, free ? "session_added_free" : "session_added");
}

// 일정 상세 수정: 이 일정의 시각 · 길이 · 강사(대강)만. 이름 · 정원 · 이용권은 수업에서 바꾼다
export async function updateClass(id: string, fd: FormData) {
  const g = await requireGym();
  const { supabase } = g;
  const back = `/admin/classes/${id}`;
  const patch = { starts_at: localInputToISO(text(fd, "starts_at")), duration_min: text(fd, "duration_min") };
  const { error } = await supabase
    .from("classes")
    .update(g.canWrite ? { ...patch, instructor_id: text(fd, "instructor_id") } : patch) // 직원은 강사를 못 바꾼다
    .eq("id", id);
  failIf(error, back);
  done(back, "saved");
}

// 반복 끝내기: 이 일정 날짜부터. 그 뒤의 예약 없는 일정은 지우고(이 일정 포함), 예약 있는 일정은 남긴다 (DB end_schedule)
export async function endSchedule(classId: string) {
  const { supabase } = await requireGym();
  const { data: c } = await supabase.from("classes").select("schedule_id, starts_at").eq("id", classId).maybeSingle();
  const back = `/admin/classes/${classId}`;
  if (!c?.schedule_id) failIf({ message: "no schedule", code: "CLS08" }, back);
  const day = kstDay(c!.starts_at);
  const { data: kept, error } = await supabase.rpc("end_schedule", { p_schedule_id: c!.schedule_id, p_from: day });
  failIf(error, back);
  done(`/admin/classes?view=week&date=${day}`, kept ? "schedule_ended_kept" : "schedule_ended");
}

// 반복 요일 · 시각 바꾸기: 이 일정 날짜부터 새 규칙으로 다시 만든다 (DB replace_schedule = 끝내기 + 새 반복)
export async function replaceSchedule(classId: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { data: c } = await supabase.from("classes").select("schedule_id, starts_at").eq("id", classId).maybeSingle();
  const back = `/admin/classes/${classId}`;
  if (!c?.schedule_id) failIf({ message: "no schedule", code: "CLS08" }, back);
  const day = kstDay(c!.starts_at);
  const { error } = await supabase.rpc("replace_schedule", {
    p_schedule_id: c!.schedule_id,
    p_from: day,
    p_start_time: text(fd, "time"),
    p_weekdays: fd.getAll("weekdays").map(Number),
  });
  failIf(error, back);
  done(`/admin/classes?view=week&date=${day}`, "schedule_changed");
}

// 휴강/되돌리기. 휴강 수업은 새 예약·참석 체크를 DB가 거부(CLS03)
export async function setCanceled(id: string, canceled: boolean) {
  const { supabase } = await requireGym();
  let query = supabase
    .from("classes")
    .update({ canceled_at: canceled ? new Date().toISOString() : null })
    .eq("id", id);
  if (canceled) query = query.is("canceled_at", null); // 이미 휴강이면 처음 휴강 시각 유지
  const { error } = await query;
  failIf(error, `/admin/classes/${id}`);
  done(`/admin/classes/${id}`, canceled ? "class_canceled" : "class_restored");
}

// 예약이 있으면 DB가 거부(CLS04) → 휴강으로
export async function deleteClass(id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("classes").delete().eq("id", id);
  failIf(error, `/admin/classes/${id}`);
  done("/admin/classes", "class_deleted");
}

export async function addBooking(classId: string, fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { data, error } = await supabase
    .from("class_bookings")
    .insert({ gym_id: gymId, class_id: classId, member_id: text(fd, "member_id") })
    .select("membership_id")
    .single();
  failIf(error, `/admin/classes/${classId}`);
  // 대표 · 강사 예약은 이용권이 없거나 횟수가 넘쳐도 들어간다 (차감 없음, 기획안 #plan-link 6)
  done(`/admin/classes/${classId}`, data!.membership_id ? "booking_added" : "booking_added_free");
}

export async function removeBooking(classId: string, memberId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").delete().eq("class_id", classId).eq("member_id", memberId);
  failIf(error, `/admin/classes/${classId}`);
  done(`/admin/classes/${classId}`, "booking_removed");
}

export async function setAttended(classId: string, memberId: string, attended: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase
    .from("class_bookings")
    .update({ attended })
    .eq("class_id", classId)
    .eq("member_id", memberId);
  failIf(error, `/admin/classes/${classId}`);
  redirect(`/admin/classes/${classId}`);
}

// 아직 참석 체크 안 한 예약을 한 번에 참석으로. 출석 자동 기록은 회원마다 DB 트리거가 처리(attend_to_checkin)
export async function setAllAttended(classId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").update({ attended: true }).eq("class_id", classId).eq("attended", false);
  failIf(error, `/admin/classes/${classId}`);
  done(`/admin/classes/${classId}`, "all_attended");
}

// 회원 상세(수업 이력)에서 예약 취소. 돌아갈 경로는 서버에서 정한다 (bind 인자로 경로를 받지 않는다)
export async function cancelBookingFromMember(memberId: string, classId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").delete().eq("class_id", classId).eq("member_id", memberId);
  failIf(error, `/admin/members/${encodeURIComponent(memberId)}`);
  done(`/admin/members/${encodeURIComponent(memberId)}`, "booking_removed");
}

// 노쇼 · PT 당일 취소의 횟수 돌려주기 / 되돌리기 (대표 · 그 강사, 기획안 #plan-use 3)
export async function setWaived(classId: string, memberId: string, waived: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").update({ waived }).eq("class_id", classId).eq("member_id", memberId);
  failIf(error, `/admin/classes/${classId}`);
  done(`/admin/classes/${classId}`, waived ? "booking_waived" : "booking_charged");
}
