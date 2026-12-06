import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { createClient } from "@/lib/supabase/server";
import { failIf, text } from "@/lib/form";
import { isAnonymousAccount, isMemberAccount } from "@/lib/gym";

// 이미 체육관에 속한 계정(직원·키오스크 포함)은 여기서 아무것도 하지 않고 각자 화면으로. create_gym은 DB에서도 키오스크를 막는다
async function leaveIfMember(supabase: Awaited<ReturnType<typeof createClient>>) {
  // 카카오 회원 계정은 체육관을 만들거나 직원으로 합류하지 않는다 → 회원 화면으로
  const { data: auth } = await supabase.auth.getClaims();
  if (auth?.claims && isMemberAccount(auth.claims)) redirect("/m");
  // 키오스크 기기(익명 계정)는 체육관을 만들지 않는다 → 기기 연결 화면으로
  if (auth?.claims && isAnonymousAccount(auth.claims)) redirect("/kiosk/setup");
  const { data, error } = await supabase.from("gym_staff").select("gym_id").limit(1);
  if (error) throw error;
  if (data.length) redirect("/admin");
}

async function Guard() {
  await leaveIfMember(await createClient());
  return null;
}

async function createGym(fd: FormData) {
  "use server";
  const supabase = await createClient();
  await leaveIfMember(supabase);
  const { error } = await supabase.rpc("create_gym", { gym_name: text(fd, "name") ?? "" });
  failIf(error, "/onboarding");
  redirect("/admin");
}

// 직원·키오스크 초대 코드 (owner가 직원·키오스크 화면에서 발급). 역할에 따라 / 또는 /kiosk로 간다
async function redeemInvite(fd: FormData) {
  "use server";
  const supabase = await createClient();
  await leaveIfMember(supabase);
  // 실패는 예외가 아니라 코드로 온다 (틀린 시도 기록이 롤백되지 않게): INV01·INV03
  const { data, error } = await supabase.rpc("redeem_invite", { p_code: text(fd, "code") ?? "" });
  failIf(error, "/onboarding");
  if (data !== "staff" && data !== "kiosk") redirect(`/onboarding?error=${encodeURIComponent(String(data))}`);
  redirect(data === "kiosk" ? "/kiosk" : "/admin");
}

export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-bold">체육관 만들기</h1>
      <p className="text-sm text-neutral-500">관리할 체육관 이름을 입력하세요.</p>
      <Suspense fallback={null}>
        <Guard />
      </Suspense>
      <ErrorNote searchParams={searchParams} />
      <form action={createGym} className="card space-y-3">
        <label className="label">
          체육관 이름
          <input className="input" name="name" required />
        </label>
        <SubmitButton className="btn w-full">시작하기</SubmitButton>
      </form>
      <form action={redeemInvite} className="card space-y-3">
        <p className="text-sm font-medium">초대 코드가 있나요?</p>
        <p className="text-xs text-neutral-500">체육관 대표에게 받은 직원 코드를 입력하면 그 체육관에 합류합니다. 입구 태블릿은 가입 없이 <Link href="/kiosk/setup" className="underline">키오스크 기기 연결</Link>에서 코드를 입력하세요.</p>
        <label className="label">
          초대 코드
          <input className="input font-mono uppercase tracking-widest" name="code" required autoComplete="off" maxLength={12} placeholder="ABCD2345" />
        </label>
        <SubmitButton className="btn-ghost w-full">합류하기</SubmitButton>
      </form>
    </main>
  );
}
