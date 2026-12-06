import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { signUp } from "../login/actions";

export const metadata: Metadata = { title: "회원가입" };

const LINK = "font-medium text-brand underline dark:text-brand-light";

// 대표: 계정 + 체육관 한 번에 (/signup). 직원: 체육관 없이 가입 → 초대 코드 (/signup?staff). 메일 인증 안내 (/signup?sent)
export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <Suspense fallback={null}>
        <Signup searchParams={searchParams} />
      </Suspense>
      <p className="text-center text-sm text-neutral-500">
        이미 계정이 있나요?{" "}
        <Link href="/login" className={LINK}>
          로그인
        </Link>
      </p>
    </main>
  );
}

async function Signup({ searchParams }: Pick<PageProps<"/signup">, "searchParams">) {
  const params = await searchParams;
  if ("sent" in params)
    return (
      <>
        <h1 className="text-xl font-bold">메일을 확인해 주세요</h1>
        <div className="card space-y-2 text-sm">
          <p>인증 메일을 보냈습니다. 메일의 링크를 누르면 가입이 끝나고 바로 시작합니다.</p>
          <p className="text-xs text-neutral-500">메일이 안 보이면 스팸함도 확인해 주세요. 링크는 가입한 기기에서 여는 것이 가장 확실합니다.</p>
        </div>
      </>
    );

  const staff = "staff" in params;
  return (
    <>
      <div className="space-y-1">
        <h1 className="text-xl font-bold">{staff ? "직원으로 가입" : "회원가입"}</h1>
        <p className="text-sm text-neutral-500">
          {staff ? "가입한 뒤 대표에게 받은 초대 코드를 입력하면 체육관에 합류합니다." : "계정과 체육관을 한 번에 만듭니다."}
        </p>
      </div>
      <ErrorNote searchParams={searchParams} />
      <form action={signUp} className="card space-y-3">
        {staff ? (
          <input type="hidden" name="staff" value="1" />
        ) : (
          <label className="label">
            체육관 이름
            <input className="input" name="gym_name" autoComplete="organization" maxLength={50} placeholder="예: 강남 피트니스" required />
          </label>
        )}
        <label className="label">
          이메일
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="label">
          비밀번호
          <input className="input" name="password" type="password" autoComplete="new-password" minLength={6} aria-describedby="pw-hint" required />
          <span id="pw-hint" className="text-xs font-normal text-neutral-500">6자 이상</span>
        </label>
        <label className="label">
          비밀번호 확인
          <input className="input" name="password_confirm" type="password" autoComplete="new-password" minLength={6} required />
        </label>
        <SubmitButton className="btn w-full">{staff ? "가입하기" : "가입하고 체육관 만들기"}</SubmitButton>
      </form>
      <p className="text-center text-sm text-neutral-500">
        {staff ? "체육관을 새로 여시나요? " : "초대 코드를 받은 직원이신가요? "}
        <Link href={staff ? "/signup" : "/signup?staff"} className={LINK}>
          {staff ? "대표로 가입" : "직원으로 가입"}
        </Link>
      </p>
    </>
  );
}
