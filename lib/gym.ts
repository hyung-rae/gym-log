import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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
  if (!staff) redirect("/onboarding");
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
  if (!auth?.claims) redirect("/login");
  const { data: staff, error } = await supabase
    .from("gym_staff")
    .select("role, gyms(name)")
    .order("created_at")
    .order("gym_id") // 같은 시각이면 두 진입점이 같은 행을 고르게
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (staff?.role !== "kiosk") redirect(staff ? "/" : "/onboarding");
  return { supabase, gymName: (staff.gyms as unknown as { name: string } | null)?.name ?? "" };
}
