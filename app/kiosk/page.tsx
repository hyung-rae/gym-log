import { Suspense } from "react";
import type { Metadata } from "next";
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
      <Suspense fallback={<div className="grid flex-1 place-items-center text-muted-foreground">불러오는 중…</div>}>
        <KioskScreen />
      </Suspense>
    </div>
  );
}
