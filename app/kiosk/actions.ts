"use server";

import { requireKiosk } from "@/lib/gym";

export type Candidate = { id: string; name: string };

// 키오스크는 화면을 바꾸지 않고 결과만 돌려준다 (redirect·toast 대신 키오스크 화면이 문구를 정한다).
// 권한은 RPC 안에서 다시 확인한다(키오스크 계정만, 자기 체육관만).
export async function kioskFind(last4: string): Promise<Candidate[] | "error"> {
  const { supabase } = await requireKiosk();
  const { data, error } = await supabase.rpc("kiosk_find", { p_last4: last4 });
  if (error) {
    console.error("kiosk_find", error);
    return "error";
  }
  return (data as { member_id: string; masked_name: string }[]).map((r) => ({ id: r.member_id, name: r.masked_name }));
}

export type CheckInResult = "checked_in" | "already" | "inactive" | "no_pass" | "error";

export async function kioskCheckIn(memberId: string): Promise<CheckInResult> {
  const { supabase } = await requireKiosk();
  const { data, error } = await supabase.rpc("kiosk_check_in", { p_member_id: memberId });
  if (error?.code === "MEM01") return "inactive";
  if (error?.code === "MEM03") return "no_pass"; // 유효 이용권 없음 (회원 PRD M-5)
  if (error) {
    console.error("kiosk_check_in", error);
    return "error";
  }
  return data as "checked_in" | "already";
}
