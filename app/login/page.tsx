import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { signIn } from "./actions";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-bold">Gym Log</h1>
      <ErrorNote searchParams={searchParams} />
      <form action={signIn} className="card space-y-3">
        <label className="label">
          이메일 또는 아이디
          <input className="input" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
          <span className="font-normal text-neutral-500">직원은 대표에게 받은 아이디를 입력합니다</span>
        </label>
        <label className="label">
          비밀번호
          <input className="input" name="password" type="password" autoComplete="current-password" minLength={6} required />
        </label>
        <SubmitButton className="btn w-full">로그인</SubmitButton>
      </form>
      <p className="text-center text-sm text-neutral-500">
        계정이 없나요?{" "}
        <Link href="/signup" className="font-medium text-brand underline dark:text-brand-light">
          회원가입
        </Link>
      </p>
      {/* 입구 태블릿은 가입 없이 키오스크 코드로 연결 */}
      <Link href="/kiosk/setup" className="btn-quiet w-full">
        키오스크 기기 연결
      </Link>
    </main>
  );
}
