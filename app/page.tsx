import Link from "next/link";
import { icon, paths } from "@/app/icons";

// 랜딩 (비로그인 공개, proxy.ts). 관리 화면은 /admin, 회원 화면은 /m
const FEATURES = [
  { title: "회원·이용권", description: "회원 정보와 기간권, 홀딩, 만료 임박 회원을 한눈에 봅니다.", icon: paths.members },
  { title: "출석 체크", description: "데스크에서 검색해 출석하거나, 입구 태블릿 키오스크로 회원이 직접 체크합니다.", icon: paths.attendance },
  { title: "수업·예약", description: "반복 수업 시간표를 만들고 예약·참석을 기록합니다.", icon: paths.classes },
  { title: "회원 앱", description: "회원은 카카오로 로그인해 시간표 예약과 내 기록을 확인합니다.", icon: paths.home },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 lg:px-12">
        <span className="font-bold">Gym Log</span>
        <Link href="/admin" className="btn-quiet">
          관리자 로그인
        </Link>
      </header>

      <main className="mx-auto max-w-5xl space-y-12 px-4 pt-16 pb-20 lg:px-12">
        <section className="space-y-4">
          <h1 className="text-3xl font-bold">체육관 운영을 한 곳에서</h1>
          <p className="max-w-xl text-sm text-neutral-600 dark:text-neutral-400">
            회원·이용권·출석·수업 예약을 기록하는 체육관 관리 서비스입니다. 회원은 카카오 로그인으로 자기 기록과 시간표를 확인합니다.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/signup" className="btn">
              체육관 시작하기
            </Link>
            <Link href="/admin" className="btn-ghost">
              관리자 로그인
            </Link>
          </div>
        </section>

        <ul className="grid gap-3 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f.title} className="card flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand dark:bg-brand/20 dark:text-brand-light">
                {icon(f.icon)}
              </span>
              <div className="space-y-1">
                <h2 className="text-base font-semibold">{f.title}</h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">{f.description}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="text-sm text-neutral-500">
          체육관 회원이신가요?{" "}
          <Link href="/m/login" className="font-medium text-brand underline dark:text-brand-light">
            회원 로그인
          </Link>
        </p>
      </main>
    </div>
  );
}
