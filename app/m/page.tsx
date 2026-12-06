import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import Loading from "@/app/loading";
import { Toaster } from "@/app/toaster";
import { requireMember } from "@/lib/gym";
import { STATUS, STATUS_TONE } from "@/app/(app)/members/status";
import { MemberHeader } from "./header";

// 회원 홈. 연결된 체육관과 내 상태. 시간표·예약은 회원용 화면 PRD M3에서 이 화면에 붙는다
async function Home() {
  const { memberships } = await requireMember();
  if (!memberships.length) redirect("/m/link");
  return (
    <main className="mx-auto max-w-sm space-y-3 p-4">
      {memberships.map((m) => (
        <section key={m.member_id} className="card space-y-1">
          <p className="text-xs text-neutral-500">{m.gym_name}</p>
          <p className="flex items-center gap-2 font-semibold">
            {m.name} 님<span className={`badge ${STATUS_TONE[m.status]}`}>{STATUS[m.status]}</span>
          </p>
          {/* 탈퇴해도 연결은 유지한다 (회원 PRD D-5): 종료 안내만 */}
          {m.status === "inactive" && <p className="text-sm text-neutral-500">이용이 종료되었습니다.</p>}
          {m.status === "paused" && <p className="text-sm text-neutral-500">이용이 정지된 상태입니다. 데스크에 문의해 주세요.</p>}
        </section>
      ))}
      <p className="text-sm text-neutral-500">수업 예약은 아직 데스크에서 해 주세요.</p>
      <Link href="/m/link" className="btn-ghost w-full">
        다른 체육관 연결
      </Link>
    </main>
  );
}

export default function MemberHomePage() {
  return (
    <div className="min-h-dvh">
      <MemberHeader />
      <Suspense fallback={<Loading />}>
        <Home />
      </Suspense>
      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
    </div>
  );
}
