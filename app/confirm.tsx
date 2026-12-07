"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DIALOG } from "@/app/form-dialog";
import { Button } from "@/components/ui/button";

// 브라우저 기본 confirm 대신 쓰는 확인 창. 루트 레이아웃의 ConfirmHost 하나가 그리고, 어디서든 await confirmDialog({...})로 묻는다.
// 네이티브 <dialog>(showModal)라 배경 막·Esc·포커스 가두기는 브라우저가 한다. Esc·배경 클릭·닫기는 false.
export type Ask = {
  title: string;
  message?: string;
  confirmLabel?: string; // 확인 버튼 글자 (삭제 · 해제 · 회원 코드 열기 …). 기본 "확인"
  danger?: boolean; // 되돌리기 어려운 동작: 확인 버튼을 destructive로, 처음 포커스는 닫기에
};

let ask: ((a: Ask) => Promise<boolean>) | null = null;

export function confirmDialog(a: Ask): Promise<boolean> {
  // shortcut: ConfirmHost가 아직 마운트되기 전이면 기본 confirm으로 묻는다, 루트 레이아웃 밖에서 쓸 일이 생기면 그쪽에도 Host를 둔다
  if (!ask) return Promise.resolve(window.confirm([a.title, a.message].filter(Boolean).join("\n\n")));
  return ask(a);
}

// "'X' 기기를 해제할까요? 이 태블릿은 …" 같은 한 줄 문구를 제목(첫 문장)과 설명(나머지)으로 나눈다
export function splitMessage(s: string): Pick<Ask, "title" | "message"> {
  const m = s.match(/^(.+?[?.])\s+([\s\S]+)$/);
  return m ? { title: m[1], message: m[2] } : { title: s };
}

export function ConfirmHost() {
  const dialog = useRef<HTMLDialogElement>(null);
  const resolve = useRef<((ok: boolean) => void) | undefined>(undefined);
  const [cur, setCur] = useState<(Ask & { n: number }) | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    ask = (a) =>
      new Promise<boolean>((res) => {
        resolve.current?.(false); // 열려 있던 물음은 취소로
        resolve.current = res;
        setCur((c) => ({ ...a, n: (c?.n ?? 0) + 1 })); // n: 물을 때마다 내용을 새로 그려 autoFocus가 다시 걸리게
        if (!dialog.current?.open) dialog.current?.showModal();
      });
    return () => {
      ask = null;
    };
  }, []);

  const finish = (ok: boolean) => {
    const res = resolve.current;
    resolve.current = undefined;
    dialog.current?.close();
    res?.(ok);
  };

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={cur?.message ? descId : undefined}
      onClose={() => finish(false)} // Esc
      // 배경(::backdrop) 클릭은 dialog 자신에 대한 클릭으로 들어온다
      onClick={(e) => e.target === e.currentTarget && finish(false)}
      className={DIALOG}
    >
      {cur && (
        <div key={cur.n} className="space-y-2 p-6">
          <h2 id={titleId} className="text-lg font-semibold">
            {cur.title}
          </h2>
          {cur.message && (
            <p id={descId} className="text-sm whitespace-pre-line text-muted-foreground">
              {cur.message}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-4">
            {/* 되돌리기 어려운 동작은 Enter로 바로 실행되지 않게 닫기에 먼저 포커스 */}
            <Button type="button" variant="outline" onClick={() => finish(false)} autoFocus={cur.danger}>
              닫기
            </Button>
            <Button type="button" variant={cur.danger ? "destructive" : "default"} onClick={() => finish(true)} autoFocus={!cur.danger}>
              {cur.confirmLabel ?? "확인"}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
