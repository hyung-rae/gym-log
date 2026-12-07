import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

// 셸 밖 화면(랜딩·로그인·가입)의 휴대폰 한 열 틀 (ui-guidelines 1절). 데스크톱(sm+)에서는 회색 바탕 위 휴대폰 크기 면으로 띄운다.
// 자식은 세로 flex로 쌓이고, 주요 버튼 묶음은 `mt-auto`(또는 flex-1 폼의 맨 아래)로 화면 아래에 붙인다.
export function MobileScreen({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh sm:grid sm:place-items-center sm:bg-muted sm:p-8">
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col gap-4 bg-background px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:min-h-[min(48rem,calc(100dvh-4rem))] sm:rounded-xl sm:border sm:pt-4">
        <Button asChild variant="ghost" className="mx-auto mb-4 flex w-fit text-base font-bold tracking-tight">
          <Link href="/">Gym Log</Link>
        </Button>
        {children}
      </main>
    </div>
  );
}
