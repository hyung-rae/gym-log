"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

// 서버 액션 성공 코드(?notice=) → 문구. lib/form.ts의 done(path, 코드)가 보낸다. 새 코드는 여기에 추가.
const NOTICES: Record<string, string> = {
  saved: "저장했습니다.",
  gym_created: "체육관을 만들었습니다. 회원 등록부터 시작해 보세요.",
  member_created: "회원을 등록했습니다.",
  member_deleted: "회원을 삭제했습니다.",
  pass_created: "이용권을 추가했습니다.",
  pass_deleted: "이용권을 삭제했습니다.",
  hold_started: "홀딩을 시작했습니다. 해제할 때까지 출석할 수 없습니다.",
  hold_ended: "홀딩을 해제했습니다. 멈춘 일수만큼 이용권 종료일을 미뤘습니다.",
  checked_in: "출석 처리했습니다.",
  checkin_canceled: "출석을 취소했습니다.",
  class_created: "수업을 등록했습니다.",
  class_deleted: "수업을 삭제했습니다.",
  class_canceled: "휴강 처리했습니다.",
  class_restored: "휴강을 되돌렸습니다.",
  booking_added: "예약을 추가했습니다.",
  booking_removed: "예약을 취소했습니다.",
  all_attended: "전원 참석 처리했습니다.",
  invite_created: "초대 코드를 만들었습니다.",
  invite_deleted: "초대 코드를 삭제했습니다.",
  staff_removed: "해제했습니다.",
  kiosk_approved: "기기를 연결했습니다.",
  staff_renamed: "이름을 바꿨습니다.",
  staff_added: "직원 계정을 만들었습니다. 아이디와 비밀번호를 직원에게 알려 주세요.",
  staff_deleted: "직원 계정을 삭제했습니다.",
  staff_password_reset: "비밀번호를 재설정했습니다. 새 비밀번호를 직원에게 알려 주세요.",
  password_changed: "비밀번호를 바꿨습니다.",
  linked: "체육관과 연결했습니다.",
  booked: "예약했습니다.",
  link_code_created: "연결 코드를 만들었습니다.",
  unlinked: "연결을 해제했습니다.",
};

// 화면 오른쪽 아래(모바일은 하단 탭 위) 성공 알림. 4초 뒤 사라진다. 모든 레이어보다 위(시스템 UI).
// useSearchParams를 쓰므로 레이아웃에서 <Suspense fallback={null}>로 감싼다.
export function Toaster() {
  const code = useSearchParams().get("notice");
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);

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
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 lg:bottom-6 lg:justify-end lg:px-6"
    >
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-2 rounded-lg bg-neutral-900 py-1.5 pr-1.5 pl-3 text-sm text-white transition-[opacity,translate] duration-200 starting:translate-y-2 starting:opacity-0 dark:bg-neutral-100 dark:text-neutral-900"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0 text-emerald-400 dark:text-emerald-600" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="m8 12 3 3 5-6" />
          </svg>
          {toast.text}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="알림 닫기"
            className="grid size-7 place-items-center rounded-md text-neutral-400 pointer-coarse:size-11 hover:bg-white/10 hover:text-white dark:text-neutral-500 dark:hover:bg-black/10 dark:hover:text-neutral-900"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
