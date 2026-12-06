import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { createClient } from "@/lib/supabase/server";
import { isAnonymousAccount } from "@/lib/gym";
import { PairForm } from "./pair-form";

export const metadata: Metadata = { title: "키오스크 기기 연결" };

// 이미 키오스크로 연결된 기기는 바로 출석 화면으로. 다른 계정으로 로그인돼 있으면 연결 시 로그아웃된다고 알린다
async function Guard() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return null;
  const { data, error } = await supabase.from("gym_staff").select("role").eq("role", "kiosk").limit(1);
  if (error) throw error;
  if (data.length) redirect("/kiosk");
  return isAnonymousAccount(auth.claims) ? null : (
    <p className="text-base text-neutral-500">지금 로그인된 계정은 연결하면 이 기기에서 로그아웃됩니다.</p>
  );
}

// 입구 태블릿을 키오스크로 연결: 대표가 [직원·키오스크]에서 만든 키오스크 코드만 입력한다 (가입 없음). PRD: docs/wiki/prd-member-app.md M1
export default function KioskSetupPage({ searchParams }: PageProps<"/kiosk/setup">) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">키오스크 기기 연결</h1>
        <p className="text-base text-neutral-500">체육관 대표가 관리 화면의 [직원·키오스크]에서 만든 키오스크 코드를 입력하세요. 한 번 연결하면 이 기기는 출석 화면으로 바로 열립니다.</p>
        <Suspense fallback={null}>
          <Guard />
        </Suspense>
      </div>
      <ErrorNote searchParams={searchParams} />
      <Suspense fallback={null}>
        <PairForm />
      </Suspense>
      <Link href="/login" className="btn-quiet self-center">
        직원 로그인
      </Link>
    </main>
  );
}
