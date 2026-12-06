import { TabTitle } from "@/app/(app)/tabs";

// 모든 화면 공통 제목 영역: 제목(+설명) 왼쪽, 주요 행동 오른쪽. 화면 탭 제목도 여기서 정한다.
export function PageHeader({
  title,
  tabTitle,
  description,
  children,
}: {
  title: React.ReactNode;
  tabTitle?: string; // title이 문자열이 아닐 때(배지 포함 등) 탭에 쓸 이름
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const tab = tabTitle ?? (typeof title === "string" ? title : undefined);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {tab && <TabTitle title={tab} />}
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-xs text-neutral-500">{description}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-1.5">{children}</div>}
    </div>
  );
}
