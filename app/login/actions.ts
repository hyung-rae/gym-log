"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { failIf, text } from "@/lib/form";
import { staffEmail } from "@/lib/gym";

// 비밀번호는 trim하지 않는다 (공백도 비밀번호의 일부)
// "이메일 또는 아이디": @가 없으면 직원 아이디(대표가 만든 계정)로 본다
const credentials = (fd: FormData) => {
  const login = text(fd, "email") ?? "";
  return {
    email: login.includes("@") ? login : staffEmail(login.toLowerCase()),
    password: String(fd.get("password") ?? ""),
  };
};

export async function signIn(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials(fd));
  failIf(error, "/login");
  redirect("/admin");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// 첫 화면(/)의 계정 카드: 어느 계정이든 로그아웃하고 그 자리(두 갈래)로
export async function signOutHome() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
