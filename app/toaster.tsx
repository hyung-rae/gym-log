"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

// 서버 액션 성공 코드(?notice=) → 문구. lib/form.ts의 done(path, 코드)가 보낸다. 새 코드는 여기에 추가.
const NOTICES: Record<string, string> = {
  saved: "저장했습니다.",
  gym_created: "체육관을 만들었습니다. 회원 추가부터 시작해 보세요.",
  member_created: "회원을 추가했습니다.",
  member_deleted: "회원을 삭제했습니다.",
  members_deleted: "선택한 회원을 삭제했습니다.",
  pass_created: "이용권을 추가했습니다.",
  pass_deleted: "이용권을 삭제했습니다.",
  hold_started: "홀딩을 시작했습니다. 해제할 때까지 출석할 수 없습니다.",
  hold_ended: "홀딩을 해제했습니다. 멈춘 일수만큼 이용권 종료일을 미뤘습니다.",
  checked_in: "출석 처리했습니다.",
  checkin_canceled: "출석을 취소했습니다.",
  course_created: "수업을 만들었습니다. 시간표에서 일정에 넣어 주세요.",
  course_archived: "수업을 숨겼습니다. 새 일정에 넣을 수 없고 반복도 멈춥니다.",
  course_restored: "수업을 다시 씁니다.",
  course_deleted: "수업을 삭제했습니다.",
  session_added: "일정을 추가했습니다.",
  session_added_free: "일정을 추가했습니다. 쓸 수 있는 이용권이 없는 일정은 횟수를 차감하지 않습니다.",
  schedule_ended: "반복을 끝냈습니다.",
  schedule_ended_kept: "반복을 끝냈습니다. 예약이 있는 일정은 남겼습니다. 휴강하거나 예약을 취소해 주세요.",
  schedule_changed: "반복 요일 · 시각을 바꿨습니다.",
  class_deleted: "일정을 삭제했습니다.",
  class_canceled: "휴강 처리했습니다.",
  class_restored: "휴강을 되돌렸습니다.",
  booking_added: "예약을 추가했습니다.",
  booking_added_free: "예약을 추가했습니다. 쓸 수 있는 이용권이 없어 횟수를 차감하지 않았습니다.",
  booking_waived: "횟수를 돌려줬습니다.",
  booking_charged: "다시 1회 사용으로 바꿨습니다.",
  product_created: "이용권 상품을 추가했습니다.",
  product_deleted: "이용권 상품을 삭제했습니다.",
  product_archived: "판매를 중지했습니다. 이미 발급한 이용권은 그대로입니다.",
  product_restored: "다시 판매합니다.",
  booking_removed: "예약을 취소했습니다.",
  all_attended: "전원 참석 처리했습니다.",
  staff_removed: "해제했습니다.",
  kiosks_removed: "선택한 기기를 해제했습니다.",
  kiosk_approved: "기기를 연결했습니다.",
  staff_renamed: "이름을 바꿨습니다.",
  staff_added: "직원 계정을 만들었습니다. 아이디와 비밀번호를 직원에게 알려 주세요.",
  staff_deleted: "직원 계정을 삭제했습니다.",
  staffs_deleted: "선택한 직원 계정을 삭제했습니다.",
  staff_password_reset: "비밀번호를 재설정했습니다. 새 비밀번호를 직원에게 알려 주세요.",
  password_changed: "비밀번호를 바꿨습니다.",
  gym_updated: "체육관 정보를 저장했습니다.",
  phone_saved: "휴대폰 번호를 저장했습니다.",
  booked: "예약했습니다.",
};

// 성공 알림 스낵바: 화면 위 가운데에 내려왔다가 3초 뒤 저절로 사라진다(닫기 버튼 없음). 모든 레이어보다 위(시스템 UI).
// 에러 안내는 스낵바가 아니라 화면 안 InlineAlert(ErrorNote)로, 사용자가 읽고 닫는다.
// useSearchParams를 쓰므로 레이아웃에서 <Suspense fallback={null}>로 감싼다.
export function Toaster() {
  const code = useSearchParams().get("notice");
  const [toast, setToast] = useState<{ id: number; text: string; leaving?: boolean } | null>(null);

  useEffect(() => {
    if (!code) return;
    // 새로고침·뒤로가기로 같은 알림이 다시 뜨지 않게 URL에서 지운다
    const url = new URL(window.location.href);
    url.searchParams.delete("notice");
    window.history.replaceState(null, "", url);
    const text = NOTICES[code];
    if (text) setToast({ id: Date.now(), text }); // eslint-disable-line react-hooks/set-state-in-effect -- URL 코드를 알림으로 옮긴다
  }, [code]);

  useEffect(() => {
    if (!toast) return;
    // 3초 보이고 → 0.2초 동안 사라지는 움직임 → 치운다
    const t = setTimeout(() => (toast.leaving ? setToast(null) : setToast({ ...toast, leaving: true })), toast.leaving ? 200 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-30 flex justify-center px-4"
    >
      {toast && (
        <div
          key={toast.id}
          className={`flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background shadow-lg transition-[opacity,translate] duration-200 starting:-translate-y-2 starting:opacity-0 ${toast.leaving ? "-translate-y-2 opacity-0" : ""}`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0 text-emerald-400 dark:text-emerald-600" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="m8 12 3 3 5-6" />
          </svg>
          {toast.text}
        </div>
      )}
    </div>
  );
}
