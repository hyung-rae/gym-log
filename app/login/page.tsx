import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { Hint } from "@/app/hint";
import { MobileScreen } from "@/app/mobile-screen";
import { SubmitButton } from "@/app/submit-button";
import { signIn } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <MobileScreen>
      <div>
        <h1 className="text-xl font-bold">관리자 로그인</h1>
        <p className="text-sm text-muted-foreground">체육관 대표와 직원이 로그인합니다</p>
      </div>
      <ErrorNote searchParams={searchParams} />
      <form action={signIn} className="flex flex-1 flex-col gap-3">
        <div className="label">
          <span className="flex items-center gap-1">
            이메일 또는 아이디 <Hint label="이메일 또는 아이디">직원은 대표에게 받은 아이디를 입력합니다</Hint>
          </span>
          <Input name="email" aria-label="이메일 또는 아이디" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </div>
        <label className="label">
          비밀번호
          <Input name="password" type="password" autoComplete="current-password" minLength={6} required />
        </label>
        <SubmitButton className="mt-auto w-full">로그인</SubmitButton>
      </form>
      <div className="space-y-2 pt-2">
        <p className="text-center text-xs text-muted-foreground">처음이거나 다른 입구로 오셨나요?</p>
        <div className="grid grid-cols-2 gap-2">
          <Button asChild variant="secondary">
            <Link href="/signup">체육관 시작하기</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/m/login">회원 로그인</Link>
          </Button>
        </div>
      </div>
    </MobileScreen>
  );
}
