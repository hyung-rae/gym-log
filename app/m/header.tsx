import { memberSignOut } from "./actions";
import { Button } from "@/components/ui/button";

// 회원 화면 공통 머리 (휴대폰 세로 화면 기준). 관리 화면 셸은 쓰지 않는다
export function MemberHeader({ signedIn = true }: { signedIn?: boolean }) {
  return (
    <header className="flex h-12 items-center justify-between border-b bg-background px-4">
      <span className="text-sm font-semibold tracking-tight">Gym Log</span>
      {signedIn && (
        <form action={memberSignOut}>
          <Button variant="ghost">로그아웃</Button>
        </form>
      )}
    </header>
  );
}
