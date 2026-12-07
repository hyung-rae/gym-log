"use client";

import { MemberHeader } from "./header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

// 회원 화면이 깨졌을 때 (연결 해제 직후, 일시적인 네트워크·DB 오류)
export default function MemberError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="min-h-dvh">
      <MemberHeader />
      <main role="alert" className="mx-auto max-w-sm space-y-3 p-4">
        <Card>
          <CardContent className="space-y-2">
            <p className="font-semibold">화면을 불러오지 못했습니다</p>
            <p className="text-sm text-muted-foreground">잠시 후 다시 시도해 주세요. 계속되면 데스크에 문의해 주세요.</p>
            <Button variant="outline" className="w-full" onClick={retry}>
              다시 시도
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
