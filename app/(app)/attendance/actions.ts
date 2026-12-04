"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { failIf, text } from "@/lib/form";

// memberId를 bind하면 회원 상세에서, 아니면 출석 화면의 선택값으로 체크인
export async function checkIn(memberId: string | null, fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const back = memberId ? `/members/${memberId}` : "/attendance";
  const { error } = await supabase
    .from("attendances")
    .insert({ gym_id: gymId, member_id: memberId ?? text(fd, "member_id") });
  failIf(error, back);
  redirect(back);
}

export async function cancelCheckIn(attendanceId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("attendances").delete().eq("id", attendanceId);
  failIf(error, "/attendance");
  redirect("/attendance");
}
