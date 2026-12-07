import { redirect } from "next/navigation";

// 예전 주소: 체육관 연결은 내 정보(/m/me)로 합쳤다
export default function MemberLinkPage() {
  redirect("/m/me");
}
