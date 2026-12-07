import { Suspense } from "react";
import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { AppShell, GymChip } from "@/app/shell";
import type { Profile } from "@/app/profile-chip";
import { requireGym, staffId } from "@/lib/gym";
import { Nav, NavLinks, OWNER_NAV } from "./nav";
import { TabBar } from "./tabs";

// nav.tsx는 "use client"라 서버에서 그 객체(ME_NAV)의 필드를 읽으면 undefined (클라이언트 참조). 경로만 여기 둔다
const ME_HREF = "/admin/me";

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
    <Link href={ME_HREF} className="font-medium underline underline-offset-4">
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

// 프로필 칩: 직원은 이름, 대표는 이름이 없으면 이메일 앞부분
async function profile(): Promise<Profile> {
  const { role, name, email } = await requireGym();
  return { href: ME_HREF, name: name || staffId(email) || email.split("@")[0], kind: role === "owner" ? "대표" : "직원" };
}

// 공통 틀(app/shell.tsx) + 대표·직원 메뉴 + 화면 탭 줄. 목록→상세는 새 탭(TabLink)
export default function AppLayout({ children }: LayoutProps<"/admin">) {
  const gym = (
    <Suspense fallback={<GymChip name={null} />}>
      <Gym />
    </Suspense>
  );
  return (
    <AppShell
      gym={gym}
      mobileGym={gym}
      nav={
        <>
          <Suspense fallback={<NavLinks current={null} variant="side" />}>
            <Nav variant="side" />
          </Suspense>
          <Suspense fallback={null}>
            <OwnerNav />
          </Suspense>
        </>
      }
      bottomNav={
        <Suspense fallback={<NavLinks current={null} variant="tab" />}>
          <Nav variant="tab" />
        </Suspense>
      }
      me={profile()}
      signOut={signOut}
      tabs={
        <Suspense fallback={<div className="hidden h-11 shrink-0 bg-background lg:block" />}>
          <TabBar />
        </Suspense>
      }
      notice={
        <Suspense fallback={null}>
          <AccountNotice />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
