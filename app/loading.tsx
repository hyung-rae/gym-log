// 기본 로딩 화면: 페이지 헤더 + 도구 줄 + 목록 모양 스켈레톤. 모든 페이지의 Suspense fallback으로 쓴다.
export default function Loading() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">불러오는 중…</span>
      <div className="space-y-1.5">
        <div className="skeleton h-6 w-32" />
        <div className="skeleton h-3 w-48" />
      </div>
      <div className="skeleton h-8 w-full" />
      <ListSkeleton />
    </div>
  );
}

// 표·목록 자리. 화면 일부만 늦게 오는 곳에서도 쓴다.
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="card space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="skeleton h-4 w-1/5" />
          <div className="skeleton h-4 w-1/4" />
          <div className="skeleton h-4 flex-1" />
        </div>
      ))}
    </div>
  );
}
