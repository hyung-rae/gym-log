import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ErrorNote } from "@/app/error-note";
import { KakaoButton } from "../kakao-button";
import { MemberHeader } from "../header";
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
      <MemberHeader signedIn={false} />
      <main className="mx-auto max-w-sm space-y-4 p-6 pt-16">
        <div>
          <h1 className="text-lg font-semibold">회원 로그인</h1>
          <p className="text-sm text-muted-foreground">카카오로 시작하고 체육관에서 받은 연결 코드를 입력하세요. 처음이면 그대로 가입됩니다.</p>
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
