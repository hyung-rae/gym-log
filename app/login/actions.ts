"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { failIf, text } from "@/lib/form";
import { createPendingGym } from "@/lib/gym";

// 비밀번호는 trim하지 않는다 (공백도 비밀번호의 일부)
const credentials = (fd: FormData) => ({
  email: text(fd, "email") ?? "",
  password: String(fd.get("password") ?? ""),
});

export async function signIn(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials(fd));
  failIf(error, "/login");
  redirect("/admin");
}

// 대표 가입 = 계정 + 체육관 한 번에. 직원 가입(staff=1)은 체육관 없이 → /onboarding에서 초대 코드 (이미 소속이 있으면 INV02)
export async function signUp(fd: FormData) {
  const staff = fd.get("staff") === "1";
  const back = staff ? "/signup?staff" : "/signup";
  const gymName = staff ? null : text(fd, "gym_name");
  const fail = (code: string) => redirect(`${back}${staff ? "&" : "?"}error=${code}`);
  if (!staff && !gymName) fail("23502");
  if (fd.get("password") !== fd.get("password_confirm")) fail("password_mismatch");

  const supabase = await createClient();
  const origin = (await headers()).get("origin");
  const { data, error } = await supabase.auth.signUp({
    ...credentials(fd),
    // 이메일 인증이 켜져 있으면 지금은 세션이 없어 체육관을 못 만든다 → 이름을 가입 정보에 두고 인증 링크(/auth/callback)에서 만든다
    options: { data: gymName ? { gym_name: gymName } : undefined, emailRedirectTo: origin ? `${origin}/auth/callback` : undefined },
  });
  failIf(error, back);
  if (!data.session) redirect("/signup?sent");
  await createPendingGym(supabase);
  redirect("/admin");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
