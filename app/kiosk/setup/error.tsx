"use client";

import Link from "next/link";

// 기기 연결 화면은 직원이 조작하므로 키오스크 화면(app/kiosk/error.tsx)처럼 자동 재시도하지 않고 직원 로그인 길을 남긴다
export default function KioskSetupError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main role="alert" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 p-6">
      <p className="text-2xl font-semibold">화면을 불러오지 못했습니다</p>
      <p className="text-base text-neutral-500">잠시 후 다시 시도해 주세요.</p>
      <button className="btn-ghost h-14 rounded-xl text-lg" onClick={retry}>
        다시 시도
      </button>
      <Link href="/login" className="btn-quiet self-center">
        직원 로그인
      </Link>
    </main>
  );
}
