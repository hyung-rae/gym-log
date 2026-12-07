import "server-only";
import { createClient } from "@supabase/supabase-js";

// 관리자 클라이언트 (secret 키): RLS를 통과하고 다른 사람의 계정을 만들고 지운다.
// 서버 액션에서 "대표인가"(직원 계정 관리 app/admin/staff/actions.ts) 또는 "본인 회원 계정인가"(번호 저장 app/m/actions.ts saveMemberPhone)를 먼저 확인한 뒤에만 쓴다.
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY가 없습니다 (.env.local · Vercel 환경 변수)");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
