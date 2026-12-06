import { memberSignOut } from "./actions";

// 회원 화면 공통 머리 (휴대폰 세로 화면 기준). 관리 화면 셸은 쓰지 않는다
export function MemberHeader({ signedIn = true }: { signedIn?: boolean }) {
  return (
    <header className="flex h-12 items-center justify-between border-b border-neutral-200 bg-white px-4 dark:border-neutral-800 dark:bg-neutral-900">
      <span className="text-sm font-semibold tracking-tight">Gym Log</span>
      {signedIn && (
        <form action={memberSignOut}>
          <button className="btn-quiet">로그아웃</button>
        </form>
      )}
    </header>
  );
}
