import "server-only";
import { redirect } from "next/navigation";
import type { JwtPayload } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// 회원 계정 = 카카오로 로그인한 계정. 직원·키오스크는 이메일 계정이다 (PRD 회원용 화면 M2).
// shortcut: 직원이 카카오로 로그인하는 경우는 지원하지 않는다. 필요해지면 계정 종류를 별도 표로 둔다.
export const isMemberAccount = (claims: JwtPayload) => claims.app_metadata?.provider === "kakao";
// 키오스크 기기 = 익명 로그인 계정 (기기 연결 코드, /kiosk/setup). 키오스크 외에는 아무 데도 합류하지 못한다 (DB redeem_invite·create_gym)
export const isAnonymousAccount = (claims: JwtPayload) => claims.is_anonymous === true;

// 대표 가입(/signup)에서 받은 체육관 이름(user_metadata.gym_name)으로 체육관을 만든다: 가입 직후(인증 꺼짐) 또는 인증 링크(/auth/callback).
// 이미 소속이 있으면(링크 두 번·재로그인) 건너뛴다. 실패해도 막지 않는다 → requireGym이 /onboarding으로 보내 다시 만들게 한다
export async function createPendingGym(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data: auth } = await supabase.auth.getClaims();
  const name = auth?.claims.user_metadata?.gym_name;
  if (typeof name !== "string" || !name.trim()) return;
  const { data: staff, error } = await supabase.from("gym_staff").select("gym_id").limit(1);
  if (error || staff.length) return;
  const { error: rpcError } = await supabase.rpc("create_gym", { gym_name: name });
  if (rpcError) console.error("createPendingGym", rpcError);
}

// 모든 페이지·서버 액션의 진입점: 로그인 직원(owner/staff) + 소속 체육관. 키오스크 계정은 /kiosk로.
// 나중에 AI 에이전트 도구도 이 함수로 같은 세션·같은 RLS 범위에서 CRUD하면 된다.
export async function requireGym() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");

  // shortcut: 여러 체육관 소속이면 첫 번째만 사용. 지점 전환이 필요해지면 쿠키로 선택 gym_id를 저장.
  const { data: staff, error } = await supabase
    .from("gym_staff")
    .select("gym_id, role, gyms(name)")
    .order("created_at")
    .order("gym_id") // 같은 시각이면 두 진입점이 같은 행을 고르게
    .limit(1)
    .maybeSingle();
  // 조회 실패를 "소속 없음"으로 착각해 체육관을 새로 만들게 하지 않도록
  if (error) throw error;
  // 회원 계정은 절대 체육관 만들기(/onboarding)로 가지 않는다
  if (!staff) redirect(isMemberAccount(auth.claims) ? "/m" : isAnonymousAccount(auth.claims) ? "/kiosk/setup" : "/onboarding");
  // 업무 테이블 RLS도 owner/staff만 통과시키지만(20261206000700_kiosk.sql), 빈 화면 대신 키오스크 화면으로 보낸다
  if (staff.role === "kiosk") redirect("/kiosk");

  return {
    supabase,
    role: staff.role as "owner" | "staff",
    gymId: staff.gym_id as string,
    gymName: (staff.gyms as unknown as { name: string } | null)?.name ?? "",
  };
}

// 키오스크 화면 진입점: 키오스크 계정이 아니면 각자의 화면으로 (직원 → 관리 화면, 소속 없음 → 온보딩)
export async function requireKiosk() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/kiosk/setup");
  const { data: staff, error } = await supabase
    .from("gym_staff")
    .select("role, gyms(name)")
    .order("created_at")
    .order("gym_id") // 같은 시각이면 두 진입점이 같은 행을 고르게
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  // 직원 계정·연결이 끊긴 기기(owner가 해제)는 기기 연결 화면으로 (직원이 태블릿을 키오스크로 바꾸는 길). 회원·소속 없음은 각자 화면
  if (staff?.role !== "kiosk") redirect(staff || isAnonymousAccount(auth.claims) ? "/kiosk/setup" : isMemberAccount(auth.claims) ? "/m" : "/onboarding");
  return { supabase, gymName: (staff.gyms as unknown as { name: string } | null)?.name ?? "" };
}

// 회원 화면(/m) 진입점: 카카오 회원 계정만. 직원·키오스크 계정은 각자 화면으로.
// 연결 목록은 RPC로만 (회원은 members 테이블을 읽을 수 없다)
export async function requireMember() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/m/login");
  if (!isMemberAccount(auth.claims)) redirect("/admin");
  const { data, error } = await supabase.rpc("my_member_links");
  if (error) throw error;
  return {
    supabase,
    memberships: data as { gym_id: string; gym_name: string; member_id: string; name: string; status: "active" | "paused" | "inactive"; hold_since: string | null }[], // hold_since: 열린 홀딩 시작일(KST 날짜)
  };
}
