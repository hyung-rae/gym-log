"use server";

import { requireGym } from "@/lib/gym";
import { done, failIf } from "@/lib/form";

// 회원 앱 연결 코드 발급·연결 해제. 권한(그 회원 체육관의 owner/staff)은 RPC가 확인한다
export async function issueLinkCode(memberId: string) {
  const { supabase } = await requireGym();
  const back = `/admin/members/${encodeURIComponent(memberId)}`;
  const { error } = await supabase.rpc("create_link_code", { p_member_id: memberId });
  failIf(error, back);
  done(back, "link_code_created");
}

export async function unlinkMember(memberId: string) {
  const { supabase } = await requireGym();
  const back = `/admin/members/${encodeURIComponent(memberId)}`;
  const { error } = await supabase.rpc("unlink_member", { p_member_id: memberId });
  failIf(error, back);
  done(back, "unlinked");
}
