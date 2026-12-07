// 직원(/admin/staff)·키오스크(/admin/kiosks) 화면이 같이 쓰는 것. 둘 다 gym_staff_list() 한 목록을 역할로 나눠 그린다
export type Row = { user_id: string; email: string | null; role: "owner" | "staff" | "kiosk"; name: string | null; last_seen_at: string | null; password_changed_at: string | null; created_at: string };

// 카드 안 배치: 1열 체크, 2열 이름·정보·동작. 동작 줄은 맨 아래, 고스트 버튼 글자가 이름 글자 선·카드 오른쪽 끝에 맞게 좌우로 당긴다
export const CARD_GRID = "grid h-full grid-cols-[auto_1fr] grid-rows-[auto_auto_1fr] gap-x-3 gap-y-1";
export const CARD_ACTIONS = "col-start-2 -mx-2.5 mt-2 self-end";
