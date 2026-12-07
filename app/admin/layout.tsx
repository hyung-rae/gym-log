import { Suspense } from "react";
import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { requireGym } from "@/lib/gym";
import { Nav, NavLinks, OWNER_NAV, SIDE_ITEM } from "./nav";
import { Sidebar } from "./sidebar";
import { Breadcrumbs, TabBar } from "./tabs";
import { Toaster } from "@/app/toaster";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

// 로그인한 계정의 체육관 (서비스 이름 Gym Log 아래 표시)
function GymChip({ name }: { name: string | null }) {
  if (name === null)
    return (
      <div className="flex h-8 min-w-0 items-center gap-2 px-2.5 group-data-[collapsed]:justify-center group-data-[collapsed]:px-0" aria-hidden>
        <Skeleton className="size-5 shrink-0 bg-sidebar-accent" />
        <Skeleton className="h-3 w-24 bg-sidebar-accent group-data-[collapsed]:hidden" />
      </div>
    );
  return (
    <div className="flex h-8 min-w-0 items-center gap-2 px-2.5 text-sm font-medium group-data-[collapsed]:justify-center group-data-[collapsed]:px-0" title={name ?? undefined}>
      <span className="grid size-5 shrink-0 place-items-center rounded bg-sidebar-primary text-[11px] font-bold text-sidebar-primary-foreground">
        {name?.[0]}
      </span>
      <span className="truncate group-data-[collapsed]:hidden">{name}</span>
    </div>
  );
}

// owner에게만 사이드바 "설정" 묶음 (직원·키오스크). 권한 자체는 /staff 페이지·RPC가 다시 확인한다
async function OwnerNav() {
  const { role } = await requireGym();
  if (role !== "owner") return null;
  return (
    <div className="mt-4 space-y-1">
      <p className="px-2.5 text-xs font-medium text-sidebar-foreground/50 group-data-[collapsed]:hidden">설정</p>
      <Nav variant="side" items={OWNER_NAV} label="설정 메뉴" />
    </div>
  );
}

// 직원(읽기 전용) 안내 한 줄. 초기 비밀번호를 쓰는 중이면 바꾸기를 권한다 (막지는 않는다)
async function AccountNotice() {
  const { role, passwordChangedAt } = await requireGym();
  if (role !== "staff") return null;
  const link = (text: string) => (
    <Link href="/admin/password" className="font-medium underline underline-offset-4">
      {text}
    </Link>
  );
  return passwordChangedAt ? (
    <p className="mb-4 rounded-md bg-muted px-4 py-2 text-sm text-muted-foreground">
      직원 계정은 보기만 할 수 있습니다. 등록·수정은 대표에게 요청해 주세요. · {link("비밀번호 변경")}
    </p>
  ) : (
    <p className="mb-4 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
      대표가 정한 초기 비밀번호를 쓰고 있습니다. {link("비밀번호를 바꿔 주세요")} · 직원 계정은 보기만 할 수 있습니다.
    </p>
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

// 데스크톱(lg+): 왼쪽 사이드바(전체 높이) + 오른쪽(화면 탭 줄 → 경로 줄 → 본문). 모바일: 상단 바 + 하단 탭.
export default function AppLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="lg:flex lg:h-dvh lg:flex-col">
      <div className="lg:flex lg:min-h-0 lg:flex-1">
        <Sidebar
          brand={<span className="px-2.5 text-base font-bold tracking-tight">Gym Log</span>}
          gym={
            <Suspense fallback={<GymChip name={null} />}>
              <Gym />
            </Suspense>
          }
          footer={
            <form action={signOut}>
              <button className={SIDE_ITEM} title="로그아웃">
                {logoutIcon}
                <span className="group-data-[collapsed]:hidden">로그아웃</span>
              </button>
            </form>
          }
        >
          <Suspense fallback={<NavLinks current={null} variant="side" />}>
            <Nav variant="side" />
          </Suspense>
          <Suspense fallback={null}>
            <OwnerNav />
          </Suspense>
        </Sidebar>

        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense
            fallback={
              <div className="hidden h-11 shrink-0 bg-background lg:block" />
            }
          >
            <TabBar />
          </Suspense>
          <header className="sticky top-0 z-20 flex h-12 items-center gap-1 border-b bg-background px-3 lg:hidden">
            <span className="text-sm font-semibold tracking-tight">Gym Log</span>
            <span className="text-muted-foreground">/</span>
            <Suspense fallback={<GymChip name={null} />}>
              <Gym />
            </Suspense>
            <form action={signOut} className="ml-auto">
              <Button variant="ghost" size="icon" aria-label="로그아웃" title="로그아웃">
                {logoutIcon}
              </Button>
            </form>
          </header>

          <Suspense fallback={<div className="hidden h-11 shrink-0 lg:block" />}>
            <Breadcrumbs />
          </Suspense>

          <main className="flex-1 bg-background lg:overflow-y-auto">
            <div className="mx-auto max-w-6xl px-4 pt-4 pb-20 lg:px-12 lg:pt-6 lg:pb-16">
              <Suspense fallback={null}>
                <AccountNotice />
              </Suspense>
              {children}
            </div>
          </main>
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
