import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { createClient } from "@/lib/supabase/server";
import { failIf, text } from "@/lib/form";
import { isAnonymousAccount, isMemberAccount } from "@/lib/gym";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

// 이미 체육관에 속한 계정(직원·키오스크 포함)은 여기서 아무것도 하지 않고 각자 화면으로. create_gym은 DB에서도 키오스크를 막는다
async function leaveIfMember(supabase: Awaited<ReturnType<typeof createClient>>) {
  // 카카오 회원 계정은 체육관을 만들지 않는다 → 회원 화면으로
  const { data: auth } = await supabase.auth.getClaims();
  if (auth?.claims && isMemberAccount(auth.claims)) redirect("/m");
  // 키오스크 기기(익명 계정)는 체육관을 만들지 않는다 → 기기 연결 화면으로
  if (auth?.claims && isAnonymousAccount(auth.claims)) redirect("/kiosk/setup");
  const { data, error } = await supabase.from("gym_staff").select("gym_id").limit(1);
  if (error) throw error;
  if (data.length) redirect("/admin");
}

async function Guard() {
  await leaveIfMember(await createClient());
  return null;
}

async function createGym(fd: FormData) {
  "use server";
  const supabase = await createClient();
  await leaveIfMember(supabase);
  const { error } = await supabase.rpc("create_gym", { gym_name: text(fd, "name") ?? "" });
  failIf(error, "/onboarding");
  redirect("/admin");
}

export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-bold">체육관 만들기</h1>
      <p className="text-sm text-muted-foreground">관리할 체육관 이름을 입력하세요. 직원 계정은 대표가 직원·키오스크 화면에서 만들어 줍니다.</p>
      <Suspense fallback={null}>
        <Guard />
      </Suspense>
      <ErrorNote searchParams={searchParams} />
      <Card>
        <CardContent>
          <form action={createGym} className="space-y-3">
            <label className="label">
              체육관 이름
              <Input name="name" required />
            </label>
            <SubmitButton className="w-full">시작하기</SubmitButton>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
