import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { signIn } from "./actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto mt-12 max-w-sm space-y-4 p-6">
      <Button asChild variant="ghost" className="mx-auto mb-8 flex w-fit text-base font-bold tracking-tight">
        <Link href="/">Gym Log</Link>
      </Button>
      <div>
        <h1 className="text-xl font-bold">관리자 로그인</h1>
        <p className="text-sm text-muted-foreground">체육관 대표와 직원이 로그인합니다</p>
      </div>
      <ErrorNote searchParams={searchParams} />
      <Card>
        <CardContent>
          <form action={signIn} className="space-y-3">
            <label className="label">
              이메일 또는 아이디
              <Input name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
              <span className="font-normal text-muted-foreground">직원은 대표에게 받은 아이디를 입력합니다</span>
            </label>
            <label className="label">
              비밀번호
              <Input name="password" type="password" autoComplete="current-password" minLength={6} required />
            </label>
            <SubmitButton className="w-full">로그인</SubmitButton>
          </form>
        </CardContent>
      </Card>
      <div className="space-y-2 pt-2">
        <p className="text-center text-xs text-muted-foreground">처음이거나 다른 입구로 오셨나요?</p>
        <div className="grid grid-cols-2 gap-2">
          <Button asChild variant="secondary">
            <Link href="/signup">체육관 시작하기</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/m/login">회원 로그인</Link>
          </Button>
          {/* 입구 태블릿은 가입 없이 키오스크 코드로 연결 */}
          <Button asChild variant="secondary" className="col-span-2">
            <Link href="/kiosk/setup">키오스크 기기 연결</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
