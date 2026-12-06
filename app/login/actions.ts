"use server";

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
  redirect("/admin");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
