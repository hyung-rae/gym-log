import { ErrorNote } from "@/app/error-note";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { changePassword } from "./actions";

export default function PasswordPage({ searchParams }: PageProps<"/admin/password">) {
  return (
    <div className="max-w-md space-y-4">
      <PageHeader title="비밀번호 변경" description="다음 로그인부터 새 비밀번호를 씁니다" />
      <ErrorNote searchParams={searchParams} />
      <form action={changePassword} className="card space-y-3">
        <label className="label">
          새 비밀번호
          <input className="input" name="password" type="password" autoComplete="new-password" minLength={6} aria-describedby="pw-hint" required />
          <span id="pw-hint" className="font-normal text-neutral-500">6자 이상</span>
        </label>
        <label className="label">
          새 비밀번호 확인
          <input className="input" name="password_confirm" type="password" autoComplete="new-password" minLength={6} required />
        </label>
        <SubmitButton className="btn w-full">비밀번호 바꾸기</SubmitButton>
      </form>
    </div>
  );
}
