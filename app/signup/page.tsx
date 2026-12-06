import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { createClient } from "@/lib/supabase/server";
import { isAnonymousAccount, isMemberAccount } from "@/lib/gym";
import { changeEmail, completeSignup, sendCode, verifyCode } from "./actions";

export const metadata: Metadata = { title: "체육관 시작하기" };

const LINK = "font-medium text-brand underline dark:text-brand-light";
type Search = Pick<PageProps<"/signup">, "searchParams">;

// 대표 가입: ① 이메일 ② 인증 코드 ③ 비밀번호·체육관 → /admin. 직원 가입은 없다 (대표가 계정을 만든다)
export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <Suspense fallback={null}>
        <Signup searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// 단계는 상태로 정한다: 로그인됨 = ③, 코드 보낸 이메일 쿠키 있음 = ②, 그 외 = ①
async function Signup({ searchParams }: Search) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();

  if (auth?.claims) {
    if (isMemberAccount(auth.claims)) redirect("/m");
    if (isAnonymousAccount(auth.claims)) redirect("/kiosk/setup");
    const { data, error } = await supabase.from("gym_staff").select("gym_id").limit(1);
    if (error) throw error;
    if (data.length) redirect("/admin"); // 이미 가입을 마친 계정 (기존 이메일로 코드 인증한 경우 포함)
    return <PasswordStep email={String(auth.claims.email ?? "")} searchParams={searchParams} />;
  }
  const email = (await cookies()).get("signup_email")?.value;
  if (email) return <CodeStep email={email} resent={"resent" in params} searchParams={searchParams} />;
  return <EmailStep searchParams={searchParams} />;
}

function Steps({ current }: { current: 1 | 2 | 3 }) {
  const labels = ["이메일", "인증", "체육관"];
  return (
    <ol className="flex gap-3 text-xs text-neutral-500">
      {labels.map((label, i) => (
        <li key={label} aria-current={i + 1 === current ? "step" : undefined} className={i + 1 === current ? "font-medium text-brand dark:text-brand-light" : undefined}>
          {i + 1}. {label}
        </li>
      ))}
    </ol>
  );
}

function Heading({ title, description }: { title: string; description: ReactNode }) {
  return (
    <div className="space-y-1">
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-neutral-500">{description}</p>
    </div>
  );
}

function EmailStep({ searchParams }: Search) {
  return (
    <>
      <Steps current={1} />
      <Heading title="체육관 시작하기" description="대표 계정을 만듭니다. 이메일을 인증한 뒤 비밀번호와 체육관을 정합니다. 직원 계정은 가입 후 대표가 만들어 줍니다." />
      <ErrorNote searchParams={searchParams} />
      <form action={sendCode} className="card space-y-3">
        <label className="label">
          이메일
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <SubmitButton className="btn w-full">인증 코드 받기</SubmitButton>
      </form>
      <p className="text-center text-sm text-neutral-500">
        이미 계정이 있나요?{" "}
        <Link href="/login" className={LINK}>
          로그인
        </Link>
      </p>
    </>
  );
}

function CodeStep({ email, resent, searchParams }: { email: string; resent: boolean } & Search) {
  return (
    <>
      <Steps current={2} />
      <Heading title="이메일 인증" description={<><span className="font-medium text-neutral-900 dark:text-neutral-100">{email}</span>로 보낸 인증 코드를 입력해 주세요.</>} />
      <ErrorNote searchParams={searchParams} />
      {resent && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">코드를 다시 보냈습니다.</p>}
      <form action={verifyCode} className="card space-y-3">
        <label className="label">
          인증 코드
          <input className="input text-center font-mono tracking-widest" name="token" inputMode="numeric" autoComplete="one-time-code" maxLength={10} placeholder="123456" required />
        </label>
        <SubmitButton className="btn w-full">인증하기</SubmitButton>
      </form>
      <p className="text-xs text-neutral-500">메일이 안 보이면 스팸함도 확인해 주세요. 이 기기에서 메일을 열었다면 메일의 링크를 눌러도 됩니다.</p>
      <div className="flex justify-center gap-2">
        <form action={sendCode}>
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="resend" value="1" />
          <SubmitButton className="btn-quiet">코드 다시 받기</SubmitButton>
        </form>
        <form action={changeEmail}>
          <SubmitButton className="btn-quiet">이메일 바꾸기</SubmitButton>
        </form>
      </div>
    </>
  );
}

function PasswordStep({ email, searchParams }: { email: string } & Search) {
  return (
    <>
      <Steps current={3} />
      <Heading title="체육관 만들기" description={`${email} 인증을 마쳤습니다. 다음에 로그인할 비밀번호를 정해 주세요.`} />
      <ErrorNote searchParams={searchParams} />
      <form action={completeSignup} className="card space-y-3">
        <label className="label">
          체육관 이름
          <input className="input" name="gym_name" autoComplete="organization" maxLength={50} placeholder="예: 강남 피트니스" required />
        </label>
        {/* 비밀번호 관리자가 이메일과 짝지어 저장하도록 */}
        <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
        <label className="label">
          비밀번호
          <input className="input" name="password" type="password" autoComplete="new-password" minLength={6} aria-describedby="pw-hint" required />
          <span id="pw-hint" className="font-normal text-neutral-500">6자 이상</span>
        </label>
        <label className="label">
          비밀번호 확인
          <input className="input" name="password_confirm" type="password" autoComplete="new-password" minLength={6} required />
        </label>
        <SubmitButton className="btn w-full">가입 완료하고 시작하기</SubmitButton>
      </form>
    </>
  );
}
