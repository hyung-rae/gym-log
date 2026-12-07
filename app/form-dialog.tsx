"use client";

import { Tip } from "@/app/tip";
import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { SubmitButton } from "@/app/submit-button";
import { Button } from "@/components/ui/button";

// 팝업 모양 (폼 없이 보여 주기만 하는 팝업도 같은 모양으로: 내 회원 코드)
export const DIALOG =
  "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md rounded-lg border bg-background p-0 text-foreground shadow-lg transition-[opacity,scale] duration-150 backdrop:bg-black/50 starting:open:scale-95 starting:open:opacity-0";

// 등록 폼을 화면 가운데 팝업으로 연다. 네이티브 <dialog>의 showModal()이 배경 막·Esc 닫기·포커스 가두기·닫은 뒤 포커스 복귀를 처리한다.
// 배경 클릭·닫기/취소로도 닫힌다. 성공하면(액션 후 URL에 ?error 없음) 폼을 비우고 닫고, 실패하면 열린 채 입력값과 error 슬롯을 보여 준다.
export function FormDialog({
  label,
  title,
  action,
  submitLabel = "등록",
  error,
  openParam,
  variant,
  openEvent,
  children,
}: {
  label: string;
  title: string;
  action: (fd: FormData) => Promise<void>;
  submitLabel?: string;
  error?: React.ReactNode;
  openParam?: string; // 이 쿼리(?new 등)로 들어오면 바로 연다
  variant?: "ghost"; // 목록 행의 수정 버튼(+ 아이콘 없음)
  openEvent?: string; // 주면 여는 버튼 없이, 이 이름의 window 이벤트가 오면 연다 ("⋯" 메뉴 MoreMenu의 수정)
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // 열기 전 URL에 남아 있던 ?error를 보이지 않도록, 이 팝업에서 제출한 뒤에만 error를 보여 준다
  const [submitted, setSubmitted] = useState(false);
  const titleId = useId();

  const open = () => {
    const d = dialog.current;
    if (!d || d.open) return;
    d.showModal();
    d.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea")?.focus();
  };
  const close = () => dialog.current?.close();

  // 다른 화면으로 이동해 이 페이지가 숨겨지면(Activity) 팝업이 남지 않도록 닫는다
  useEffect(() => () => dialog.current?.close(), []);

  // ?new로 들어오면 바로 열고 쿼리는 지운다 (예: 대시보드의 회원 등록)
  useEffect(() => {
    if (!openParam) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(openParam)) return;
    url.searchParams.delete(openParam);
    window.history.replaceState(null, "", url);
    open();
  }, [openParam]);

  useEffect(() => {
    if (!openEvent) return;
    window.addEventListener(openEvent, open);
    return () => window.removeEventListener(openEvent, open);
  }, [openEvent]);

  // 실패 redirect(?error=)는 검색어가 바뀌어 페이지가 다시 마운트되므로 팝업이 닫히고 입력값이 사라진다.
  // 제출할 때 값을 잠깐 두었다가, 다시 마운트됐을 때 ?error면 팝업을 다시 열고 값을 되돌린다.
  // shortcut: 숨은 input을 쓰는 Select·DatePicker 값은 되돌리지 못하고 처음 값으로 돌아간다, 자주 틀리는 필드가 되면 컴포넌트에 value 복원을 붙인다
  const storeKey = `form-dialog:${title}`;
  useEffect(() => {
    const saved = sessionStorage.getItem(storeKey);
    if (saved === null) return;
    sessionStorage.removeItem(storeKey);
    const { at, values } = JSON.parse(saved) as { at: number; values: [string, string][] };
    if (Date.now() - at > 30_000 || !new URLSearchParams(window.location.search).has("error")) return;
    for (const el of Array.from(dialog.current?.querySelector("form")?.elements ?? [])) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !el.name || el.type === "hidden" || el.type === "file") continue;
      const vs = values.filter(([k]) => k === el.name).map(([, v]) => v);
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) el.checked = vs.includes(el.value);
      else el.value = vs[0] ?? "";
    }
    setSubmitted(true); // eslint-disable-line react-hooks/set-state-in-effect -- 다시 마운트된 팝업에 방금 제출의 에러를 보인다
    open();
  }, [storeKey]);

  const remember = (form: HTMLFormElement) => {
    // 비밀번호는 저장하지 않는다 (실패하면 다시 입력)
    const secret = new Set(Array.from(form.querySelectorAll<HTMLInputElement>("input[type=password]"), (i) => i.name));
    const values = [...new FormData(form)].filter((e): e is [string, string] => typeof e[1] === "string" && !secret.has(e[0]));
    sessionStorage.setItem(storeKey, JSON.stringify({ at: Date.now(), values }));
  };

  return (
    <>
      {!openEvent && (
      <Button type="button" variant={variant} onClick={open}>
        {!variant && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
        )}
        {label}
      </Button>
      )}

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setSubmitted(false)}
        // 배경(::backdrop) 클릭은 dialog 자신에 대한 클릭으로 들어온다
        onClick={(e) => e.target === e.currentTarget && close()}
        className={DIALOG}
      >
        <form action={action} onSubmit={(e) => {
            setSubmitted(true);
            remember(e.currentTarget);
          }} className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <div className="flex h-16 shrink-0 items-center gap-2 pr-3 pl-6">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <Tip label="닫기 (Esc)" inline>
            <Button type="button" variant="ghost" size="icon" onClick={close} aria-label="닫기" className="ml-auto">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-4" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </Button>
            </Tip>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-2">
            {submitted && error}
            {children}
          </div>

          <div className="flex shrink-0 justify-end gap-2 px-6 pt-4 pb-6">
            <Button type="button" variant="outline" onClick={close}>
              취소
            </Button>
            <SubmitButton>{submitLabel}</SubmitButton>
          </div>
          <CloseOnSuccess onSuccess={close} />
        </form>
      </dialog>
    </>
  );
}

// 같은 화면으로 redirect되는 액션(수업 등록 등)은 팝업이 그대로 남으므로, 제출이 끝났을 때 성공이면 비우고 닫는다
function CloseOnSuccess({ onSuccess }: { onSuccess: () => void }) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (wasPending.current && !pending && !new URLSearchParams(window.location.search).has("error")) {
      ref.current?.closest("form")?.reset();
      onSuccess();
    }
    wasPending.current = pending;
  }, [pending, onSuccess]);
  return <span ref={ref} hidden />;
}
