import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { signInWithKakao } from "../actions";
import { MemberHeader } from "../header";

// 카카오 로그인 버튼은 카카오 디자인 가이드 색(노랑 바탕·검정 심벌)을 따른다: 브랜드 규칙상 예외 (ui-guidelines 14절)
const KAKAO = { background: "#FEE500", color: "rgba(0,0,0,0.85)" };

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
          <p className="text-sm text-neutral-500">카카오로 로그인하고 체육관에서 받은 연결 코드를 입력하세요.</p>
        </div>
        <Suspense fallback={null}>
          <SignedInRedirect />
        </Suspense>
        <ErrorNote searchParams={searchParams} />
        <form action={signInWithKakao}>
          <SubmitButton className="btn w-full disabled:opacity-60" style={KAKAO}>
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
              <path fill="currentColor" d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.6c-.1.3.3.6.6.4l4.2-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.6 10-8S17.5 3 12 3z" />
            </svg>
            카카오로 로그인
          </SubmitButton>
        </form>
        <p className="text-center text-xs text-neutral-500">
          체육관 직원이신가요?{" "}
          <Link href="/login" className="underline">
            직원 로그인
          </Link>
        </p>
      </main>
    </div>
  );
}
