"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lookupMemberCode } from "./actions";

// 회원 추가 팝업의 회원 코드 칸: [확인]으로 카카오 닉네임 · 번호 뒷자리를 보고 맞는 사람인지 확인한다 (코드는 쓰지 않는다).
// 추가할 때 서버가 코드를 다시 검사하므로 확인은 돕는 단계다
export function MemberCodeCheck() {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function check(input: HTMLInputElement | null) {
    if (!input?.value.trim()) return input?.reportValidity();
    start(async () => {
      setResult(await lookupMemberCode(input.value));
    });
  }

  return (
    <div className="space-y-1.5">
      <label className="label">
        회원 코드
        <span className="font-normal text-muted-foreground">회원 앱 ‘내 정보’에 보이는 8자리. 10분마다 바뀝니다.</span>
        <span className="flex gap-2">
          <Input
            name="code"
            required
            autoComplete="off"
            maxLength={12}
            placeholder="ABCD2345"
            className="font-mono uppercase tracking-widest"
            onChange={() => setResult(null)}
          />
          <Button type="button" variant="outline" disabled={pending} onClick={(e) => check(e.currentTarget.form?.elements.namedItem("code") as HTMLInputElement | null)}>
            확인
          </Button>
        </span>
      </label>
      {result && (
        <p role="status" className={`text-sm ${result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}`}>
          {result.ok ? `카카오 계정: ${result.text}` : result.text}
        </p>
      )}
    </div>
  );
}
