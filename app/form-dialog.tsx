"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { SubmitButton } from "@/app/submit-button";

// 등록 폼을 화면 가운데 팝업으로 연다. 네이티브 <dialog>의 showModal()이 배경 막·Esc 닫기·포커스 가두기·닫은 뒤 포커스 복귀를 처리한다.
// 배경 클릭·닫기/취소로도 닫힌다. 성공하면(액션 후 URL에 ?error 없음) 폼을 비우고 닫고, 실패하면 열린 채 입력값과 error 슬롯을 보여 준다.
export function FormDialog({
  label,
  title,
  action,
  submitLabel = "등록",
  error,
  openParam,
  children,
}: {
  label: string;
  title: string;
  action: (fd: FormData) => Promise<void>;
  submitLabel?: string;
  error?: React.ReactNode;
  openParam?: string; // 이 쿼리(?new 등)로 들어오면 바로 연다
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

  return (
    <>
      <button type="button" className="btn" onClick={open}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
        {label}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setSubmitted(false)}
        // 배경(::backdrop) 클릭은 dialog 자신에 대한 클릭으로 들어온다
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-0 text-neutral-900 shadow-2xl transition-[opacity,scale] duration-150 backdrop:bg-neutral-900/40 starting:open:scale-95 starting:open:opacity-0 dark:bg-neutral-900 dark:text-neutral-100"
      >
        <form action={action} onSubmit={() => setSubmitted(true)} className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <div className="flex h-16 shrink-0 items-center gap-2 pr-3 pl-6">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <button type="button" onClick={close} aria-label="닫기" title="닫기 (Esc)" className="btn-quiet ml-auto size-9 rounded-full px-0">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-4" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-2">
            {submitted && error}
            {children}
          </div>

          <div className="flex shrink-0 justify-end gap-2 px-6 pt-4 pb-6">
            <button type="button" className="btn-ghost" onClick={close}>
              취소
            </button>
            <SubmitButton className="btn">{submitLabel}</SubmitButton>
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
