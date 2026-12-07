"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { MESSAGES } from "@/app/error-note";
import { done, failIf, text } from "@/lib/form";

// 번호는 회원 계정 것이라 직원이 고치지 않는다 (DB guard_member_user_id가 거부)
const fields = (fd: FormData) => ({
  name: text(fd, "name"),
  status: text(fd, "status") ?? "active",
  memo: text(fd, "memo"),
  birth_date: text(fd, "birth_date"),
  gender: text(fd, "gender"), // "" = 선택 안 함 → null
});

// 회원 추가: 회원이 앱에서 띄운 회원 코드로만 (계정 구조 #member-v2). 번호는 회원 계정 번호가 복사된다.
// 실패는 예외가 아니라 결과 코드로 온다 (틀린 시도 기록이 롤백되지 않게): MCD01~03
export async function addMemberByCode(fd: FormData) {
  const { supabase } = await requireGym();
  const { data, error } = await supabase
    .rpc("add_member_by_code", {
      p_code: text(fd, "code") ?? "",
      p_name: text(fd, "name") ?? "",
      p_birth_date: text(fd, "birth_date"),
      p_gender: text(fd, "gender"),
      p_memo: text(fd, "memo"),
    })
    .single<{ result: string; member_id: string | null }>();
  failIf(error, "/admin/members");
  if (data!.result !== "ok") redirect(`/admin/members?error=${data!.result}`);
  done(`/admin/members/${data!.member_id}`, "member_created");
}

// 추가 전 확인 (회원 추가 팝업: 코드 8자리를 다 넣거나 [확인]): 카카오 닉네임 · 번호 뒷자리. 코드는 쓰지 않는다.
// name은 이름 칸에 기본으로 채울 값 (카카오 닉네임, 없으면 null)
export async function lookupMemberCode(code: string) {
  const { supabase } = await requireGym();
  const { data, error } = await supabase
    .rpc("member_code_lookup", { p_code: code })
    .single<{ result: string; nickname: string | null; phone_tail: string | null }>();
  if (error) return { ok: false as const, text: MESSAGES[error.code] ?? "처리 중 오류가 발생했습니다." };
  if (data.result !== "ok") return { ok: false as const, text: MESSAGES[data.result] };
  return { ok: true as const, text: `${data.nickname ?? "이름 없음"} · 010-****-${data.phone_tail}`, name: data.nickname };
}

// 성공 시에도 done()으로 이동: 이전 ?error= 를 URL에서 지운다
export async function updateMember(id: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("members").update(fields(fd)).eq("id", id);
  failIf(error, `/admin/members/${id}`);
  done(`/admin/members/${id}`, "saved");
}

export async function deleteMember(id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("members").delete().eq("id", id);
  failIf(error, `/admin/members/${id}`);
  done("/admin/members", "member_deleted");
}

// 목록에서 고른 회원 일괄 삭제. 한 문장이라 기록 있는 회원이 하나라도 섞이면 DB가 전체를 거부(MEM02)해 아무것도 안 지운다
// shortcut: id들이 URL 쿼리(in.())로 가서 수백 개면 길이 제한에 걸린다, 목록 LIMIT을 크게 늘리면 나눠 보낸다
export async function deleteMembers(fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("members").delete().in("id", fd.getAll("id").map(String));
  failIf(error, "/admin/members");
  done("/admin/members", "members_deleted");
}

// 이용권은 상품에서만 발급한다 (기획안 #plan-pass): 상품 · 시작일만 넣으면 DB(membership_from_product)가
// 이름 · 종료일 · 횟수를 상품에서 채운다 (발급 폼에 이름 칸은 없다: 바꾸려면 발급 뒤 수정). 날짜 검증(2/31 등)은 DB date 형변환(22008)
export async function createMembership(memberId: string, fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { error } = await supabase.from("memberships").insert({
    gym_id: gymId,
    member_id: memberId,
    product_id: text(fd, "product_id"),
    starts_on: text(fd, "starts_on"),
    memo: text(fd, "memo"),
  });
  failIf(error, `/admin/members/${memberId}`);
  done(`/admin/members/${memberId}`, "pass_created");
}

// 발급 뒤에는 이름 · 날짜 · 메모 · 횟수(서비스 횟수)를 고친다 (상품은 DB 권한이 없다).
// 횟수는 값이 올 때만 바꾼다: 횟수 제한 없는 이용권은 칸이 없고, 비워 보내도 제한이 풀리지 않는다
const passFields = (fd: FormData) => {
  const total_count = text(fd, "total_count");
  return { name: text(fd, "name"), starts_on: text(fd, "starts_on"), ends_on: text(fd, "ends_on"), memo: text(fd, "memo"), ...(total_count ? { total_count } : {}) };
};

// member_id 조건: bind된 memberId가 실제 이용권 주인과 다르면 아무것도 바뀌지 않는다
export async function updateMembership(memberId: string, id: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("memberships").update(passFields(fd)).eq("id", id).eq("member_id", memberId);
  failIf(error, `/admin/members/${memberId}`);
  done(`/admin/members/${memberId}`, "saved");
}

export async function deleteMembership(memberId: string, id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("memberships").delete().eq("id", id).eq("member_id", memberId);
  failIf(error, `/admin/members/${memberId}`);
  done(`/admin/members/${memberId}`, "pass_deleted");
}

// 홀딩 (PRD docs/wiki/prd-members.md H-1·H-2). 홀딩 기록·이용권 날짜·회원 상태를 한 번에 바꾸므로 RPC로만 한다.
// on: 홀딩 시작일 / 해제일. 비우면 오늘. 검증(미래 날짜, 유효 이용권 등)은 DB가 HLD01~06으로 거부한다.
export async function startHold(memberId: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("start_hold", { p_member_id: memberId, p_on: text(fd, "on") });
  failIf(error, `/admin/members/${memberId}`);
  done(`/admin/members/${memberId}`, "hold_started");
}

export async function endHold(memberId: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("end_hold", { p_member_id: memberId, p_on: text(fd, "on") });
  failIf(error, `/admin/members/${memberId}`);
  done(`/admin/members/${memberId}`, "hold_ended");
}
