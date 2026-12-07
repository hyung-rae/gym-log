"use server";

import { redirect } from "next/navigation";
import { requireGym } from "@/lib/gym";
import { done, failIf, fmtPhone, memberFilter, searchTerm, text } from "@/lib/form";
import { addDays, localInputToISO } from "@/lib/time";
import { REPEAT_WEEKS } from "@/lib/calendar";

// 강사: 대표는 고른 값(비우면 미정), 직원은 본인 (DB도 직원이 남을 강사로 넣는 것을 RLS로 막는다)
const instructorOf = (fd: FormData, g: { canWrite: boolean; userId: string }) => (g.canWrite ? text(fd, "instructor_id") : g.userId);
const productIds = (fd: FormData) => fd.getAll("product_ids").map(String);

// 개인 수업(PT) 등록 팝업의 회원 고르기 (member-picker.tsx). 활성 회원만, 20명까지
export async function findMembers(term: string) {
  const { supabase, gymId } = await requireGym();
  const t = searchTerm(term);
  if (!t) return [];
  const { data } = await supabase.from("members").select("id, name, phone").eq("gym_id", gymId).eq("status", "active").or(memberFilter(t)).order("name").limit(20);
  // 전화번호는 여기서 화면 모양으로 (클라이언트가 lib/form(next/cache)을 불러오지 않게)
  return (data ?? []).map((m) => ({ ...m, phone: fmtPhone(m.phone) }));
}

export async function createClass(fd: FormData) {
  const g = await requireGym();
  const { supabase, gymId } = g;
  const back = "/admin/classes";
  const weekdays = fd.getAll("weekdays").map(Number);
  const kind = text(fd, "kind") === "private" ? "private" : "group";
  const memberId = kind === "private" ? text(fd, "member_id") : null;
  // 요일을 깜빡하고 종료일·횟수만 넣으면 단건 1개가 조용히 생기므로 막는다
  if (!weekdays.length && (text(fd, "until") || text(fd, "count"))) failIf({ message: "no weekdays", code: "CLS05" }, back);
  if (kind === "private" && !memberId) failIf({ message: "no member", code: "CLS14" }, back);
  let ids: string[];
  if (weekdays.length) {
    // 반복: 회차 펼치기·검증(CLS05 조건, CLS06 100개 초과)·상품 연결·PT 회원 예약을 RPC가 한 번에. datetime-local 값을 날짜·시각으로 나눠 KST로 해석시킨다
    const raw = text(fd, "starts_at");
    const startsAt = localInputToISO(raw) ? raw : null; // 형식 오류 → null → 23502 (단건 등록과 같은 문구)
    const { data, error } = await supabase.rpc("create_class_series", {
      p_gym_id: gymId,
      p_title: text(fd, "title"),
      p_instructor_id: instructorOf(fd, g),
      p_starts_on: startsAt?.slice(0, 10) ?? null,
      p_start_time: startsAt?.slice(11, 16) ?? null,
      p_weekdays: weekdays,
      // 종료일 · 횟수를 둘 다 비우면 첫 수업 날짜부터 12주 (REPEAT_WEEKS). 그 뒤는 "곧 끝나는 반복 수업" 알림을 보고 다시 등록한다
      p_until: text(fd, "until") ?? (!text(fd, "count") && startsAt ? addDays(startsAt.slice(0, 10), REPEAT_WEEKS * 7 - 1) : null),
      p_count: text(fd, "count"),
      p_duration_min: text(fd, "duration_min"),
      p_capacity: text(fd, "capacity"),
      p_kind: kind,
      p_product_ids: productIds(fd),
      p_member_id: memberId,
    });
    failIf(error, back);
    const { data: cs } = await supabase.from("classes").select("id").eq("series_id", data);
    ids = (cs ?? []).map((c) => c.id);
  } else {
    const { data, error } = await supabase
      .from("classes")
      .insert({
        gym_id: gymId,
        title: text(fd, "title"),
        kind,
        instructor_id: instructorOf(fd, g),
        starts_at: localInputToISO(text(fd, "starts_at")), // 형식 오류 → null → not null 위반(23502)
        duration_min: text(fd, "duration_min") ?? 50,
        capacity: kind === "private" ? 1 : text(fd, "capacity"), // 빈 값 = 무제한
      })
      .select("id")
      .single();
    failIf(error, back);
    ids = [data!.id];
    // 상품 연결 · PT 예약이 실패하면 방금 만든 수업을 지우고 알린다 (한 번에 되게)
    const links = productIds(fd).map((p) => ({ gym_id: gymId, class_id: data!.id, product_id: p }));
    const { error: e1 } = links.length ? await supabase.from("class_pass_products").insert(links) : { error: null };
    const { error: e2 } = !e1 && memberId ? await supabase.from("class_bookings").insert({ gym_id: gymId, class_id: data!.id, member_id: memberId }) : { error: null };
    if (e1 || e2) {
      await supabase.from("classes").delete().eq("id", data!.id);
      failIf(e1 ?? e2, back);
    }
  }
  // PT: 쓸 이용권이 없어 차감 없이 들어간 회차가 있으면 알린다 (막지 않음, 기획안 #plan-pt 3·4)
  if (memberId) {
    const { count } = await supabase.from("class_bookings").select("class_id", { count: "exact", head: true }).in("class_id", ids).is("membership_id", null);
    if (count) done(back, "class_created_free");
  }
  done(back, "class_created");
}

// 수업 상세 수정. scope=following이면 이후 회차 모두 (RPC). 구분은 바꾸지 않는다(PT는 정원 1 고정)
export async function updateClass(id: string, fd: FormData) {
  const g = await requireGym();
  const { supabase } = g;
  const back = `/admin/classes/${id}`;
  const { data: cur } = await supabase.from("classes").select("kind, instructor_id").eq("id", id).maybeSingle();
  const instructor = g.canWrite ? text(fd, "instructor_id") : (cur?.instructor_id ?? g.userId); // 직원은 강사를 못 바꾼다
  const capacity = cur?.kind === "private" ? 1 : text(fd, "capacity");
  if (fd.get("scope") === "following") {
    // 이후 회차 일괄: 날짜는 회차별 유지, 날짜를 바꾸면 CLS07, 정원 축소 실패 시 전체 취소(CLS02)
    const { error } = await supabase.rpc("update_class_series", {
      p_class_id: id,
      p_title: text(fd, "title"),
      p_instructor_id: instructor,
      p_starts_at: localInputToISO(text(fd, "starts_at")),
      p_duration_min: text(fd, "duration_min"),
      p_capacity: capacity,
      p_product_ids: productIds(fd),
    });
    failIf(error, back);
    done(back, "saved");
  }
  const { error } = await supabase
    .from("classes")
    .update({
      title: text(fd, "title"),
      instructor_id: instructor,
      starts_at: localInputToISO(text(fd, "starts_at")),
      duration_min: text(fd, "duration_min"),
      capacity, // 빈 값 = 무제한. 예약 인원보다 작으면 트리거가 거부(CLS02)
    })
    .eq("id", id);
  failIf(error, back);
  // 이 수업이 받는 상품을 고른 것으로 바꾼다
  const { gymId } = g;
  const { error: e1 } = await supabase.from("class_pass_products").delete().eq("class_id", id);
  failIf(e1, back);
  const links = productIds(fd).map((p) => ({ gym_id: gymId, class_id: id, product_id: p }));
  const { error: e2 } = links.length ? await supabase.from("class_pass_products").insert(links) : { error: null };
  failIf(e2, back);
  done(back, "saved");
}

// 휴강/되돌리기. 휴강 수업은 새 예약·참석 체크를 DB가 거부(CLS03)
export async function setCanceled(id: string, canceled: boolean) {
  const { supabase } = await requireGym();
  let query = supabase
    .from("classes")
    .update({ canceled_at: canceled ? new Date().toISOString() : null })
    .eq("id", id);
  if (canceled) query = query.is("canceled_at", null); // 이미 휴강이면 처음 휴강 시각 유지
  const { error } = await query;
  failIf(error, `/admin/classes/${id}`);
  done(`/admin/classes/${id}`, canceled ? "class_canceled" : "class_restored");
}

// 반복 수업의 이 회차부터 이후 모두 휴강/되돌리기
export async function setSeriesCanceled(id: string, canceled: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase.rpc("set_class_series_canceled", { p_class_id: id, p_canceled: canceled });
  failIf(error, `/admin/classes/${id}`);
  done(`/admin/classes/${id}`, canceled ? "class_canceled" : "class_restored");
}

// 예약이 있으면 DB가 거부(CLS04) → 휴강으로
export async function deleteClass(id: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("classes").delete().eq("id", id);
  failIf(error, `/admin/classes/${id}`);
  done("/admin/classes", "class_deleted");
}

// 예정·지난 목록에서 고른 수업 일괄 삭제. 예약 있는 수업이 섞이면 DB가 전체를 거부(CLS04)
export async function deleteClasses(past: boolean, fd: FormData) {
  const { supabase } = await requireGym();
  const back = past ? "/admin/classes?view=past" : "/admin/classes";
  const { error } = await supabase.from("classes").delete().in("id", fd.getAll("id").map(String));
  failIf(error, back);
  done(back, "classes_deleted");
}

export async function addBooking(classId: string, fd: FormData) {
  const { supabase, gymId } = await requireGym();
  const { data, error } = await supabase
    .from("class_bookings")
    .insert({ gym_id: gymId, class_id: classId, member_id: text(fd, "member_id") })
    .select("membership_id")
    .single();
  failIf(error, `/admin/classes/${classId}`);
  // 대표 · 강사 예약은 이용권이 없거나 횟수가 넘쳐도 들어간다 (차감 없음, 기획안 #plan-link 6)
  done(`/admin/classes/${classId}`, data!.membership_id ? "booking_added" : "booking_added_free");
}

export async function removeBooking(classId: string, memberId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").delete().eq("class_id", classId).eq("member_id", memberId);
  failIf(error, `/admin/classes/${classId}`);
  done(`/admin/classes/${classId}`, "booking_removed");
}

export async function setAttended(classId: string, memberId: string, attended: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase
    .from("class_bookings")
    .update({ attended })
    .eq("class_id", classId)
    .eq("member_id", memberId);
  failIf(error, `/admin/classes/${classId}`);
  redirect(`/admin/classes/${classId}`);
}

// 아직 참석 체크 안 한 예약을 한 번에 참석으로. 출석 자동 기록은 회원마다 DB 트리거가 처리(attend_to_checkin)
export async function setAllAttended(classId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").update({ attended: true }).eq("class_id", classId).eq("attended", false);
  failIf(error, `/admin/classes/${classId}`);
  done(`/admin/classes/${classId}`, "all_attended");
}

// 회원 상세(수업 이력)에서 예약 취소. 돌아갈 경로는 서버에서 정한다 (bind 인자로 경로를 받지 않는다)
export async function cancelBookingFromMember(memberId: string, classId: string) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").delete().eq("class_id", classId).eq("member_id", memberId);
  failIf(error, `/admin/members/${encodeURIComponent(memberId)}`);
  done(`/admin/members/${encodeURIComponent(memberId)}`, "booking_removed");
}

// 노쇼 · PT 당일 취소의 횟수 돌려주기 / 되돌리기 (대표 · 그 강사, 기획안 #plan-use 3)
export async function setWaived(classId: string, memberId: string, waived: boolean) {
  const { supabase } = await requireGym();
  const { error } = await supabase.from("class_bookings").update({ waived }).eq("class_id", classId).eq("member_id", memberId);
  failIf(error, `/admin/classes/${classId}`);
  done(`/admin/classes/${classId}`, waived ? "booking_waived" : "booking_charged");
}
