"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { failIf, text } from "@/lib/form";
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
  redirect("/classes");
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
  redirect(`/classes/${id}`);
}

export async function deleteClass(id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("classes").delete().eq("id", id);
  failIf(error, `/classes/${id}`);
  redirect("/classes");
}

export async function addBooking(classId: string, fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { error } = await supabase
    .from("class_bookings")
    .insert({ gym_id: gymId, class_id: classId, member_id: text(fd, "member_id") });
  failIf(error, `/classes/${classId}`);
  redirect(`/classes/${classId}`);
}

export async function removeBooking(classId: string, memberId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").delete().eq("class_id", classId).eq("member_id", memberId);
  failIf(error, `/classes/${classId}`);
  redirect(`/classes/${classId}`);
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
