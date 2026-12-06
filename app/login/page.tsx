import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { signIn, signUp } from "./actions";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-bold">Gym Log</h1>
      <ErrorNote searchParams={searchParams} />
      <form className="card space-y-3">
        <label className="label">
          이메일
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="label">
          비밀번호
          <input className="input" name="password" type="password" autoComplete="current-password" minLength={6} required />
        </label>
        <div className="flex gap-2">
          <SubmitButton className="btn flex-1" formAction={signIn}>로그인</SubmitButton>
          <SubmitButton className="btn-ghost flex-1" formAction={signUp}>회원가입</SubmitButton>
        </div>
      </form>
      {/* 입구 태블릿은 가입 없이 키오스크 코드로 연결 */}
      <Link href="/kiosk/setup" className="btn-quiet w-full">
        키오스크 기기 연결
      </Link>
    </main>
  );
}
