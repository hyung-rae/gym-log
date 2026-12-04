"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { failIf, text } from "@/lib/form";

const fields = (fd: FormData) => ({
  name: text(fd, "name"),
  phone: text(fd, "phone"),
  status: text(fd, "status") ?? "active",
  memo: text(fd, "memo"),
});

export async function createMember(fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { data, error } = await supabase
    .from("members")
    .insert({ gym_id: gymId, ...fields(fd) })
    .select("id")
    .single();
  failIf(error, "/members");
  redirect(`/members/${data!.id}`);
}

// 성공 시에도 redirect: 이전 ?error= 를 URL에서 지운다
export async function updateMember(id: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("members").update(fields(fd)).eq("id", id);
  failIf(error, `/members/${id}`);
  redirect(`/members/${id}`);
}

export async function deleteMember(id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("members").delete().eq("id", id);
  failIf(error, `/members/${id}`);
  redirect("/members");
}
