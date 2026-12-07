import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ErrorNote } from "@/app/error-note";
import { KakaoButton } from "../kakao-button";
import { Button } from "@/components/ui/button";

// 이미 로그인했으면 바로 회원 홈으로 (홈 화면 바로가기를 이 주소로 저장한 경우). 직원 계정은 /m에서 다시 /admin으로 간다
async function SignedInRedirect() {
  const { data } = await (await createClient()).auth.getClaims();
  if (data?.claims) redirect("/m");
  return null;
}

export default function MemberLoginPage({ searchParams }: PageProps<"/m/login">) {
  return (
    <div className="min-h-dvh">
      <main className="mx-auto mt-12 max-w-sm space-y-4 p-6">
        <Button asChild variant="ghost" className="mx-auto mb-8 flex w-fit text-base font-bold tracking-tight">
          <Link href="/">Gym Log</Link>
        </Button>
        <div>
          <h1 className="text-lg font-semibold">회원 로그인</h1>
          <p className="text-sm text-muted-foreground">카카오로 시작하고 휴대폰 번호를 입력하면 가입됩니다. 체육관 데스크에 내 회원 코드를 보여 주면 등록됩니다.</p>
        </div>
        <Suspense fallback={null}>
          <SignedInRedirect />
        </Suspense>
        <ErrorNote searchParams={searchParams} />
        <KakaoButton />
        <div className="space-y-2 pt-2">
          <p className="text-center text-xs text-muted-foreground">체육관 관리자이신가요?</p>
          <Button asChild variant="secondary" className="w-full">
            <Link href="/login">관리자 로그인</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
