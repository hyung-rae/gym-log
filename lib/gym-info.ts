import { text } from "@/lib/form";

// 체육관 이름·대표 번호·위치. 가입 ③(쿠키 signup_gym)과 내 정보(/admin/me) 수정이 같은 폼 이름·검사를 쓴다
export type GymInfo = { name: string; phone: string; address: string; detail: string };

// 쿠키 값 읽기. 예전 형식(이름만)이나 깨진 값은 없는 것으로 본다 → 가입 ③부터
export function gymInfo(raw: string | undefined): GymInfo | null {
  try {
    const g = JSON.parse(raw ?? "");
    return g?.name && g.phone && g.address ? g : null;
  } catch {
    return null;
  }
}

// 폼 읽기 + 검사. 틀리면 app/error-note.tsx 코드를 돌려준다. 번호는 숫자만 저장한다 (화면은 fmtPhone)
export function readGymForm(fd: FormData): GymInfo | "23502" | "GYM01" | "GYM02" {
  const gym = {
    name: text(fd, "gym_name")?.slice(0, 50) ?? "",
    phone: (text(fd, "gym_phone") ?? "").replace(/\D/g, ""),
    address: text(fd, "address")?.slice(0, 200) ?? "",
    detail: text(fd, "address_detail")?.slice(0, 100) ?? "",
  };
  if (!gym.name) return "23502";
  if (!/^\d{8,11}$/.test(gym.phone)) return "GYM01"; // 1588-1234(8) ~ 010-1234-5678(11)
  if (!gym.address) return "GYM02";
  return gym;
}
