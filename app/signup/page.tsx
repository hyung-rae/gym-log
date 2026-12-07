import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ErrorNote } from "@/app/error-note";
import { Hint } from "@/app/hint";
import { MobileScreen } from "@/app/mobile-screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/app/submit-button";
import { createClient } from "@/lib/supabase/server";
import { isAnonymousAccount, isMemberAccount } from "@/lib/gym";
import { changeEmail, changeGymInfo, completeSignup, sendCode, setGymInfo, verifyCode } from "./actions";
import { GymFields } from "@/app/gym-fields";
import { gymInfo, type GymInfo } from "@/lib/gym-info";

export const metadata: Metadata = { title: "체육관 시작하기" };

type Search = Pick<PageProps<"/signup">, "searchParams">;

// 대표 가입 퍼널: ① 이메일 ② 인증 코드 ③ 체육관 정보(이름·대표 번호·위치) ④ 비밀번호 → /admin. 직원 가입은 없다 (대표가 계정을 만든다)
export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <MobileScreen>
      <Suspense fallback={null}>
        <Signup searchParams={searchParams} />
      </Suspense>
    </MobileScreen>
  );
}

// 단계는 상태로 정한다: 로그인됨 = ③ (체육관 정보 쿠키 있으면 ④, ?edit면 ③에 채워서), 코드 보낸 이메일 쿠키 있음 = ②, 그 외 = ①
async function Signup({ searchParams }: Search) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const jar = await cookies();

  // 키오스크 기기 연결 화면을 열었던 브라우저엔 익명 세션이 남는다. 랜딩처럼 비로그인으로 보고 가입을 시작한다 (인증하면 세션이 바뀐다)
  if (auth?.claims && !isAnonymousAccount(auth.claims)) {
    if (isMemberAccount(auth.claims)) redirect("/m");
    const { data, error } = await supabase.from("gym_staff").select("gym_id").limit(1);
    if (error) throw error;
    if (data.length) redirect("/admin"); // 이미 가입을 마친 계정 (기존 이메일로 코드 인증한 경우 포함)
    const email = String(auth.claims.email ?? "");
    const gym = gymInfo(jar.get("signup_gym")?.value);
    if (gym && !("edit" in params)) return <PasswordStep email={email} gym={gym} searchParams={searchParams} />;
    return <GymStep email={email} gym={gym} searchParams={searchParams} />;
  }
  const email = jar.get("signup_email")?.value;
  if (email) return <CodeStep email={email} resent={"resent" in params} searchParams={searchParams} />;
  return <EmailStep searchParams={searchParams} />;
}

const STEPS = ["이메일", "인증", "체육관", "비밀번호"];
// 남은 높이를 채우는 폼: 입력은 위, 주요 버튼(`mt-auto`)은 화면 아래
const FORM = "flex flex-1 flex-col gap-3";

// 퍼널 머리: 진행 바 + 단계 + 질문 하나
function Funnel({ step, title, description, children, searchParams }: { step: number; title: string; description: ReactNode; children: ReactNode } & Search) {
  return (
    <>
      <div className="space-y-2">
        <ol className="flex gap-1" aria-label="가입 단계">
          {STEPS.map((label, i) => (
            <li
              key={label}
              aria-current={i + 1 === step ? "step" : undefined}
              className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-primary" : "bg-muted"}`}
            >
              <span className="sr-only">
                {i + 1}. {label}
                {i + 1 < step ? " (완료)" : ""}
              </span>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground tabular-nums">
          체육관 시작하기 · {step}/{STEPS.length} {STEPS[step - 1]}
        </p>
      </div>
      <div className="space-y-1 pt-2">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <ErrorNote searchParams={searchParams} />
      {children}
    </>
  );
}

function EmailStep({ searchParams }: Search) {
  return (
    <Funnel step={1} title="이메일을 알려 주세요" description="대표 계정으로 씁니다. 직원 계정은 가입 후 대표가 만들어 줍니다." searchParams={searchParams}>
      <form action={sendCode} className={FORM}>
        <label className="label">
          이메일
          <Input name="email" type="email" autoComplete="email" autoFocus required />
        </label>
        <SubmitButton className="mt-auto w-full">인증 코드 받기</SubmitButton>
      </form>
      <div className="space-y-2 pt-2">
        <p className="text-center text-xs text-muted-foreground">이미 계정이 있나요?</p>
        <Button asChild variant="secondary" className="w-full">
          <Link href="/login">로그인</Link>
        </Button>
      </div>
    </Funnel>
  );
}

function CodeStep({ email, resent, searchParams }: { email: string; resent: boolean } & Search) {
  return (
    <Funnel
      step={2}
      title="인증 코드를 입력해 주세요"
      description={<><span className="font-medium text-foreground">{email}</span>로 코드를 보냈습니다.</>}
      searchParams={searchParams}
    >
      {resent && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">코드를 다시 보냈습니다.</p>}
      {/* 다시 받기·이메일 바꾸기도 같은 폼의 formAction 버튼 (Enter는 첫 버튼 = 인증하기) */}
      <form action={verifyCode} className={FORM}>
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="resend" value="1" />
        <div className="label">
          <span className="flex items-center gap-1">
            인증 코드 <Hint label="인증 코드">메일이 안 보이면 스팸함도 확인해 주세요. 이 기기에서 메일을 열었다면 메일의 링크를 눌러도 됩니다.</Hint>
          </span>
          <Input className="text-center font-mono tracking-widest" name="token" aria-label="인증 코드" inputMode="numeric" autoComplete="one-time-code" maxLength={10} placeholder="123456" autoFocus required />
        </div>
        <SubmitButton className="mt-auto w-full">인증하기</SubmitButton>
        <div className="grid grid-cols-2 gap-2">
          <SubmitButton formAction={sendCode} formNoValidate variant="secondary">
            코드 다시 받기
          </SubmitButton>
          <SubmitButton formAction={changeEmail} formNoValidate variant="secondary">
            이메일 바꾸기
          </SubmitButton>
        </div>
      </form>
    </Funnel>
  );
}

function GymStep({ email, gym, searchParams }: { email: string; gym: GymInfo | null } & Search) {
  return (
    <Funnel step={3} title="체육관 정보를 알려 주세요" description={`${email} 인증을 마쳤습니다.`} searchParams={searchParams}>
      <form action={setGymInfo} className={FORM}>
        <GymFields gym={gym} autoFocus />
        <SubmitButton className="mt-auto w-full">다음</SubmitButton>
      </form>
    </Funnel>
  );
}

function PasswordStep({ email, gym, searchParams }: { email: string; gym: GymInfo } & Search) {
  return (
    <Funnel step={4} title="비밀번호를 정해 주세요" description="다음에 로그인할 때 이메일과 함께 씁니다." searchParams={searchParams}>
      <form action={completeSignup} className={FORM}>
        <div className="flex items-center justify-between gap-2 rounded-md bg-muted px-3.5 py-2.5 text-sm">
          <span className="text-muted-foreground">체육관</span>
          <span className="min-w-0 truncate font-medium">{gym.name}</span>
        </div>
        {/* 비밀번호 관리자가 이메일과 짝지어 저장하도록 */}
        <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
        <div className="label">
          <span className="flex items-center gap-1">
            비밀번호 <Hint label="비밀번호">6자 이상</Hint>
          </span>
          <Input name="password" aria-label="비밀번호" type="password" autoComplete="new-password" minLength={6} autoFocus required />
        </div>
        <label className="label">
          비밀번호 확인
          <Input name="password_confirm" type="password" autoComplete="new-password" minLength={6} required />
        </label>
        <SubmitButton className="mt-auto w-full">가입 완료하고 시작하기</SubmitButton>
        <SubmitButton formAction={changeGymInfo} formNoValidate variant="secondary" className="w-full">
          이전: 체육관 정보 바꾸기
        </SubmitButton>
      </form>
    </Funnel>
  );
}
