"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { done, failIf } from "@/lib/form";

// 본인 비밀번호 변경 (관리자 API 불필요). 직원은 초기 비밀번호를 바꾸면 권유 배너가 사라진다
export async function changePassword(fd: FormData) {
  const { supabase } = await requireGym();
  const password = String(fd.get("password") ?? ""); // trim하지 않는다 (공백도 비밀번호의 일부)
  if (password !== fd.get("password_confirm")) redirect("/admin/password?error=password_mismatch");
  const { error } = await supabase.auth.updateUser({ password });
  failIf(error, "/admin/password");
  const { error: markError } = await supabase.rpc("mark_password_changed");
  failIf(markError, "/admin/password");
  done("/admin", "password_changed");
}
