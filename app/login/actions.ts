"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { failIf, text } from "@/lib/form";

// 비밀번호는 trim하지 않는다 (공백도 비밀번호의 일부)
const credentials = (fd: FormData) => ({
  email: text(fd, "email") ?? "",
  password: String(fd.get("password") ?? ""),
});

export async function signIn(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials(fd));
  failIf(error, "/login");
  redirect("/");
}

export async function signUp(fd: FormData) {
  const supabase = await createClient();
  const origin = (await headers()).get("origin");
  const { data, error } = await supabase.auth.signUp({
    ...credentials(fd),
    options: origin ? { emailRedirectTo: `${origin}/auth/callback` } : undefined,
  });
  failIf(error, "/login");
  // 이메일 인증이 켜져 있으면 세션이 없다 → 메일 확인 안내
  if (!data.session) redirect("/login?error=check_email");
  redirect("/onboarding");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
