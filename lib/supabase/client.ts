import { createBrowserClient } from "@supabase/ssr";

// 브라우저용 클라이언트. 지금은 키오스크 기기 연결의 익명 로그인에만 쓴다:
// 서버 액션에서 익명 로그인하면 Supabase의 IP당 제한이 모든 체육관의 서버 IP 하나에 합산되므로 태블릿에서 직접 한다.
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
