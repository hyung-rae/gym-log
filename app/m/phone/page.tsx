import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireMember } from "@/lib/gym";
import { saveMemberPhone } from "../actions";

// 카카오로 처음 들어온 회원: 휴대폰 번호 입력 (계정 구조 #member-poc). 체육관이 이 번호로 회원을 등록하고 키오스크 출석에 쓴다.
// 지금은 입력만, 실제 회원을 받기 전에 문자 확인 단계를 붙인다. 번호가 이미 있으면 내 정보로
async function PhoneForm({ searchParams }: PageProps<"/m/phone">) {
  const { claims } = await requireMember(false);
  if (claims.phone) redirect("/m/me");
  return (
    <main className="mx-auto mt-12 max-w-sm space-y-4 p-6">
      <div>
        <h1 className="text-xl font-bold">휴대폰 번호를 알려 주세요</h1>
        <p className="text-sm text-muted-foreground">체육관이 이 번호로 회원 등록을 하고, 입구 키오스크에서 번호 뒷자리로 출석합니다.</p>
      </div>
      <ErrorNote searchParams={searchParams} />
      <Card>
        <CardContent>
          <form action={saveMemberPhone} className="space-y-3">
            <label className="label">
              휴대폰 번호
              <Input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" required autoFocus placeholder="010-1234-5678" />
            </label>
            <SubmitButton className="w-full">저장</SubmitButton>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

export default function MemberPhonePage(props: PageProps<"/m/phone">) {
  return (
    <div className="min-h-dvh">
      <Suspense fallback={<Loading />}>
        <PhoneForm {...props} />
      </Suspense>
    </div>
  );
}
