import { Suspense } from "react";
import type { Metadata } from "next";
import { signOut } from "@/app/login/actions";
import { SubmitButton } from "@/app/submit-button";
import { requireKiosk } from "@/lib/gym";
import { Kiosk } from "./kiosk";

export const metadata: Metadata = { title: "출석 키오스크" };

// 입구 태블릿 전체 화면. 관리 화면 셸(사이드바·탭) 없이 단독으로 쓴다. PRD: docs/wiki/prd-member-app.md M1
async function KioskScreen() {
  const { gymName } = await requireKiosk();
  return (
    <>
      <header className="flex items-center justify-between px-6 py-4">
        <span className="text-lg font-semibold">{gymName} 출석</span>
        <form action={signOut}>
          <SubmitButton className="btn-quiet" confirm="키오스크에서 로그아웃할까요? 다시 쓰려면 키오스크 계정으로 로그인해야 합니다.">
            로그아웃
          </SubmitButton>
        </form>
      </header>
      <main className="grid flex-1 place-items-center p-6">
        <Kiosk />
      </main>
    </>
  );
}

export default function KioskPage() {
  return (
    <div className="flex min-h-dvh flex-col select-none">
      <Suspense fallback={<div className="grid flex-1 place-items-center text-neutral-500">불러오는 중…</div>}>
        <KioskScreen />
      </Suspense>
    </div>
  );
}
