import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

// 빈 문자열은 null로. 숫자 변환도 하지 않는다: Postgres가 형변환·제약 검사를 하고 잘못되면 22P02 등으로 거부한다.
export const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim() || null;

// DB는 숫자만 저장한다(normalize_member_phone 트리거). 화면 표시용으로만 하이픈을 넣는다.
export const fmtPhone = (p: string | null) => p?.replace(/^(\d{2,3})(\d{3,4})(\d{4})$/, "$1-$2-$3") ?? "";

// 검색어에서 PostgREST 필터 문법 문자를 제거해 .or() 필터를 깨지 않게 한다
export const searchTerm = (q: unknown) => String(q ?? "").replace(/[,()*%\\]/g, "").trim();

// 회원 검색 .or() 필터: 이름 부분일치 + 전화번호는 숫자만 저장되므로 숫자만 남겨 비교. term은 searchTerm()을 거친 값
export function memberFilter(term: string) {
  const digits = term.replace(/\D/g, "");
  return `name.ilike.%${term}%` + (digits ? `,phone.like.%${digits}%` : "");
}

// 성공 알림: 코드만 ?notice=로 넘기고 문구는 app/toaster.tsx의 NOTICES가 정한다 (URL로 문구를 받지 않는 이유는 failIf와 같다)
export function done(path: string, notice: string): never {
  revalidatePath(path.split("?")[0]); // 같은 화면으로 두 번째 저장해도 예전 화면 캐시를 보이지 않게
  redirect(`${path}${path.includes("?") ? "&" : "?"}notice=${notice}`); // 경로에 쿼리가 이미 있으면 & (회원 화면 /m?gym=…)
}

// 에러는 코드만 ?error=로 넘기고 문구는 app/error-note.tsx가 정한다.
// (프로덕션에서 throw된 서버 에러는 가려지고, URL에 문구를 받으면 피싱 문구를 심을 수 있다)
export function failIf(error: { message: string; code?: string } | null, back: string) {
  if (!error) return;
  console.error(back, error);
  redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(error.code || "unknown")}`);
}
