import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createPendingGym } from "@/lib/gym";

// 가입 인증 메일 링크·카카오 로그인(OAuth) → 세션 발급. 두 방식을 모두 받는다:
// - token_hash: 메일 템플릿을 바꾼 경우. 다른 기기·브라우저에서 열어도 동작 (권장, docs/wiki/deployment.md)
// - code: 기본 템플릿(PKCE)·카카오 로그인. 시작한 브라우저에서 열어야만 동작
// ?next=/m 이면 회원 화면으로 (그 외 값은 받지 않는다: 열린 리다이렉트 방지)
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const member = params.get("next") === "/m";
  const tokenHash = params.get("token_hash");
  const code = params.get("code");
  const supabase = await createClient();

  const { error } = tokenHash
    ? await supabase.auth.verifyOtp({ type: (params.get("type") ?? "email") as EmailOtpType, token_hash: tokenHash })
    : code
      ? await supabase.auth.exchangeCodeForSession(code)
      : { error: new Error("missing code") };
  // 대표 가입 인증 → 가입 때 입력한 이름으로 체육관 생성 (create_gym이 카카오·익명 계정은 거부)
  if (!error && !member) await createPendingGym(supabase);

  const to = member ? (error ? "/m/login?error=login_failed" : "/m") : error ? "/login?error=bad_link" : "/admin";
  return NextResponse.redirect(new URL(to, request.url));
}
