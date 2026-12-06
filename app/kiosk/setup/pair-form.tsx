"use client";

import { useRouter } from "next/navigation";
import { SubmitButton } from "@/app/submit-button";
import { createClient } from "@/lib/supabase/client";
import { pairKiosk } from "../actions";

// 1) 태블릿 브라우저에서 익명 로그인 (IP 제한이 태블릿별로 걸리게) → 2) 서버 액션이 코드 확인·합류.
// 이미 익명 기기 세션이면 그대로 쓰고(틀린 코드 재시도), 직원 등 다른 계정이면 이 기기에서만 로그아웃한다.
export function PairForm() {
  const router = useRouter();
  async function pair(fd: FormData) {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user.is_anonymous) {
      if (data.session) await supabase.auth.signOut({ scope: "local" });
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        console.error("signInAnonymously", error);
        // 429: IP당 시간 제한, anonymous_provider_disabled: Supabase 설정 꺼짐, 그 외: 네트워크 등
        const code = error.status === 429 ? "KSK04" : error.code === "anonymous_provider_disabled" ? "KSK05" : "KSK03";
        router.replace(`/kiosk/setup?error=${code}`);
        return;
      }
    }
    await pairKiosk(fd);
  }

  return (
    <form action={pair} className="card space-y-4">
      <label className="label">
        키오스크 코드
        <input
          className="input h-14 text-center font-mono text-2xl uppercase tracking-[0.3em]"
          name="code"
          required
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={12}
          placeholder="ABCD2345"
        />
      </label>
      <SubmitButton className="btn h-14 w-full rounded-xl text-lg">연결하기</SubmitButton>
    </form>
  );
}
