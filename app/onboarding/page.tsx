import { redirect } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { SubmitButton } from "@/app/submit-button";
import { createClient } from "@/lib/supabase/server";
import { failIf, text } from "@/lib/form";

async function createGym(fd: FormData) {
  "use server";
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_gym", { gym_name: text(fd, "name") ?? "" });
  failIf(error, "/onboarding");
  redirect("/");
}

export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <main className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-bold">체육관 만들기</h1>
      <p className="text-sm text-neutral-500">관리할 체육관 이름을 입력하세요.</p>
      <ErrorNote searchParams={searchParams} />
      <form action={createGym} className="card space-y-3">
        <label className="label">
          체육관 이름
          <input className="input" name="name" required />
        </label>
        <SubmitButton className="btn w-full">시작하기</SubmitButton>
      </form>
    </main>
  );
}
