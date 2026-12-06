"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { done, failIf, text } from "@/lib/form";

// 가입 3단계: ① 이메일 → 인증 코드 메일 ② 코드 입력 = 이메일 인증 + 로그인 ③ 비밀번호 + 체육관(직원은 비밀번호만 → /onboarding 초대 코드)
// 어느 단계인지는 페이지가 세션·쿠키로 정한다 (app/signup/page.tsx)
const EMAIL_COOKIE = "signup_email"; // ②에서 코드를 맞춰 볼 이메일. URL에 이메일을 싣지 않으려고 쿠키에 둔다
const isStaff = (fd: FormData) => fd.get("staff") === "1";
const back = (staff: boolean) => (staff ? "/signup?staff" : "/signup");
const fail = (staff: boolean, code: string) => redirect(`${back(staff)}${staff ? "&" : "?"}error=${code}`);

// ① (다시 받기 포함) 가입을 마친 이메일은 코드 없이 로그인으로. 처음 보는 이메일이면 비밀번호 없는 계정이 생긴다
export async function sendCode(fd: FormData) {
  const staff = isStaff(fd);
  const email = text(fd, "email") ?? "";
  const supabase = await createClient();
  const { data: registered, error: checkError } = await supabase.rpc("email_registered", { p_email: email });
  failIf(checkError, back(staff));
  if (registered) {
    (await cookies()).delete(EMAIL_COOKIE);
    redirect("/login?error=email_registered");
  }
  const origin = (await headers()).get("origin");
  const { error } = await supabase.auth.signInWithOtp({
    email,
    // 메일의 링크를 눌러도 ③으로 온다 (/auth/callback?next=/signup). 다른 기기에서는 코드를 쓴다
    options: { shouldCreateUser: true, emailRedirectTo: origin ? `${origin}/auth/callback?next=/signup` : undefined },
  });
  failIf(error, back(staff));
  (await cookies()).set(EMAIL_COOKIE, email, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 3600 });
  redirect(fd.get("resend") ? `${back(staff)}${staff ? "&" : "?"}resent` : back(staff));
}

export async function changeEmail(fd: FormData) {
  (await cookies()).delete(EMAIL_COOKIE);
  redirect(back(isStaff(fd)));
}

// ② 코드가 맞으면 세션이 생긴다 → 페이지가 ③을 보여 준다 (이미 체육관이 있는 계정은 /admin으로)
export async function verifyCode(fd: FormData) {
  const staff = isStaff(fd);
  const jar = await cookies();
  const email = jar.get(EMAIL_COOKIE)?.value;
  if (!email) redirect(back(staff));
  const supabase = await createClient();
  const token = (text(fd, "token") ?? "").replace(/\s/g, "");
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  failIf(error, back(staff));
  jar.delete(EMAIL_COOKIE);
  redirect(back(staff));
}

// ③ 비밀번호 설정 + 체육관 생성
export async function completeSignup(fd: FormData) {
  const staff = isStaff(fd);
  const gymName = staff ? null : text(fd, "gym_name");
  if (!staff && !gymName) fail(staff, "23502");
  const password = String(fd.get("password") ?? ""); // trim하지 않는다 (공백도 비밀번호의 일부)
  if (password !== fd.get("password_confirm")) fail(staff, "password_mismatch");

  const supabase = await createClient();
  // 이미 소속이 있으면 체육관을 또 만들지 않는다 (직접 POST·뒤로 가기 후 재전송)
  const { data: staffRows, error: staffError } = await supabase.from("gym_staff").select("gym_id").limit(1);
  if (staffError) throw staffError;
  if (staffRows.length) redirect("/admin");

  const { error } = await supabase.auth.updateUser({ password });
  // 체육관 생성이 실패해 다시 낸 경우엔 비밀번호가 이미 같다
  if (error?.code !== "same_password") failIf(error, back(staff));
  if (staff) redirect("/onboarding");
  const { error: gymError } = await supabase.rpc("create_gym", { gym_name: gymName });
  failIf(gymError, back(staff));
  done("/admin", "gym_created");
}
