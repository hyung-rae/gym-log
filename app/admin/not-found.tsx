import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusPanel } from "@/app/status-panel";

// 상세 페이지에서 notFound() (삭제됐거나 다른 체육관 데이터) — 앱 셸 안에서 보인다
export default function NotFound() {
  return (
    <StatusPanel title="찾을 수 없습니다" description="삭제되었거나 접근할 수 없는 항목입니다.">
      <Button asChild variant="outline"><Link href="/admin">대시보드로</Link></Button>
    </StatusPanel>
  );
}
