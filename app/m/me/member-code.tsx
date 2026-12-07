"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type Code = { code: string; expires_at: string };

const POLL_MS = 3000;

// 내 회원 코드 (계정 구조 #member-v2): 10분짜리 코드를 띄우고, 대표가 관리 화면 "회원 추가"에 입력한다.
// 키오스크 연결 코드(app/kiosk/setup/pairing-code.tsx)와 같은 방식: 만료 10초 전에 새 코드,
// 몇 초마다 연결된 체육관 수를 보고 늘면 화면을 새로 그려 목록에 반영한다.
export function MemberCode({ gyms }: { gyms: number }) {
  const router = useRouter();
  const [code, setCode] = useState<Code | null>(null);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: Code | null = null;

    async function tick() {
      if (stopped) return;
      const { data: links } = await supabase.rpc("my_member_links");
      if (stopped) return;
      if (links && links.length !== gyms) return router.refresh();
      if (!current || Date.parse(current.expires_at) - Date.now() < 10_000) {
        const { data, error } = await supabase.rpc("member_request_code").single<Code>();
        if (stopped) return;
        if (error) console.error("member_request_code", error); // 네트워크 등: 잠시 뒤 다시
        current = data ?? null;
        setCode(current);
      }
      setLeft(current ? Math.max(0, Math.round((Date.parse(current.expires_at) - Date.now()) / 60_000)) : null);
      timer = setTimeout(tick, POLL_MS);
    }
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [router, gyms]);

  return (
    <Card size="sm" aria-live="polite">
      <CardContent className="space-y-2 text-center">
        {code ? (
          <p className="font-mono text-2xl font-semibold tracking-widest tabular-nums">
            {code.code.slice(0, 4)} {code.code.slice(4)}
          </p>
        ) : (
          <Skeleton className="mx-auto h-8 w-40" aria-label="코드를 받는 중" />
        )}
        <p className="text-xs text-muted-foreground">
          데스크에 이 코드를 보여 주거나 보내 주세요. {left !== null && `${left || 1}분 안에 쓸 수 있고, 지나면 새 코드로 바뀝니다.`}
        </p>
      </CardContent>
    </Card>
  );
}
