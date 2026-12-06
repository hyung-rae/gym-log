import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// 가입 인증 메일 링크·카카오 로그인(OAuth) → 세션 발급. 두 방식을 모두 받는다:
// - token_hash: 메일 템플릿을 바꾼 경우. 다른 기기·브라우저에서 열어도 동작 (권장, docs/wiki/deployment.md)
// - code: 기본 템플릿(PKCE)·카카오 로그인. 시작한 브라우저에서 열어야만 동작
// ?next=/m 이면 회원 화면, ?next=/signup 이면 가입 화면으로 (그 외 값은 받지 않는다: 열린 리다이렉트 방지)
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const member = params.get("next") === "/m";
  const signup = params.get("next") === "/signup"; // 가입 인증 메일의 링크 → 가입 ③단계(비밀번호·체육관)
  const tokenHash = params.get("token_hash");
  const code = params.get("code");
  const supabase = await createClient();

  const { error } = tokenHash
    ? await supabase.auth.verifyOtp({ type: (params.get("type") ?? "email") as EmailOtpType, token_hash: tokenHash })
    : code
      ? await supabase.auth.exchangeCodeForSession(code)
      : { error: new Error("missing code") };

  const to = member ? (error ? "/m/login?error=login_failed" : "/m") : error ? (signup ? "/signup?error=bad_link" : "/login?error=bad_link") : signup ? "/signup" : "/admin";
  return NextResponse.redirect(new URL(to, request.url));
}
