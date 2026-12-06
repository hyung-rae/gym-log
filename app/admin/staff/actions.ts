"use server";

import { requireGym } from "@/lib/gym";
import { done, failIf } from "@/lib/form";

// owner 확인은 RPC·RLS가 한다 (create_invite, remove_gym_staff는 owner가 아니면 42501, gym_invites 삭제는 owner 정책)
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

export async function removeStaff(userId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("remove_gym_staff", { p_user_id: userId });
  failIf(error, "/admin/staff");
  done("/admin/staff", "staff_removed");
}
