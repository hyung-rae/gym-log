"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useFormStatus } from "react-dom";
import { SubmitButton } from "@/app/submit-button";

const noop = () => () => {};
const getRoot = () => document.getElementById("drawer-root");

// 등록 폼을 오른쪽 드로어로 연다. 레이아웃의 #drawer-root(본문 영역)에 그려서 사이드바·탭 바는 덮지 않는다(위계가 더 낮다).
// Esc·배경 클릭·닫기/취소로 닫힌다. 성공하면(액션 후 URL에 ?error 없음) 폼을 비우고 닫고, 실패하면 열린 채 입력값과 error 슬롯을 보여 준다.
export function FormDrawer({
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
  const root = useSyncExternalStore(noop, getRoot, () => null);
  const [open, setOpen] = useState(false);
  // 열기 전 URL에 남아 있던 ?error를 보이지 않도록, 이 드로어에서 제출한 뒤에만 error를 보여 준다
  const [submitted, setSubmitted] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const close = () => {
    setOpen(false);
    setSubmitted(false);
    trigger.current?.focus();
  };

  // 다른 화면으로 이동해 이 페이지가 숨겨지면(Activity) 드로어가 #drawer-root에 남지 않도록 닫는다
  useEffect(() => () => setOpen(false), []);

  // 열리면 첫 입력에 포커스
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea")?.focus();
  }, [open]);

  // ?new로 들어오면 바로 열고 쿼리는 지운다 (예: 대시보드의 회원 등록)
  useEffect(() => {
    if (!openParam) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(openParam)) return;
    url.searchParams.delete(openParam);
    window.history.replaceState(null, "", url);
    setOpen(true); // eslint-disable-line react-hooks/set-state-in-effect -- URL은 마운트 후에만 읽을 수 있다
  }, [openParam]);

  return (
    <>
      <button ref={trigger} type="button" className="btn" onClick={() => setOpen(true)} aria-expanded={open}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-3.5" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
        {label}
      </button>

      {root &&
        createPortal(
          <>
            <div
              aria-hidden
              onClick={close}
              className={`absolute inset-0 bg-black/20 transition-opacity duration-200 ${open ? "pointer-events-auto opacity-100" : "opacity-0"}`}
            />
            <div
              ref={panel}
              role="dialog"
              aria-labelledby={titleId}
              aria-hidden={!open}
              inert={!open}
              onKeyDown={(e) => e.key === "Escape" && close()}
              className={`pointer-events-auto absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-neutral-200 bg-white transition-[translate,visibility] duration-200 ease-out dark:border-neutral-800 dark:bg-neutral-900 ${
                open ? "visible translate-x-0" : "invisible translate-x-full"
              }`}
            >
              <form action={action} onSubmit={() => setSubmitted(true)} className="flex h-full flex-col">
                <div className="flex h-12 shrink-0 items-center gap-2 border-b border-neutral-200 px-4 dark:border-neutral-800">
                  <h2 id={titleId} className="text-sm font-semibold">
                    {title}
                  </h2>
                  <button type="button" onClick={close} aria-label="닫기" title="닫기 (Esc)" className="btn-quiet ml-auto size-8 px-0">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-4" aria-hidden>
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {submitted && error}
                  {children}
                </div>

                <div className="flex shrink-0 justify-end gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-800">
                  <button type="button" className="btn-ghost" onClick={close}>
                    취소
                  </button>
                  <SubmitButton className="btn">{submitLabel}</SubmitButton>
                </div>
                <CloseOnSuccess onSuccess={close} />
              </form>
            </div>
          </>,
          root,
        )}
    </>
  );
}

// 같은 화면으로 redirect되는 액션(수업 등록 등)은 드로어가 그대로 남으므로, 제출이 끝났을 때 성공이면 비우고 닫는다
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
