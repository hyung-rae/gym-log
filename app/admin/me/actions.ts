"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { done, failIf } from "@/lib/form";
import { readGymForm } from "@/lib/gym-info";

// 본인 비밀번호 변경 (관리자 API 불필요). 직원은 초기 비밀번호를 바꾸면 권유 배너가 사라진다
export async function changePassword(fd: FormData) {
  const { supabase } = await requireGym();
  const password = String(fd.get("password") ?? ""); // trim하지 않는다 (공백도 비밀번호의 일부)
  if (password !== fd.get("password_confirm")) redirect("/admin/me?error=password_mismatch");
  const { error } = await supabase.auth.updateUser({ password });
  failIf(error, "/admin/me");
  const { error: markError } = await supabase.rpc("mark_password_changed");
  failIf(markError, "/admin/me");
  done("/admin/me", "password_changed");
}

// 체육관 정보 수정 (대표만, DB도 can_write로 막는다). 0행이면 .single()이 에러를 내서 조용히 넘어가지 않는다
export async function updateGym(fd: FormData) {
  const { supabase, gymId, canWrite } = await requireGym();
  if (!canWrite) redirect("/admin/me?error=42501");
  const gym = readGymForm(fd);
  if (typeof gym === "string") redirect(`/admin/me?error=${gym}`);
  const { error } = await supabase
    .from("gyms")
    .update({ name: gym.name, phone: gym.phone, address: gym.address, address_detail: gym.detail || null })
    .eq("id", gymId)
    .select("id")
    .single();
  failIf(error, "/admin/me");
  done("/admin/me", "gym_updated");
}
