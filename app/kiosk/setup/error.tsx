"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

// 기기 연결 화면은 직원이 조작하므로 키오스크 화면(app/kiosk/error.tsx)처럼 자동 재시도하지 않고 직원 로그인 길을 남긴다
export default function KioskSetupError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main role="alert" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 p-6">
      <p className="text-2xl font-semibold">화면을 불러오지 못했습니다</p>
      <p className="text-base text-muted-foreground">잠시 후 다시 시도해 주세요.</p>
      <Button variant="outline" className="h-14 rounded-xl text-lg" onClick={retry}>
        다시 시도
      </Button>
      <Button asChild variant="ghost" className="self-center">
        <Link href="/login">직원 로그인</Link>
      </Button>
    </main>
  );
}
