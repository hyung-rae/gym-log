import "server-only";
import { redirect } from "next/navigation";
import type { JwtPayload } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// 회원 계정 = 카카오로 로그인한 계정. 직원·키오스크는 이메일 계정이다 (PRD 회원용 화면 M2).
// shortcut: 직원이 카카오로 로그인하는 경우는 지원하지 않는다. 필요해지면 계정 종류를 별도 표로 둔다.
export const isMemberAccount = (claims: JwtPayload) => claims.app_metadata?.provider === "kakao";
// 키오스크 기기 = 익명 로그인 계정 (기기 연결 코드, /kiosk/setup). 키오스크 외에는 아무 데도 합류하지 못한다 (DB create_gym·redeem_link_code)
export const isAnonymousAccount = (claims: JwtPayload) => claims.is_anonymous === true;

// 카카오 프로필(닉네임 · 사진). 사진 주소가 http로 오기도 해서 https로 (https 페이지에서 막히지 않게)
export function kakaoProfile(claims: JwtPayload) {
  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const pick = (...keys: string[]) => keys.map((k) => meta[k]).find((v): v is string => typeof v === "string" && v.length > 0);
  return {
    nickname: pick("name", "full_name", "user_name", "preferred_username"),
    avatar: pick("avatar_url", "picture")?.replace(/^http:\/\//, "https://"),
  };
}

// 직원 아이디는 내부 주소로 저장한다 (가입·메일 없음. .invalid는 실제로 없는 도메인이라 메일이 갈 수 없다)
const STAFF_DOMAIN = "staff.gymlog.invalid";
export const STAFF_ID = /^[a-z0-9_]{4,20}$/;
export const staffEmail = (id: string) => `${id}@${STAFF_DOMAIN}`;
export const staffId = (email: string | null) => (email?.endsWith(`@${STAFF_DOMAIN}`) ? email.slice(0, -STAFF_DOMAIN.length - 1) : null);

// 모든 페이지·서버 액션의 진입점: 로그인 직원(owner/staff) + 소속 체육관. 키오스크 계정은 /kiosk로.
// 나중에 AI 에이전트 도구도 이 함수로 같은 세션·같은 RLS 범위에서 CRUD하면 된다.
export async function requireGym() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");

  // shortcut: 여러 체육관 소속이면 첫 번째만 사용. 지점 전환이 필요해지면 쿠키로 선택 gym_id를 저장.
  const { data: staff, error } = await supabase
    .from("gym_staff")
    .select("gym_id, role, name, password_changed_at, gyms(name)")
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
    canWrite: staff.role === "owner", // DB can_write()와 같은 규칙. 직원은 읽기 전용이라 쓰기 버튼을 그리지 않는다
    passwordChangedAt: staff.password_changed_at as string | null,
    gymId: staff.gym_id as string,
    userId: auth.claims.sub, // 강사(직원)는 자기 수업만 쓴다 (classes.instructor_id = 이 값)
    gymName: (staff.gyms as unknown as { name: string } | null)?.name ?? "",
    name: staff.name as string | null, // 직원 이름 (대표는 비어 있을 수 있다)
    email: String(auth.claims.email ?? ""), // 직원은 아이디@내부도메인 (staffId로 아이디만)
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
// 휴대폰 번호(계정의 phone, JWT phone 클레임)가 없으면 번호 입력(/m/phone)부터. 그 화면만 needPhone = false.
// 연결 목록은 RPC로만 (회원은 members 테이블을 읽을 수 없다)
export async function requireMember(needPhone = true) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/m/login");
  if (!isMemberAccount(auth.claims)) redirect("/admin");
  if (needPhone && !auth.claims.phone) redirect("/m/phone");
  const { data, error } = await supabase.rpc("my_member_links");
  if (error) throw error;
  return {
    supabase,
    claims: auth.claims, // 내 정보(/m/me)의 카카오 닉네임·사진: user_metadata
    memberships: data as { gym_id: string; gym_name: string; member_id: string; name: string; status: "active" | "paused" | "inactive"; hold_since: string | null }[], // hold_since: 열린 홀딩 시작일(KST 날짜)
  };
}
