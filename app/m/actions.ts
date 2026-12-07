"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/gym";
import { createAdminClient } from "@/lib/supabase/admin";
import { done, failIf, text } from "@/lib/form";
import { memberHref, type MemberView } from "./path";

// 카카오 로그인 시작. Supabase가 account_email을 항상 요청하므로 카카오 앱은 이메일을 선택 동의로 둔다 (+ Supabase "Allow users without an email"). docs/wiki/deployment.md 6
// PKCE 검증값이 쿠키로 저장되므로 서버 액션에서 시작해야 콜백(/auth/callback)이 교환할 수 있다
export async function signInWithKakao() {
  const supabase = await createClient();
  // origin이 없는 요청(일부 프록시)도 있어 host로 대신한다
  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "kakao",
    options: { redirectTo: `${origin}/auth/callback?next=/m` },
  });
  failIf(error, "/m/login");
  redirect(data.url!);
}

export async function memberSignOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/m/login");
}

// 휴대폰 번호 저장 (계정 구조 #member-poc). 번호는 계정의 인증된 번호 자리(auth.users.phone)에 둔다:
// 회원 코드 · 회원 추가 · 키오스크가 모두 그 번호만 읽으므로, 문자 인증을 붙일 때 이 함수만 바꾼다.
// shortcut: 인증 없이 저장(phone_confirm) — 남의 번호도 넣을 수 있다. 실제 회원을 받기 전에 updateUser({ phone }) → 문자 → verifyOtp로 교체
export async function saveMemberPhone(fd: FormData) {
  const { supabase, claims } = await requireMember(false);
  const digits = (text(fd, "phone") ?? "").replace(/\D/g, "");
  if (!/^01[016789]\d{7,8}$/.test(digits)) redirect("/m/phone?error=PHN01");
  const { error } = await createAdminClient().auth.admin.updateUserById(claims.sub, { phone: `+82${digits.slice(1)}`, phone_confirm: true });
  // 같은 번호가 다른 계정에 있으면 Supabase가 코드 없이 500으로 거부한다 (2026-12-07 확인)
  if (error) {
    console.error("saveMemberPhone", error);
    redirect("/m/phone?error=PHN02");
  }
  await supabase.auth.refreshSession(); // 새 phone 클레임이 담긴 토큰으로 (requireMember가 JWT를 본다)
  done("/m/me", "phone_saved");
}

// 예약·취소. 회원·체육관은 RPC가 auth.uid()로 정한다 (classId만 받는다). 규칙 위반은 에러 코드로: MEM01·MEM03·PAS02·PAS03·CLS01·CLS03·CLS09·CLS10·CLS13
export async function bookClass(view: MemberView, classId: string) {
  const { supabase } = await requireMember();
  const back = memberHref(view);
  const { error } = await supabase.rpc("member_book", { p_class_id: classId });
  failIf(error, back);
  done(back, "booked");
}

export async function cancelClass(view: MemberView, classId: string) {
  const { supabase } = await requireMember();
  const back = memberHref(view);
  const { error } = await supabase.rpc("member_cancel", { p_class_id: classId });
  failIf(error, back);
  done(back, "booking_removed");
}
