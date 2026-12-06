"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { failIf, text } from "@/lib/form";
import { isAnonymousAccount, requireKiosk } from "@/lib/gym";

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

// 키오스크 기기 연결 (/kiosk/setup) 2단계: 익명 로그인은 브라우저(pair-form.tsx)가 먼저 하고, 여기서는 코드만 확인한다.
// 익명 계정은 DB가 키오스크 코드만 허용한다(INV04).
export async function pairKiosk(fd: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || !isAnonymousAccount(auth.claims)) redirect("/kiosk/setup?error=KSK03");
  // 실패는 예외가 아니라 코드로 온다: INV01 없음·만료, INV02 이미 연결됨, INV03 시도 초과, INV04 직원 코드
  const { data, error } = await supabase.rpc("redeem_invite", { p_code: text(fd, "code") ?? "" });
  failIf(error, "/kiosk/setup");
  if (data !== "kiosk" && data !== "INV02") redirect(`/kiosk/setup?error=${encodeURIComponent(String(data))}`);
  redirect("/kiosk");
}

// 키오스크 "연결 끊기": 익명 기기는 다시 로그인할 수 없으므로 체육관 연결(gym_staff)도 지운다.
// 지우지 못하면 로그아웃하지 않는다 (연결만 남은 유령 기기가 생기지 않게). 로그아웃은 이 기기에서만(scope local)
export async function kioskSignOut() {
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_kiosk");
  if (error) throw error;
  await supabase.auth.signOut({ scope: "local" });
  redirect("/kiosk/setup");
}
