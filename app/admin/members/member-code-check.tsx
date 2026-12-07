"use client";

import { useRef, useState, useTransition } from "react";
import { Hint } from "@/app/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lookupMemberCode } from "./actions";

const CODE_LENGTH = 8;
const clean = (v: string) => v.replace(/[\s-]/g, ""); // DB(member_code_owner)와 같게 공백 · 하이픈은 뺀다

// 회원 추가 팝업의 회원 코드 칸: 8자리를 다 넣으면(또는 [확인]) 카카오 닉네임 · 번호 뒷자리를 보여 주고 (코드는 쓰지 않는다),
// 같은 폼의 이름 칸(name)을 카카오 닉네임으로 채운다. 직접 적은 이름은 덮어쓰지 않는다.
// 추가할 때 서버가 코드를 다시 검사하므로 확인은 돕는 단계다
export function MemberCodeCheck() {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const filled = useRef(""); // 마지막으로 자동으로 채운 이름

  function check(input: HTMLInputElement | null) {
    if (!input?.value.trim()) return input?.reportValidity();
    const code = input.value;
    start(async () => {
      const r = await lookupMemberCode(code);
      if (input.value !== code) return; // 확인하는 사이 코드를 고쳤다
      setResult(r);
      const name = input.form?.elements.namedItem("name");
      if (r.ok && r.name && name instanceof HTMLInputElement && (!name.value.trim() || name.value === filled.current)) {
        name.value = filled.current = r.name;
      }
    });
  }

  return (
    <div className="space-y-1.5">
      {/* 도움말 버튼이 label 안에 있으면 버튼이 라벨 대상이 되므로 div + aria-label */}
      <div className="label">
        <span className="flex items-center gap-1">
          회원 코드 <Hint label="회원 코드">회원 앱 ‘내 정보’에 보이는 8자리. 10분마다 바뀝니다.</Hint>
        </span>
        <span className="flex gap-2">
          <Input
            name="code"
            aria-label="회원 코드"
            required
            autoComplete="off"
            maxLength={12}
            placeholder="ABCD2345"
            className="font-mono uppercase tracking-widest"
            onChange={(e) => {
              setResult(null);
              if (clean(e.currentTarget.value).length === CODE_LENGTH) check(e.currentTarget);
            }}
          />
          <Button type="button" variant="outline" disabled={pending} onClick={(e) => check(e.currentTarget.form?.elements.namedItem("code") as HTMLInputElement | null)}>
            확인
          </Button>
        </span>
      </div>
      {result && (
        <p role="status" className={`text-sm ${result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}`}>
          {result.ok ? `카카오 계정: ${result.text}` : result.text}
        </p>
      )}
    </div>
  );
}
