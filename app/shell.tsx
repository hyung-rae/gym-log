import { Tip } from "@/app/tip";
import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import logo from "@/app/apple-icon.png";
import { Sidebar } from "@/app/admin/sidebar";
import { Toaster } from "@/app/toaster";
import { Avatar } from "@/app/avatar";
import { ProfileChip, type Profile } from "@/app/profile-chip";
import { Skeleton } from "@/components/ui/skeleton";

export { GymChip } from "@/app/gym-chip";

// 로그인한 계정 공통 화면 틀 (계정 구조 #shell). 대표·직원(/admin)과 회원(/m) 레이아웃이 메뉴만 바꿔 쓴다.
// 데스크톱(lg+): 왼쪽 짙은 회색 사이드바(체육관 → 메뉴 → 맨 아래 프로필 칩·로그아웃) + 오른쪽(화면 탭 줄 → 본문).
// 폰: 상단 바(Gym Log / 체육관 … 프로필 버튼) + 하단 탭.
export function AppShell({
  gym,
  mobileGym,
  nav,
  bottomNav,
  me,
  signOut,
  tabs,
  notice,
  width = "max-w-6xl",
  children,
}: {
  gym: ReactNode;
  mobileGym: ReactNode;
  nav: ReactNode;
  bottomNav: ReactNode;
  me: Promise<Profile>; // 프로필 칩과 폰 상단 바 버튼이 같이 기다린다
  signOut: () => Promise<void>;
  tabs?: ReactNode; // 화면 탭 줄 (대표·직원만)
  notice?: ReactNode; // 본문 맨 위 안내 (직원 비밀번호 권유 등)
  width?: string;
  children: ReactNode;
}) {
  return (
    <div className="lg:flex lg:h-dvh lg:flex-col">
      <div className="lg:flex lg:min-h-0 lg:flex-1">
        <Sidebar
          brand={
            // 사이드바는 좁아 글자 없이 앱 아이콘만 (휴대폰 한 열 화면 머리는 글자 + 아이콘)
            <Image src={logo} alt="Gym Log" className="ml-1.5 size-7 rounded-lg" priority />
          }
          gym={gym}
          footer={
            <div className="flex items-center gap-1 border-t border-sidebar-border pt-2 group-data-[collapsed]:flex-col">
              <Suspense fallback={<Skeleton className="h-9 flex-1 bg-sidebar-accent pointer-coarse:h-11" />}>
                <SideProfile me={me} />
              </Suspense>
              <form action={signOut}>
                <Tip label="로그아웃">
                <button
                  aria-label="로그아웃"
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-sidebar-foreground/70 pointer-coarse:size-11 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                >
                  {logoutIcon}
                </button>
                </Tip>
              </form>
            </div>
          }
        >
          {nav}
        </Sidebar>

        <div className="flex min-w-0 flex-1 flex-col">
          {tabs}
          <header className="sticky top-0 z-20 flex h-12 items-center gap-1 border-b bg-background px-3 lg:hidden">
            <span className="text-sm font-semibold tracking-tight">Gym Log</span>
            <span className="text-muted-foreground">/</span>
            {mobileGym}
            <Suspense fallback={<Skeleton className="ml-auto size-8 rounded-full" />}>
              <HeaderProfile me={me} />
            </Suspense>
          </header>

          {/* relative: 선택 상자 · 날짜 칸의 숨은 입력(absolute)이 이 스크롤 영역 안에 머물게 한다. 없으면 문서 전체가 스크롤되어 사이드바 아래가 드러난다 */}
          <main className="relative flex-1 bg-background lg:overflow-y-auto">
            <div className={`mx-auto ${width} px-4 pt-4 pb-20 lg:px-12 lg:pt-8 lg:pb-16`}>
              {notice}
              {children}
            </div>
          </main>
        </div>
      </div>

      {bottomNav}

      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
    </div>
  );
}

async function SideProfile({ me }: { me: Promise<Profile> }) {
  return <ProfileChip me={await me} />;
}

async function HeaderProfile({ me }: { me: Promise<Profile> }) {
  const p = await me;
  return (
    <Link href={p.href} aria-label="내 정보" className="ml-auto grid size-11 place-items-center rounded-full hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
      <Avatar src={p.avatar} name={p.name} className="size-8 bg-accent text-xs text-accent-foreground" />
    </Link>
  );
}

const logoutIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0" aria-hidden>
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
  </svg>
);
