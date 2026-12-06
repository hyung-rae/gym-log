"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/gym";
import { done, failIf, text } from "@/lib/form";

// 카카오 로그인 시작. 이메일 동의는 받지 않는다 (카카오 동의 항목에서 account_email 제외 + Supabase "Allow users without an email").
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

// 실패는 예외가 아니라 코드로 온다 (틀린 시도 기록이 롤백되지 않게): LNK01~04
export async function redeemLinkCode(fd: FormData) {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("redeem_link_code", { p_code: text(fd, "code") ?? "" });
  failIf(error, "/m/link");
  if (data !== "ok") redirect(`/m/link?error=${encodeURIComponent(String(data))}`);
  done("/m", "linked");
}
