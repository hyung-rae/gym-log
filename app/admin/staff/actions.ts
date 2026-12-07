"use server";

import { redirect } from "next/navigation";
import { requireGym, STAFF_ID, staffEmail, staffId } from "@/lib/gym";
import { createAdminClient } from "@/lib/supabase/admin";
import { done, failIf, text } from "@/lib/form";

const BACK = "/admin/staff";

// 관리자 키는 RLS를 통과하므로 대표인지 여기서 먼저 확인한다 (RPC들은 DB가 다시 확인한다)
async function requireOwner() {
  const gym = await requireGym();
  if (gym.role !== "owner") redirect(`${BACK}?error=42501`);
  return gym;
}

// 대표가 만든 직원 계정(아이디@staff.gymlog.invalid)만 관리자 API로 다룬다. 이메일로 합류한 예전 직원은 해제만 한다
async function ownedStaffAccount(userId: string) {
  const { gymId } = await requireOwner();
  const admin = createAdminClient();
  const { data, error } = await admin.from("gym_staff").select("user_id").eq("gym_id", gymId).eq("user_id", userId).eq("role", "staff").maybeSingle();
  failIf(error, BACK);
  const user = data && (await admin.auth.admin.getUserById(userId)).data.user;
  if (!user || !staffId(user.email ?? null)) redirect(`${BACK}?error=42501`);
  return admin;
}

// 비밀번호는 trim하지 않는다 (공백도 비밀번호의 일부)
const password = (fd: FormData) => String(fd.get("password") ?? "");

export async function addStaff(fd: FormData) {
  const { gymId } = await requireOwner();
  const id = (text(fd, "login_id") ?? "").toLowerCase();
  if (!STAFF_ID.test(id)) redirect(`${BACK}?error=STF01`);
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email: staffEmail(id), password: password(fd), email_confirm: true });
  if (error?.code === "email_exists") redirect(`${BACK}?error=STF02`);
  failIf(error, BACK);
  const userId = data.user!.id;
  const { error: joinError } = await admin.from("gym_staff").insert({ gym_id: gymId, user_id: userId, role: "staff", name: text(fd, "name") });
  if (joinError) await admin.auth.admin.deleteUser(userId); // 소속 없는 계정이 아이디를 차지하지 않게
  failIf(joinError, BACK);
  done(BACK, "staff_added");
}

export async function resetStaffPassword(userId: string, fd: FormData) {
  const admin = await ownedStaffAccount(userId);
  const { error } = await admin.auth.admin.updateUserById(userId, { password: password(fd) });
  failIf(error, BACK);
  // 대표가 정한 비밀번호가 되었으니 다시 "바꿔 주세요" 권유를 띄운다
  const { error: markError } = await admin.from("gym_staff").update({ password_changed_at: null }).eq("user_id", userId);
  failIf(markError, BACK);
  done(BACK, "staff_password_reset");
}

// 계정 삭제 → gym_staff는 FK on delete cascade로 함께 지워진다
export async function deleteStaff(userId: string) {
  const admin = await ownedStaffAccount(userId);
  const { error } = await admin.auth.admin.deleteUser(userId);
  failIf(error, BACK);
  done(BACK, "staff_deleted");
}

// 태블릿 /kiosk/setup에 뜬 코드 + 기기 이름으로 승인. 틀린 코드는 예외가 아니라 코드로 온다: KSK07 없음·만료, KSK08 시도 초과
export async function approveKiosk(fd: FormData) {
  const { supabase } = await requireGym();
  const { data, error } = await supabase.rpc("approve_kiosk", { p_code: text(fd, "code") ?? "", p_name: text(fd, "name") ?? "" });
  failIf(error, BACK);
  if (data !== "ok") redirect(`${BACK}?error=${encodeURIComponent(String(data))}`);
  done(BACK, "kiosk_approved");
}

// 키오스크 기기 · 직원 이름 변경 (rename_gym_staff가 owner만 허용)
export async function renameStaff(userId: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("rename_gym_staff", { p_user_id: userId, p_name: text(fd, "name") ?? "" });
  failIf(error, BACK);
  done(BACK, "staff_renamed");
}

// 소속만 해제: 키오스크 기기, 이메일로 합류한 예전 직원 (remove_gym_staff가 owner만 허용)
export async function removeStaff(userId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("remove_gym_staff", { p_user_id: userId });
  failIf(error, BACK);
  done(BACK, "staff_removed");
}

// 고른 키오스크 기기 일괄 해제. RPC가 한 명씩이라 차례로 부르고, 실패하면 거기서 멈춘다(앞의 기기는 이미 해제됨)
export async function removeKiosks(fd: FormData) {
  const { supabase } = await requireGym();
  for (const id of fd.getAll("id")) {
    const { error } = await supabase.rpc("remove_gym_staff", { p_user_id: String(id) });
    failIf(error, BACK);
  }
  done(BACK, "kiosks_removed");
}
