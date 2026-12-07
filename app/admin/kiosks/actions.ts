"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { done, failIf, text } from "@/lib/form";

// 키오스크 기기 관리. RPC들(approve_kiosk·rename_gym_staff·remove_gym_staff)이 owner만 허용한다
const BACK = "/admin/kiosks";

// 태블릿 /kiosk/setup에 뜬 코드 + 기기 이름으로 승인. 틀린 코드는 예외가 아니라 코드로 온다: KSK07 없음·만료, KSK08 시도 초과
export async function approveKiosk(fd: FormData) {
  const { supabase } = await requireGym();
  const { data, error } = await supabase.rpc("approve_kiosk", { p_code: text(fd, "code") ?? "", p_name: text(fd, "name") ?? "" });
  failIf(error, BACK);
  if (data !== "ok") redirect(`${BACK}?error=${encodeURIComponent(String(data))}`);
  done(BACK, "kiosk_approved");
}

export async function renameKiosk(userId: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("rename_gym_staff", { p_user_id: userId, p_name: text(fd, "name") ?? "" });
  failIf(error, BACK);
  done(BACK, "staff_renamed");
}

export async function removeKiosk(userId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("remove_gym_staff", { p_user_id: userId });
  failIf(error, BACK);
  done(BACK, "staff_removed");
}

// 고른 기기 일괄 해제. RPC가 한 대씩이라 차례로 부르고, 실패하면 거기서 멈춘다(앞의 기기는 이미 해제됨)
export async function removeKiosks(fd: FormData) {
  const { supabase } = await requireGym();
  for (const id of fd.getAll("id")) {
    const { error } = await supabase.rpc("remove_gym_staff", { p_user_id: String(id) });
    failIf(error, BACK);
  }
  done(BACK, "kiosks_removed");
}
