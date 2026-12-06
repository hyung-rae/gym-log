import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { signIn } from "./actions";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <div>
        <h1 className="text-xl font-bold">관리자 로그인</h1>
        <p className="text-sm text-neutral-500">체육관 대표와 직원이 로그인합니다</p>
      </div>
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
        체육관을 처음 등록하나요?{" "}
        <Link href="/signup" className="font-medium text-brand underline dark:text-brand-light">
          체육관 시작하기
        </Link>
      </p>
      <p className="text-center text-sm text-neutral-500">
        체육관 회원이신가요?{" "}
        <Link href="/m/login" className="underline">
          회원 로그인
        </Link>
      </p>
      {/* 입구 태블릿은 가입 없이 키오스크 코드로 연결 */}
      <Link href="/kiosk/setup" className="btn-quiet w-full">
        키오스크 기기 연결
      </Link>
    </main>
  );
}
