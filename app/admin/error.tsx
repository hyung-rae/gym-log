"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusPanel } from "@/app/status-panel";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <StatusPanel tone="danger" title="화면을 불러오지 못했습니다" description="잠시 후 다시 시도해 주세요. 계속되면 새로고침해 주세요.">
      <Button onClick={retry}>다시 시도</Button>
      <Button asChild variant="outline"><Link href="/admin">대시보드로</Link></Button>
    </StatusPanel>
  );
}
