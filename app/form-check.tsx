"use client";

import { useEffect, useRef, useState } from "react";
import { MESSAGES } from "@/app/error-note";
import { AlertBox } from "@/app/inline-alert";

// 서버에 보내기 전에 칸끼리의 조건을 검사한다. 필수 · 최소 · 최대는 브라우저 검증(required · min · max)이 먼저 막고,
// 여기는 그걸 통과한 제출만 본다. 걸리면 제출을 멈추고 폼 안 이 자리에 서버와 같은 문구(MESSAGES)를 보인다.
// 서버 검사는 그대로 둔다(최종 방어). 폼 안 아무 곳에나 <FormCheck rule="…" /> 하나.
type Opts = { kind?: string };
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

const RULES = {
  // 수업 만들기 · 수정 (createCourse · updateCourse)
  course(fd: FormData, o: Opts) {
    const pt = (fd.get("kind") ?? o.kind) === "private";
    return pt && fd.has("instructor_id") && !str(fd, "instructor_id") ? "CLS12" : null; // 대표 화면만 강사 칸이 있다
  },
  // 일정 추가 (addSession)
  session(fd: FormData) {
    if (!str(fd, "course_id")) return "CLS17";
    return str(fd, "course_kind") === "private" && !str(fd, "member_id") ? "CLS14" : null;
  },
  // 회원 이용권 수정 (memberships starts_on ≤ ends_on)
  pass(fd: FormData) {
    return str(fd, "ends_on") && str(fd, "ends_on") < str(fd, "starts_on") ? "PAS04" : null;
  },
};

export function FormCheck({ rule, ...opts }: { rule: keyof typeof RULES } & Opts) {
  const ref = useRef<HTMLDivElement>(null);
  const [code, setCode] = useState<string | null>(null);
  const { kind } = opts;

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const submit = (e: SubmitEvent) => {
      const c = RULES[rule](new FormData(form, e.submitter), { kind });
      setCode(c);
      if (!c) return;
      // React의 폼 액션 · FormDialog onSubmit은 루트에서 받는다: 기본 동작을 막고 위로 올리지 않으면 보내지 않는다
      e.preventDefault();
      e.stopPropagation();
      ref.current?.scrollIntoView({ block: "nearest" });
    };
    const clear = () => setCode(null);
    form.addEventListener("submit", submit, true);
    form.addEventListener("change", clear);
    form.addEventListener("reset", clear);
    return () => {
      form.removeEventListener("submit", submit, true);
      form.removeEventListener("change", clear);
      form.removeEventListener("reset", clear);
    };
  }, [rule, kind]);

  return <div ref={ref} className="col-span-full empty:hidden">{code && <AlertBox onClose={() => setCode(null)}>{MESSAGES[code]}</AlertBox>}</div>;
}
