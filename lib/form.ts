import { redirect } from "next/navigation";

// 빈 문자열은 null로. 숫자 변환도 하지 않는다: Postgres가 형변환·제약 검사를 하고 잘못되면 22P02 등으로 거부한다.
export const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim() || null;

// 에러는 코드만 ?error=로 넘기고 문구는 app/error-note.tsx가 정한다.
// (프로덕션에서 throw된 서버 에러는 가려지고, URL에 문구를 받으면 피싱 문구를 심을 수 있다)
export function failIf(error: { message: string; code?: string } | null, back: string) {
  if (!error) return;
  console.error(back, error);
  redirect(`${back}?error=${encodeURIComponent(error.code || "unknown")}`);
}
