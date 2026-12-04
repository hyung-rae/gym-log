import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// 가입 인증 메일 링크 → 세션 발급. 두 방식을 모두 받는다:
// - token_hash: 메일 템플릿을 바꾼 경우. 다른 기기·브라우저에서 열어도 동작 (권장, docs/wiki/deployment.md)
// - code: 기본 템플릿(PKCE). 가입한 브라우저에서 열어야만 동작
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const code = params.get("code");
  const supabase = await createClient();

  const { error } = tokenHash
    ? await supabase.auth.verifyOtp({ type: (params.get("type") ?? "email") as EmailOtpType, token_hash: tokenHash })
    : code
      ? await supabase.auth.exchangeCodeForSession(code)
      : { error: new Error("missing code") };

  return NextResponse.redirect(new URL(error ? "/login?error=bad_link" : "/", request.url));
}
