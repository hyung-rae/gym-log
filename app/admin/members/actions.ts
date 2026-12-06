"use server";

import { requireGym } from "@/lib/gym";
import { done, failIf, text } from "@/lib/form";
import { passEnd } from "@/lib/membership";

const fields = (fd: FormData) => ({
  name: text(fd, "name"),
  phone: text(fd, "phone"),
  status: text(fd, "status") ?? "active",
  memo: text(fd, "memo"),
  birth_date: text(fd, "birth_date"),
  gender: text(fd, "gender"), // "" = 선택 안 함 → null
});

export async function createMember(fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { data, error } = await supabase
    .from("members")
    .insert({ gym_id: gymId, ...fields(fd) })
    .select("id")
    .single();
  failIf(error, "/admin/members");
  done(`/admin/members/${data!.id}`, "member_created");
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

// 이용권 (PRD docs/wiki/prd-members.md M-1·M-4). 개월 수를 고르면 종료일을 계산하고, 아니면 입력한 종료일을 쓴다.
// 날짜 자체의 검증(2/31 등)은 DB date 형변환이 한다(22008).
const passFields = (fd: FormData) => {
  const starts_on = text(fd, "starts_on");
  const months = Number(text(fd, "months"));
  const calc = starts_on && /^\d{4}-\d{2}-\d{2}$/.test(starts_on) && Number.isInteger(months) && months > 0 && months <= 36;
  return { name: text(fd, "name"), starts_on, ends_on: calc ? passEnd(starts_on, months) : text(fd, "ends_on"), memo: text(fd, "memo") };
};

export async function createMembership(memberId: string, fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { error } = await supabase.from("memberships").insert({ gym_id: gymId, member_id: memberId, ...passFields(fd) });
  failIf(error, `/admin/members/${memberId}`);
  done(`/admin/members/${memberId}`, "pass_created");
}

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
