import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { ErrorNote } from "@/app/error-note";
import { InfoRow, InfoSection, MyInfo } from "@/app/my-info";
import { SubmitButton } from "@/app/submit-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireGym, staffId } from "@/lib/gym";
import { changePassword } from "./actions";

// 대표·직원 내 정보: 프로필(+ 로그아웃) → 로그인·보안(비밀번호 변경, 예전 /admin/password) → 소속. 회원은 /m/me가 같은 틀
export default async function AdminMePage({ searchParams }: PageProps<"/admin/me">) {
  const { role, name, email, gymName, passwordChangedAt } = await requireGym();
  const login = staffId(email); // 직원 아이디. 대표는 null (이메일 로그인)
  const owner = role === "owner";
  const initial = !owner && !passwordChangedAt; // 직원이 대표가 정한 초기 비밀번호를 쓰는 중
  return (
    <MyInfo
      name={name || login || email.split("@")[0]}
      kind={owner ? "대표" : "직원"}
      detail={login ? `아이디 ${login}` : email}
      error={<ErrorNote searchParams={searchParams} />}
      signOut={signOut}
    >
      <InfoSection title="로그인 · 보안" description={initial ? "대표가 정한 초기 비밀번호를 쓰고 있습니다. 바꿔 주세요." : undefined}>
        <InfoRow label={login ? "아이디" : "이메일"}>{login ?? email}</InfoRow>
        {/* 가끔 쓰는 동작이라 접어 둔다. 초기 비밀번호를 쓰는 직원은 펼쳐서 */}
        <details open={initial} className="group/pw">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-1 text-sm [&::-webkit-details-marker]:hidden">
            <span className="text-muted-foreground">비밀번호</span>
            <span className={buttonVariants({ variant: "outline", size: "sm" })}>
              <span className="group-open/pw:hidden">바꾸기</span>
              <span className="hidden group-open/pw:inline">닫기</span>
            </span>
          </summary>
          <form action={changePassword} className="mt-3 grid gap-3 rounded-lg bg-muted/50 p-4 sm:grid-cols-2">
            {/* 비밀번호 관리자가 계정과 짝지어 저장하도록 */}
            <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
            <label className="label">
              새 비밀번호
              <Input name="password" type="password" autoComplete="new-password" minLength={6} aria-describedby="pw-hint" required />
            </label>
            <label className="label">
              새 비밀번호 확인
              <Input name="password_confirm" type="password" autoComplete="new-password" minLength={6} aria-describedby="pw-hint" required />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
              <p id="pw-hint" className="text-xs text-muted-foreground">6자 이상 · 다음 로그인부터 새 비밀번호를 씁니다.</p>
              <SubmitButton size="sm">비밀번호 바꾸기</SubmitButton>
            </div>
          </form>
        </details>
      </InfoSection>

      <InfoSection title="소속">
        <div className="divide-y">
          <InfoRow label="체육관">{gymName}</InfoRow>
          <InfoRow label="역할">{owner ? "대표 · 모든 화면 보기·쓰기" : "직원 · 보기만"}</InfoRow>
        </div>
        {owner && (
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href="/admin/staff">직원 관리</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/kiosks">키오스크 관리</Link>
            </Button>
          </div>
        )}
      </InfoSection>
    </MyInfo>
  );
}
