import { Suspense } from "react";
import { signOut } from "@/app/login/actions";
import { requireGym } from "@/lib/gym";
import { Nav, NavLinks } from "./nav";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tabs";
import { Toaster } from "@/app/toaster";

// 로그인한 계정의 체육관 (서비스 이름 Gym Log 아래 표시)
function GymChip({ name }: { name: string | null }) {
  if (name === null)
    return (
      <div className="flex h-8 min-w-0 items-center gap-2 px-1.5" aria-hidden>
        <span className="skeleton size-5 shrink-0" />
        <span className="skeleton h-3 w-24 group-data-[collapsed]:hidden" />
      </div>
    );
  return (
    <div className="flex h-8 min-w-0 items-center gap-2 px-1.5 text-sm font-medium" title={name ?? undefined}>
      <span className="grid size-5 shrink-0 place-items-center rounded bg-neutral-900 text-[11px] font-bold text-white dark:bg-white dark:text-black">
        {name?.[0]}
      </span>
      <span className="truncate group-data-[collapsed]:hidden">{name}</span>
    </div>
  );
}

async function Gym() {
  const { gymName } = await requireGym();
  return <GymChip name={gymName} />;
}

const logoutIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0" aria-hidden>
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
  </svg>
);

// 데스크톱(lg+): 접이식 사이드바 + 화면 탭 + 본문. 모바일: 상단 바 + 하단 탭.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="lg:flex lg:h-dvh">
      <Sidebar
        brand={<span className="px-1.5 text-sm font-semibold tracking-tight">Gym Log</span>}
        gym={
          <Suspense fallback={<GymChip name={null} />}>
            <Gym />
          </Suspense>
        }
        footer={
          <form action={signOut}>
            <button className="btn-quiet w-full justify-start gap-2.5 px-2" title="로그아웃">
              {logoutIcon}
              <span className="group-data-[collapsed]:hidden">로그아웃</span>
            </button>
          </form>
        }
      >
        <Suspense fallback={<NavLinks current={null} variant="side" />}>
          <Nav variant="side" />
        </Suspense>
      </Sidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-12 items-center gap-1 border-b border-neutral-200 bg-white px-3 lg:hidden dark:border-neutral-800 dark:bg-neutral-900">
          <span className="text-sm font-semibold tracking-tight">Gym Log</span>
          <span className="text-neutral-300 dark:text-neutral-700">/</span>
          <Suspense fallback={<GymChip name={null} />}>
            <Gym />
          </Suspense>
          <form action={signOut} className="ml-auto">
            <button className="btn-quiet" aria-label="로그아웃" title="로그아웃">
              {logoutIcon}
            </button>
          </form>
        </header>

        <Suspense
          fallback={
            <div className="hidden h-9 shrink-0 border-b border-neutral-200 bg-neutral-100 lg:block dark:border-neutral-800 dark:bg-neutral-900" />
          }
        >
          <TabBar />
        </Suspense>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <main className="flex-1 lg:overflow-y-auto">
            <div className="mx-auto max-w-6xl px-4 pt-4 pb-20 lg:px-6 lg:pb-8">{children}</div>
          </main>
          {/* 등록 드로어(FormDrawer)가 열리는 자리: 본문 영역만 덮는다. 사이드바·탭 바·모바일 상하단 바보다 아래 */}
          <div
            id="drawer-root"
            className="pointer-events-none fixed inset-x-0 top-12 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 overflow-hidden lg:absolute lg:inset-0"
          />
        </div>
      </div>

      <Suspense fallback={<NavLinks current={null} variant="tab" />}>
        <Nav variant="tab" />
      </Suspense>

      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
    </div>
  );
}
