import { Suspense } from "react";
import Link from "next/link";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireMember } from "@/lib/gym";
import { redeemLinkCode } from "../actions";
import { MemberHeader } from "../header";

// 처음 로그인한 회원: 직원이 회원 상세에서 발급한 연결 코드를 입력해 내 회원 기록과 연결
async function LinkForm({ searchParams }: PageProps<"/m/link">) {
  const { memberships } = await requireMember();
  return (
    <main className="mx-auto max-w-sm space-y-4 p-6 pt-10">
      <div>
        <h1 className="text-lg font-semibold">{memberships.length ? "다른 체육관 연결" : "체육관 연결"}</h1>
        <p className="text-sm text-muted-foreground">데스크에서 받은 8자리 연결 코드를 입력하세요. 코드는 24시간 동안 한 번만 쓸 수 있습니다.</p>
      </div>
      <ErrorNote searchParams={searchParams} />
      <Card>
        <CardContent>
          <form action={redeemLinkCode} className="space-y-3">
            <label className="label">
              연결 코드
              <Input className="font-mono uppercase tracking-widest" name="code" required autoComplete="off" maxLength={12} placeholder="ABCD2345" />
            </label>
            <SubmitButton className="w-full">연결하기</SubmitButton>
          </form>
        </CardContent>
      </Card>
      {memberships.length > 0 && (
        <Button asChild variant="outline" className="w-full">
          <Link href="/m">돌아가기</Link>
        </Button>
      )}
    </main>
  );
}

export default function MemberLinkPage(props: PageProps<"/m/link">) {
  return (
    <div className="min-h-dvh">
      <MemberHeader />
      <Suspense fallback={<Loading />}>
        <LinkForm {...props} />
      </Suspense>
    </div>
  );
}
