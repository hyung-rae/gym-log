"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { done, failIf, text } from "@/lib/form";

// owner 확인은 RPC·RLS가 한다 (create_invite, approve_kiosk, rename_gym_staff, remove_gym_staff는 owner가 아니면 42501, gym_invites 삭제는 owner 정책)
export async function createInvite(role: "staff" | "kiosk") {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("create_invite", { p_role: role });
  failIf(error, "/admin/staff");
  done("/admin/staff", "invite_created");
}

export async function deleteInvite(code: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("gym_invites").delete().eq("code", code);
  failIf(error, "/admin/staff");
  done("/admin/staff", "invite_deleted");
}

// 태블릿 /kiosk/setup에 뜬 코드 + 기기 이름으로 승인. 틀린 코드는 예외가 아니라 코드로 온다: KSK07 없음·만료, KSK08 시도 초과
export async function approveKiosk(fd: FormData) {
  const { supabase } = await requireGym();
  const { data, error } = await supabase.rpc("approve_kiosk", { p_code: text(fd, "code") ?? "", p_name: text(fd, "name") ?? "" });
  failIf(error, "/admin/staff");
  if (data !== "ok") redirect(`/admin/staff?error=${encodeURIComponent(String(data))}`);
  done("/admin/staff", "kiosk_approved");
}

export async function renameStaff(userId: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("rename_gym_staff", { p_user_id: userId, p_name: text(fd, "name") ?? "" });
  failIf(error, "/admin/staff");
  done("/admin/staff", "staff_renamed");
}

export async function removeStaff(userId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("remove_gym_staff", { p_user_id: userId });
  failIf(error, "/admin/staff");
  done("/admin/staff", "staff_removed");
}
