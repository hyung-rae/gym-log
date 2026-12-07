import { Suspense } from "react";
import { AppShell, GymChip } from "@/app/shell";
import type { Profile } from "@/app/profile-chip";
import { NavLinks } from "@/app/admin/nav";
import { kakaoProfile, requireMember } from "@/lib/gym";
import { memberSignOut } from "../actions";
import { MemberGymName, MemberGyms, MemberNav, type MemberGym } from "../member-nav";

// 회원 화면(/m, /m/me)도 대표·직원과 같은 틀 (계정 구조 #shell). 회원은 화면이 적어 화면 탭 줄은 없다.
// 로그인·번호 입력(/m/login, /m/phone)은 이 그룹 밖이라 틀 없이 한 열.
async function gyms(): Promise<MemberGym[]> {
  const { memberships } = await requireMember();
  return memberships.map((m) => ({ id: m.gym_id, name: m.gym_name }));
}

async function profile(): Promise<Profile> {
  const { claims } = await requireMember();
  const { nickname, avatar } = kakaoProfile(claims);
  return { href: "/m/me", name: nickname ?? "회원", kind: "회원", avatar };
}

async function Gyms({ list }: { list: Promise<MemberGym[]> }) {
  return <MemberGyms gyms={await list} />;
}
async function GymName({ list }: { list: Promise<MemberGym[]> }) {
  return <MemberGymName gyms={await list} />;
}
async function Menu({ list, variant }: { list: Promise<MemberGym[]>; variant: "side" | "tab" }) {
  return <MemberNav variant={variant} gyms={await list} />;
}

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  const list = gyms();
  return (
    <AppShell
      gym={
        <Suspense fallback={<GymChip name={null} />}>
          <Gyms list={list} />
        </Suspense>
      }
      mobileGym={
        <Suspense fallback={null}>
          <GymName list={list} />
        </Suspense>
      }
      nav={
        <Suspense fallback={<NavLinks current={null} variant="side" items={[]} />}>
          <Menu list={list} variant="side" />
        </Suspense>
      }
      bottomNav={
        <Suspense fallback={<NavLinks current={null} variant="tab" items={[]} />}>
          <Menu list={list} variant="tab" />
        </Suspense>
      }
      me={profile()}
      signOut={memberSignOut}
      width="max-w-3xl"
    >
      {children}
    </AppShell>
  );
}
