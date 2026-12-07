import { redirect } from "next/navigation";

// 예전 주소: 비밀번호 변경은 내 정보(/admin/me)로 합쳤다
export default function PasswordPage() {
  redirect("/admin/me");
}
