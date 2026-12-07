import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { ErrorNote } from "@/app/error-note";
import { InfoRow, InfoSection, MyInfo } from "@/app/my-info";
import { SubmitButton } from "@/app/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireGym, staffId } from "@/lib/gym";
import { changePassword } from "./actions";

// 대표·직원 내 정보: 프로필 → 로그인·보안(비밀번호 변경, 예전 /admin/password) → 소속 → 로그아웃. 회원은 /m/me가 같은 틀
export default async function AdminMePage({ searchParams }: PageProps<"/admin/me">) {
  const { role, name, email, gymName, passwordChangedAt } = await requireGym();
  const login = staffId(email); // 직원 아이디. 대표는 null (이메일 로그인)
  const owner = role === "owner";
  return (
    <MyInfo
      name={name || login || email.split("@")[0]}
      kind={owner ? "대표" : "직원"}
      detail={login ? `아이디 ${login}` : email}
      error={<ErrorNote searchParams={searchParams} />}
      signOut={signOut}
    >
      <InfoSection
        title="로그인 · 보안"
        description={!owner && !passwordChangedAt ? "대표가 정한 초기 비밀번호를 쓰고 있습니다. 바꿔 주세요." : "다음 로그인부터 새 비밀번호를 씁니다."}
      >
        <InfoRow label={login ? "아이디" : "이메일"}>{login ?? email}</InfoRow>
        <form action={changePassword} className="grid gap-3 sm:grid-cols-2">
          {/* 비밀번호 관리자가 계정과 짝지어 저장하도록 */}
          <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
          <label className="label">
            새 비밀번호
            <Input name="password" type="password" autoComplete="new-password" minLength={6} aria-describedby="pw-hint" required />
            <span id="pw-hint" className="font-normal text-muted-foreground">6자 이상</span>
          </label>
          <label className="label">
            새 비밀번호 확인
            <Input name="password_confirm" type="password" autoComplete="new-password" minLength={6} required />
          </label>
          <SubmitButton className="sm:col-span-2 sm:w-fit">비밀번호 바꾸기</SubmitButton>
        </form>
      </InfoSection>

      <InfoSection title="소속">
        <div className="divide-y">
          <InfoRow label="체육관">{gymName}</InfoRow>
          <InfoRow label="역할">{owner ? "대표 · 모든 화면 보기·쓰기" : "직원 · 보기만"}</InfoRow>
        </div>
        {owner && (
          <Button asChild variant="outline" className="self-start">
            <Link href="/admin/staff">직원 · 키오스크 관리</Link>
          </Button>
        )}
      </InfoSection>
    </MyInfo>
  );
}
