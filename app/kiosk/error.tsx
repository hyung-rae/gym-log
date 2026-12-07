"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

// 키오스크는 지켜보는 직원이 없다: 화면이 깨지면 5초 뒤 스스로 다시 시도한다
export default function KioskError({ retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    const t = setTimeout(retry, 5000);
    return () => clearTimeout(t);
  }, [retry]);
  return (
    <div role="alert" className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="space-y-3">
        <p className="text-2xl font-semibold">잠시 후 다시 시도합니다</p>
        <p className="text-muted-foreground">계속되면 데스크에 문의해 주세요.</p>
        <Button variant="outline" onClick={retry}>
          지금 다시 시도
        </Button>
      </div>
    </div>
  );
}
