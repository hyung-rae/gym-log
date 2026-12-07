"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { done, failIf, text } from "@/lib/form";
import { localInputToISO } from "@/lib/time";

export async function createClass(fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const weekdays = fd.getAll("weekdays").map(Number);
  // 요일을 깜빡하고 종료일·횟수만 넣으면 단건 1개가 조용히 생기므로 막는다
  if (!weekdays.length && (text(fd, "until") || text(fd, "count"))) failIf({ message: "no weekdays", code: "CLS05" }, "/admin/classes");
  if (weekdays.length) {
    // 반복: 회차 펼치기·검증(CLS05 조건, CLS06 100개 초과)은 RPC가 한 번에. datetime-local 값을 날짜·시각으로 나눠 KST로 해석시킨다
    const raw = text(fd, "starts_at");
    const startsAt = localInputToISO(raw) ? raw : null; // 형식 오류 → null → 23502 (단건 등록과 같은 문구)
    const { error } = await supabase.rpc("create_class_series", {
      p_gym_id: gymId,
      p_title: text(fd, "title"),
      p_instructor: text(fd, "instructor"),
      p_starts_on: startsAt?.slice(0, 10) ?? null,
      p_start_time: startsAt?.slice(11, 16) ?? null,
      p_weekdays: weekdays,
      p_until: text(fd, "until"),
      p_count: text(fd, "count"),
      p_duration_min: text(fd, "duration_min"),
      p_capacity: text(fd, "capacity"),
    });
    failIf(error, "/admin/classes");
    done("/admin/classes", "class_created");
  }
  const { error } = await supabase.from("classes").insert({
    gym_id: gymId,
    title: text(fd, "title"),
    instructor: text(fd, "instructor"),
    starts_at: localInputToISO(text(fd, "starts_at")), // 형식 오류 → null → not null 위반(23502)
    duration_min: text(fd, "duration_min") ?? 50,
    capacity: text(fd, "capacity"), // 빈 값 = 무제한
  });
  failIf(error, "/admin/classes");
  done("/admin/classes", "class_created");
}

export async function updateClass(id: string, fd: FormData) {
  const { supabase } = await requireGym();
  if (fd.get("scope") === "following") {
    // 이후 회차 일괄: 날짜는 회차별 유지, 날짜를 바꾸면 CLS07, 정원 축소 실패 시 전체 취소(CLS02)
    const { error } = await supabase.rpc("update_class_series", {
      p_class_id: id,
      p_title: text(fd, "title"),
      p_instructor: text(fd, "instructor"),
      p_starts_at: localInputToISO(text(fd, "starts_at")),
      p_duration_min: text(fd, "duration_min"),
      p_capacity: text(fd, "capacity"),
    });
    failIf(error, `/admin/classes/${id}`);
    done(`/admin/classes/${id}`, "saved");
  }
  const { error } = await supabase
    .from("classes")
    .update({
      title: text(fd, "title"),
      instructor: text(fd, "instructor"),
      starts_at: localInputToISO(text(fd, "starts_at")),
      duration_min: text(fd, "duration_min"),
      capacity: text(fd, "capacity"), // 빈 값 = 무제한. 예약 인원보다 작으면 트리거가 거부(CLS02)
    })
    .eq("id", id);
  failIf(error, `/admin/classes/${id}`);
  done(`/admin/classes/${id}`, "saved");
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

// 반복 수업의 이 회차부터 이후 모두 휴강/되돌리기
export async function setSeriesCanceled(id: string, canceled: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("set_class_series_canceled", { p_class_id: id, p_canceled: canceled });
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

// 예정·지난 목록에서 고른 수업 일괄 삭제. 예약 있는 수업이 섞이면 DB가 전체를 거부(CLS04)
export async function deleteClasses(past: boolean, fd: FormData) {
  const { supabase } = await requireGym();
  const back = past ? "/admin/classes?view=past" : "/admin/classes";
  const { error } = await supabase.from("classes").delete().in("id", fd.getAll("id").map(String));
  failIf(error, back);
  done(back, "classes_deleted");
}

export async function addBooking(classId: string, fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { error } = await supabase
    .from("class_bookings")
    .insert({ gym_id: gymId, class_id: classId, member_id: text(fd, "member_id") });
  failIf(error, `/admin/classes/${classId}`);
  done(`/admin/classes/${classId}`, "booking_added");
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
