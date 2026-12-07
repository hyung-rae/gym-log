"use client";

import { Tip } from "@/app/tip";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DIALOG } from "@/app/form-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type Code = { code: string; expires_at: string };

const POLL_MS = 3000;

// 내 회원 코드 (계정 구조 #member-v2): 10분짜리 코드. 화면에 늘 띄우지 않고 "회원 코드 보기"를 누르면 팝업으로 보여 준다.
// 팝업이 열려 있는 동안만 코드를 받고 남은 시간을 1초마다 센다. 키오스크 연결 코드(app/kiosk/setup/pairing-code.tsx)와 같은 방식:
// 만료 10초 전에 새 코드, 몇 초마다 연결된 체육관 수를 보고 늘면 팝업을 닫고 화면을 새로 그려 목록에 반영한다.
export function MemberCode({ gyms }: { gyms: number }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<Code | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    const supabase = createClient();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: Code | null = null;

    async function tick() {
      if (stopped) return;
      const { data: links } = await supabase.rpc("my_member_links");
      if (stopped) return;
      if (links && links.length !== gyms) {
        dialog.current?.close();
        return router.refresh();
      }
      if (!current || Date.parse(current.expires_at) - Date.now() < 10_000) {
        const { data, error } = await supabase.rpc("member_request_code").single<Code>();
        if (stopped) return;
        if (error) console.error("member_request_code", error); // 네트워크 등: 잠시 뒤 다시
        current = data ?? null;
        setCode(current);
      }
      timer = setTimeout(tick, POLL_MS);
    }
    tick();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, [open, router, gyms]);

  // ?code로 오면(체육관 없을 때 메뉴 안내에서 "회원 코드 열기") 바로 열고 쿼리는 지운다
  const sp = useSearchParams();
  useEffect(() => {
    if (!sp.has("code") || dialog.current?.open) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("code");
    window.history.replaceState(null, "", url);
    setNow(Date.now());
    setOpen(true);
    dialog.current?.showModal();
  }, [sp]);

  // 다른 화면으로 이동해 이 페이지가 숨겨지면(Activity) 팝업이 남지 않도록 닫는다
  useEffect(() => () => dialog.current?.close(), []);

  const show = () => {
    setNow(Date.now());
    setOpen(true);
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();

  const left = code ? Math.max(0, Math.ceil((Date.parse(code.expires_at) - now) / 1000)) : null;

  return (
    <>
      <Button type="button" variant="outline" onClick={show} className="w-full sm:w-auto">
        회원 코드 보기
      </Button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => {
          setOpen(false);
          setCode(null); // 다시 열면 새로 받은 코드부터 보인다
        }}
        // 배경(::backdrop) 클릭은 dialog 자신에 대한 클릭으로 들어온다
        onClick={(e) => e.target === e.currentTarget && close()}
        className={DIALOG}
      >
        <div className="flex h-16 items-center gap-2 pr-3 pl-6">
          <h2 id={titleId} className="text-lg font-semibold">
            내 회원 코드
          </h2>
          <Tip label="닫기 (Esc)" inline>
          <Button type="button" variant="ghost" size="icon" onClick={close} aria-label="닫기" className="ml-auto">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-4" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </Button>
          </Tip>
        </div>

        <div className="space-y-3 px-6 pt-2 pb-6 text-center">
          <div className="space-y-2 rounded-lg bg-muted px-4 py-6">
            {code ? (
              <p aria-live="polite" className="font-mono text-4xl font-semibold tracking-widest tabular-nums">
                {code.code.slice(0, 4)} {code.code.slice(4)}
              </p>
            ) : (
              <Skeleton className="mx-auto h-10 w-48" aria-label="코드를 받는 중" />
            )}
            {/* 남은 시간은 1초마다 바뀌므로 aria-live에 넣지 않는다 */}
            <p className="text-sm text-muted-foreground tabular-nums">
              {left === null ? " " : left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} 남음` : "새 코드를 받는 중…"}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            데스크에 이 코드를 보여 주세요.
            <br />
            시간이 지나면 새 코드로 바뀝니다.
          </p>
        </div>
      </dialog>
    </>
  );
}
