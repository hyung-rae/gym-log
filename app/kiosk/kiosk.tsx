"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Spinner } from "@/app/submit-button";
import { kioskCheckIn, kioskFind, type Candidate, type CheckInResult } from "./actions";
import { buttonVariants, Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Step =
  | { kind: "pad"; digits: string }
  | { kind: "pick"; candidates: Candidate[] }
  | { kind: "confirm"; candidate: Candidate }
  | { kind: "done"; result: CheckInResult | "none"; name?: string };

const PAD: Step = { kind: "pad", digits: "" };

const MESSAGES: Record<CheckInResult | "none", { title: string; tone: string }> = {
  checked_in: { title: "출석했습니다", tone: "text-emerald-700 dark:text-emerald-400" },
  already: { title: "오늘 이미 출석했습니다", tone: "text-emerald-700 dark:text-emerald-400" },
  none: { title: "등록된 번호가 없습니다", tone: "text-red-700 dark:text-red-400" },
  inactive: { title: "데스크에 문의해 주세요", tone: "text-amber-700 dark:text-amber-400" },
  no_pass: { title: "이용권이 만료되었습니다", tone: "text-amber-700 dark:text-amber-400" },
  error: { title: "잠시 후 다시 시도해 주세요", tone: "text-red-700 dark:text-red-400" },
};
const DETAIL: Partial<Record<CheckInResult | "none", string>> = {
  none: "데스크에 문의해 주세요.",
  inactive: "회원 상태를 확인해야 합니다.",
  no_pass: "데스크에 문의해 주세요.",
  error: "계속되면 데스크에 문의해 주세요.",
};

// 키오스크 전용 큰 버튼 (ui-guidelines 13절): shadcn 버튼 스타일에 크기만 키운다
const KEY = cn(buttonVariants({ variant: "outline" }), "h-20 rounded-xl text-2xl font-semibold tabular-nums");
const KEY_PRIMARY = cn(buttonVariants(), "h-20 rounded-xl text-2xl font-semibold");
const KEY_TEXT = cn(buttonVariants({ variant: "outline" }), "h-20 rounded-xl text-lg font-semibold"); // 글자 키(지움)

export function Kiosk() {
  const [step, setStep] = useState<Step>(PAD);
  const [pending, start] = useTransition();
  // 요청 번호: 처음으로 돌아간 뒤 늦게 온 응답(앞사람 이름)이 화면을 덮지 않게 버린다
  const req = useRef(0);
  const reset = () => {
    req.current++;
    setStep(PAD);
  };
  // 서버 액션이 던지면(네트워크 끊김·배포 직후 등) 화면이 죽지 않고 결과 화면의 "다시 시도"로
  const run = (task: () => Promise<Step>) => {
    const id = ++req.current;
    start(async () => {
      let next: Step;
      try {
        next = await task();
      } catch {
        next = { kind: "done", result: "error" };
      }
      if (id === req.current) setStep(next);
    });
  };

  // 결과는 3초, 고르다 자리를 뜨면 20초 뒤 처음 화면으로 (다음 사람에게 앞사람 이름이 남지 않게)
  useEffect(() => {
    if (step.kind === "pad" && !step.digits) return;
    const t = setTimeout(reset, step.kind === "done" ? 3000 : 20000);
    return () => clearTimeout(t);
  }, [step]);

  const press = (d: string) => {
    if (step.kind !== "pad" || pending) return;
    const digits = (step.digits + d).slice(0, 4);
    setStep({ kind: "pad", digits });
    if (digits.length < 4) return;
    run(async () => {
      const found = await kioskFind(digits);
      if (found === "error") return { kind: "done", result: "error" };
      if (!found.length) return { kind: "done", result: "none" };
      if (found.length === 1) return { kind: "confirm", candidate: found[0] };
      return { kind: "pick", candidates: found };
    });
  };
  const back = () => step.kind === "pad" && !pending && setStep({ kind: "pad", digits: step.digits.slice(0, -1) });

  const checkIn = (c: Candidate) => run(async () => ({ kind: "done", result: await kioskCheckIn(c.id), name: c.name }));

  // 실물 키보드(숫자·백스페이스)도 받는다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
      else if (e.key === "Escape") reset();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (step.kind === "done") {
    const m = MESSAGES[step.result];
    return (
      <div role="status" className="space-y-2 text-center">
        {step.name && step.result !== "error" && <p className="text-2xl font-semibold">{step.name} 님</p>}
        <p className={`text-4xl font-semibold ${m.tone}`}>{m.title}</p>
        {DETAIL[step.result] && <p className="text-lg text-muted-foreground">{DETAIL[step.result]}</p>}
        <Button variant="outline" className="mt-6" onClick={() => reset()}>
          처음으로
        </Button>
      </div>
    );
  }

  if (step.kind === "confirm") {
    return (
      <div className="w-full max-w-sm space-y-6 text-center">
        <p className="text-3xl font-semibold">{step.candidate.name} 님,</p>
        <p className="text-2xl">출석할까요?</p>
        <div className="grid grid-cols-2 gap-3">
          <button className={KEY} onClick={() => reset()} disabled={pending}>
            취소
          </button>
          <button className={KEY_PRIMARY} onClick={() => checkIn(step.candidate)} disabled={pending}>
            {pending ? <Spinner className="mx-auto size-6" /> : "출석"}
          </button>
        </div>
      </div>
    );
  }

  if (step.kind === "pick") {
    return (
      <div className="w-full max-w-sm space-y-4 text-center">
        <p className="text-2xl font-semibold">본인 이름을 골라 주세요</p>
        <ul className="grid gap-2">
          {step.candidates.map((c) => (
            <li key={c.id}>
              <button className={`${KEY} w-full`} onClick={() => setStep({ kind: "confirm", candidate: c })}>
                {c.name}
              </button>
            </li>
          ))}
        </ul>
        <Button variant="outline" onClick={() => reset()}>
          처음으로
        </Button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="text-center">
        <p className="text-2xl font-semibold">전화번호 뒷자리 4자리</p>
        <div className="mt-4 flex justify-center gap-3" aria-live="polite" aria-label={`${step.digits.length}자리 입력됨`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="grid size-14 place-items-center rounded-xl bg-card text-3xl font-semibold tabular-nums shadow-xs ring-1 ring-foreground/10">
              {step.digits[i] ?? ""}
            </span>
          ))}
        </div>
        <p className="mt-3 h-6 text-muted-foreground">{pending && <Spinner className="mx-auto size-5" />}</p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} className={KEY} onClick={() => press(d)} disabled={pending}>
            {d}
          </button>
        ))}
        <button className={KEY_TEXT} onClick={() => reset()} disabled={pending}>
          전체 지움
        </button>
        <button className={KEY} onClick={() => press("0")} disabled={pending}>
          0
        </button>
        <button className={KEY_TEXT} onClick={back} disabled={pending} aria-label="한 자리 지우기">
          ← 지움
        </button>
      </div>
    </div>
  );
}
