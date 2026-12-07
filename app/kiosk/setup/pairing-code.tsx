"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type Pairing = { code: string; expires_at: string };
type State = { kind: "confirm" } | { kind: "loading" } | { kind: "code"; pairing: Pairing };

const POLL_MS = 3000;

// 키오스크 기기 연결 (B안): 1) 태블릿 브라우저에서 익명 로그인 (IP 제한이 태블릿별로 걸리게)
// 2) 연결 코드(10분)를 받아 크게 띄움 → 대표가 관리 화면에서 코드 + 기기 이름 입력
// 3) 몇 초마다 내 gym_staff 행이 생겼는지 확인 → /kiosk. 코드가 만료되면 새 코드를 받는다.
// 다른 계정(직원 등)으로 로그인돼 있으면 실수로 로그아웃되지 않게 먼저 묻는다.
export function PairingCode() {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [started, setStarted] = useState(false);
  const stopped = useRef(false);

  useEffect(() => {
    stopped.current = false;
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: Pairing | null = null;

    async function tick() {
      if (stopped.current) return;
      const linked = await supabase.from("gym_staff").select("role").eq("role", "kiosk").limit(1);
      if (stopped.current) return;
      if (linked.data?.length) return router.replace("/kiosk");
      // 만료 10초 전부터 새 코드로 바꾼다 (대표가 입력하는 사이 만료되지 않게)
      if (!current || Date.parse(current.expires_at) - Date.now() < 10_000) {
        const { data, error } = await supabase.rpc("kiosk_request_pairing").single<Pairing>();
        if (stopped.current) return;
        if (error?.code === "KSK06") return router.replace("/kiosk"); // 이미 연결됨
        if (error) console.error("kiosk_request_pairing", error); // 네트워크 등: 잠시 뒤 다시
        current = data ?? null;
        setState(current ? { kind: "code", pairing: current } : { kind: "loading" });
      }
      timer = setTimeout(tick, POLL_MS);
    }

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (stopped.current) return;
      if (!data.session?.user.is_anonymous) {
        if (data.session && !started) return setState({ kind: "confirm" });
        if (data.session) await supabase.auth.signOut({ scope: "local" });
        const { error } = await supabase.auth.signInAnonymously();
        if (stopped.current) return;
        if (error) {
          console.error("signInAnonymously", error);
          // 429: IP당 시간 제한, anonymous_provider_disabled: Supabase 설정 꺼짐, 그 외: 네트워크 등
          const code = error.status === 429 ? "KSK04" : error.code === "anonymous_provider_disabled" ? "KSK05" : "KSK03";
          return router.replace(`/kiosk/setup?error=${code}`);
        }
      }
      tick();
    })();

    return () => {
      stopped.current = true;
      clearTimeout(timer);
    };
  }, [router, started]);

  if (state.kind === "confirm")
    return (
      <Card>
        <CardContent className="space-y-4">
          <p className="text-base">지금 로그인된 계정이 있습니다. 이 기기를 키오스크로 연결하면 이 기기에서 로그아웃됩니다.</p>
          <Button type="button" className="h-14 w-full rounded-xl text-lg" onClick={() => setStarted(true)}>
            로그아웃하고 연결 코드 받기
          </Button>
        </CardContent>
      </Card>
    );

  return (
    <Card aria-live="polite">
      <CardContent className="space-y-3 text-center">
        <p className="text-base text-muted-foreground">연결 코드</p>
        {state.kind === "code" ? (
          <p className="font-mono text-5xl font-semibold tracking-[0.2em] tabular-nums">
            {state.pairing.code.slice(0, 4)} {state.pairing.code.slice(4)}
          </p>
        ) : (
          <Skeleton className="mx-auto h-12 w-64" aria-label="코드를 받는 중" />
        )}
        <p className="text-sm text-muted-foreground">10분 동안 쓸 수 있고, 지나면 새 코드로 바뀝니다. 연결되면 출석 화면으로 넘어갑니다.</p>
      </CardContent>
    </Card>
  );
}
