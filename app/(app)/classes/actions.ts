"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { done, failIf, text } from "@/lib/form";
import { localInputToISO } from "@/lib/time";

export async function createClass(fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { error } = await supabase.from("classes").insert({
    gym_id: gymId,
    title: text(fd, "title"),
    instructor: text(fd, "instructor"),
    starts_at: localInputToISO(text(fd, "starts_at")), // 형식 오류 → null → not null 위반(23502)
    duration_min: text(fd, "duration_min") ?? 50,
    capacity: text(fd, "capacity"), // 빈 값 = 무제한
  });
  failIf(error, "/classes");
  done("/classes", "class_created");
}

export async function updateClass(id: string, fd: FormData) {
  const { supabase } = await requireGym();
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
  failIf(error, `/classes/${id}`);
  done(`/classes/${id}`, "saved");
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
  failIf(error, `/classes/${id}`);
  done(`/classes/${id}`, canceled ? "class_canceled" : "class_restored");
}

// 예약이 있으면 DB가 거부(CLS04) → 휴강으로
export async function deleteClass(id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("classes").delete().eq("id", id);
  failIf(error, `/classes/${id}`);
  done("/classes", "class_deleted");
}

export async function addBooking(classId: string, fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { error } = await supabase
    .from("class_bookings")
    .insert({ gym_id: gymId, class_id: classId, member_id: text(fd, "member_id") });
  failIf(error, `/classes/${classId}`);
  done(`/classes/${classId}`, "booking_added");
}

export async function removeBooking(classId: string, memberId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").delete().eq("class_id", classId).eq("member_id", memberId);
  failIf(error, `/classes/${classId}`);
  done(`/classes/${classId}`, "booking_removed");
}

export async function setAttended(classId: string, memberId: string, attended: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase
    .from("class_bookings")
    .update({ attended })
    .eq("class_id", classId)
    .eq("member_id", memberId);
  failIf(error, `/classes/${classId}`);
  redirect(`/classes/${classId}`);
}
