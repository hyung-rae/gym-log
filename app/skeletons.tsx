import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";

// 관리 화면 로딩: 페이지 헤더 + 도구 줄 + 목록 모양 스켈레톤. 셸 안 페이지의 Suspense fallback, app/admin/loading.tsx.
// (루트 app/loading.tsx는 로그인·가입 등 셸 밖 화면도 덮어서 목록 모양을 쓰지 않는다)
export function PageSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">불러오는 중…</span>
      <div className="space-y-1.5">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-3 w-48" />
      </div>
      <Skeleton className="h-8 w-full" />
      <ListSkeleton />
    </div>
  );
}

// 표·목록 자리. 화면 일부만 늦게 오는 곳에서도 쓴다.
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Card aria-hidden>
      <CardContent className="space-y-3">
        {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-4 w-1/5" />
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-4 flex-1" />
        </div>
      ))}
      </CardContent>
    </Card>
  );
}
