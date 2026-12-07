// 직원(/admin/staff)·키오스크(/admin/kiosks) 화면이 같이 쓰는 것. 둘 다 gym_staff_list() 한 목록을 역할로 나눠 그린다
export type Row = { user_id: string; email: string | null; role: "owner" | "staff" | "kiosk"; name: string | null; last_seen_at: string | null; password_changed_at: string | null; created_at: string };

