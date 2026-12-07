import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusPanel } from "@/app/status-panel";

// 없는 주소 — 앱 셸 밖(루트 레이아웃)에서 보인다
export default function NotFound() {
  return (
    <main className="px-4 py-12">
      <StatusPanel title="페이지를 찾을 수 없습니다" description="주소가 바뀌었거나 없는 페이지입니다.">
        <Button asChild><Link href="/">처음으로</Link></Button>
      </StatusPanel>
    </main>
  );
}
