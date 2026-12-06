import { Suspense } from "react";
import Link from "next/link";
import { icon, paths } from "@/app/icons";
import { KakaoButton } from "@/app/m/kakao-button";
import { createClient } from "@/lib/supabase/server";
import { isMemberAccount } from "@/lib/gym";

// 랜딩 (비로그인 공개, proxy.ts). 처음부터 두 입구로 나눈다: 체육관 관리자(/signup · /login → /admin), 회원(카카오 → /m)
const FEATURES = [
  { title: "회원·이용권", description: "회원 정보와 기간권, 홀딩, 만료 임박 회원을 한눈에 봅니다.", icon: paths.members },
  { title: "출석 체크", description: "데스크에서 검색해 출석하거나, 입구 태블릿 키오스크로 회원이 직접 체크합니다.", icon: paths.attendance },
  { title: "수업·예약", description: "반복 수업 시간표를 만들고 예약·참석을 기록합니다.", icon: paths.classes },
  { title: "회원 앱", description: "회원은 카카오로 로그인해 시간표 예약과 내 기록을 확인합니다.", icon: paths.home },
];

type Account = "admin" | "member" | null;

// 로그인했으면 랜딩은 그대로 두고 자기 입구의 버튼만 바꾼다. 키오스크(익명) 계정은 /admin이 /kiosk로 보낸다
async function SignedInEntrances() {
  const { data } = await (await createClient()).auth.getClaims();
  return <Entrances account={data?.claims ? (isMemberAccount(data.claims) ? "member" : "admin") : null} />;
}

function Entrances({ account }: { account: Account }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <section className="card flex flex-col gap-3">
        <span className="badge w-fit bg-brand/10 text-brand dark:bg-brand/20 dark:text-brand-light">체육관 관리자</span>
        <div className="space-y-1">
          <h2 className="text-base font-semibold">체육관을 운영하시나요?</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">회원·이용권·출석·수업을 관리합니다. 직원은 대표에게 받은 아이디로 로그인합니다.</p>
        </div>
        <div className="mt-auto flex flex-wrap gap-2">
          {account === "admin" ? (
            <Link href="/admin" className="btn">관리 화면으로</Link>
          ) : (
            <>
              <Link href="/signup" className="btn">체육관 시작하기</Link>
              <Link href="/login" className="btn-ghost">관리자 로그인</Link>
            </>
          )}
        </div>
      </section>

      <section className="card flex flex-col gap-3">
        <span className="badge w-fit bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">회원</span>
        <div className="space-y-1">
          <h2 className="text-base font-semibold">체육관 회원이신가요?</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">카카오로 로그인해 내 이용권·출석·수업 예약을 확인합니다. 처음이면 그대로 가입됩니다.</p>
        </div>
        <div className="mt-auto">
          {account === "member" ? <Link href="/m" className="btn">내 체육관으로</Link> : <KakaoButton className="w-fit" />}
        </div>
      </section>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center px-4 py-4 lg:px-12">
        <span className="font-bold">Gym Log</span>
      </header>

      <main className="mx-auto max-w-5xl space-y-12 px-4 pt-16 pb-20 lg:px-12">
        <section className="space-y-6">
          <div className="space-y-4">
            <h1 className="text-3xl font-bold">체육관 운영을 한 곳에서</h1>
            <p className="max-w-xl text-sm text-neutral-600 dark:text-neutral-400">
              회원·이용권·출석·수업 예약을 기록하는 체육관 관리 서비스입니다. 회원은 카카오 로그인으로 자기 기록과 시간표를 확인합니다.
            </p>
          </div>
          <Suspense fallback={<Entrances account={null} />}>
            <SignedInEntrances />
          </Suspense>
        </section>

        <ul className="grid gap-3 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f.title} className="card flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand dark:bg-brand/20 dark:text-brand-light">
                {icon(f.icon)}
              </span>
              <div className="space-y-1">
                <h3 className="text-base font-semibold">{f.title}</h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">{f.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
