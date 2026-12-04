import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// 모든 페이지·서버 액션의 진입점: 로그인 직원 + 소속 체육관.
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
    .limit(1)
    .maybeSingle();
  // 조회 실패를 "소속 없음"으로 착각해 체육관을 새로 만들게 하지 않도록
  if (error) throw error;
  if (!staff) redirect("/onboarding");

  return {
    supabase,
    gymId: staff.gym_id as string,
    gymName: (staff.gyms as unknown as { name: string } | null)?.name ?? "",
  };
}
