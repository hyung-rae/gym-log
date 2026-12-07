import { TabTitle } from "@/app/admin/tabs";

// 모든 화면 공통 제목 영역 (노션 페이지 머리): 아이콘(선택) → 큰 제목(+설명) 왼쪽, 주요 행동 오른쪽. 화면 탭 제목도 여기서 정한다.
export function PageHeader({
  title,
  tabTitle,
  description,
  icon,
  children,
}: {
  title: React.ReactNode;
  tabTitle?: string; // title이 문자열이 아닐 때(배지 포함 등) 탭에 쓸 이름
  description?: React.ReactNode;
  icon?: React.ReactNode; // 노션 페이지 아이콘 자리 (제목 위)
  children?: React.ReactNode;
}) {
  const tab = tabTitle ?? (typeof title === "string" ? title : undefined);
  return (
    <div className="space-y-2">
      {tab && <TabTitle title={tab} />}
      {icon}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {children && <div className="flex shrink-0 items-center gap-1.5">{children}</div>}
      </div>
    </div>
  );
}
