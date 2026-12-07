import { Spinner } from "@/app/submit-button";

// 루트 로딩 경계: 로그인·가입·키오스크·회원 화면으로 이동할 때도 보이므로 어떤 화면에도 어색하지 않은 작은 스피너만.
// 관리 화면은 app/admin/loading.tsx가 목록 모양 스켈레톤을 따로 쓴다
export default function Loading() {
  return (
    <div role="status" className="grid min-h-[50dvh] place-items-center text-muted-foreground">
      <Spinner className="size-5" />
      <span className="sr-only">불러오는 중…</span>
    </div>
  );
}
