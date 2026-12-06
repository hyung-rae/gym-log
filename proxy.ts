import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// 세션 토큰 갱신 + 비로그인 사용자를 (랜딩 / 제외) 로그인 화면으로 (회원 화면 /m은 /m/login, 키오스크는 기기 연결 /kiosk/setup, 그 외는 /login). 실제 권한 검사는 DB의 RLS가 한다.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  const isMember = path === "/m" || path.startsWith("/m/");
  const isKiosk = path === "/kiosk" || path.startsWith("/kiosk/");
  if (!data?.claims && path !== "/" && !path.startsWith("/login") && path !== "/signup" && !path.startsWith("/auth") && path !== "/m/login" && path !== "/kiosk/setup") {
    // 갱신 실패로 지워진 세션 쿠키도 함께 내려보낸다
    const redirect = NextResponse.redirect(new URL(isMember ? "/m/login" : isKiosk ? "/kiosk/setup" : "/login", request.url));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
