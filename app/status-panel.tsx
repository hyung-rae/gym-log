import type { ReactNode } from "react";

// 에러·404처럼 화면 전체를 대신하는 상태 안내. 아이콘 + 제목 + 설명 + 다음 행동(버튼·링크)
export function StatusPanel({ tone = "neutral", title, description, children }: {
  tone?: "neutral" | "danger";
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="card mx-auto mt-8 flex max-w-md flex-col items-center gap-3 px-6 py-8 text-center">
      <span
        className={`grid size-10 place-items-center rounded-full ${tone === "danger" ? "bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-400" : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"}`}
        aria-hidden
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-5">
          {tone === "danger" ? <path d="M12 8v5M12 16.5v.5M12 3l9.5 17h-19z" /> : <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" />}
        </svg>
      </span>
      <div className="space-y-1">
        <h1 className="text-base font-semibold">{title}</h1>
        <p className="text-sm text-neutral-500">{description}</p>
      </div>
      {children && <div className="mt-1 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
