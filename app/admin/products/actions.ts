"use server";

import { requireGym } from "@/lib/gym";
import { done, failIf, text } from "@/lib/form";

// 이용권 상품 (owner 전용, RLS can_write). 발급된 이용권은 상품 값을 복사해 두므로 상품을 고쳐도 이미 준 이용권은 그대로다
const BACK = "/admin/products";

// 기간은 숫자 + 단위(개월/일) 한 칸. 비운 횟수는 제한 없음(null)
const terms = (fd: FormData) => {
  const days = text(fd, "unit") === "days";
  return {
    duration_months: days ? null : text(fd, "duration"),
    duration_days: days ? text(fd, "duration") : null,
    total_count: text(fd, "total_count"),
    weekly_limit: text(fd, "weekly_limit"),
  };
};

// 상품을 만들며 고른 반복 수업의 앞으로 회차에 바로 연결한다
export async function createProduct(fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { data, error } = await supabase
    .from("pass_products")
    .insert({ gym_id: gymId, name: text(fd, "name"), ...terms(fd) })
    .select("id")
    .single();
  failIf(error, BACK);
  const series = fd.getAll("series").map(String);
  if (series.length) {
    const { data: classes, error: e1 } = await supabase
      .from("classes")
      .select("id")
      .in("series_id", series)
      .gte("starts_at", new Date().toISOString());
    failIf(e1, BACK);
    const { error: e2 } = await supabase
      .from("class_pass_products")
      .insert(classes!.map((c) => ({ gym_id: gymId, class_id: c.id, product_id: data!.id })));
    failIf(e2, BACK);
  }
  done(BACK, "product_created");
}

// 기간 · 횟수 수정. 이미 발급한 이용권은 발급 때 복사한 값 그대로다
export async function updateProduct(id: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("pass_products").update(terms(fd)).eq("id", id);
  failIf(error, BACK);
  done(BACK, "saved");
}

export async function renameProduct(id: string, fd: FormData) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("pass_products").update({ name: text(fd, "name") }).eq("id", id);
  failIf(error, BACK);
  done(BACK, "saved");
}

// 판매 중지: 새로 발급만 막는다(PAS01). 이미 준 이용권 · 수업 연결은 그대로
export async function setArchived(id: string, archived: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("pass_products").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  failIf(error, BACK);
  done(BACK, archived ? "product_archived" : "product_restored");
}

// 발급한 적 있는 상품은 DB가 거부(23503) → 판매 중지로
export async function deleteProduct(id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("pass_products").delete().eq("id", id);
  failIf(error, BACK);
  done(BACK, "product_deleted");
}
